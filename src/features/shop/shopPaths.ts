// Where the Tennis Plan shop lives (VITE_SHOP_V1). Every link into the shop builds its path
// here, so the routes in App.jsx and the links can't drift apart.

export const SHOP_HOME_PATH = "/shop";
export const SHOP_ORDERS_PATH = "/shop/orders";

// The routes App.jsx registers when the flag is on. Home and product pages are public (the
// shop's API is, and a racket link should open for anyone it's sent to); orders need sign-in.
export const SHOP_ROUTES = [
  { path: SHOP_HOME_PATH, signIn: false },
  { path: "/shop/p/:slug", signIn: false },
  { path: SHOP_ORDERS_PATH, signIn: true },
  { path: "/shop/orders/:id", signIn: true },
] as const;

/** /shop/p/solinco-blackout-v2 — the catalogue slug from the shop API. */
export const shopProductPath = (slug: string) => `/shop/p/${encodeURIComponent(String(slug))}`;

/** /shop/orders/123 — one paid racket order (its confirmation). */
export const shopOrderPath = (id: string | number) => `${SHOP_ORDERS_PATH}/${encodeURIComponent(String(id))}`;
