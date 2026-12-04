import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type StripeElementsOptions } from "@stripe/stripe-js";
import { AlertCircle, CheckCircle2, Loader2, Phone, ShieldCheck } from "lucide-react";
import { useParams } from "react-router-dom";

import {
  addOnQuantity,
  applyRestringingPayLinkDiscountCode,
  buildVendorTelHref,
  createRestringingPayLinkCheckout,
  formatPayLinkMoney,
  formatVendorHours,
  getItemSpecs,
  getRestringingPayLink,
  isRestringingPayLinkPaid,
  isPayLinkDemoMode,
  isRacketSale,
  payLinkAddOnErrorMessage,
  payLinkDiscountErrorMessage,
  payLinkItemDetail,
  payLinkCostLines,
  payLinkItemTitle,
  payLinkPointsToEarnLine,
  payLinkWalletErrorMessage,
  payLinkWalletOptions,
  planPayLinkWallet,
  removeRestringingPayLinkDiscountCode,
  setRestringingPayLinkAddOnQuantity,
  setRestringingPayLinkWallet,
  shouldShowAccountPrompt,
  type RestringingPayLinkAddOnOffer,
  type RestringingPayLinkCheckout,
  type RestringingPayLinkItem,
  type RestringingPayLinkSummary,
  type PayLinkWalletPlan,
} from "../api/restringingPayLinks";
import {
  getPlayerStripePaymentMethods,
  type PlayerStripePaymentMethod,
  type PlayerStripePaymentMethodListResponse,
} from "../api/playerStripe";
import { useAuth } from "../context/AuthContext";
import { useAuthDrawer } from "../context/AuthDrawerContext";
import { getStoredAuthToken } from "../services/authToken";
import { SMS_CONSENT_FINE_PRINT, SMS_CONSENT_LABEL } from "../services/smsConsent";
import { savePayLinkSmsConsent } from "../api/smsSettings";
import AppNav from "../components/AppNav";

import "./PayLinkCheckoutPage.css";

const stripePublishableKey =
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_STRIPE_PUBLISHABLEKEY ??
  "";

const demoSummary = (hasAccount: boolean): RestringingPayLinkSummary => ({
  order: {
    id: 1043,
    customer_first_name: "Ahmed",
    masked_phone: "•• 91 18",
    payment_status: "unpaid",
    fulfillment_status: "pending",
    subtotal_cents: 2999,
    discount_label: null,
    discount_type: null,
    discount_value: null,
    discount_amount_cents: 0,
    tax_cents: 0,
    total_cents: 2999,
    items: [{
      id: 7,
      item_type: "restring",
      racket_make_model: "Yonex Ezone 98",
      service_tier_name: "Restringing Only",
      string_description: "Own string: Yonex Poly Tour Pro 1.25",
      gauge: "17",
      tension_lbs_mains: 52,
      tension_lbs_crosses: 52,
      advice_requested: false,
      unit_price_cents: 2999,
      taxable_unit_cents: 0,
      item_qty: 1,
    }],
  },
  vendor: {
    name: "The Tennis Garage",
    address: "12 Rue des Courts, Guerande",
    phone: "+33240112233",
    hours: "Mon-Sat | 9:00 AM - 7:00 PM",
  },
  account_link: hasAccount
    ? { eligible: true, status: "login_available" }
    : { eligible: false, status: "hidden" },
  add_on_offers: [{
    id: 1,
    name: "Dunlop Grand Prix Extra Duty",
    description: "Can of 3 balls",
    regular_price_cents: 549,
    bundle_price_cents: 499,
    taxable: true,
  }],
});

/** Demo mode only: the add-on changed locally, since there is no order to reprice. Demo tax is 0. */
const demoWithAddOn = (
  summary: RestringingPayLinkSummary,
  offer: RestringingPayLinkAddOnOffer,
  quantity: number,
): RestringingPayLinkSummary => {
  const items = summary.order.items.filter((item) => Number(item.add_on_offer_id) !== offer.id);
  if (quantity > 0) {
    items.push({
      id: 9000 + offer.id,
      item_type: "custom",
      label: offer.name,
      item_qty: quantity,
      unit_price_cents: offer.bundle_price_cents,
      taxable_unit_cents: offer.bundle_price_cents,
      add_on_offer_id: offer.id,
    });
  }
  const subtotal = items.reduce((sum, item) => sum + Number(item.unit_price_cents || 0) * Number(item.item_qty || 1), 0);
  return {
    ...summary,
    order: { ...summary.order, items, subtotal_cents: subtotal, total_cents: subtotal - Number(summary.order.discount_amount_cents || 0) },
  };
};

const useDemoMode = () => {
  const search = typeof window === "undefined" ? "" : window.location.search;
  return isPayLinkDemoMode(search);
};

const extractPaymentMethods = (
  payload: PlayerStripePaymentMethod[] | PlayerStripePaymentMethodListResponse | null | undefined,
) => {
  if (!payload) return [] as PlayerStripePaymentMethod[];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.payment_methods)) return payload.payment_methods;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.results)) return payload.results;
  return [] as PlayerStripePaymentMethod[];
};

const formatPaymentMethodLabel = (method: PlayerStripePaymentMethod) => {
  const brand = method.card?.brand
    ? `${method.card.brand.charAt(0).toUpperCase()}${method.card.brand.slice(1)}`
    : "Card";
  const last4 = method.card?.last4 ? `•••• ${method.card.last4}` : method.id;
  const exp = method.card?.exp_month && method.card?.exp_year
    ? `Exp ${String(method.card.exp_month).padStart(2, "0")}/${String(method.card.exp_year).slice(-2)}`
    : "";
  return [brand, last4, exp].filter(Boolean).join(" · ");
};

interface PayLinkPaymentFormProps {
  checkout: RestringingPayLinkCheckout;
  summary: RestringingPayLinkSummary;
  selectedPaymentMethodId?: string | null;
  onPaid: () => void;
}

const DemoPayLinkPaymentForm = ({ summary, onPaid }: Omit<PayLinkPaymentFormProps, "checkout">) => (
  <form className="pay-link-payment" onSubmit={(event) => {
    event.preventDefault();
    onPaid();
  }}>
    <div className="pay-link-wallets">
      <button type="button" className="pay-link-wallet pay-link-wallet--apple" onClick={onPaid}>
        Apple Pay
      </button>
      <button type="button" className="pay-link-wallet pay-link-wallet--google" onClick={onPaid}>
        G Pay
      </button>
    </div>
    <div className="pay-link-or"><span>or pay by card</span></div>
    <div className="pay-link-stripe">
      <div className="pay-link-stripe-demo">
        <div>Card number</div>
        <div className="pay-link-stripe-demo__grid">
          <span>MM / YY</span>
          <span>CVC</span>
        </div>
      </div>
    </div>
    <button type="submit" className="pay-link-btn pay-link-btn--primary pay-link-btn--block">
      Pay {formatPayLinkMoney(summary.order.total_cents)}
    </button>
    <p className="pay-link-fineprint">
      Powered by Stripe. Free cancellation until your racket is dropped off.
    </p>
  </form>
);

const PayLinkPaymentForm = ({ checkout, summary, selectedPaymentMethodId, onPaid }: PayLinkPaymentFormProps) => {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const confirmElementPayment = useCallback(async () => {
    if (!stripe || !elements) {
      setMessage("Secure payment fields are still loading.");
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const submitResult = await elements.submit();
      if (submitResult.error) {
        setMessage(submitResult.error.message || "Check your payment details and try again.");
        return;
      }

      const result = await stripe.confirmPayment({
        elements,
        clientSecret: checkout.client_secret,
        confirmParams: {
          return_url: window.location.href,
        },
        redirect: "if_required",
      });

      if (result.error) {
        setMessage(result.error.message || "Payment could not be confirmed.");
        return;
      }

      onPaid();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Payment could not be confirmed.");
    } finally {
      setSubmitting(false);
    }
  }, [checkout.client_secret, elements, onPaid, stripe]);

  const confirmSavedPaymentMethod = useCallback(async () => {
    if (!stripe || !selectedPaymentMethodId) {
      setMessage("Choose a payment method and try again.");
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const result = await stripe.confirmCardPayment(checkout.client_secret, {
        payment_method: selectedPaymentMethodId,
      });

      if (result.error) {
        setMessage(result.error.message || "Payment could not be confirmed.");
        return;
      }

      onPaid();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Payment could not be confirmed.");
    } finally {
      setSubmitting(false);
    }
  }, [checkout.client_secret, onPaid, selectedPaymentMethodId, stripe]);

  const confirmPayment = useCallback(async () => {
    if (selectedPaymentMethodId) {
      await confirmSavedPaymentMethod();
      return;
    }
    await confirmElementPayment();
  }, [confirmElementPayment, confirmSavedPaymentMethod, selectedPaymentMethodId]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void confirmPayment();
  };

  return (
    <form className="pay-link-payment" onSubmit={handleSubmit}>
      <div className="pay-link-wallets">
        <ExpressCheckoutElement
          onConfirm={() => void confirmElementPayment()}
          options={{
            paymentMethods: {
              applePay: "auto",
              googlePay: "auto",
              link: "auto",
              amazonPay: "never",
            },
          }}
        />
      </div>
      <div className="pay-link-or"><span>{selectedPaymentMethodId ? "or use saved card" : "or pay by card"}</span></div>
      {selectedPaymentMethodId ? null : (
          <div className="pay-link-stripe">
            <PaymentElement
              options={{
                paymentMethodOrder: ["link", "card"],
                wallets: {
                  applePay: "never",
                  googlePay: "never",
                },
                fields: {
                  billingDetails: {
                    email: "auto",
                  },
                },
              }}
            />
          </div>
      )}
      {message ? <p className="pay-link-status pay-link-status--error" role="alert">{message}</p> : null}
      <button
        type="submit"
        className="pay-link-btn pay-link-btn--primary pay-link-btn--block"
        disabled={submitting || !stripe || !elements}
      >
        {submitting ? "Paying..." : `Pay ${formatPayLinkMoney(summary.order.total_cents)}`}
      </button>
      <p className="pay-link-fineprint">
        Powered by Stripe. Free cancellation until your racket is dropped off.
      </p>
    </form>
  );
};

interface PayLinkCheckoutPageProps {
  token?: string;
}

const PayLinkCheckoutPage = ({ token: tokenProp }: PayLinkCheckoutPageProps) => {
  const params = useParams();
  const token = tokenProp || params.token || "";
  const demoMode = useDemoMode();
  const { isAuthenticated } = useAuth();
  const { openAuth } = useAuthDrawer();
  const [authToken, setAuthToken] = useState<string | null>(() =>
    getStoredAuthToken({ preferScheme: "token" }),
  );
  const [hasDemoAccount, setHasDemoAccount] = useState(true);
  const [guest, setGuest] = useState(false);
  const [summary, setSummary] = useState<RestringingPayLinkSummary | null>(() =>
    demoMode ? demoSummary(true) : null,
  );
  const [checkout, setCheckout] = useState<RestringingPayLinkCheckout | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(!demoMode);
  const [textsOptIn, setTextsOptIn] = useState(false);
  const [textsOptInError, setTextsOptInError] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<PlayerStripePaymentMethod[]>([]);
  const [paymentMethodsLoading, setPaymentMethodsLoading] = useState(false);
  const [paymentMethodsError, setPaymentMethodsError] = useState<string | null>(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const [loading, setLoading] = useState(!demoMode);
  const [error, setError] = useState<string | null>(null);
  const [discountCode, setDiscountCode] = useState("");
  const [discountBusy, setDiscountBusy] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [addOnBusy, setAddOnBusy] = useState(false);
  const [addOnError, setAddOnError] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  // Points and credit that would pay the whole order: held here until the player
  // confirms, because applying them pays the order.
  const [walletToConfirm, setWalletToConfirm] = useState<PayLinkWalletPlan | null>(null);
  const paymentConfirmed = paid || isRestringingPayLinkPaid(summary);
  const accountLinked = summary?.account_link.status === "linked";
  const hasAuthToken = Boolean(authToken);

  const refreshAuthToken = useCallback(() => {
    const nextToken = getStoredAuthToken({ preferScheme: "token" });
    setAuthToken(nextToken);
    return nextToken;
  }, []);

  useEffect(() => {
    refreshAuthToken();
  }, [isAuthenticated, refreshAuthToken]);

  useEffect(() => {
    const syncAuthToken = () => {
      refreshAuthToken();
    };
    window.addEventListener("storage", syncAuthToken);
    window.addEventListener("focus", syncAuthToken);
    return () => {
      window.removeEventListener("storage", syncAuthToken);
      window.removeEventListener("focus", syncAuthToken);
    };
  }, [refreshAuthToken]);

  const loadSummary = useCallback(async () => {
    if (!token) {
      setError("Payment link is missing.");
      setLoading(false);
      return;
    }

    if (demoMode) {
      setSummary(demoSummary(hasDemoAccount));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      setSummary(await getRestringingPayLink(token, authToken));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment link could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [authToken, demoMode, hasDemoAccount, token]);

  const loadCheckout = useCallback(async () => {
    if (!token || demoMode || paymentConfirmed || !summary) return;
    setCheckoutLoading(true);
    try {
      setCheckout(await createRestringingPayLinkCheckout(token, authToken, {
        paymentMethodId: selectedPaymentMethodId,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Secure checkout could not be prepared.");
    } finally {
      setCheckoutLoading(false);
    }
  }, [authToken, demoMode, paymentConfirmed, selectedPaymentMethodId, summary, token]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, isAuthenticated]);

  // The API reprices the order and the pending payment; the new summary then
  // re-runs loadCheckout, so the payment form is rebuilt for the new total.
  const changeDiscount = useCallback(async (apply: boolean) => {
    if (!token || demoMode || discountBusy) return;
    setDiscountBusy(true);
    setDiscountError(null);
    try {
      setSummary(apply
        ? await applyRestringingPayLinkDiscountCode(token, discountCode, authToken)
        : await removeRestringingPayLinkDiscountCode(token, authToken));
      setDiscountCode("");
    } catch (err) {
      setDiscountError(payLinkDiscountErrorMessage(err));
    } finally {
      setDiscountBusy(false);
    }
  }, [authToken, demoMode, discountBusy, discountCode, token]);

  // Same as a discount: the API reprices the order and its pending payment, and
  // the new summary rebuilds the payment form for the new total.
  const changeAddOn = useCallback(async (offer: RestringingPayLinkAddOnOffer, quantity: number) => {
    if (!summary || addOnBusy || quantity < 0) return;
    if (demoMode) {
      setSummary(demoWithAddOn(summary, offer, quantity));
      return;
    }
    if (!token) return;
    setAddOnBusy(true);
    setAddOnError(null);
    try {
      setSummary(await setRestringingPayLinkAddOnQuantity(token, offer.id, quantity, authToken));
    } catch (err) {
      setAddOnError(payLinkAddOnErrorMessage(err));
    } finally {
      setAddOnBusy(false);
    }
  }, [addOnBusy, authToken, demoMode, summary, token]);

  // Points and credit toward the order. Like a discount, the API reprices the
  // order and its pending payment. Enough to pay it all waits for a confirm.
  const putWallet = useCallback(async (plan: Pick<PayLinkWalletPlan, "points" | "creditCents">) => {
    if (!token || demoMode) return;
    setWalletBusy(true);
    setWalletError(null);
    try {
      setSummary(await setRestringingPayLinkWallet(token, { points: plan.points, credit_cents: plan.creditCents }, authToken));
      setWalletToConfirm(null);
    } catch (err) {
      setWalletError(payLinkWalletErrorMessage(err));
    } finally {
      setWalletBusy(false);
    }
  }, [authToken, demoMode, token]);

  const changeWallet = useCallback((choice: { points: number; useCredit: boolean }) => {
    const options = summary ? payLinkWalletOptions(summary.order) : null;
    if (!options || walletBusy) return;
    const plan = planPayLinkWallet(options, choice);
    if (plan.coversAll) {
      setWalletError(null);
      setWalletToConfirm(plan);
      return;
    }
    setWalletToConfirm(null);
    if (plan.points === options.pointsOn && plan.creditCents === options.creditOn) return;
    void putWallet(plan);
  }, [putWallet, summary, walletBusy]);

  useEffect(() => {
    void loadCheckout();
  }, [loadCheckout]);

  useEffect(() => {
    if (!hasAuthToken || demoMode) {
      setPaymentMethods([]);
      setSelectedPaymentMethodId(null);
      setPaymentMethodsError(null);
      setPaymentMethodsLoading(false);
      return;
    }

    let cancelled = false;
    const run = async () => {
      setPaymentMethodsLoading(true);
      setPaymentMethodsError(null);
      try {
        if (!authToken) {
          setPaymentMethods([]);
          setSelectedPaymentMethodId(null);
          return;
        }
        const payload = await getPlayerStripePaymentMethods(authToken);
        if (cancelled) return;
        const methods = extractPaymentMethods(payload);
        setPaymentMethods(methods);
        setSelectedPaymentMethodId((current) =>
          current && methods.some((method) => method.id === current)
            ? current
            : null
        );
      } catch (err) {
        if (cancelled) return;
        setPaymentMethods([]);
        setSelectedPaymentMethodId(null);
        setPaymentMethodsError(err instanceof Error ? err.message : "Unable to load saved cards.");
      } finally {
        if (!cancelled) setPaymentMethodsLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [authToken, demoMode, hasAuthToken]);

  const stripePromise = useMemo(() => {
    if (!stripePublishableKey || !checkout?.client_secret || demoMode) return null;
    return loadStripe(
      stripePublishableKey,
      checkout.stripe_account_id ? { stripeAccount: checkout.stripe_account_id } : undefined,
    );
  }, [checkout?.client_secret, checkout?.stripe_account_id, demoMode]);

  const elementsOptions = useMemo<StripeElementsOptions | undefined>(() => {
    if (!checkout?.client_secret) return undefined;
    return {
      clientSecret: checkout.client_secret,
      appearance: {
        theme: "stripe",
        variables: {
          fontFamily: "Inter, system-ui, sans-serif",
          colorPrimary: "#7c3aed",
          borderRadius: "12px",
        },
      },
    };
  }, [checkout?.client_secret]);

  const accountVisible = summary && shouldShowAccountPrompt(summary.account_link) && !guest && !paymentConfirmed;
  const vendorTel = buildVendorTelHref(summary?.vendor.phone);
  const vendorHoursText = formatVendorHours(summary?.vendor.hours ?? null);
  const firstItem = summary?.order.items[0];
  const racketSale = isRacketSale(summary?.order.items);

  const renderSavedPaymentMethods = () => {
    if (!hasAuthToken) return null;
    return (
      <div className="pay-link-saved-methods">
        <div className="pay-link-saved-methods__header">
          <strong>Choose payment method</strong>
          {paymentMethodsLoading ? <span>Loading...</span> : null}
        </div>
        <label className="pay-link-saved-method">
          <input
            type="radio"
            name="pay-link-payment-method"
            value=""
            checked={!selectedPaymentMethodId}
            onChange={() => setSelectedPaymentMethodId(null)}
          />
          <span>Apple Pay / Google Pay / new card</span>
        </label>
        {paymentMethodsError ? (
          <p className="pay-link-status pay-link-status--error" role="alert">{paymentMethodsError}</p>
        ) : null}
        {paymentMethods.map((method) => (
          <label className="pay-link-saved-method" key={method.id}>
            <input
              type="radio"
              name="pay-link-payment-method"
              value={method.id}
              checked={selectedPaymentMethodId === method.id}
              onChange={() => setSelectedPaymentMethodId(method.id)}
            />
            <span>{formatPaymentMethodLabel(method)}</span>
          </label>
        ))}
      </div>
    );
  };

  const walletOptions = summary ? payLinkWalletOptions(summary.order) : null;
  const shownPoints = walletToConfirm ? walletToConfirm.points : Number(summary?.order.wallet_points_used || 0);
  const shownPointsCents = walletToConfirm ? walletToConfirm.pointsCents : Number(summary?.order.wallet_points_cents || 0);
  const shownCreditCents = walletToConfirm ? walletToConfirm.creditCents : Number(summary?.order.wallet_credit_cents || 0);

  const renderWallet = () => {
    if (!summary || !walletOptions || demoMode) return null;
    const wallet = summary.order.wallet;
    const canUsePoints = walletOptions.maxPoints > 0 || shownPoints > 0;
    const canUseCredit = walletOptions.availableCredit > 0;
    if (!canUsePoints && !canUseCredit) {
      // Loyalty is on but not enough points yet: say how close they are.
      return wallet?.loyalty_enabled && wallet.points > 0 ? (
        <p className="pay-link-points__hint">
          You have {wallet.points} points at {summary.vendor.name}: {wallet.points_to_next_reward} more to your next {formatPayLinkMoney(walletOptions.blockCents)} off.
        </p>
      ) : null;
    }
    const usingCredit = shownCreditCents > 0;
    const blockValue = (points: number) => (points / walletOptions.blockPoints) * walletOptions.blockCents;
    return (
      <div className="pay-link-points">
        <span className="pay-link-add-on__eyebrow">Your points & credit at {summary.vendor.name}</span>
        {canUsePoints ? (
          <div className="pay-link-points__row">
            <div>
              <strong>{shownPoints ? `Use ${shownPoints} points (-${formatPayLinkMoney(blockValue(shownPoints))})` : "Use your points"}</strong>
              <span className="pay-link-muted">
                {walletOptions.availablePoints} points to use · {walletOptions.blockPoints} = {formatPayLinkMoney(walletOptions.blockCents)} off
              </span>
            </div>
            <div className="pay-link-add-on__stepper" role="group" aria-label="Points to use">
              <button
                type="button"
                aria-label={`Use ${walletOptions.blockPoints} fewer points`}
                disabled={walletBusy || shownPoints === 0}
                onClick={() => changeWallet({ points: shownPoints - walletOptions.blockPoints, useCredit: usingCredit })}
              >
                −
              </button>
              <output aria-live="polite">{shownPoints}</output>
              <button
                type="button"
                aria-label={`Use ${walletOptions.blockPoints} more points`}
                disabled={walletBusy || shownPoints >= walletOptions.maxPoints}
                onClick={() => changeWallet({ points: shownPoints + walletOptions.blockPoints, useCredit: usingCredit })}
              >
                +
              </button>
            </div>
          </div>
        ) : null}
        {canUseCredit ? (
          <label className="pay-link-points__row pay-link-points__credit">
            <div>
              <strong>Use store credit</strong>
              <span className="pay-link-muted">{formatPayLinkMoney(walletOptions.availableCredit)} available</span>
            </div>
            <input
              type="checkbox"
              role="switch"
              checked={usingCredit}
              disabled={walletBusy}
              onChange={(event) => changeWallet({ points: shownPoints, useCredit: event.target.checked })}
            />
          </label>
        ) : null}
        {walletError ? <p className="pay-link-discount__error" role="alert">{walletError}</p> : null}
      </div>
    );
  };

  const renderOrderSummary = () => {
    if (!summary) return null;
    // Labor and string for the restrings, then the other items, above the subtotal.
    const costLines = payLinkCostLines(summary.order.items);
    // A new racket's photo, or an add-on's product photo from the shop's offer.
    const offerPhotos = new Map((summary.add_on_offers || []).map((offer) => [offer.id, offer.image_url || null]));
    const itemPhoto = (item: RestringingPayLinkItem) =>
      item.item_type === "racket" ? item.image_url || null : item.add_on_offer_id ? offerPhotos.get(item.add_on_offer_id) || null : null;

    return (
      <section className="pay-link-card pay-link-panel">
        <div className="pay-link-pills">
          <span className="pay-link-pill pay-link-pill--amber">Awaiting payment</span>
          <span className="pay-link-order-id">#{summary.order.id}</span>
        </div>
        <div className="pay-link-vendor">
          <div className="pay-link-vendor__mark">🎾</div>
          <div className="pay-link-vendor__body">
            <div className="pay-link-vendor__name">{summary.vendor.name}</div>
            {summary.vendor.address ? <div className="pay-link-muted">📍 {summary.vendor.address}</div> : null}
            {vendorHoursText ? <div className="pay-link-muted">🕘 {vendorHoursText}</div> : null}
          </div>
          {vendorTel ? (
            <a className="pay-link-btn pay-link-btn--white pay-link-btn--sm" href={vendorTel}>
              <Phone size={15} aria-hidden /> Call
            </a>
          ) : null}
        </div>
        <div className="pay-link-items">
          {summary.order.items.map((item) => (
            <div className="pay-link-item" key={item.id}>
              <div className="pay-link-item__line">
                {itemPhoto(item) ? <img className="pay-link-item__photo" src={itemPhoto(item) as string} alt="" /> : null}
                <div className="pay-link-item__text">
                  <div className="pay-link-item__name">{payLinkItemTitle(item)}</div>
                  <div className="pay-link-muted">{payLinkItemDetail(item)}</div>
                  {item.labor_waived ? (
                    <div className="pay-link-item__strings">Stringing labor: free with your new racket</div>
                  ) : null}
                  {item.service_strings?.length ? (
                    <div className="pay-link-item__strings">
                      The shop picks from: {item.service_strings.join(", ")}
                    </div>
                  ) : null}
                </div>
                <strong>{formatPayLinkMoney(Number(item.unit_price_cents || 0) * Number(item.item_qty || 1))}</strong>
              </div>
              <div className="pay-link-specs">
                {getItemSpecs(item).map((spec) => (
                  <div className={`pay-link-spec${spec.pending ? " pay-link-spec--pending" : ""}`} key={spec.label}>
                    <span>{spec.label}</span>
                    <strong>{spec.value}</strong>
                    <small>{spec.sublabel || "\u00A0"}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {!paymentConfirmed && summary.add_on_offers?.length ? (
          <div className="pay-link-add-ons">
            {summary.add_on_offers.map((offer) => {
              const quantity = addOnQuantity(summary, offer.id);
              const saving = offer.regular_price_cents - offer.bundle_price_cents;
              return (
                <div className="pay-link-add-on" key={offer.id}>
                  {offer.image_url ? <img className="pay-link-add-on__photo" src={offer.image_url} alt="" /> : null}
                  <div className="pay-link-add-on__body">
                    <span className="pay-link-add-on__eyebrow">Add to your order</span>
                    <span className="pay-link-add-on__name">{offer.name}</span>
                    {offer.description ? <span className="pay-link-muted">{offer.description}</span> : null}
                    <span className="pay-link-add-on__price">
                      <strong>{formatPayLinkMoney(offer.bundle_price_cents)}</strong>
                      {saving > 0 ? (
                        <>
                          <s>{formatPayLinkMoney(offer.regular_price_cents)}</s>
                          <span className="pay-link-add-on__save">Save {formatPayLinkMoney(saving)} with your restring</span>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <div className="pay-link-add-on__stepper" role="group" aria-label={`How many ${offer.name}`}>
                    <button
                      type="button"
                      aria-label={`Remove one ${offer.name}`}
                      disabled={addOnBusy || quantity === 0}
                      onClick={() => void changeAddOn(offer, quantity - 1)}
                    >
                      −
                    </button>
                    <output aria-live="polite">{quantity}</output>
                    <button
                      type="button"
                      aria-label={`Add one ${offer.name}`}
                      disabled={addOnBusy}
                      onClick={() => void changeAddOn(offer, quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
            {addOnError ? <p className="pay-link-discount__error" role="alert">{addOnError}</p> : null}
          </div>
        ) : null}
        {costLines.length ? (
          <div className="pay-link-lines">
            {costLines.map((line) => (
              <div className="pay-link-line" key={line.label}>
                <span>{line.label}</span>
                <span>{line.cents === 0 && line.label.startsWith("Stringing") ? "Free" : formatPayLinkMoney(line.cents)}</span>
              </div>
            ))}
          </div>
        ) : null}
        <div className="pay-link-total">
          <span>Subtotal</span>
          <strong>{formatPayLinkMoney(summary.order.subtotal_cents)}</strong>
        </div>
        {(summary.order.discount_amount_cents || 0) > 0 ? (
          <div className="pay-link-total">
            <span>
              {summary.order.discount_label || "Discount"}
              {summary.order.discount_removable && !paymentConfirmed ? (
                <button
                  type="button"
                  className="pay-link-discount__remove"
                  disabled={discountBusy}
                  onClick={() => void changeDiscount(false)}
                >
                  Remove
                </button>
              ) : null}
            </span>
            <strong>-{formatPayLinkMoney(summary.order.discount_amount_cents || 0)}</strong>
          </div>
        ) : !paymentConfirmed && !demoMode && !summary.order.is_coach_purchase ? (
          // A coach's own purchase already has the shop's coach discount, and the API refuses codes on it.
          <form
            className="pay-link-discount"
            onSubmit={(event) => {
              event.preventDefault();
              void changeDiscount(true);
            }}
          >
            <label htmlFor="pay-link-discount-code">Discount code</label>
            <div className="pay-link-discount__row">
              <input
                id="pay-link-discount-code"
                value={discountCode}
                onChange={(event) => {
                  setDiscountCode(event.target.value);
                  setDiscountError(null);
                }}
                placeholder="Enter code"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="submit"
                className="pay-link-btn pay-link-btn--white pay-link-btn--sm"
                disabled={discountBusy || !discountCode.trim()}
              >
                {discountBusy ? "Applying..." : "Apply"}
              </button>
            </div>
          </form>
        ) : null}
        {discountError ? <p className="pay-link-discount__error" role="alert">{discountError}</p> : null}
        {(summary.order.coach_discount_cents || 0) > 0 ? (
          <div className="pay-link-total">
            <span>
              {summary.order.is_coach_purchase
                ? `Coach discount${summary.order.coach_purchase_discount_pct ? ` (${summary.order.coach_purchase_discount_pct}%)` : ""}`
                : summary.order.ordered_by_coach_name
                  ? `Discount from ${summary.order.ordered_by_coach_name}`
                  : "Discount from your coach"}
            </span>
            <strong>-{formatPayLinkMoney(summary.order.coach_discount_cents || 0)}</strong>
          </div>
        ) : null}
        {summary.order.tax_cents ? (
          <div className="pay-link-total">
            <span>Sales tax</span>
            <strong>{formatPayLinkMoney(summary.order.tax_cents)}</strong>
          </div>
        ) : null}
        {!paymentConfirmed ? renderWallet() : null}
        {shownPointsCents > 0 ? (
          <div className="pay-link-total">
            <span>Points ({shownPoints})</span>
            <strong>-{formatPayLinkMoney(shownPointsCents)}</strong>
          </div>
        ) : null}
        {shownCreditCents > 0 ? (
          <div className="pay-link-total">
            <span>Store credit</span>
            <strong>-{formatPayLinkMoney(shownCreditCents)}</strong>
          </div>
        ) : null}
        <div className="pay-link-total">
          <span>Total</span>
          <strong>{formatPayLinkMoney(walletToConfirm ? 0 : summary.order.total_cents)}</strong>
        </div>
        {!paymentConfirmed && payLinkPointsToEarnLine(summary.order) ? (
          <p className="pay-link-points__earn">{payLinkPointsToEarnLine(summary.order)}</p>
        ) : null}
      </section>
    );
  };

  // Optional, unticked "Text me…" box. Saved the moment it's ticked or unticked, through its own
  // endpoint, so paying never depends on it; untouched, nothing is recorded.
  const renderTextsOptIn = () => {
    if (!summary || paymentConfirmed || !token) return null;
    const onChange = async (granted: boolean) => {
      setTextsOptIn(granted);
      setTextsOptInError(false);
      if (demoMode) return;
      try {
        await savePayLinkSmsConsent(token, granted);
      } catch {
        setTextsOptInError(true);
      }
    };
    return (
      <section className="pay-link-card pay-link-panel pay-link-texts">
        <label className="pay-link-texts__row" htmlFor="pay-link-texts">
          <input
            id="pay-link-texts"
            type="checkbox"
            checked={textsOptIn}
            onChange={(event) => void onChange(event.target.checked)}
          />
          <span>
            <span className="pay-link-texts__label">{SMS_CONSENT_LABEL}</span>
            <span className="pay-link-texts__fine">{SMS_CONSENT_FINE_PRINT}</span>
          </span>
        </label>
        {textsOptInError ? <p className="pay-link-discount__error" role="alert">That didn&apos;t save. Try again.</p> : null}
      </section>
    );
  };

  const renderPayment = () => {
    if (!summary || paymentConfirmed) return null;
    if (walletToConfirm) {
      return (
        <section className="pay-link-card pay-link-panel">
          <h2>Payment</h2>
          <p className="pay-link-muted">Your points and store credit cover this order. Nothing will be charged to a card.</p>
          <button
            type="button"
            className="pay-link-btn pay-link-btn--primary pay-link-btn--block"
            disabled={walletBusy}
            onClick={() => void putWallet(walletToConfirm)}
          >
            {walletBusy ? "Paying..." : "Pay with points & credit"}
          </button>
          <button
            type="button"
            className="pay-link-btn pay-link-btn--white pay-link-btn--sm pay-link-points__back"
            disabled={walletBusy}
            onClick={() => {
              setWalletToConfirm(null);
              setWalletError(null);
            }}
          >
            Pay by card instead
          </button>
          {walletError ? <p className="pay-link-discount__error" role="alert">{walletError}</p> : null}
        </section>
      );
    }
    if (!demoMode && !stripePublishableKey) {
      return (
        <section className="pay-link-card pay-link-panel pay-link-alert" role="alert">
          <AlertCircle size={18} aria-hidden />
          Stripe publishable key is missing.
        </section>
      );
    }
    if (!demoMode && (checkoutLoading || !checkout || !stripePromise || !elementsOptions)) {
      return (
        <section className="pay-link-card pay-link-panel pay-link-loading">
          <Loader2 className="pay-link-spin" size={18} aria-hidden />
          Preparing secure payment...
        </section>
      );
    }

    return (
      <section className="pay-link-card pay-link-panel">
        <h2>Payment</h2>
        {renderSavedPaymentMethods()}
        {demoMode ? (
          <DemoPayLinkPaymentForm
            summary={summary}
            onPaid={() => setPaid(true)}
          />
        ) : (
          <Elements stripe={stripePromise} options={elementsOptions} key={`${checkout.client_secret}:${summary.order.total_cents}`}>
            <PayLinkPaymentForm
              checkout={checkout as RestringingPayLinkCheckout}
              summary={summary}
              selectedPaymentMethodId={selectedPaymentMethodId}
              onPaid={() => setPaid(true)}
            />
          </Elements>
        )}
      </section>
    );
  };

  return (
    <div className="pay-link-page">
      {hasAuthToken ? (
        <AppNav hideMobileNewMatch />
      ) : (
        <header className="pay-link-header">
          <a className="pay-link-brand" href="/" aria-label="The Tennis Plan home">
            <div className="pay-link-brand__mark">🎾</div>
            <div className="pay-link-brand__name">The Tennis <span>Plan</span></div>
          </a>
          <span className="pay-link-pill pay-link-pill--gray"><ShieldCheck size={14} aria-hidden /> Secure checkout</span>
        </header>
      )}

      <main className="pay-link-wrap">
        {loading ? (
          <section className="pay-link-card pay-link-panel pay-link-loading">
            <Loader2 className="pay-link-spin" size={18} aria-hidden />
            Loading payment link...
          </section>
        ) : error && !summary ? (
          <section className="pay-link-card pay-link-panel pay-link-alert" role="alert">
            <AlertCircle size={18} aria-hidden />
            {error}
          </section>
        ) : summary ? (
          paymentConfirmed ? (
            <>
              <section className="pay-link-card pay-link-panel pay-link-success">
                <CheckCircle2 size={42} aria-hidden />
                {/* A code can cover the whole order: nothing was charged, so no receipt exists. */}
                <h1>{summary.order.total_cents > 0 ? "Payment confirmed" : "Order confirmed"}</h1>
                <p>
                  Order #{summary.order.id} · {summary.order.total_cents > 0
                    ? `${formatPayLinkMoney(summary.order.total_cents)} · receipt sent by email.`
                    : Number(summary.order.wallet_points_cents || 0) + Number(summary.order.wallet_credit_cents || 0) > 0
                      ? "Paid with your points and store credit."
                      : "No payment needed."}
                </p>
                {payLinkPointsToEarnLine(summary.order) ? <p>{payLinkPointsToEarnLine(summary.order)}</p> : null}
                {accountLinked ? <span className="pay-link-pill pay-link-pill--green">Saved to your profile</span> : null}
              </section>
              <section className="pay-link-card pay-link-panel">
                <h2>What happens next</h2>
                <div className="pay-link-steps">
                  {racketSale ? (
                    <>
                      <div className="pay-link-step"><span>1</span><div><strong>We get your racket ready</strong><p>{summary.order.items.some((item) => item.labor_waived) ? "Strung with the string you chose." : "Set aside for you at the shop."}</p></div></div>
                      <div className="pay-link-step"><span>2</span><div><strong>We text you when ready</strong><p>SMS to {summary.order.masked_phone || "your phone"}</p></div></div>
                      <div className="pay-link-step"><span>3</span><div><strong>Pick it up</strong><p>{[summary.vendor.address, vendorHoursText].filter(Boolean).join(" · ")}</p></div></div>
                    </>
                  ) : (
                    <>
                      <div className="pay-link-step"><span>1</span><div><strong>Drop off your racket</strong><p>{[summary.vendor.address, vendorHoursText].filter(Boolean).join(" · ")}</p></div></div>
                      <div className="pay-link-step"><span>2</span><div><strong>We string it</strong><p>{firstItem?.advice_requested ? "Gauge and tension will be agreed at drop-off." : `${firstItem?.tension_lbs_mains ?? "TBD"} lbs · gauge ${firstItem?.gauge ?? "TBD"}`}</p></div></div>
                      <div className="pay-link-step"><span>3</span><div><strong>We text you when ready</strong><p>SMS to {summary.order.masked_phone || "your phone"}</p></div></div>
                    </>
                  )}
                </div>
                {vendorTel ? <a className="pay-link-btn pay-link-btn--white pay-link-btn--sm" href={vendorTel}><Phone size={15} aria-hidden /> Call {summary.vendor.name}</a> : null}
              </section>
            </>
          ) : (
            <>
              <div className="pay-link-greeting">
                <h1>Hi {summary.order.customer_first_name} 👋</h1>
                <p>
                  {racketSale
                    ? `Review your new racket from ${summary.vendor.name} and pay below.`
                    : `Review your racket service from ${summary.vendor.name} and pay below.`}
                </p>
              </div>
              {renderOrderSummary()}
              {accountVisible ? (
                <section className="pay-link-card pay-link-panel pay-link-account">
                  <div className="pay-link-account__icon">💜</div>
                  <div>
                    <h2>Log in & save to your profile</h2>
                    <p>Track status and keep this string setup in your history.</p>
                    <div className="pay-link-actions">
                      <button
                        type="button"
                        className="pay-link-btn pay-link-btn--primary pay-link-btn--sm"
                        onClick={() => openAuth({
                          mode: "signin",
                          reason: "Log in to save this order to your Tennis Plan profile.",
                          onSuccess: () => {
                            refreshAuthToken();
                            setGuest(false);
                          },
                        })}
                      >
                        Log in & save
                      </button>
                      <button type="button" className="pay-link-btn pay-link-btn--white pay-link-btn--sm" onClick={() => setGuest(true)}>
                        Continue as guest
                      </button>
                    </div>
                  </div>
                </section>
              ) : null}
              {accountLinked ? (
                <section className="pay-link-card pay-link-panel pay-link-linked">
                  <span className="pay-link-pill pay-link-pill--green">Saved to your profile</span>
                  <span>Live status will appear in your account.</span>
                </section>
              ) : null}
              {error ? (
                <section className="pay-link-card pay-link-panel pay-link-alert" role="alert">
                  <AlertCircle size={18} aria-hidden />
                  {error}
                </section>
              ) : null}
              {renderTextsOptIn()}
              {renderPayment()}
              {demoMode ? (
                <div className="pay-link-demo">
                  <span>Prototype:</span>
                  <button type="button" className={hasDemoAccount ? "is-on" : ""} onClick={() => setHasDemoAccount(true)}>Has TP account</button>
                  <button type="button" className={!hasDemoAccount ? "is-on" : ""} onClick={() => setHasDemoAccount(false)}>No account</button>
                </div>
              ) : null}
            </>
          )
        ) : null}
      </main>
    </div>
  );
};

export default PayLinkCheckoutPage;
