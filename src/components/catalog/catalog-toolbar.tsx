"use client";

import { useSearchParams } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SORT_OPTIONS, type SortOption } from "@/lib/validations/catalog";
import { useCatalog } from "./catalog-transition";

export function CatalogSort() {
  const searchParams = useSearchParams();
  const { setParams } = useCatalog();
  const current = (searchParams.get("sort") as SortOption | null) ?? (searchParams.get("q") ? "relevance" : "popular");

  return (
    <Select value={current} onValueChange={(v) => setParams({ sort: v })}>
      <SelectTrigger aria-label="Sort courses" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {Object.entries(SORT_OPTIONS).map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CatalogPagination({ page, pageCount }: { page: number; pageCount: number }) {
  const { setParams } = useCatalog();
  if (pageCount <= 1) return null;

  const go = (p: number) => {
    setParams({ page: p === 1 ? null : String(p) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-8 text-sm">
      <button className="rounded-md border px-3 py-1.5 disabled:opacity-40" disabled={page <= 1} onClick={() => go(page - 1)}>
        Previous
      </button>
      <span className="px-2 text-muted-foreground">
        Page {page} of {pageCount}
      </span>
      <button
        className="rounded-md border px-3 py-1.5 disabled:opacity-40"
        disabled={page >= pageCount}
        onClick={() => go(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
