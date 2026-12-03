import { useEffect, useRef } from "react";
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
  /** Stripe's answer: whether this device has Apple Pay / Google Pay (false when Stripe isn't set up). */
  onAvailability: (available: boolean) => void;
  /**
   * Shown: the drawer has settled on the wallet. Until then the button is mounted out of sight
   * (over the skeleton) so Stripe can say whether there's a wallet at all.
   */
  visible: boolean;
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
 * Apple Pay / Google Pay, the main button of the shop's checkout drawer when the device has a
 * wallet (Stripe's Express Checkout Element with a deferred intent): the button shows the quote's
 * amount due before any order exists, and the order is placed only when the player confirms in the
 * wallet sheet. The drawer decides what to show (shopCheckoutModel footerState) from onAvailability.
 */
export default function ShopExpressPay({ options, waiting, onConfirm, onAvailability, visible }: Props) {
  // No Stripe here: no wallet, straight away (the drawer doesn't wait for an answer that won't come).
  useEffect(() => {
    if (!stripePromise) onAvailability(false);
  }, [onAvailability]);
  if (!stripePromise) return null;
  // The amount follows the quote in place (react-stripe-js calls elements.update); the shop's
  // account and the method types can't be updated, so a change there starts a new Elements.
  const key = `${options.onBehalfOf || ""}|${options.paymentMethodTypes.join(",")}`;
  return (
    <div
      className={`scd-express${waiting ? " is-waiting" : ""}${visible ? "" : " is-measuring"}`}
      aria-hidden={visible ? undefined : true}
      aria-busy={waiting || undefined}
    >
      <Elements key={key} stripe={stripePromise} options={{ ...options, appearance: APPEARANCE }}>
        <ExpressButton waiting={waiting || !visible} onConfirm={onConfirm} onAvailable={onAvailability} />
      </Elements>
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
