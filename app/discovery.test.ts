import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";

let unavailable = false;
const categories = [{ slug: "legal", name: "Legal" }, { slug: "retail", name: "Retail" }];
const profiles = [
  { slug: "public-profile", is_published: true, has_profile_page: true },
  { slug: "draft", is_published: false, has_profile_page: true },
  { slug: "no-profile", is_published: true, has_profile_page: false },
];
mock.module("@/lib/db", { namedExports: {
  query: async (sql: string) => {
    if (unavailable) throw new Error("Database unavailable");
    if (sql.includes("FROM industries")) return categories;
    assert.match(sql, /l\.is_published = true/);
    assert.match(sql, /l\.has_profile_page = true/);
    return profiles.filter(row => row.is_published && row.has_profile_page);
  },
} });
let sitemap: typeof import("./sitemap").default;
let robots: typeof import("./robots").default;
before(async () => {
  ({ default: sitemap } = await import("./sitemap"));
  ({ default: robots } = await import("./robots"));
});
beforeEach(() => { unavailable = false; });
test("sitemap exposes static pages, all categories and published profiles only", async () => {
  assert.deepEqual((await sitemap()).map(row => row.url), [
    "https://linkplanter.com", "https://linkplanter.com/directory/all",
    "https://linkplanter.com/directory/legal", "https://linkplanter.com/directory/retail",
    "https://linkplanter.com/business/public-profile",
  ]);
});
test("sitemap falls back to static URLs when the database rejects", async () => {
  unavailable = true;
  assert.deepEqual((await sitemap()).map(row => row.url), [
    "https://linkplanter.com", "https://linkplanter.com/directory/all",
  ]);
});
test("robots allows public routes, blocks private routes and advertises sitemap", () => {
  const result = robots();
  assert.equal(result.sitemap, "https://linkplanter.com/sitemap.xml");
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
  const rule = rules.find(rule => rule.userAgent === "*")!;
  assert.deepEqual(rule.allow, ["/", "/directory/", "/business/"]);
  for (const path of ["/dashboard", "/api/", "/login", "/register", "/forgot-password", "/reset-password"]) {
    assert.ok(rule.disallow?.includes(path));
  }
});

test("directory pages retain on-demand static caching for five minutes", async () => {
  const page = await import("./directory/[category]/page");
  assert.equal(page.revalidate, 300);
  assert.deepEqual(await page.generateStaticParams(), []);
});
test("business profile pages retain on-demand static caching for five minutes", async () => {
  const page = await import("./business/[slug]/page");
  assert.equal(page.revalidate, 300);
  assert.deepEqual(await page.generateStaticParams(), []);
});
