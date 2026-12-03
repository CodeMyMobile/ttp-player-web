// Stripe for the player's checkouts, from VITE_STRIPE_PUBLISHABLE_KEY (null when it isn't set).
// Moved unchanged from RestringingPlayerFlow.jsx so the shop's checkout drawer uses the same one.
import { loadStripe } from "@stripe/stripe-js";

const stripePublishableKey =
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_STRIPE_PUBLISHABLEKEY ??
  "";
export const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;
