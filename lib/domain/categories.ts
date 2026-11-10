import type { EventCategory, EventItem } from "@/lib/domain/types";
import { categoryLabel } from "@/lib/format";

export interface CategoryGroup {
  slug: string;
  name: string;
  /** One line shown in the menu and on the category page. */
  blurb: string;
  categories: EventCategory[];
}

export const CATEGORY_GROUPS: CategoryGroup[] = [
  { slug: "conciertos", name: "Conciertos", blurb: "Artistas en vivo, de teatros a estadios.", categories: ["concierto"] },
  { slug: "discotecas-y-fiestas", name: "Discotecas y fiestas", blurb: "Clubes, electrónica y fiestas universitarias.", categories: ["fiesta", "electronica"] },
  { slug: "festivales", name: "Festivales", blurb: "Abonos y días sueltos de norte a sur.", categories: ["festival"] },
  { slug: "deportes", name: "Deportes", blurb: "Fútbol, tenis, básquetbol, rugby y más.", categories: ["deporte"] },
  { slug: "teatro-y-humor", name: "Teatro y humor", blurb: "Stand-up, impro, ballet y música clásica.", categories: ["comedia", "clasica"] },
];

export function groupOf(category: EventCategory): CategoryGroup {
  return CATEGORY_GROUPS.find((g) => g.categories.includes(category))!;
}

export function groupBySlug(slug: string): CategoryGroup | undefined {
  return CATEGORY_GROUPS.find((g) => g.slug === slug);
}

/** Label shown on posters and rows: the subcategory when there is one. */
export function eventLabel(e: Pick<EventItem, "category" | "sub">): string {
  return e.sub ?? categoryLabel[e.category];
}
