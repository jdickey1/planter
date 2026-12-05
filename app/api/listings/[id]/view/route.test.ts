import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";

let published = true;
let queryRejects = false;
const calls: { sql: string; params: unknown[] }[] = [];
mock.module("@/lib/db", {
  namedExports: {
    query: async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      if (queryRejects) throw new Error("Database unavailable");
      return published ? [{ id: 7 }] : [];
    },
  },
});
let POST: typeof import("./route").POST;
before(async () => {
  mock.timers.enable({ apis: ["Date", "setInterval"], now: 0 });
  ({ POST } = await import("./route"));
});
after(() => { mock.timers.reset(); });
beforeEach(() => {
  mock.timers.tick(60_001);
  published = true;
  queryRejects = false;
  calls.length = 0;
});
function post(id = "7", ip = "203.0.113.1") {
  return POST(new Request(`https://linkplanter.com/api/listings/${id}/view`, {
    method: "POST", headers: { "x-forwarded-for": ip },
  }), { params: Promise.resolve({ id }) });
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
  for (let i = 0; i < 10; i++) assert.equal((await post()).status, 200);
  calls.length = 0;
  assert.equal((await post()).status, 429);
  assert.equal(calls.length, 0);
});
test("one visitor can record views on 11 different listings within a minute", async () => {
  for (let id = 1; id <= 11; id++) assert.equal((await post(String(id))).status, 200);
  assert.equal(calls.length, 11);
  assert.deepEqual(calls.map(call => call.params[0]), Array.from({ length: 11 }, (_, i) => i + 1));
});
test("aggregate IP allowance limits writes across different listings", async () => {
  for (let id = 1; id <= 100; id++) assert.equal((await post(String(id))).status, 200);
  assert.equal((await post("101")).status, 429);
  assert.equal(calls.length, 100);
  assert.equal((await post("101", "203.0.113.2")).status, 200);
});
test("invalid IDs return 400 before rate limiting or database writes", async () => {
  for (const id of ["not-a-number", "7abc", "1.5", "9007199254740992"]) {
    const response = await post(id);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid listing ID" });
  }
  for (let i = 0; i < 100; i++) assert.equal((await post("invalid")).status, 400);
  for (let i = 0; i < 10; i++) assert.equal((await post()).status, 200);
  assert.equal((await post("invalid")).status, 400);
  assert.equal(calls.length, 10);
});
test("query rejection returns 500", async () => {
  queryRejects = true;
  const response = await post();
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "Something went wrong" });
  assert.equal(calls.length, 1);
});
