import assert from "node:assert/strict";
import test from "node:test";

import { playedOpponentIdsOf } from "./playedOpponents";

const isViewer = (id: unknown) => String(id) === "10";

test("only results and completed fixtures count as played, never scheduled ones", () => {
  const played = playedOpponentIdsOf({
    results: [{ winnerId: "10", loserId: "21" }, { winnerId: "22", loserId: "10" }, { winnerId: "30", loserId: "31" }],
    completed: [{ player1_id: 23, player2_id: 10 }],
    isViewer,
  });
  assert.deepEqual([...played].sort(), ["21", "22", "23"]);
});

test("a new season with every pairing scheduled: nobody played yet", () => {
  // The scheduled fixtures aren't passed in at all: they're still to play.
  assert.equal(playedOpponentIdsOf({ results: [], completed: [], isViewer }).size, 0);
});
