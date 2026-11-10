import type { Review, SaleRecord, SellerStats } from "@/lib/domain/types";

export function sellerStats(reviews: Review[], sales: SaleRecord[]): SellerStats {
  const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as SellerStats["ratingCounts"];
  for (const r of reviews) ratingCounts[r.rating]++;
  const ratingAvg = reviews.length
    ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
    : null;
  const fairShare = sales.length ? sales.filter((s) => s.price <= s.officialPrice).length / sales.length : null;
  return { ratingAvg, reviewCount: reviews.length, ratingCounts, fairShare };
}

/** "4,8" — Chilean decimal comma. */
export function formatRating(avg: number): string {
  return avg.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
