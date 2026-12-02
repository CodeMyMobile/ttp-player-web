import assert from "node:assert/strict";
import test from "node:test";

import { hasInAppHistory } from "./backNavigation";

test("in-app history is React Router's own index past the first page, nothing else", () => {
  assert.equal(hasInAppHistory({ usr: null, key: "a", idx: 3 }), true);
  assert.equal(hasInAppHistory({ usr: null, key: "a", idx: 0 }), false);
  assert.equal(hasInAppHistory(null), false);
  assert.equal(hasInAppHistory({}), false);
});
