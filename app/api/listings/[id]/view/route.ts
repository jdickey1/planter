import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { rateLimitByIP } from "@/lib/rate-limit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!rateLimitByIP(request, "listing-view").success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { id } = await params;
    const listingId = parseInt(id);

    if (isNaN(listingId)) {
      return NextResponse.json({ error: "Invalid listing ID" }, { status: 400 });
    }

    // Increment views only for public listings.
    const updated = await query(
      `UPDATE listings SET view_count = view_count + 1 WHERE id = $1 AND is_published = true RETURNING id`,
      [listingId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Increment view count error:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
