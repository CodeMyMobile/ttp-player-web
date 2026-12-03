// The card step shared by the restring checkout (RestringingPlayerFlow) and the shop's checkout
// drawer (src/features/shop): confirms an order's payment intent with Stripe's Payment Element
// (card, Apple Pay, Google Pay, Link). Moved here unchanged from RestringingPlayerFlow.jsx;
// returnHash is where a bank redirect comes back to (the restring flow's "#/restring" by default).
import { useCallback, useState } from "react";
import { ExpressCheckoutElement, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

export function StripePaymentForm({ clientSecret, totalLabel, onPaid, disabled, returnHash = "#/restring" }) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [paymentElementReady, setPaymentElementReady] = useState(false);

  const confirm = useCallback(async () => {
    if (!stripe || !elements || submitting || disabled) return;
    if (!paymentElementReady) {
      setError("Secure payment fields are still loading.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const submitResult = await elements.submit();
      if (submitResult.error) {
        setError(submitResult.error.message || "Check your payment details and try again.");
        return;
      }

      const result = await stripe.confirmPayment({
        elements,
        clientSecret,
        redirect: "if_required",
        confirmParams: {
          return_url: `${window.location.origin}${window.location.pathname}${window.location.search}${returnHash}`,
        },
      });
      if (result.error) {
        setError(result.error.message || "Payment could not be completed.");
        return;
      }
      onPaid();
    } catch (err) {
      setError(err?.message || "Payment could not be completed.");
    } finally {
      setSubmitting(false);
    }
  }, [clientSecret, disabled, elements, onPaid, paymentElementReady, returnHash, stripe, submitting]);

  return (
    <div className="rsg-payment">
      <ExpressCheckoutElement onConfirm={() => void confirm()} />
      <PaymentElement options={{ layout: "tabs" }} onReady={() => setPaymentElementReady(true)} />
      {error ? <p className="rsg-error">{error}</p> : null}
      <button type="button" className="rsg-primary" disabled={!stripe || !paymentElementReady || submitting || disabled} onClick={confirm}>
        {submitting ? "Processing..." : `Pay ${totalLabel}`}
      </button>
    </div>
  );
}
