import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

const calls: { sql: string; params: unknown[] }[] = [];
const categories = [{ slug: "legal", name: "Legal" }];
const profile = {
  id: 1, business_id: 2, slug: "acme-law", is_published: true,
  has_profile_page: true, is_dofollow: true, featured_until: null,
  view_count: 4, created_at: "2026-01-01", business_name: "Acme Law",
  business_description_short: "Legal services", business_description_long: "Full public biography",
  business_website_url: "https://acme.example", business_logo_url: null,
  business_city: "Austin", business_state: "TX", target_anchor_text: null,
  social_facebook: "https://facebook.com/acme", social_twitter: null,
  social_linkedin: "https://linkedin.com/company/acme", social_instagram: null,
  industries: ["Legal"],
};
let rows = [profile];
mock.module("@/lib/db", {
  namedExports: {
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes("SELECT slug, name FROM industries")) return categories;
      // Model the publication/profile predicates, and assert their presence below.
      return rows.filter(row =>
        (!sql.includes("l.is_published = true") || row.is_published) &&
        (!sql.includes("l.has_profile_page = true") || row.has_profile_page));
    },
  },
});
let listings: typeof import("./listings");
before(async () => { listings = await import("./listings"); });
beforeEach(() => { calls.length = 0; rows = [profile]; });

function publicRead(sql: string) {
  assert.match(sql, /l\.is_published = true/);
  assert.doesNotMatch(sql, /\b(?:email|phone|address_line1|address_line2|postal_code)\b|\*/i);
  assert.doesNotMatch(sql, /\b(?:UPDATE|INSERT|DELETE)\b/i);
}

test("published profile selects full public fields without private columns", async () => {
  const result = await listings.getBusinessProfileBySlug("acme-law");
  assert.equal(result?.business_description_long, "Full public biography");
  assert.equal(result?.social_linkedin, profile.social_linkedin);
  const { sql, params } = calls[0];
  publicRead(sql);
  for (const field of ["description_long", "social_facebook", "social_twitter", "social_linkedin", "social_instagram"]) assert.ok(sql.includes(`b.${field}`));
  assert.match(sql, /l\.has_profile_page = true/);
  assert.match(sql, /l\.slug = \$1/);
  assert.deepEqual(params, ["acme-law"]);
});

test("unpublished and non-profile listings have no business profile", async () => {
  rows = [{ ...profile, is_published: false }];
  assert.equal(await listings.getBusinessProfileBySlug("acme-law"), null);
  rows = [{ ...profile, has_profile_page: false }];
  assert.equal(await listings.getBusinessProfileBySlug("acme-law"), null);
});

test("all listings use publication filter and featured-first ordering without DISTINCT", async () => {
  assert.deepEqual(await listings.getPublishedListings({ category: "all" }), [profile]);
  const { sql, params } = calls[0];
  publicRead(sql);
  assert.doesNotMatch(sql, /SELECT DISTINCT|i\.slug =/);
  assert.match(sql, /ORDER BY\s+CASE WHEN l\.featured_until[\s\S]+THEN 0 ELSE 1 END,\s+l\.created_at DESC/);
  assert.deepEqual(params, []);
});

test("category, slug and featured API filters are parameterized and preserved", async () => {
  await listings.getPublishedListings({ category: "legal", slug: "acme-law", featured: true });
  const { sql, params } = calls[0];
  publicRead(sql);
  assert.match(sql, /EXISTS\s*\([\s\S]*JOIN industries[\s\S]*i\.slug = \$2/);
  assert.match(sql, /AND l\.featured_until IS NOT NULL AND l\.featured_until > NOW\(\)/);
  assert.deepEqual(params, ["acme-law", "legal"]);
});

test("sitemap data only includes public profile slugs and categories", async () => {
  await listings.getSitemapData();
  const sql = calls.find(call => call.sql.includes("FROM listings"))!.sql;
  publicRead(sql);
  assert.match(sql, /l\.has_profile_page = true/);
});

test("unknown directory category is a Next 404, valid empty category renders its CTA", async () => {
  const { default: DirectoryPage } = await import("../app/directory/[category]/page");
  await assert.rejects(DirectoryPage({ params: Promise.resolve({ category: "nonexistent" }) }), /NEXT_HTTP_ERROR_FALLBACK;404/);
  rows = [];
  const html = renderToStaticMarkup(await DirectoryPage({ params: Promise.resolve({ category: "legal" }) }));
  assert.match(html, /Legal Directory/);
  assert.match(html, /Be the first to list your business/);
  assert.doesNotMatch(html, /Loading/);
});

test("directory renders business names and follow policy in its initial HTML", async () => {
  const { default: DirectoryPage } = await import("../app/directory/[category]/page");
  rows = [profile, { ...profile, id: 2, has_profile_page: false, is_dofollow: false, business_name: "Free Co" }];
  const html = renderToStaticMarkup(await DirectoryPage({ params: Promise.resolve({ category: "legal" }) }));
  assert.match(html, /Acme Law/);
  assert.match(html, /Free Co/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /rel="noopener noreferrer nofollow"/);
  assert.doesNotMatch(html, /Loading/);
});

test("profile HTML contains long description and socials; invalid profiles throw 404", async () => {
  const { default: BusinessPage, generateMetadata } = await import("../app/business/[slug]/page");
  const props = { params: Promise.resolve({ slug: "acme-law" }) };
  const html = renderToStaticMarkup(await BusinessPage(props));
  assert.match(html, /Full public biography/);
  assert.match(html, /https:\/\/linkedin.com\/company\/acme/);
  assert.doesNotMatch(html, /Loading/);
  const metadata = await generateMetadata(props);
  assert.deepEqual(metadata.alternates, { canonical: "/business/acme-law" });
  rows = [];
  await assert.rejects(BusinessPage(props), /NEXT_HTTP_ERROR_FALLBACK;404/);
});

test("directory metadata is category-specific and directory root redirects", async () => {
  const { generateMetadata } = await import("../app/directory/[category]/page");
  const metadata = await generateMetadata({ params: Promise.resolve({ category: "legal" }) });
  assert.deepEqual(metadata.alternates, { canonical: "/directory/legal" });
  assert.equal(metadata.openGraph?.url, "/directory/legal");
  const { default: DirectoryRoot } = await import("../app/directory/page");
  assert.throws(() => DirectoryRoot(), (error: unknown) => {
    assert.ok(error instanceof Error && "digest" in error);
    assert.match(String(error.digest), /NEXT_REDIRECT;replace;\/directory\/all;307;/);
    return true;
  });
});
