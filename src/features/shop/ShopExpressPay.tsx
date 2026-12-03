import { useEffect, useRef, useState } from "react";
import { Elements, ExpressCheckoutElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type {
  Stripe,
  StripeElements,
  StripeElementsOptions,
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementOptions,
} from "@stripe/stripe-js";

import { stripePromise } from "../../restringing/stripeClient.js";
import type { ExpressElementsOptions } from "./shopCheckoutModel";

export type ExpressConfirm = (
  stripe: Stripe,
  elements: StripeElements,
  event: StripeExpressCheckoutElementConfirmEvent,
) => Promise<void>;

interface Props {
  /** From expressElementsOptions(quote): the amount due, the method types and the shop's account. */
  options: ExpressElementsOptions;
  /** Re-quoting or a payment under way: the button stays where it is but can't be tapped. */
  waiting: boolean;
  /** Places the order and confirms the payment; the drawer owns that, next to card Pay. */
  onConfirm: ExpressConfirm;
}

// Wallets only: Link already shows in the card step, and the rest aren't on the payment intent.
const ELEMENT_OPTIONS: StripeExpressCheckoutElementOptions = {
  paymentMethods: { applePay: "auto", googlePay: "auto", link: "never", paypal: "never", amazonPay: "never", klarna: "never" },
  buttonType: { applePay: "buy", googlePay: "buy" },
  // The drawer's Pay button is 48px high and a pill.
  buttonHeight: 48,
  layout: { maxColumns: 1, overflow: "never" },
};

const APPEARANCE: StripeElementsOptions["appearance"] = { theme: "stripe", variables: { borderRadius: "24px" } };

/**
 * Apple Pay / Google Pay on top of the shop's checkout drawer (Stripe's Express Checkout Element
 * with a deferred intent): the button shows the quote's amount due before any order exists, and
 * the order is placed only when the player confirms in the wallet sheet. Shows nothing when the
 * device has no wallet (or Stripe isn't set up), so the saved cards and Pay stand alone as before.
 */
export default function ShopExpressPay({ options, waiting, onConfirm }: Props) {
  const [available, setAvailable] = useState<boolean | null>(null);
  if (!stripePromise) return null;
  // The amount follows the quote in place (react-stripe-js calls elements.update); the shop's
  // account and the method types can't be updated, so a change there starts a new Elements.
  const key = `${options.onBehalfOf || ""}|${options.paymentMethodTypes.join(",")}`;
  return (
    <div className={`scd-express${waiting ? " is-waiting" : ""}`} hidden={available === false} aria-busy={waiting || undefined}>
      <Elements key={key} stripe={stripePromise} options={{ ...options, appearance: APPEARANCE }}>
        <ExpressButton waiting={waiting} onConfirm={onConfirm} onAvailable={setAvailable} />
      </Elements>
      {available ? <p className="scd-or"><span>or pay with card</span></p> : null}
    </div>
  );
}

function ExpressButton({ waiting, onConfirm, onAvailable }: {
  waiting: boolean;
  onConfirm: ExpressConfirm;
  onAvailable: (available: boolean) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const waitingRef = useRef(waiting);
  useEffect(() => { waitingRef.current = waiting; }, [waiting]);

  return (
    <ExpressCheckoutElement
      options={ELEMENT_OPTIONS}
      onReady={(event) => {
        const methods = event.availablePaymentMethods;
        onAvailable(Boolean(methods && (methods.applePay || methods.googlePay)));
      }}
      onLoadError={() => onAvailable(false)}
      // Not while the total is being worked out or another payment is running: the sheet
      // doesn't open (the CSS also takes taps away while waiting).
      onClick={(event) => { if (!waitingRef.current) event.resolve(); }}
      onConfirm={(event) => {
        if (!stripe || !elements) {
          event.paymentFailed({ reason: "fail" });
          return;
        }
        void onConfirm(stripe, elements, event);
      }}
    />
  );
}
