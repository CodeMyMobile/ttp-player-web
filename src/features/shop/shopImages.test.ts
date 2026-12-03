import test from "node:test";
import assert from "node:assert/strict";
import { CARD_SIZES, PAGE_SIZES, hasImageUrl, shopImageView } from "./shopImages";

const all = { url_400: "a-400.webp", url_800: "a-800.webp", url_1600: "a-1600.webp", original_url: null, alt: "Racket, side on", width: 2000, height: 2500 };

test("all versions: cards get 400/800, the product page 800/1600", () => {
  assert.deepEqual(shopImageView(all, "card", "Solinco Blackout V2"), {
    src: "a-800.webp",
    srcSet: "a-400.webp 400w, a-800.webp 800w",
    sizes: CARD_SIZES,
    width: 2000,
    height: 2500,
    alt: "Racket, side on",
  });
  assert.deepEqual(shopImageView(all, "page", "Solinco Blackout V2"), {
    src: "a-800.webp",
    srcSet: "a-800.webp 800w, a-1600.webp 1600w",
    sizes: PAGE_SIZES,
    width: 2000,
    height: 2500,
    alt: "Racket, side on",
  });
});

test("only the original (the API's fallback entry): src, no srcset or sizes", () => {
  const fallback = { url_400: null, url_800: null, url_1600: null, original_url: "old.jpg", alt: null, width: null, height: null };
  assert.deepEqual(shopImageView(fallback, "card", "Solinco Blackout V2"), {
    src: "old.jpg",
    srcSet: undefined,
    sizes: undefined,
    width: undefined,
    height: undefined,
    alt: "Solinco Blackout V2",
  });
  // An older API: no image at all, only image_url.
  assert.equal(shopImageView(null, "card", "x", "legacy.jpg")?.src, "legacy.jpg");
  assert.equal(shopImageView(undefined, "page", "x", null), null);
  assert.equal(shopImageView({ ...fallback, original_url: "  " }, "page", "x"), null);
});

test("missing middle sizes: only the versions that exist", () => {
  const noMiddle = { ...all, url_800: null };
  assert.equal(shopImageView(noMiddle, "card", "x")?.src, "a-400.webp");
  assert.equal(shopImageView(noMiddle, "card", "x")?.srcSet, "a-400.webp 400w");
  assert.equal(shopImageView(noMiddle, "page", "x")?.srcSet, "a-1600.webp 1600w");
  assert.equal(shopImageView({ ...noMiddle, url_400: null }, "page", "x")?.src, "a-1600.webp");
  assert.equal(shopImageView({ url_400: null, url_800: null, url_1600: "big.webp", original_url: null }, "card", "x")?.srcSet, undefined);
});

test("duplicate URLs, and versions no wider than the original, are listed once", () => {
  const same = { ...all, url_800: "same.webp", url_1600: "same.webp" };
  assert.equal(shopImageView(same, "page", "x")?.srcSet, "same.webp 800w");
  assert.equal(shopImageView({ ...all, url_400: "same.webp", url_800: "same.webp" }, "card", "x")?.srcSet, "same.webp 400w");
  // The live 800×800 photo: its "1600" version is 800px wide, so it adds nothing.
  const small = { ...all, width: 800, height: 800 };
  assert.equal(shopImageView(small, "page", "x")?.srcSet, "a-800.webp 800w");
  assert.equal(shopImageView(small, "card", "x")?.srcSet, "a-400.webp 400w, a-800.webp 800w");
  // A 600px original: 400 and 600.
  assert.equal(shopImageView({ ...all, width: 600, height: 750 }, "card", "x")?.srcSet, "a-400.webp 400w, a-800.webp 600w");
});

test("alt falls back to brand and name; width and height only as a pair", () => {
  assert.equal(shopImageView({ ...all, alt: null }, "card", "Solinco Blackout V2")?.alt, "Solinco Blackout V2");
  assert.equal(shopImageView({ ...all, alt: "   " }, "card", " Solinco Blackout V2 ")?.alt, "Solinco Blackout V2");
  const half = shopImageView({ ...all, height: null }, "page", "x");
  assert.deepEqual([half?.width, half?.height], [undefined, undefined]);
});

test("hasImageUrl: any version or the original", () => {
  assert.equal(hasImageUrl(all), true);
  assert.equal(hasImageUrl({ url_400: null, url_800: null, original_url: "a.jpg" }), true);
  assert.equal(hasImageUrl({ url_400: null, url_800: null, original_url: null }), false);
  assert.equal(hasImageUrl(null), false);
});
