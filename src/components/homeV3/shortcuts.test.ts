import test from "node:test";
import assert from "node:assert/strict";
import { homeShortcuts } from "./shortcuts";

test("the shortcut row: Restring, Shop (the Garage's page), Lessons, Coaches, Leagues", () => {
  assert.deepEqual(homeShortcuts("/thetennisgarage").map((item) => [item.label, item.to]), [
    ["Restring", "/restring"],
    ["Shop", "/thetennisgarage"],
    ["Lessons", "/group-lessons"],
    ["Coaches", "/find-coaches"],
    ["Leagues", "/leagues"],
  ]);
});

test("without the Garage's page, Shop is left out rather than guessed", () => {
  assert.deepEqual(homeShortcuts(null).map((item) => item.key), ["restring", "lessons", "coaches", "leagues"]);
  assert.deepEqual(homeShortcuts("thetennisgarage").map((item) => item.key), ["restring", "lessons", "coaches", "leagues"]);
});
