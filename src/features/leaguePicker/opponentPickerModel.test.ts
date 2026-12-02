import assert from "node:assert/strict";
import test from "node:test";

import { pickerRows, recordLine } from "./opponentPickerModel";

const player = (playerId: string, name: string, wins = 0, losses = 0) => ({ playerId, name, initials: name.slice(0, 2).toUpperCase(), wins, losses });
const bet = (id: number, shared: number, days: string[]) => ({ player_id: id, name: null, has_availability: true, shared_count: shared, shared_days: days, windows: [] });

test("best bets first, then everyone else still to play, each to Arrange or a match", () => {
  const still = [player("1", "Danny Eide", 2, 1), player("2", "Liam Ortiz"), player("3", "Kai Ward", 0, 2)];
  const { best, rest } = pickerRows(
    still,
    // 9 isn't still to play (already played); 1 shares no times.
    [bet(3, 3, ["Sat", "Sun", "Tue"]), bet(9, 5, ["Mon"]), bet(1, 0, [])],
    ["1", "3"],
  );
  assert.deepEqual(best.map((row) => [row.name, row.line, row.action]), [["Kai Ward", "3 shared times · Sat, Sun, Tue", "arrange"]]);
  assert.deepEqual(rest.map((row) => [row.name, row.line, row.action]), [
    ["Danny Eide", "2–1 this season", "arrange"],
    ["Liam Ortiz", "No results yet", "propose"],
  ]);
  // Without best bets (no times on file, or still loading) it's everyone in one list.
  assert.equal(pickerRows(still, null, []).rest.length, 3);
  assert.equal(recordLine({ wins: 0, losses: 0 }), "No results yet");
});
