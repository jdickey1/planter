import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/directory/", "/business/"],
      disallow: ["/dashboard", "/api/", "/login", "/register", "/forgot-password", "/reset-password"],
    },
    sitemap: "https://linkplanter.com/sitemap.xml",
  };
}
