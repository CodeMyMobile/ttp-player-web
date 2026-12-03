import test from "node:test";
import assert from "node:assert/strict";

import {
  applyFlagOverridesFromUrl,
  isHomePointsEnabled,
  isHomeV2Enabled,
  isMyWeekEnabled,
  isRestringV2Enabled,
  isShopBookingV2Enabled,
  isShopV1Enabled,
} from "./featureFlags";

const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => (items.has(key) ? (items.get(key) as string) : null),
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
};

const withWindow = (storage: ReturnType<typeof memoryStorage>, run: () => void) => {
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  try {
    run();
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
};

test("My Week and Home v2 are off with no build setting and no override", () => {
  withWindow(memoryStorage(), () => {
    assert.equal(isMyWeekEnabled(), false);
    assert.equal(isHomeV2Enabled(), false);
  });
});

test("?myweek=1 turns My Week on for this browser, before the # or inside the hash route", () => {
  const before = memoryStorage();
  applyFlagOverridesFromUrl({ search: "?myweek=1", hash: "#/" }, before);
  assert.equal(before.items.get("ttp_flag_my_week"), "1");

  const inside = memoryStorage();
  applyFlagOverridesFromUrl({ search: "", hash: "#/play?myweek=1&homev2=1" }, inside);
  withWindow(inside, () => {
    assert.equal(isMyWeekEnabled(), true);
    assert.equal(isHomeV2Enabled(), true);
  });
});

test("?myweek=0 turns it back off; other values leave it alone", () => {
  const storage = memoryStorage();
  storage.setItem("ttp_flag_my_week", "1");
  applyFlagOverridesFromUrl({ search: "?myweek=yes", hash: "" }, storage);
  assert.equal(storage.items.get("ttp_flag_my_week"), "1");
  applyFlagOverridesFromUrl({ search: "?myweek=0", hash: "" }, storage);
  assert.equal(storage.items.has("ttp_flag_my_week"), false);
});

test("a browser that refuses storage falls back to the build setting", () => {
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {},
  };
  assert.doesNotThrow(() => applyFlagOverridesFromUrl({ search: "?myweek=1", hash: "" }, broken));
  (globalThis as { window?: unknown }).window = { localStorage: broken };
  try {
    assert.equal(isMyWeekEnabled(), false);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});

test("?restringv2=1 turns the restring redesign on for this browser; it's off by default", () => {
  const storage = memoryStorage();
  withWindow(storage, () => {
    assert.equal(isRestringV2Enabled(), false);
    applyFlagOverridesFromUrl({ search: "", hash: "#/restring?restringv2=1" }, storage);
    assert.equal(isRestringV2Enabled(), true);
    applyFlagOverridesFromUrl({ search: "?restringv2=0", hash: "" }, storage);
    assert.equal(isRestringV2Enabled(), false);
  });
});

test("points on home: off by default, on for one browser with ?homepoints=1", () => {
  const storage = memoryStorage();
  withWindow(storage, () => {
    assert.equal(isHomePointsEnabled(), false);
    applyFlagOverridesFromUrl({ search: "?homepoints=1", hash: "" }, storage);
    assert.equal(isHomePointsEnabled(), true);
    applyFlagOverridesFromUrl({ search: "", hash: "#/?homepoints=0" }, storage);
    assert.equal(isHomePointsEnabled(), false);
  });
});

test("shop booking v2: off by default, on for one browser with ?shopbooking=1", () => {
  const storage = memoryStorage();
  withWindow(storage, () => {
    assert.equal(isShopBookingV2Enabled(), false);
    applyFlagOverridesFromUrl({ search: "?shopbooking=1", hash: "" }, storage);
    assert.equal(isShopBookingV2Enabled(), true);
    applyFlagOverridesFromUrl({ search: "", hash: "#/?shopbooking=0" }, storage);
    assert.equal(isShopBookingV2Enabled(), false);
  });
});

test("the Tennis Plan shop: off by default, on for one browser with ?shop=1, off again with ?shop=0", () => {
  const storage = memoryStorage();
  withWindow(storage, () => {
    assert.equal(isShopV1Enabled(), false);
    applyFlagOverridesFromUrl({ search: "", hash: "#/?shop=1" }, storage);
    assert.equal(storage.items.get("ttp_flag_shop_v1"), "1");
    assert.equal(isShopV1Enabled(), true);
    // Not mistaken for ?shopbooking= or ?shoprackets=.
    applyFlagOverridesFromUrl({ search: "?shoprackets=0&shopbooking=0", hash: "" }, storage);
    assert.equal(isShopV1Enabled(), true);
    applyFlagOverridesFromUrl({ search: "?shop=0", hash: "" }, storage);
    assert.equal(isShopV1Enabled(), false);
  });
});
