import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";

let allowed = true;
let published = true;
const calls: { sql: string; params: unknown[] }[] = [];
mock.module("@/lib/rate-limit", {
  namedExports: {
    rateLimitByIP: (request: Request) => {
      assert.equal(request.headers.get("x-forwarded-for"), "203.0.113.1");
      return { success: allowed, remaining: 0 };
    },
  },
});
mock.module("@/lib/db", {
  namedExports: {
    query: async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      return published ? [{ id: 7 }] : [];
    },
  },
});
let POST: typeof import("./route").POST;
before(async () => { ({ POST } = await import("./route")); });
beforeEach(() => { allowed = true; published = true; calls.length = 0; });
function post() {
  return POST(new Request("https://linkplanter.com/api/listings/7/view", {
    method: "POST", headers: { "x-forwarded-for": "203.0.113.1" },
  }), { params: Promise.resolve({ id: "7" }) });
}
test("published listing view increments only a published row", async () => {
  assert.equal((await post()).status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /SET view_count = view_count \+ 1/);
  assert.match(calls[0].sql, /WHERE id = \$1 AND is_published = true/);
  assert.deepEqual(calls[0].params, [7]);
});
test("unpublished or missing listing returns 404 when no row is updated", async () => {
  published = false;
  assert.equal((await post()).status, 404);
});
test("exhausted IP limit returns 429 before any database write", async () => {
  allowed = false;
  assert.equal((await post()).status, 429);
  assert.equal(calls.length, 0);
});
