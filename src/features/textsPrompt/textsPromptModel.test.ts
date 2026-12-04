import assert from "node:assert/strict";
import test from "node:test";

import { shouldShowTextsPrompt } from "./textsPromptModel";

const needs = { has_phone: true, decision: null, needs_prompt: true, texts_enabled: true } as const;

test("shows on Home for a signed-in player who never answered", () => {
  assert.equal(shouldShowTextsPrompt({ pathname: "/", signedIn: true, status: needs, answeredThisSession: false }), true);
});

test("never when signed out, answered, off Home, or not needed", () => {
  assert.equal(shouldShowTextsPrompt({ pathname: "/", signedIn: false, status: needs, answeredThisSession: false }), false);
  assert.equal(shouldShowTextsPrompt({ pathname: "/", signedIn: true, status: needs, answeredThisSession: true }), false);
  assert.equal(shouldShowTextsPrompt({ pathname: "/shop", signedIn: true, status: needs, answeredThisSession: false }), false);
  assert.equal(
    shouldShowTextsPrompt({ pathname: "/", signedIn: true, status: { ...needs, needs_prompt: false, decision: "declined" }, answeredThisSession: false }),
    false,
  );
  assert.equal(shouldShowTextsPrompt({ pathname: "/", signedIn: true, status: null, answeredThisSession: false }), false);
});
