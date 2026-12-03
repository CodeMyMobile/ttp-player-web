import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Elements } from "@stripe/react-stripe-js";
import { Check, ChevronDown, CreditCard, Minus, Plus, Store, X } from "lucide-react";

import type { ShopProduct, ShopStringOption, ShopWeight } from "../../api/shop";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAuthDrawer } from "../../context/AuthDrawerContext.jsx";
import { createCheckoutOrder, listSavedPaymentMethods, quoteCheckout } from "../../restringing/restringingService.js";
import { normalizePaymentMethods } from "../../restringing/playerFlow.js";
import { StripePaymentForm } from "../../restringing/stripeCheckout.jsx";
import { stripePromise } from "../../restringing/stripeClient.js";
import ShopExpressPay, { type ExpressConfirm } from "./ShopExpressPay";
import { shopOrderPath } from "./shopPaths";
import { weightLabel } from "./shopProductModel";
import {
  POINTS_ERRORS,
  UNSTRUNG,
  UNSTRUNG_OPTION,
  amountDueCents,
  checkoutErrorText,
  checkoutItems,
  choiceComplete,
  choiceHeadline,
  choosePrompt,
  chooseString,
  clampTension,
  errorCode,
  expressElementsOptions,
  expressPayState,
  findString,
  money,
  payLabel,
  pointsSwitch,
  pointsSwitchLabel,
  previewRows,
  readyLine,
  sellerTrustParts,
  stringOptions,
  summaryRows,
  tensionRange,
  unstrungAvailable,
  walletReturnUrl,
  type ShopQuote,
  type StringChoice,
} from "./shopCheckoutModel";
import "./ShopCheckoutDrawer.css";

interface SavedCard {
  id: string;
  brand: string;
  last4: string;
  isDefault: boolean;
}

interface PlacedOrder {
  order: { id: number | string };
  client_secret: string | null;
  comp?: boolean;
}

interface Props {
  data: ShopProduct;
  weight: ShopWeight;
  grip: string;
  choice: StringChoice;
  onChoice: (choice: StringChoice) => void;
  onClose: () => void;
}

/**
 * The shop's checkout (W4; docs/ProductSheet.dc.html): where to collect, the string and tension
 * (labor free, the string paid for) or Unstrung when the API offers it (ttp-api #532), points,
 * the summary and "Pay $X". Every amount comes from the API: the product's prices before sign-in, then POST /player/restringing/quote, which runs
 * the same pricing as the charge, so Pay shows exactly what the card is charged. Paying uses the
 * restring checkout's path: POST /player/restringing/checkout, then Stripe (a saved card, or the
 * Payment Element for a new one). Apple Pay / Google Pay sit on top (ShopExpressPay, ttp-api #535):
 * the wallet sheet shows the quote's amount, and the order is placed only when the player confirms.
 */
export default function ShopCheckoutDrawer({ data, weight, grip, choice, onChoice, onClose }: Props) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth() as { isAuthenticated: boolean };
  const authDrawer = useAuthDrawer() as { openAuth: (options: Record<string, unknown>) => void };

  const seller = data.seller;
  const options = useMemo(() => stringOptions(data.stringing), [data.stringing]);
  const canBuyUnstrung = unstrungAvailable(data.stringing);
  const unstrung = Boolean(choice.unstrung) && canBuyUnstrung;
  const option = unstrung ? null : findString(options, choice.stringId);
  const complete = choiceComplete(options, choice, canBuyUnstrung);
  const prompt = choosePrompt(canBuyUnstrung);
  const range = tensionRange(option);
  const racketName = `${data.product.brand} ${data.product.name}`.trim();

  const [pickerOpen, setPickerOpen] = useState(!option && !unstrung);
  const [usePoints, setUsePoints] = useState(false);
  const [quote, setQuote] = useState<ShopQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [cardId, setCardId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  // Set synchronously, so a double tap (or the wallet and card Pay together) can't place two orders.
  const busyRef = useRef(false);
  const [payError, setPayError] = useState("");
  // An order placed for a new card, waiting for the card details.
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const walletRef = useRef<ShopQuote["wallet"]>(null);
  const totalRef = useRef(0);

  const items = useMemo(
    () => (complete ? checkoutItems(weight, grip, choice) : null),
    [complete, weight, grip, choice],
  );
  const itemsKey = JSON.stringify(items);

  // Escape closes; the page behind doesn't scroll.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [busy, onClose]);

  // Saved cards, once signed in.
  useEffect(() => {
    if (!isAuthenticated) {
      setCards([]);
      setCardId("");
      return undefined;
    }
    let cancelled = false;
    listSavedPaymentMethods()
      .then((payload: unknown) => {
        if (cancelled) return;
        const rows = normalizePaymentMethods(payload) as SavedCard[];
        setCards(rows);
        setCardId((rows.find((card) => card.isDefault) || rows[0])?.id || "");
      })
      .catch(() => { if (!cancelled) setCards([]); });
    return () => { cancelled = true; };
  }, [isAuthenticated]);

  // The API's price for the order, again on every change. Points use every whole reward that fits.
  useEffect(() => {
    if (!isAuthenticated || !items || placed) {
      if (!items) setQuote(null);
      return undefined;
    }
    let cancelled = false;
    const points = usePoints ? pointsSwitch(walletRef.current, totalRef.current)?.points || 0 : 0;
    setQuoting(true);
    setQuoteError("");
    const timer = window.setTimeout(() => {
      quoteCheckout({ vendorId: seller.id, items, points })
        .then((result: ShopQuote) => {
          if (cancelled) return;
          walletRef.current = result.wallet || null;
          totalRef.current = Number(result.pricing?.total_cents) || 0;
          setQuote(result);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          if (POINTS_ERRORS.has(errorCode(error))) {
            setUsePoints(false);
            setQuoteError(checkoutErrorText(error));
            return;
          }
          setQuote(null);
          setQuoteError(checkoutErrorText(error, "We couldn't price this order. Try again."));
        })
        .finally(() => { if (!cancelled) setQuoting(false); });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // itemsKey stands for items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, itemsKey, usePoints, placed, seller.id]);

  const pointsOption = quote ? pointsSwitch(quote.wallet, Number(quote.pricing.total_cents)) : null;

  const pickString = (next: ShopStringOption) => {
    onChoice(chooseString(next));
    setPickerOpen(false);
    setPayError("");
  };
  const pickUnstrung = () => {
    onChoice({ ...UNSTRUNG });
    setPickerOpen(false);
    setPayError("");
  };
  const stepTension = (delta: number) => {
    if (!option) return;
    onChoice({ ...choice, tensionLbs: clampTension((choice.tensionLbs || range.start) + delta, range) });
  };

  const signIn = () => {
    authDrawer.openAuth({
      mode: "signin",
      reason: "Sign in to buy. Your racket and string are kept.",
    });
  };

  const paid = useCallback((order: { id: number | string }) => {
    navigate(shopOrderPath(order.id));
  }, [navigate]);

  const handleCheckoutError = (error: unknown) => {
    const status = Number((error as { status?: number } | null)?.status);
    if (status === 401 || status === 403) {
      authDrawer.openAuth({ mode: "signin", reason: "Your session expired. Sign in again to finish paying." });
      return;
    }
    setPayError(checkoutErrorText(error, "Payment couldn't be completed. Try again."));
  };

  // Pay: place the order (the API prices it again, the same way as the quote), then pay it.
  const pay = async (withSavedCard: boolean) => {
    if (!quote || !items || busyRef.current || quoting) return;
    busyRef.current = true;
    setBusy(true);
    setPayError("");
    try {
      const paymentMethodId = withSavedCard ? cardId : null;
      const result = (await createCheckoutOrder({
        vendorId: seller.id,
        items,
        paymentMethodId,
        points: Number(quote.pricing.wallet_points_used || 0),
      })) as PlacedOrder;
      if (result.comp || !result.client_secret) {
        paid(result.order);
        return;
      }
      if (!withSavedCard) {
        setPlaced(result);
        return;
      }
      if (!stripePromise) throw new Error("Card payments aren't set up here.");
      const stripe = await stripePromise;
      if (!stripe) throw new Error("Card payments aren't ready. Try again.");
      const confirmation = await stripe.confirmCardPayment(result.client_secret, { payment_method: paymentMethodId as string });
      if (confirmation.error) {
        setPayError(confirmation.error.message || "Payment couldn't be completed.");
        return;
      }
      paid(result.order);
    } catch (error) {
      handleCheckoutError(error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // Apple Pay / Google Pay: the player has confirmed in the wallet sheet. Place the order exactly
  // as card Pay does (no saved card), then confirm its payment intent with the wallet's card.
  const payWithWallet: ExpressConfirm = async (stripe, elements, event) => {
    if (!quote || !items || busyRef.current || quoting) {
      event.paymentFailed({ reason: "fail" });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setPayError("");
    let confirming = false;
    try {
      const submitted = await elements.submit();
      if (submitted.error) {
        event.paymentFailed({ reason: "fail" });
        setPayError(submitted.error.message || "Payment couldn't be completed.");
        return;
      }
      const result = (await createCheckoutOrder({
        vendorId: seller.id,
        items,
        paymentMethodId: null,
        points: Number(quote.pricing.wallet_points_used || 0),
      })) as PlacedOrder;
      if (result.comp || !result.client_secret) {
        paid(result.order);
        return;
      }
      confirming = true;
      const confirmation = await stripe.confirmPayment({
        elements,
        clientSecret: result.client_secret,
        confirmParams: { return_url: walletReturnUrl(window.location, `#${shopOrderPath(result.order.id)}`) },
        redirect: "if_required",
      });
      if (confirmation.error) {
        setPayError(confirmation.error.message || "Payment couldn't be completed.");
        return;
      }
      paid(result.order);
    } catch (error) {
      // Closes the wallet sheet when it failed before Stripe took over the confirmation.
      if (!confirming) event.paymentFailed({ reason: "fail" });
      handleCheckoutError(error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const due = quote ? amountDueCents(quote) : 0;
  const trust = sellerTrustParts(seller);
  const canPay = Boolean(quote) && !quoting && !busy && complete;
  const useSaved = cards.length > 0 && cardId !== "new";
  const expressState = expressPayState({ signedIn: isAuthenticated, quote, complete, quoting, busy, cardStepOpen: Boolean(placed) });
  const expressOptions = expressState === "hidden" ? null : expressElementsOptions(quote);

  return (
    <div className="scd-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="scd-sheet" role="dialog" aria-modal="true" aria-labelledby="scd-title">
        <header className="scd-head">
          <div>
            <h2 id="scd-title">{racketName}</h2>
            <p>{[weightLabel(weight), `Grip ${grip}`, choiceHeadline(option, choice)].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" className="scd-close" aria-label="Close" onClick={onClose} disabled={busy}><X size={20} /></button>
        </header>

        <div className="scd-body">
          <section className="scd-block">
            <h3>Where you'll collect it</h3>
            <div className="scd-collect">
              <span className="scd-collect__icon" aria-hidden="true"><Store size={18} /></span>
              <span>
                <b>{seller.name}</b>
                {seller.address ? <small>{seller.address}</small> : null}
                {readyLine(seller.ready_estimate?.label, choice) ? <small className="scd-ready">{readyLine(seller.ready_estimate?.label, choice)}</small> : null}
              </span>
            </div>
          </section>

          <section className="scd-block">
            <div className="scd-block__head">
              <h3>Your string</h3>
              {unstrung ? null : <span className="scd-free">Free stringing labor</span>}
            </div>
            {!options.length && !canBuyUnstrung ? (
              <p className="scd-note">The shop has no strings listed right now. Text the shop to ask.</p>
            ) : (
              <>
                <button type="button" className={`scd-picker${pickerOpen ? " is-open" : ""}`} aria-expanded={pickerOpen} onClick={() => setPickerOpen((value) => !value)} disabled={Boolean(placed)}>
                  <span>
                    <b>{unstrung ? UNSTRUNG_OPTION.label : option ? `${option.brand} ${option.name}` : prompt}</b>
                    <small>{unstrung ? UNSTRUNG_OPTION.sublabel : option ? [option.category_label, money(option.price_cents)].filter(Boolean).join(" · ") : `${options.length} strings · you pay for the string only`}</small>
                  </span>
                  <ChevronDown size={18} aria-hidden="true" />
                </button>
                {pickerOpen ? (
                  <ul className="scd-strings" role="listbox" aria-label="Strings">
                    {canBuyUnstrung ? (
                      <li>
                        <button type="button" role="option" aria-selected={unstrung} className={`scd-string${unstrung ? " is-selected" : ""}`} onClick={pickUnstrung}>
                          <span className="scd-string__text">
                            <b>{UNSTRUNG_OPTION.label}</b>
                            <small>{UNSTRUNG_OPTION.sublabel}</small>
                          </span>
                          {unstrung ? <Check size={16} aria-hidden="true" className="scd-string__check" /> : null}
                        </button>
                      </li>
                    ) : null}
                    {options.map((row) => {
                      const selected = Number(row.id) === Number(choice.stringId);
                      return (
                        <li key={row.id}>
                          <button type="button" role="option" aria-selected={selected} className={`scd-string${selected ? " is-selected" : ""}`} onClick={() => pickString(row)}>
                            <span className="scd-string__text">
                              <b>{row.brand} {row.name}</b>
                              <small>{[row.category_label, row.feel_group ? `${row.feel_group} feel` : null, row.gauges.length ? `gauge ${row.gauges.join(" / ")}` : null].filter(Boolean).join(" · ")}</small>
                              {row.short_description ? <small className="scd-string__blurb">{row.short_description}</small> : null}
                            </span>
                            <span className="scd-string__price">{money(row.price_cents)}</span>
                            {selected ? <Check size={16} aria-hidden="true" className="scd-string__check" /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {option && !pickerOpen ? (
                  <div className="scd-setup">
                    {option.gauges.length > 1 ? (
                      <div className="scd-gauges" role="group" aria-label="Gauge">
                        <span className="scd-label">Gauge</span>
                        {option.gauges.map((gauge) => (
                          <button key={gauge} type="button" className={`scd-chip${choice.gauge === gauge ? " is-selected" : ""}`} aria-pressed={choice.gauge === gauge} onClick={() => onChoice({ ...choice, gauge })} disabled={Boolean(placed)}>
                            {gauge}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <div className="scd-tension">
                      <span className="scd-label">Tension<small>Recommended {range.min}–{range.max} lbs</small></span>
                      <div className="scd-stepper">
                        <button type="button" aria-label="Lower tension" onClick={() => stepTension(-1)} disabled={Boolean(placed) || (choice.tensionLbs || range.start) <= range.min}><Minus size={16} /></button>
                        <output aria-live="polite">{choice.tensionLbs || range.start} lbs</output>
                        <button type="button" aria-label="Raise tension" onClick={() => stepTension(1)} disabled={Boolean(placed) || (choice.tensionLbs || range.start) >= range.max}><Plus size={16} /></button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </section>

          {isAuthenticated && pointsOption ? (
            <section className="scd-block">
              <label className="scd-switch">
                <span>
                  <b>{pointsSwitchLabel(pointsOption)}</b>
                  <small>You have {Number(quote?.wallet?.points || 0)} points at {seller.name}</small>
                </span>
                <input type="checkbox" role="switch" checked={usePoints} onChange={(event) => setUsePoints(event.target.checked)} disabled={quoting || busy || Boolean(placed)} />
              </label>
            </section>
          ) : null}

          <section className="scd-block scd-summary" aria-live="polite">
            <h3>Summary</h3>
            {!isAuthenticated ? (
              <dl>
                {previewRows(`${racketName} · ${weightLabel(weight)}`, weight.price_cents, option, choice).map((row) => (
                  <div key={row.label} className={row.kind ? `is-${row.kind}` : ""}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                ))}
                <div className="scd-muted"><dt>Tax and total</dt><dd>after you sign in</dd></div>
              </dl>
            ) : !complete ? (
              <p className="scd-note">{prompt} to see your total.</p>
            ) : quote ? (
              <dl className={quoting ? "is-stale" : ""}>
                {summaryRows(quote, racketName).map((row) => (
                  <div key={row.label} className={row.kind ? `is-${row.kind}` : ""}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                ))}
              </dl>
            ) : quoting ? (
              <p className="scd-note">Working out your total…</p>
            ) : null}
            {quoteError ? <p className="scd-error" role="alert">{quoteError}</p> : null}
            {quote && Number(quote.pricing.points_to_earn) > 0 ? (
              <p className="scd-earn">You'll earn {quote.pricing.points_to_earn} points when you collect it.</p>
            ) : null}
          </section>

          <p className="scd-trust">
            {trust.map((part, index) => (
              <span key={part}>
                {index > 0 ? " · " : ""}
                {index === trust.length - 1 && seller.sms_href ? <a href={seller.sms_href}>{part}</a> : part}
              </span>
            ))}
            .
          </p>
        </div>

        <footer className="scd-foot">
          {payError ? <p className="scd-error" role="alert">{payError}</p> : null}
          {!isAuthenticated ? (
            <button type="button" className="sh-btn sh-btn--primary scd-pay" onClick={signIn}>Sign in to pay</button>
          ) : placed && placed.client_secret ? (
            stripePromise ? (
              <>
              <button type="button" className="scd-change" onClick={() => setPlaced(null)} disabled={busy}>Change string or points</button>
              <Elements stripe={stripePromise} options={{ clientSecret: placed.client_secret, appearance: { theme: "stripe" } }}>
                <StripePaymentForm
                  clientSecret={placed.client_secret}
                  totalLabel={money(due)}
                  disabled={busy}
                  returnHash={`#${shopOrderPath(placed.order.id)}`}
                  onPaid={() => paid(placed.order)}
                />
              </Elements>
              </>
            ) : (
              <p className="scd-error">Card payments aren't set up here.</p>
            )
          ) : (
            <>
              {expressOptions ? (
                <ShopExpressPay options={expressOptions} waiting={expressState === "waiting"} onConfirm={payWithWallet} />
              ) : null}
              {quote && due > 0 && cards.length ? (
                <div className="scd-cards" role="radiogroup" aria-label="Pay with">
                  {cards.map((card) => (
                    <button key={card.id} type="button" role="radio" aria-checked={cardId === card.id} className={`scd-card${cardId === card.id ? " is-selected" : ""}`} onClick={() => setCardId(card.id)}>
                      <CreditCard size={16} aria-hidden="true" /> {card.brand.toUpperCase()} {card.last4 ? `•••• ${card.last4}` : ""}
                    </button>
                  ))}
                  <button type="button" role="radio" aria-checked={cardId === "new"} className={`scd-card${cardId === "new" ? " is-selected" : ""}`} onClick={() => setCardId("new")}>
                    <Plus size={16} aria-hidden="true" /> New card
                  </button>
                </div>
              ) : null}
              <button type="button" className="sh-btn sh-btn--primary scd-pay" disabled={!canPay} onClick={() => void pay(due > 0 && useSaved)}>
                {busy ? "Paying…" : quoting ? "Working out your total…" : !complete ? prompt : due > 0 && !useSaved ? `Continue to card · ${money(due)}` : payLabel(quote)}
              </button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
