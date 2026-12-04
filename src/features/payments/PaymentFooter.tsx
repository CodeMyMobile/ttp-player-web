// The payment footer, once there's a price to pay: Apple Pay / Google Pay when the device has
// it, a saved card ("Pay with Visa •••• 4242 · Change"), or a new card, and the "Pay with" sheet
// for choosing a saved card. Lifted out of the shop's checkout drawer unchanged (same markup,
// same classes, styled by ShopCheckoutDrawer.css) so the lessons booking sheet can use it too.
//
// Payment code: it only shows buttons and calls back. Placing the order and confirming the
// payment stay with the caller (onPay, onWalletConfirm), which knows what's being bought.
import { Check, ChevronRight, CreditCard, Loader2, Plus, X } from "lucide-react";

import ShopExpressPay, { type ExpressConfirm } from "../shop/ShopExpressPay";
import type { ExpressElementsOptions } from "../shop/shopCheckoutModel";
import { cardLabel, type FooterState } from "./paymentFooterModel";
import "../shop/ShopCheckoutDrawer.css";

export interface PaymentFooterCard {
  id: string;
  brand?: string | null;
  last4?: string | null;
  isDefault?: boolean;
}

interface Props {
  /** footerState(): which buttons to show. */
  state: FooterState;
  /** expressElementsOptions(): the wallet's amount, method types and account; null for no wallet. */
  expressOptions: ExpressElementsOptions | null;
  /** Re-pricing or paying: the wallet button stays but can't be tapped. */
  expressWaiting: boolean;
  onWalletConfirm: ExpressConfirm;
  onWalletAvailability: (available: boolean) => void;
  /** The main button's words when it isn't paying ("Pay $45.00", "Add card and pay $45.00"). */
  primaryLabel: string;
  canPay: boolean;
  busy: boolean;
  /** A card payment is under way: "Paying…" with a spinner. */
  cardSpinner: boolean;
  /** The card that pays (the chosen one, else the default), and all saved cards. */
  card: PaymentFooterCard | null;
  cards: PaymentFooterCard[];
  /** true: pay with the saved card; false: go to the new-card step. */
  onPay: (withSavedCard: boolean) => void;
  /** The "Pay with" sheet is open; the caller owns it (Escape closes it there). */
  changeOpen: boolean;
  onChangeOpen: (open: boolean) => void;
  onPickCard: (id: string) => void;
  onPayNewCard: () => void;
}

export function PaymentFooterButtons({
  state,
  expressOptions,
  expressWaiting,
  onWalletConfirm,
  onWalletAvailability,
  primaryLabel,
  canPay,
  busy,
  cardSpinner,
  card,
  onPay,
  onChangeOpen,
}: Omit<Props, "cards" | "changeOpen" | "onPickCard" | "onPayNewCard">) {
  return (
    <>
      <div className="scd-main">
        {state === "skeleton" ? <div className="scd-skel-btn" aria-busy="true" aria-label="Loading ways to pay" /> : null}
        {expressOptions && state !== "saved" && state !== "new" && state !== "points" ? (
          <ShopExpressPay
            options={expressOptions}
            waiting={expressWaiting}
            onConfirm={onWalletConfirm}
            onAvailability={onWalletAvailability}
            visible={state === "wallet-saved" || state === "wallet-new"}
          />
        ) : null}
        {state === "saved" || state === "new" || state === "points" ? (
          <button
            type="button"
            className="sh-btn sh-btn--primary scd-pay"
            disabled={!canPay}
            onClick={() => onPay(state === "saved")}
          >
            {cardSpinner ? <><Loader2 size={18} aria-hidden="true" className="scd-spin" /> Paying…</> : primaryLabel}
          </button>
        ) : null}
      </div>
      {state === "wallet-saved" && card ? (
        <div className="scd-alt">
          <button type="button" className="scd-alt__pay" onClick={() => onPay(true)} disabled={!canPay}>
            {cardSpinner ? <><Loader2 size={14} aria-hidden="true" className="scd-spin" /> Paying…</> : <><CreditCard size={14} aria-hidden="true" /> Pay with {cardLabel(card)}</>}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" className="scd-alt__change" onClick={() => onChangeOpen(true)} disabled={busy}>Change</button>
        </div>
      ) : null}
      {state === "saved" && card ? (
        <div className="scd-alt">
          <span className="scd-alt__card"><CreditCard size={14} aria-hidden="true" /> {cardLabel(card)}</span>
          <span aria-hidden="true">·</span>
          <button type="button" className="scd-alt__change" onClick={() => onChangeOpen(true)} disabled={busy}>Change</button>
        </div>
      ) : null}
      {state === "wallet-new" ? (
        <div className="scd-alt">
          <button type="button" className="scd-alt__pay" onClick={() => onPay(false)} disabled={!canPay}>
            {cardSpinner ? <><Loader2 size={14} aria-hidden="true" className="scd-spin" /> Paying…</> : <>Pay with a card <ChevronRight size={14} aria-hidden="true" /></>}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The "Pay with" sheet: pick a saved card, or pay with a new one. */
export function PaymentCardSheet({
  card,
  cards,
  canPay,
  onChangeOpen,
  onPickCard,
  onPayNewCard,
}: Pick<Props, "card" | "cards" | "canPay" | "onChangeOpen" | "onPickCard" | "onPayNewCard">) {
  return (
    <div className="scd-subsheet" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onChangeOpen(false); }}>
      <div className="scd-subsheet__panel" role="dialog" aria-modal="true" aria-labelledby="scd-change-title">
        <div className="scd-subsheet__head">
          <h3 id="scd-change-title">Pay with</h3>
          <button type="button" className="scd-close" aria-label="Close" onClick={() => onChangeOpen(false)}><X size={18} /></button>
        </div>
        <ul className="scd-subsheet__list" role="radiogroup" aria-label="Saved cards">
          {cards.map((row) => {
            const selected = card?.id === row.id;
            return (
              <li key={row.id}>
                <button type="button" role="radio" aria-checked={selected} className={`scd-subsheet__row${selected ? " is-selected" : ""}`} onClick={() => onPickCard(row.id)}>
                  <CreditCard size={18} aria-hidden="true" />
                  <span>{cardLabel(row)}{row.isDefault ? <small>Default</small> : null}</span>
                  {selected ? <Check size={16} aria-hidden="true" className="scd-subsheet__check" /> : null}
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" className="scd-subsheet__row" onClick={onPayNewCard} disabled={!canPay}>
              <Plus size={18} aria-hidden="true" />
              <span>New card</span>
              <ChevronRight size={16} aria-hidden="true" className="scd-subsheet__check" />
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
