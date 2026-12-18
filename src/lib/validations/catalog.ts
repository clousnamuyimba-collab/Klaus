import { z } from "zod";
import { DURATION_BUCKETS, type DurationBucket } from "@/config/site";

const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"] as const;
export const SORT_OPTIONS = {
  relevance: "Most relevant",
  popular: "Most popular",
  rating: "Highest rated",
  newest: "Newest",
} as const;
export type SortOption = keyof typeof SORT_OPTIONS;
export const RATING_OPTIONS = [4.5, 4, 3.5, 3] as const;

/** Accepts `?level=A&level=B` or `?level=A,B`. Unknown values are dropped, never an error. */
const multi = <T extends string>(allowed: readonly T[]) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      (Array.isArray(v) ? v : v ? v.split(",") : []).filter((x): x is T => (allowed as readonly string[]).includes(x)),
    );

export const catalogFiltersSchema = z.object({
  q: z
    .string()
    .optional()
    .transform((v) => v?.trim().slice(0, 100) || undefined),
  category: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v : v ? v.split(",") : []).filter(Boolean).slice(0, 20)),
  level: multi(LEVELS),
  duration: multi(Object.keys(DURATION_BUCKETS) as DurationBucket[]),
  rating: z.coerce
    .number()
    .optional()
    .catch(undefined)
    .transform((v) => (v && (RATING_OPTIONS as readonly number[]).includes(v) ? v : undefined)),
  price: z.enum(["free", "paid"]).optional().catch(undefined),
  sort: z.enum(Object.keys(SORT_OPTIONS) as [SortOption, ...SortOption[]]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).optional().catch(1).transform((v) => v ?? 1),
});

export type CatalogFilters = z.output<typeof catalogFiltersSchema>;

export function parseCatalogFilters(searchParams: Record<string, string | string[] | undefined>): CatalogFilters {
  return catalogFiltersSchema.parse(searchParams);
}
