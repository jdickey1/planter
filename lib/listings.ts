import { query } from "@/lib/db";

export interface Listing {
  id: number;
  business_id: number;
  slug: string;
  is_published: boolean;
  is_dofollow: boolean;
  has_profile_page: boolean;
  featured_until: string | null;
  view_count: number;
  created_at: string;
  business_name: string;
  business_website_url: string;
  business_description_short: string;
  business_description_long: string | null;
  social_facebook: string | null;
  social_twitter: string | null;
  social_linkedin: string | null;
  social_instagram: string | null;
  business_logo_url: string;
  business_city: string;
  business_state: string;
  target_anchor_text: string | null;
  industries: string[];
}

export interface Category {
  slug: string;
  name: string;
}

export function getCategories(): Promise<Category[]> {
  return query<Category>("SELECT slug, name FROM industries ORDER BY name");
}

interface ListingFilters {
  category?: string | null;
  slug?: string | null;
  featured?: boolean;
}

async function readListings({ category, slug, featured }: ListingFilters, profileOnly = false): Promise<Listing[]> {
  let sql = `
    SELECT
      l.id, l.business_id, l.slug, l.is_published, l.is_dofollow,
      l.has_profile_page, l.featured_until, l.view_count, l.created_at,
      b.name as business_name,
      b.website_url as business_website_url,
      b.description_short as business_description_short,
      b.description_long as business_description_long,
      b.social_facebook, b.social_twitter, b.social_linkedin, b.social_instagram,
      b.logo_url as business_logo_url,
      b.city as business_city,
      b.state as business_state,
      b.target_anchor_text,
      COALESCE(
        (SELECT array_agg(i.name)
         FROM listing_categories lc
         JOIN industries i ON lc.industry_id = i.id
         WHERE lc.listing_id = l.id),
        ARRAY[]::text[]
      ) as industries
    FROM listings l
    JOIN businesses b ON l.business_id = b.id
    WHERE l.is_published = true
  `;

  const params: unknown[] = [];
  let paramIndex = 1;

  // Filter by slug (for single listing lookup)
  if (slug) {
    sql += ` AND l.slug = $${paramIndex}`;
    params.push(slug);
    paramIndex++;
  }

  // Filter by category/industry
  if (category && category !== "all") {
    sql += ` AND EXISTS (
      SELECT 1 FROM listing_categories lc
      JOIN industries i ON lc.industry_id = i.id
      WHERE lc.listing_id = l.id AND i.slug = $${paramIndex}
    )`;
    params.push(category);
    paramIndex++;
  }

  // Filter by featured
  if (featured) {
    sql += ` AND l.featured_until IS NOT NULL AND l.featured_until > NOW()`;
  }

  if (profileOnly) {
    sql += ` AND l.has_profile_page = true`;
  }

  // Order by featured first, then by creation date
  sql += ` ORDER BY
    CASE WHEN l.featured_until IS NOT NULL AND l.featured_until > NOW() THEN 0 ELSE 1 END,
    l.created_at DESC
  `;

  return query<Listing>(sql, params);
}

export function getPublishedListings(filters: ListingFilters = {}): Promise<Listing[]> {
  return readListings(filters);
}

export async function getBusinessProfileBySlug(slug: string): Promise<Listing | null> {
  const listings = await readListings({ slug }, true);
  return listings[0] ?? null;
}

export async function getSitemapData() {
  const [categories, profiles] = await Promise.all([
    getCategories(),
    query<{ slug: string }>(
      `SELECT l.slug FROM listings l
       WHERE l.is_published = true AND l.has_profile_page = true
       ORDER BY l.slug`
    ),
  ]);
  return { categories, profiles };
}
