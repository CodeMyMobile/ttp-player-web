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

test("with the Tennis Plan shop on, Shop goes to /shop, even before the points data loads", () => {
  assert.deepEqual(homeShortcuts("/thetennisgarage", { shopV1: true }).map((item) => [item.label, item.to]), [
    ["Restring", "/restring"],
    ["Shop", "/shop"],
    ["Lessons", "/group-lessons"],
    ["Coaches", "/find-coaches"],
    ["Leagues", "/leagues"],
  ]);
  assert.equal(homeShortcuts(null, { shopV1: true }).find((item) => item.key === "shop")?.to, "/shop");
});
