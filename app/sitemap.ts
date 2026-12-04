import type { MetadataRoute } from "next";
import { getSitemapData } from "@/lib/listings";

const BASE = "https://linkplanter.com";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: BASE },
    { url: `${BASE}/directory/all` },
  ];

  try {
    const { categories, profiles } = await getSitemapData();
    return [
      ...entries,
      ...categories.map(({ slug }) => ({ url: `${BASE}/directory/${slug}` })),
      ...profiles.map(({ slug }) => ({ url: `${BASE}/business/${slug}` })),
    ];
  } catch (error) {
    console.error("Get sitemap data error:", error);
    return entries;
  }
}
