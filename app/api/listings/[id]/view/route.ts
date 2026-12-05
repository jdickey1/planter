import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { rateLimitByIP } from "@/lib/rate-limit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const listingId = Number(id);

    if (!/^\d+$/.test(id) || !Number.isSafeInteger(listingId)) {
      return NextResponse.json({ error: "Invalid listing ID" }, { status: 400 });
    }

    if (!rateLimitByIP(request, "listing-view", 100).success ||
        !rateLimitByIP(request, `listing-view:${listingId}`).success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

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
