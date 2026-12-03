import assert from "node:assert/strict";
import test from "node:test";

import {
  LIGHTWEIGHT_ACCOUNT_CLAIM_REQUIRED,
  isLightweightAccountClaimRequired,
  isSessionTokenPayloadValid,
  persistAuthSession,
} from "./auth.js";

const tokenWithPayload = (payload) =>
  `header.${btoa(JSON.stringify(payload)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}.signature`;

test("isSessionTokenPayloadValid rejects the malformed tokens issued by the old refresh endpoint", () => {
  assert.equal(isSessionTokenPayloadValid(tokenWithPayload({ data: { id: 123 } })), false);
  assert.equal(isSessionTokenPayloadValid(tokenWithPayload({ data: [{ id: 123 }] })), true);
});

test("persistAuthSession marks a successful player session as returning", () => {
  const previousDocument = globalThis.document;
  const previousLocalStorage = globalThis.localStorage;
  const cookies = [];
  const values = new Map();
  globalThis.document = {
    set cookie(value) {
      cookies.push(value);
    },
  };
  globalThis.localStorage = {
    setItem(key, value) {
      values.set(key, value);
    },
  };

  try {
    persistAuthSession({ access_token: "player-token" });

    assert.equal(values.get("authToken"), "player-token");
    assert.deepEqual(cookies, [
      "tp_returning=1; Domain=.thetennisplan.com; Path=/; Max-Age=7776000; SameSite=Lax; Secure",
    ]);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
  }
});

test("isLightweightAccountClaimRequired detects the backend claim-account response", () => {
  assert.equal(
    isLightweightAccountClaimRequired({
      response: {
        data: {
          detail: LIGHTWEIGHT_ACCOUNT_CLAIM_REQUIRED,
          action: "claim_account",
        },
      },
    }),
    true,
  );
});

test("isLightweightAccountClaimRequired ignores ordinary auth failures", () => {
  assert.equal(
    isLightweightAccountClaimRequired({
      response: {
        data: {
          detail: "Password do not match",
        },
      },
    }),
    false,
  );
});

// A refresh token the API rejects (401: signed with an old secret, or expired) can never be
// refreshed: the session is cleared and the app told, so it stops looking signed in while every
// request fails. Any other failure keeps the session.
const withRefreshResponse = async (status, run) => {
  const saved = {
    fetch: globalThis.fetch,
    localStorage: globalThis.localStorage,
    window: globalThis.window,
    document: globalThis.document,
  };
  const values = new Map([
    ["authToken", "Token old-access"],
    ["refreshToken", "old-refresh"],
    ["user", "{}"],
  ]);
  const events = [];
  const cookies = [];
  globalThis.localStorage = {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) };
  globalThis.document = {
    set cookie(value) {
      cookies.push(value);
    },
  };
  globalThis.fetch = async () => ({
    ok: false,
    status,
    statusText: "",
    json: async () => ({ detail: "failed to authenticate token" }),
  });
  try {
    await run({ values, events, cookies });
  } finally {
    Object.assign(globalThis, saved);
  }
};

const validJwt = tokenWithPayload({ data: [{ id: 1 }] });

test("a refresh token the API rejects signs the player out", async () => {
  const { refreshSession } = await import("./auth.js");
  await withRefreshResponse(401, async ({ values, events, cookies }) => {
    values.set("refreshToken", validJwt);
    await assert.rejects(refreshSession(), (error) => error.status === 401);
    assert.equal(values.get("authToken"), undefined);
    assert.equal(values.get("refreshToken"), undefined);
    assert.deepEqual(events, ["auth:session-expired"]);
    // Still a returning user: the last cookie written keeps the "Log in" hint.
    assert.match(cookies.at(-1), /^tp_returning=1;/);
  });
});

test("a refresh that fails any other way keeps the session", async () => {
  const { refreshSession } = await import("./auth.js");
  await withRefreshResponse(503, async ({ values, events }) => {
    values.set("refreshToken", validJwt);
    await assert.rejects(refreshSession(), (error) => error.status === 503);
    assert.equal(values.get("authToken"), "Token old-access");
    assert.equal(values.get("refreshToken"), validJwt);
    assert.deepEqual(events, []);
  });
});
