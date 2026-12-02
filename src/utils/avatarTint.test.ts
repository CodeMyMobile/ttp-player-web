import assert from "node:assert/strict";
import test from "node:test";

import { AVATAR_TINTS, avatarInitials, avatarTint } from "./avatarTint";

test("initials: first and last word, one word gives two letters, nothing gives a dot (never a question mark)", () => {
  assert.equal(avatarInitials("Samuel Fox"), "SF");
  assert.equal(avatarInitials("  maría  de la cruz "), "MC");
  assert.equal(avatarInitials("Ana"), "AN");
  assert.equal(avatarInitials(""), "·");
  assert.equal(avatarInitials(null), "·");
  assert.equal(avatarInitials("- !"), "·");
});

test("the tint is stable for a person and comes from the palette", () => {
  assert.deepEqual(avatarTint(42, "Sam"), avatarTint(42, "Someone Else"));
  assert.deepEqual(avatarTint(null, "Sam Rivera"), avatarTint(undefined, " sam rivera "));
  assert.ok(AVATAR_TINTS.includes(avatarTint("abc")));
  const spread = new Set(Array.from({ length: 40 }, (_, id) => avatarTint(id).background));
  assert.ok(spread.size >= 6, "ids spread over the palette");
});
