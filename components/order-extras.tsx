"use client";

import type { OrderView } from "@/lib/domain/orders";

/** Per-order extras (review, private chat). Filled in by M4/M5. */
export function OrderExtras(_: { order: OrderView; tone: "dark" | "light" }) {
  return null;
}
