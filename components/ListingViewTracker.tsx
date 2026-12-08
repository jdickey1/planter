"use client";

import { useEffect, useRef } from "react";

export default function ListingViewTracker({ listingId }: { listingId: number }) {
  const tracked = useRef(false);
  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    void fetch(`/api/listings/${listingId}/view`, { method: "POST", keepalive: true }).catch(() => {
      // Counting a view must not interrupt the public profile.
    });
  }, [listingId]);
  return null;
}
