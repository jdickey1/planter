import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";

let existing = true;
let authenticated = true;
const invalidations: unknown[][] = [];
mock.module("@/lib/auth", { namedExports: { getSession: async () => authenticated ? { id: 1 } : null } });
mock.module("@/lib/db", { namedExports: {
  query: async () => [],
  queryOne: async (sql: string) => {
    if (sql.startsWith("SELECT")) return existing ? { id: 2 } : null;
    return { id: 2, user_id: 1, name: "Edited Business" };
  },
} });
mock.module("next/cache", { namedExports: {
  revalidatePath: (...args: unknown[]) => { invalidations.push(args); },
} });
let POST: typeof import("./route").POST;
before(async () => { ({ POST } = await import("./route")); });
beforeEach(() => { existing = true; authenticated = true; invalidations.length = 0; });
function save() {
  return POST(new Request("https://linkplanter.com/api/businesses", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Edited Business" }),
  }));
}
test("dashboard business edits invalidate public directory and profile pages", async () => {
  const response = await save();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).updated, true);
  assert.deepEqual(invalidations, [
    ["/directory/[category]", "page"], ["/business/[slug]", "page"],
  ]);
});
test("creating a business records no path invalidations", async () => {
  existing = false;
  const response = await save();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).created, true);
  assert.deepEqual(invalidations, []);
});
test("unauthenticated requests record no path invalidations", async () => {
  authenticated = false;
  const response = await save();
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Not authenticated" });
  assert.deepEqual(invalidations, []);
});
