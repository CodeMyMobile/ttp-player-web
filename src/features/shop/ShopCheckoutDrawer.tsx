import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Elements } from "@stripe/react-stripe-js";
import { Check, ChevronDown, ChevronRight, CreditCard, Loader2, Minus, Navigation, Plus, Store, X } from "lucide-react";

import type { ShopProduct, ShopStringOption, ShopWeight } from "../../api/shop";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAuthDrawer } from "../../context/AuthDrawerContext.jsx";
import { createCheckoutOrder, listSavedPaymentMethods, quoteCheckout } from "../../restringing/restringingService.js";
import { normalizePaymentMethods } from "../../restringing/playerFlow.js";
import { StripePaymentForm } from "../../restringing/stripeCheckout.jsx";
import { stripePromise } from "../../restringing/stripeClient.js";
import ShopExpressPay, { type ExpressConfirm } from "./ShopExpressPay";
import { shopOrderPath } from "./shopPaths";
import { findGrip, readyLabel, weightLabel } from "./shopProductModel";
import {
  POINTS_ERRORS,
  UNSTRUNG,
  UNSTRUNG_OPTION,
  WALLET_WAIT_MS,
  amountDueCents,
  cardLabel,
  checkoutErrorText,
  checkoutItems,
  choiceComplete,
  choiceHeadline,
  choosePrompt,
  chooseString,
  clampTension,
  directionsUrl,
  drawerReadyLabel,
  errorCode,
  expressElementsOptions,
  expressPayState,
  findString,
  footerState,
  isAppleMobile,
  money,
  payLabel,
  pointsSwitch,
  pointsSwitchLabel,
  previewRows,
  readyLine,
  sellerTrustParts,
  settleWallet,
  shortAddress,
  shouldCollapseSummary,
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
 * the summary and "Pay $X". Shop V1 polish: the string starts on the weight's preselect (the page
 * passes it in as the choice), the ready line is the API's, and the payment footer is two rows
 * (shopCheckoutModel footerState): the wallet or Pay, then the saved card and Change. Every amount comes from the API: the product's prices before sign-in, then POST /player/restringing/quote, which runs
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
  // Which payment is running, for the spinner on the saved-card row.
  const [paying, setPaying] = useState<"card" | "wallet" | null>(null);
  // Apple Pay / Google Pay: null until Stripe answers or WALLET_WAIT_MS passes; the first answer sticks.
  const [wallet, setWallet] = useState<boolean | null>(null);
  const walletTimerRef = useRef<number | null>(null);
  const [changeOpen, setChangeOpen] = useState(false);
  // The summary: folded to "Total $X · details" when its Total line wouldn't show without scrolling.
  const [summaryFolded, setSummaryFolded] = useState(false);
  const [summaryOpened, setSummaryOpened] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const totalRowRef = useRef<HTMLDivElement | null>(null);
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
      if (event.key !== "Escape") return;
      if (changeOpen) setChangeOpen(false);
      else if (!busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [busy, changeOpen, onClose]);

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
    setPaying("card");
    setPayError("");
    try {
      const savedCard = cards.find((row) => row.id === cardId) || cards[0] || null;
      const paymentMethodId = withSavedCard && savedCard ? savedCard.id : null;
      if (withSavedCard && !paymentMethodId) throw new Error("Choose a card to pay with.");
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
      setPaying(null);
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
    setPaying("wallet");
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
      setPaying(null);
    }
  };

  const due = quote ? amountDueCents(quote) : 0;
  const trust = sellerTrustParts(seller);
  const canPay = Boolean(quote) && !quoting && !busy && complete;
  const card = cards.find((row) => row.id === cardId) || cards[0] || null;
  const expressState = expressPayState({ signedIn: isAuthenticated, quote, complete, quoting, busy, cardStepOpen: Boolean(placed) });
  const expressOptions = expressState === "hidden" ? null : expressElementsOptions(quote);
  const walletOffered = Boolean(expressOptions);
  const footer = footerState({ dueCents: due, walletOffered, wallet, hasSavedCard: Boolean(card) });

  // Stripe gets WALLET_WAIT_MS to say whether there's a wallet, from when one is first on offer.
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

  // When it's ready: the quote's estimate once quoted (and not being re-quoted), before that the
  // product page's label for this choice. Always the API's words.
  const pageReady = readyLabel(data.product, findGrip(weight, grip), !unstrung);
  const ready = readyLine(quoting ? pageReady : drawerReadyLabel(quote, pageReady));
  const directions = directionsUrl(seller, isAppleMobile(typeof navigator === "undefined" ? null : navigator));
  const address = shortAddress(seller.address, seller.neighborhood);

  // Fold the summary when its Total line is below the visible body (measured unfolded, at the top).
  const rows = quote ? summaryRows(quote, racketName) : null;
  useLayoutEffect(() => {
    if (summaryFolded || summaryOpened || !rows) return;
    const body = bodyRef.current;
    const total = totalRowRef.current;
    if (!body || !total || body.scrollTop > 0) return;
    if (shouldCollapseSummary({ totalBottom: total.getBoundingClientRect().bottom, visibleBottom: body.getBoundingClientRect().bottom })) {
      setSummaryFolded(true);
    }
  });
  const folded = summaryFolded && !summaryOpened;

  const pickCard = (id: string) => {
    setCardId(id);
    setChangeOpen(false);
  };
  const payWithNewCard = () => {
    setChangeOpen(false);
    void pay(false);
  };
  const cardSpinner = busy && paying === "card";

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

        <div className="scd-body" ref={bodyRef}>
          <section className="scd-block">
            <h3>Where you'll collect it</h3>
            <div className="scd-collect">
              <span className="scd-collect__icon" aria-hidden="true"><Store size={18} /></span>
              <span className="scd-collect__text">
                <b>{seller.name}</b>
                {address ? <small>{address}</small> : null}
              </span>
              {directions ? (
                <a className="scd-directions" href={directions} target="_blank" rel="noopener noreferrer">
                  <Navigation size={14} aria-hidden="true" /> Directions
                </a>
              ) : null}
            </div>
            {ready ? <p className="scd-ready">{ready}</p> : null}
          </section>

          <section className="scd-block">
            <h3>Your string</h3>
            {!options.length && !canBuyUnstrung ? (
              <p className="scd-note">The shop has no strings listed right now. Text the shop to ask.</p>
            ) : (
              <>
                <button type="button" className={`scd-picker${pickerOpen ? " is-open" : ""}`} aria-expanded={pickerOpen} onClick={() => setPickerOpen((value) => !value)} disabled={Boolean(placed)}>
                  <span>
                    <b>{unstrung ? UNSTRUNG_OPTION.label : option ? `${option.brand} ${option.name}` : prompt}</b>
                    {unstrung ? <small>{UNSTRUNG_OPTION.sublabel}</small> : option ? (
                      <small>
                        {money(option.price_cents)}{" · "}<span className="scd-labor">Stringing labor free</span>
                      </small>
                    ) : <small>{`${options.length} strings · stringing labor free`}</small>}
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
                      const selected = !unstrung && Number(row.id) === Number(choice.stringId);
                      return (
                        <li key={row.id}>
                          <button type="button" role="option" aria-selected={selected} className={`scd-string${selected ? " is-selected" : ""}`} onClick={() => pickString(row)}>
                            <span className="scd-string__text">
                              <b>{row.brand} {row.name}</b>
                              <small>{[row.category_label, row.feel_group ? `${row.feel_group} feel` : null, row.gauges.length ? `gauge ${row.gauges.join(" / ")}` : null].filter(Boolean).join(" · ")}</small>
                              {row.short_description ? <small className="scd-string__blurb">{row.short_description}</small> : null}
                            </span>
                            <span className="scd-string__price">{money(row.price_cents)}<small>labor free</small></span>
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
            {folded && quote ? null : <h3>Summary</h3>}
            {!isAuthenticated ? (
              <dl>
                {previewRows(`${racketName} · ${weightLabel(weight)}`, weight.price_cents, option, choice).map((row) => (
                  <div key={row.label} className={row.kind ? `is-${row.kind}` : ""}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                ))}
                <div className="scd-muted"><dt>Tax and total</dt><dd>after you sign in</dd></div>
              </dl>
            ) : !complete ? (
              <p className="scd-note">{prompt} to see your total.</p>
            ) : quote && rows ? (
              folded ? (
                <button type="button" className={`scd-total-toggle${quoting ? " is-stale" : ""}`} aria-expanded="false" onClick={() => setSummaryOpened(true)}>
                  <span className="scd-total-toggle__label">Total <b>{money(due)}</b></span>
                  <span className="scd-total-toggle__more">details <ChevronDown size={14} aria-hidden="true" /></span>
                </button>
              ) : (
                <>
                  <dl className={quoting ? "is-stale" : ""}>
                    {rows.map((row) => (
                      <div key={row.label} ref={row.kind === "total" ? totalRowRef : undefined} className={row.kind ? `is-${row.kind}` : ""}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                    ))}
                  </dl>
                  {summaryFolded ? (
                    <button type="button" className="scd-total-hide" aria-expanded="true" onClick={() => setSummaryOpened(false)}>
                      Hide details <ChevronDown size={14} aria-hidden="true" className="is-up" />
                    </button>
                  ) : null}
                </>
              )
            ) : quoting ? (
              <p className="scd-note">Working out your total…</p>
            ) : null}
            {quoteError ? <p className="scd-error" role="alert">{quoteError}</p> : null}
            {quote && Number(quote.pricing.points_to_earn) > 0 && !folded ? (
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
          ) : !quote || !complete ? (
            <button type="button" className="sh-btn sh-btn--primary scd-pay" disabled>
              {quoting ? "Working out your total…" : !complete ? prompt : "Pay"}
            </button>
          ) : (
            <>
              <div className="scd-main">
                {footer === "skeleton" ? <div className="scd-skel-btn" aria-busy="true" aria-label="Loading ways to pay" /> : null}
                {expressOptions && footer !== "saved" && footer !== "new" && footer !== "points" ? (
                  <ShopExpressPay
                    options={expressOptions}
                    waiting={expressState === "waiting"}
                    onConfirm={payWithWallet}
                    onAvailability={onWalletAvailability}
                    visible={footer === "wallet-saved" || footer === "wallet-new"}
                  />
                ) : null}
                {footer === "saved" || footer === "new" || footer === "points" ? (
                  <button
                    type="button"
                    className="sh-btn sh-btn--primary scd-pay"
                    disabled={!canPay}
                    onClick={() => void pay(footer === "saved")}
                  >
                    {cardSpinner ? <><Loader2 size={18} aria-hidden="true" className="scd-spin" /> Paying…</>
                      : quoting ? "Working out your total…"
                        : footer === "new" ? `Add card and pay ${money(due)}`
                          : payLabel(quote)}
                  </button>
                ) : null}
              </div>
              {footer === "wallet-saved" && card ? (
                <div className="scd-alt">
                  <button type="button" className="scd-alt__pay" onClick={() => void pay(true)} disabled={!canPay}>
                    {cardSpinner ? <><Loader2 size={14} aria-hidden="true" className="scd-spin" /> Paying…</> : <><CreditCard size={14} aria-hidden="true" /> Pay with {cardLabel(card)}</>}
                  </button>
                  <span aria-hidden="true">·</span>
                  <button type="button" className="scd-alt__change" onClick={() => setChangeOpen(true)} disabled={busy}>Change</button>
                </div>
              ) : null}
              {footer === "saved" && card ? (
                <div className="scd-alt">
                  <span className="scd-alt__card"><CreditCard size={14} aria-hidden="true" /> {cardLabel(card)}</span>
                  <span aria-hidden="true">·</span>
                  <button type="button" className="scd-alt__change" onClick={() => setChangeOpen(true)} disabled={busy}>Change</button>
                </div>
              ) : null}
              {footer === "wallet-new" ? (
                <div className="scd-alt">
                  <button type="button" className="scd-alt__pay" onClick={() => void pay(false)} disabled={!canPay}>
                    {cardSpinner ? <><Loader2 size={14} aria-hidden="true" className="scd-spin" /> Paying…</> : <>Pay with a card <ChevronRight size={14} aria-hidden="true" /></>}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </footer>

        {changeOpen ? (
          <div className="scd-subsheet" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setChangeOpen(false); }}>
            <div className="scd-subsheet__panel" role="dialog" aria-modal="true" aria-labelledby="scd-change-title">
              <div className="scd-subsheet__head">
                <h3 id="scd-change-title">Pay with</h3>
                <button type="button" className="scd-close" aria-label="Close" onClick={() => setChangeOpen(false)}><X size={18} /></button>
              </div>
              <ul className="scd-subsheet__list" role="radiogroup" aria-label="Saved cards">
                {cards.map((row) => {
                  const selected = card?.id === row.id;
                  return (
                    <li key={row.id}>
                      <button type="button" role="radio" aria-checked={selected} className={`scd-subsheet__row${selected ? " is-selected" : ""}`} onClick={() => pickCard(row.id)}>
                        <CreditCard size={18} aria-hidden="true" />
                        <span>{cardLabel(row)}{row.isDefault ? <small>Default</small> : null}</span>
                        {selected ? <Check size={16} aria-hidden="true" className="scd-subsheet__check" /> : null}
                      </button>
                    </li>
                  );
                })}
                <li>
                  <button type="button" className="scd-subsheet__row" onClick={payWithNewCard} disabled={!canPay}>
                    <Plus size={18} aria-hidden="true" />
                    <span>New card</span>
                    <ChevronRight size={16} aria-hidden="true" className="scd-subsheet__check" />
                  </button>
                </li>
              </ul>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
