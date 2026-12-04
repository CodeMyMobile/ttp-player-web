import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Elements } from "@stripe/react-stripe-js";
import { Link } from "react-router-dom";
import { Gift, Ticket, X } from "lucide-react";

import {
  confirmClassCheckout,
  confirmPackCheckout,
  getCheckoutOptions,
  recordClassReferral,
  startClassCheckout,
  startPackCheckout,
  type CheckoutOptions,
  type ClassPage,
} from "../../api/lessonClasses";
import { consumePackageCredits, fetchPackageCredits } from "../../api/playerPackages";
import { packageAllowsLessonCreditType } from "../../utils/lessonPricing";
import { useHomePoints } from "../points/useHomePoints";
import { updatePlayerLesson } from "../../api/player";
import { getStoredAuthToken } from "../../services/authToken";
import { listSavedPaymentMethods } from "../../restringing/restringingService.js";
import { normalizePaymentMethods } from "../../restringing/playerFlow.js";
import { StripePaymentForm } from "../../restringing/stripeCheckout.jsx";
import { stripePromise } from "../../restringing/stripeClient.js";
import { buildGroupLessonCreditConsumeParams } from "../../utils/groupLessonCreditBooking";
import { PaymentCardSheet, PaymentFooterButtons } from "../payments/PaymentFooter";
import { WALLET_WAIT_MS, footerState, settleWallet, walletReturnUrl } from "../payments/paymentFooterModel";
import type { ExpressConfirm } from "../shop/ShopExpressPay";
import { lessonClassPath } from "../../utils/lessonsPaths";
import { dayHeading, dollars, timeRange } from "./lessonsListModel";
import { readRef } from "./classPageModel";
import {
  bookingChoices,
  afterBookingLine,
  newIdempotencyKey,
  packLine,
  packSegments,
  packToUse as pickPackToUse,
  payWords,
  rewardLabel,
  summaryRows,
  termsLine,
  type BookingChoice,
  type ChoiceKey,
  type PackToUse,
} from "./bookingSheetModel";
import "./BookingSheet.css";

interface SavedCard {
  id: string;
  brand: string;
  last4: string;
  isDefault: boolean;
}

/** A payment started for a new card, waiting for the card details. */
interface Started {
  clientSecret: string;
  choice: BookingChoice;
  purchaseId: number | null;
}

export interface Booked {
  choice: BookingChoice;
  /** Still being confirmed by the bank (Stripe "processing"): the seat is held meanwhile. */
  processing?: boolean;
  /** Booked with a class from a pack the player already had: nothing charged. */
  usedPack?: boolean;
}

const sessionStore = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const messageOf = (error: unknown, fallback: string) => {
  const body = (error as { body?: { error?: string; detail?: string } } | null)?.body;
  const code = body?.error || body?.detail || "";
  if (code === "class_full") return "Sorry, the last spot just went. Join the waitlist from the class page.";
  if (code === "already_booked") return "You're already booked into this class.";
  if (code === "payment_in_progress") return "A payment for this class is already going through. Give it a moment.";
  if (code === "class_started") return "This class has already started.";
  if (code === "class_cancelled") return "This class has been cancelled.";
  return (error as Error | null)?.message && !/^[a-z_]+$/.test((error as Error).message) ? (error as Error).message : fallback;
};

/**
 * The booking sheet (VITE_LESSONS_V2, docs/LessonSheet.dc.html): this class on its own or one of
 * the coach's packs, the summary with the card fee and the total charged, and the shop's payment
 * footer (Apple Pay / Google Pay when the device has it, a saved card, or a new card).
 *
 * Payment code (Paul's conditions, 2026-12-03): every payment is a PaymentIntent the app confirms
 * with Stripe.js and the client secret (ttp-api #551 packs, #555 classes), so 3-D Secure happens
 * here; nothing is charged off-session. After Stripe says paid, the API checks with Stripe itself
 * (…/confirm). A pack then books this class with one of its classes, through the same credit
 * calls the existing group lesson page uses.
 */
export default function BookingSheet({ page, onClose, onBooked }: { page: ClassPage; onClose: () => void; onBooked: (booked: Booked) => void }) {
  const lesson = page.class;
  const token = getStoredAuthToken() || "";
  const [options, setOptions] = useState<CheckoutOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [choiceKey, setChoiceKey] = useState<ChoiceKey>("class");
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [cardId, setCardId] = useState("");
  const [changeOpen, setChangeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState<"card" | "wallet" | null>(null);
  const [error, setError] = useState("");
  const [started, setStarted] = useState<Started | null>(null);
  // A pack that's paid for but whose booking of this class didn't go through: retry only that.
  const [packToUse, setPackToUse] = useState<{ purchaseId: number; choice: BookingChoice } | null>(null);
  const [wallet, setWallet] = useState<boolean | null>(null);
  // A pack of this coach's with a class left: the sheet offers it first (LessonSheetPack).
  const [ownPack, setOwnPack] = useState<PackToUse | null>(null);
  const [useOwnPack, setUseOwnPack] = useState(true);
  const garage = useHomePoints({ enabled: true });
  const walletTimerRef = useRef<number | null>(null);
  // Set synchronously, so a double tap (or the wallet and card together) can't pay twice.
  const busyRef = useRef(false);
  // One key per pack while the sheet is open: a retry returns the same payment, never a second.
  const packKeys = useRef(new Map<number, string>());

  useEffect(() => {
    const controller = new AbortController();
    getCheckoutOptions({ id: lesson.id, token, signal: controller.signal })
      .then(setOptions)
      .catch((cause) => {
        if (cause?.name !== "AbortError") setOptionsError(messageOf(cause, "We couldn't load the prices. Close and try again."));
      });
    fetchPackageCredits({ token, coachId: lesson.coach.id, includeExpired: false, signal: controller.signal })
      .then((response) => setOwnPack(pickPackToUse(response.purchases ?? [], (types) => packageAllowsLessonCreditType(types, "group"))))
      .catch(() => setOwnPack(null));
    listSavedPaymentMethods()
      .then((payload: unknown) => {
        const rows = normalizePaymentMethods(payload) as SavedCard[];
        setCards(rows);
        setCardId((rows.find((card) => card.isDefault) || rows[0])?.id || "");
      })
      .catch(() => setCards([]));
    return () => controller.abort();
  }, [lesson.id, token]);

  // Escape closes (the card list first); the page behind doesn't scroll.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (changeOpen) setChangeOpen(false);
      else if (!busyRef.current) onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [changeOpen, onClose]);

  const choices = useMemo(() => (options ? bookingChoices(options, page.packs, lesson.coach.first_name) : []), [options, page.packs, lesson.coach.first_name]);
  const choice = choices.find((item) => item.key === choiceKey) || choices[0] || null;
  const card = cards.find((row) => row.id === cardId) || cards[0] || null;

  // ─── The steps after Stripe says paid ───

  const bookWithPack = async (purchaseId: number, picked: BookingChoice) => {
    try {
      await consumePackageCredits(
        buildGroupLessonCreditConsumeParams({ token, coachId: lesson.coach.id, lessonId: lesson.id, purchaseId }),
      );
      await updatePlayerLesson({ token, lessonId: lesson.id, status: "CONFIRMED" });
      setPackToUse(null);
      return true;
    } catch (cause) {
      setPackToUse({ purchaseId, choice: picked });
      setError(messageOf(cause, "Your pack is paid for, but booking this class didn't go through. Try again."));
      return false;
    }
  };

  const finish = async (picked: BookingChoice, purchaseId: number | null) => {
    const confirmation = picked.packId && purchaseId
      ? await confirmPackCheckout({ purchaseId, token })
      : await confirmClassCheckout({ id: lesson.id, token });
    const processing = confirmation.status === "processing";
    if (confirmation.status !== "succeeded" && !processing) {
      setError("Your bank didn't confirm the payment. Try again, or use another card.");
      return;
    }
    if (picked.packId && purchaseId && !processing) {
      if (!(await bookWithPack(purchaseId, picked))) return;
    }
    const ref = readRef(lesson.id, sessionStore());
    if (ref) recordClassReferral({ id: lesson.id, token, ref }).catch(() => undefined);
    onBooked({ choice: picked, processing });
  };

  /** Starts the class or pack payment: its client secret, or null when it's already paid. */
  const start = async (picked: BookingChoice): Promise<{ clientSecret: string | null; purchaseId: number | null }> => {
    if (picked.packId) {
      if (!packKeys.current.has(picked.packId)) packKeys.current.set(picked.packId, newIdempotencyKey());
      const result = await startPackCheckout({ packId: picked.packId, token, idempotencyKey: packKeys.current.get(picked.packId)! });
      if (result.status === "succeeded") return { clientSecret: null, purchaseId: result.purchase.id };
      return { clientSecret: result.client_secret, purchaseId: result.purchase_id };
    }
    const result = await startClassCheckout({ id: lesson.id, token });
    return { clientSecret: result.status === "succeeded" ? null : result.client_secret, purchaseId: null };
  };

  const run = async (kind: "card" | "wallet", work: () => Promise<void>) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setPaying(kind);
    setError("");
    try {
      await work();
      return true;
    } catch (cause) {
      setError(messageOf(cause, "Payment couldn't be completed. Try again."));
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
      setPaying(null);
    }
  };

  // A saved card, or the new-card step.
  const pay = (withSavedCard: boolean) => {
    if (!choice) return;
    void run("card", async () => {
      const picked = choice;
      const { clientSecret, purchaseId } = await start(picked);
      if (!clientSecret) {
        await finish(picked, purchaseId);
        return;
      }
      if (!withSavedCard || !card) {
        setStarted({ clientSecret, choice: picked, purchaseId });
        return;
      }
      if (!stripePromise) throw new Error("Card payments aren't set up here.");
      const stripe = await stripePromise;
      if (!stripe) throw new Error("Card payments aren't ready. Try again.");
      // Handles 3-D Secure in the app when the bank asks for it.
      const confirmation = await stripe.confirmCardPayment(clientSecret, { payment_method: card.id });
      if (confirmation.error) {
        setError(confirmation.error.message || "Payment couldn't be completed.");
        return;
      }
      await finish(picked, purchaseId);
    });
  };

  // Apple Pay / Google Pay: confirmed in the wallet sheet, then the payment starts and is confirmed
  // with the wallet's card.
  const payWithWallet: ExpressConfirm = async (stripe, elements, event) => {
    if (!choice || busyRef.current) {
      event.paymentFailed({ reason: "fail" });
      return;
    }
    let confirming = false;
    const ok = await run("wallet", async () => {
      const picked = choice;
      const submitted = await elements.submit();
      if (submitted.error) {
        event.paymentFailed({ reason: "fail" });
        setError(submitted.error.message || "Payment couldn't be completed.");
        return;
      }
      const { clientSecret, purchaseId } = await start(picked);
      if (!clientSecret) {
        await finish(picked, purchaseId);
        return;
      }
      confirming = true;
      const confirmation = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: { return_url: walletReturnUrl(window.location, `#${lessonClassPath(lesson.id)}?paid=1`) },
        redirect: "if_required",
      });
      if (confirmation.error) {
        setError(confirmation.error.message || "Payment couldn't be completed.");
        return;
      }
      await finish(picked, purchaseId);
    });
    if (!ok && !confirming) event.paymentFailed({ reason: "fail" });
  };

  // ─── The wallet button ───

  const expressOptions = useMemo(() => {
    if (!options || !choice || started || packToUse || (ownPack && useOwnPack) || !(choice.amountCents > 0)) return null;
    return {
      mode: "payment" as const,
      amount: choice.amountCents,
      currency: "usd" as const,
      paymentMethodTypes: options.payment.payment_method_types,
      onBehalfOf: options.payment.on_behalf_of,
    };
  }, [choice, options, ownPack, packToUse, started, useOwnPack]);
  const walletOffered = Boolean(expressOptions);
  const onWalletAvailability = useCallback((available: boolean) => {
    setWallet((current) => settleWallet(current, available ? "available" : "unavailable"));
  }, []);
  useEffect(() => {
    if (!walletOffered || walletTimerRef.current !== null) return;
    walletTimerRef.current = window.setTimeout(() => setWallet((current) => settleWallet(current, "timeout")), WALLET_WAIT_MS);
  }, [walletOffered]);
  useEffect(() => () => {
    if (walletTimerRef.current !== null) window.clearTimeout(walletTimerRef.current);
  }, []);

  const packMode = Boolean(ownPack) && useOwnPack && !started && !packToUse;
  const garageCents = garage.status === "ready" ? Number(garage.wallet?.redeemable_cents) || 0 : 0;

  const bookWithOwnPack = () => {
    if (!ownPack || !choices[0]) return;
    void run("card", async () => {
      if (!(await bookWithPack(ownPack.purchaseId, choices[0]))) return;
      const ref = readRef(lesson.id, sessionStore());
      if (ref) recordClassReferral({ id: lesson.id, token, ref }).catch(() => undefined);
      onBooked({ choice: choices[0], usedPack: true });
    });
  };

  const footer = footerState({ dueCents: choice?.amountCents ?? 0, walletOffered, wallet, hasSavedCard: Boolean(card) });
  const canPay = Boolean(choice) && !busy;

  return (
    <div className="lbs-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="lbs-sheet" role="dialog" aria-modal="true" aria-labelledby="lbs-title">
        <div className="lbs-grip" aria-hidden="true" />
        <header className="lbs-head">
          <span className="lbs-head__text">
            <h2 id="lbs-title" className="lbs-head__title">
              {lesson.title}
              {lesson.coach.first_name ? ` with ${lesson.coach.first_name}` : ""}
            </h2>
            <span className="lbs-head__sub">{[sheetWhen(lesson), lesson.venue.name].filter(Boolean).join(" · ")}</span>
          </span>
          <button type="button" className="lbs-close" aria-label="Close" onClick={onClose} disabled={busy}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="lbs-body">
          {optionsError ? (
            <p className="lbs-error" role="alert">
              {optionsError}
            </p>
          ) : !options ? (
            <p className="lbs-note" role="status">
              Loading prices…
            </p>
          ) : packMode && ownPack ? (
            <>
              <div className="lbs-own">
                <span className="lbs-own__icon" aria-hidden="true">
                  <Ticket />
                </span>
                <span className="lbs-own__text">
                  <span className="lbs-own__title">Use 1 class from your pack</span>
                  <span className="lbs-own__detail">{packLine(ownPack, lesson.coach.first_name)}</span>
                </span>
              </div>
              <div className="lbs-progress">
                <div role="progressbar" aria-label="Classes used" aria-valuenow={ownPack.used} aria-valuemax={ownPack.total} className="lbs-progress__bar">
                  {packSegments(ownPack).map((segment, index) => (
                    <span key={index} className={`lbs-progress__seg is-${segment}`} />
                  ))}
                </div>
                <span className="lbs-progress__after">{afterBookingLine(ownPack)}</span>
              </div>
              {choices[0] ? (
                <button type="button" className="lbs-link" onClick={() => setUseOwnPack(false)} disabled={busy}>
                  Pay {dollars(choices[0].priceCents)} for this class instead
                </button>
              ) : null}
              {garageCents > 0 && garage.shopName ? (
                <div className="lbs-garage">
                  <Gift aria-hidden="true" />
                  <span>
                    You have <b>{dollars(garageCents)}</b> to spend at {garage.shopName}.{" "}
                    <Link to="/restring">Book a restring</Link>
                  </span>
                </div>
              ) : null}
              <p className="lbs-terms">{lesson.cancellation_policy}</p>
            </>
          ) : (
            <>
              {ownPack && !packToUse ? (
                <button type="button" className="lbs-link" onClick={() => setUseOwnPack(true)} disabled={busy || Boolean(started)}>
                  Use 1 class from your pack instead
                </button>
              ) : null}
              <span className="lbs-label" id="lbs-how">
                How do you want to book?
              </span>
              <div role="radiogroup" aria-labelledby="lbs-how" className="lbs-choices">
                {choices.map((item) => {
                  const selected = item.key === choice?.key;
                  const reward = rewardLabel(item.reward);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`lbs-choice${selected ? " is-on" : ""}`}
                      onClick={() => {
                        setChoiceKey(item.key);
                        setError("");
                      }}
                      disabled={busy || Boolean(started) || Boolean(packToUse)}
                    >
                      <span className="lbs-choice__radio" aria-hidden="true" />
                      <span className="lbs-choice__text">
                        <span className="lbs-choice__title">{item.title}</span>
                        <span className="lbs-choice__detail">{item.detail}</span>
                        {reward ? (
                          <span className="lbs-choice__reward">
                            <Gift aria-hidden="true" />
                            {reward}
                          </span>
                        ) : null}
                      </span>
                      <span className="lbs-choice__price">
                        <span className="lbs-choice__amount">{dollars(item.priceCents)}</span>
                        {item.perClassCents ? <span className="lbs-choice__each">{dollars(item.perClassCents)} a class</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              {choice ? (
                <>
                  <dl className="lbs-summary">
                    {summaryRows(choice).map((row) => (
                      <div key={row.label} className={row.tone ? `is-${row.tone}` : ""}>
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="lbs-terms">{termsLine(choice, lesson.cancellation_policy)}</p>
                </>
              ) : null}
            </>
          )}
        </div>

        <footer className="lbs-foot scd-foot">
          {error ? (
            <p className="scd-error" role="alert">
              {error}
            </p>
          ) : null}
          {!options || !choice ? (
            <button type="button" className="sh-btn sh-btn--primary scd-pay" disabled>
              {optionsError ? "Can't book right now" : "Loading…"}
            </button>
          ) : packMode ? (
            <button type="button" className="sh-btn sh-btn--primary scd-pay" disabled={busy} onClick={bookWithOwnPack}>
              {busy ? "Booking…" : "Book with my pack · $0 today"}
            </button>
          ) : packToUse ? (
            <button
              type="button"
              className="sh-btn sh-btn--primary scd-pay"
              disabled={busy}
              onClick={() =>
                void run("card", async () => {
                  if (await bookWithPack(packToUse.purchaseId, packToUse.choice)) onBooked({ choice: packToUse.choice });
                })
              }
            >
              {busy ? "Booking…" : "Book this class with my pack"}
            </button>
          ) : started ? (
            stripePromise ? (
              <>
                <button type="button" className="scd-change" onClick={() => setStarted(null)} disabled={busy}>
                  Back to choices
                </button>
                <Elements stripe={stripePromise} options={{ clientSecret: started.clientSecret, appearance: { theme: "stripe" } }}>
                  <StripePaymentForm
                    clientSecret={started.clientSecret}
                    totalLabel={payWords(started.choice, false).replace(/^Pay /, "")}
                    disabled={busy}
                    returnHash={`#${lessonClassPath(lesson.id)}?paid=1`}
                    onPaid={() => void run("card", () => finish(started.choice, started.purchaseId))}
                  />
                </Elements>
              </>
            ) : (
              <p className="scd-error">Card payments aren&apos;t set up here.</p>
            )
          ) : (
            <PaymentFooterButtons
              state={footer}
              expressOptions={expressOptions}
              expressWaiting={busy}
              onWalletConfirm={payWithWallet}
              onWalletAvailability={onWalletAvailability}
              primaryLabel={payWords(choice, footer === "new" || footer === "wallet-new")}
              canPay={canPay}
              busy={busy}
              cardSpinner={busy && paying === "card"}
              card={card}
              onPay={pay}
              onChangeOpen={setChangeOpen}
            />
          )}
        </footer>

        {changeOpen ? (
          <PaymentCardSheet
            card={card}
            cards={cards}
            canPay={canPay}
            onChangeOpen={setChangeOpen}
            onPickCard={(id) => {
              setCardId(id);
              setChangeOpen(false);
            }}
            onPayNewCard={() => {
              setChangeOpen(false);
              pay(false);
            }}
          />
        ) : null}
      </section>
    </div>
  );
}

/** "Thu Dec 3 · 8:00–10:00 PM" for the sheet's header. */
function sheetWhen(lesson: ClassPage["class"]): string {
  return [lesson.date ? dayHeading(lesson.date) : null, timeRange(lesson.starts_at, lesson.ends_at) || null].filter(Boolean).join(" · ");
}
