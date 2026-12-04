import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The match screen asks every "are you sure?" in its own sheet (askConfirm + ConfirmSheet). The
// browser's window.confirm is silently blocked in some in-app browsers and after "block this
// site's pop-ups": it returns false and the button does nothing (match 525: a player couldn't leave).
test("the match screen never uses the browser's confirm pop-up", () => {
  const source = readFileSync(new URL("./MatchDetailsModal.jsx", import.meta.url), "utf8");
  const code = source.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  assert.equal(/window\.confirm\s*\(/.test(code), false);
  assert.ok((code.match(/await askConfirm\(/g) || []).length >= 9);
});
