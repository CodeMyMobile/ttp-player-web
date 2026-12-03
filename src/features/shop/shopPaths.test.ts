import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchRoutes } from "react-router-dom";
import { SHOP_ROUTES, shopOrderPath, shopProductPath } from "./shopPaths";

test("paths into the shop", () => {
  assert.equal(shopProductPath("solinco-blackout-v2"), "/shop/p/solinco-blackout-v2");
  assert.equal(shopProductPath("a b/c"), "/shop/p/a%20b%2Fc");
  assert.equal(shopOrderPath(123), "/shop/orders/123");
});

// The shop's own routes against the shop-page catch-alls that sit beside them in App.jsx,
// with the catch-alls listed first: ranking, not order, has to decide.
const catchAlls = [{ path: "/:vendorSlug" }, { path: "/:vendorSlug/rackets/:modelKey" }, { path: "/:vendorSlug/restring" }];
const winner = (routes: { path: string }[], pathname: string) => {
  const matches = matchRoutes(routes, pathname);
  return matches ? matches[matches.length - 1].route.path : null;
};

test("with the flag on, every shop path is the shop's, never a stringer called \"shop\"", () => {
  const routes = [...catchAlls, ...SHOP_ROUTES.map(({ path }) => ({ path }))];
  assert.equal(winner(routes, "/shop"), "/shop");
  assert.equal(winner(routes, "/shop/p/solinco-blackout-v2"), "/shop/p/:slug");
  assert.equal(winner(routes, "/shop/orders"), "/shop/orders");
  assert.equal(winner(routes, "/shop/orders/42"), "/shop/orders/:id");
  // Shop pages for real shops are untouched.
  assert.equal(winner(routes, "/thetennisgarage"), "/:vendorSlug");
  assert.equal(winner(routes, "/thetennisgarage/rackets/blackout"), "/:vendorSlug/rackets/:modelKey");
});

test("App.jsx registers exactly these routes, only behind the flag, sign-in only on orders", () => {
  const app = readFileSync(new URL("../../App.jsx", import.meta.url), "utf8");
  const start = app.indexOf("{isShopV1Enabled() ? (");
  assert.ok(start > 0, "the shop routes sit inside an isShopV1Enabled() block");
  const block = app.slice(start, app.indexOf(") : null}", start));
  const declared = [...block.matchAll(/path="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(declared, SHOP_ROUTES.map(({ path }) => path));
  SHOP_ROUTES.forEach(({ path, signIn }) => {
    const at = block.indexOf(`path="${path}"`);
    const next = block.indexOf("<Route", at);
    const element = block.slice(at, next === -1 ? block.length : next);
    assert.equal(element.includes("<ProtectedRoute>"), signIn, path);
  });
  // Nowhere else in App.jsx: with the flag off, these aren't routes.
  const outside = app.slice(0, start) + app.slice(start + block.length);
  assert.equal(/path="\/shop/.test(outside), false);
});
