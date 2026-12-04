import { NextResponse } from "next/server";
import { getCategories, getPublishedListings } from "@/lib/listings";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const [listings, categories] = await Promise.all([
      getPublishedListings({
        category: searchParams.get("category"),
        slug: searchParams.get("slug"),
        featured: searchParams.get("featured") === "true",
      }),
      getCategories(),
    ]);
    return NextResponse.json({ listings, categories, total: listings.length });
  } catch (error) {
    console.error("Get listings error:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
