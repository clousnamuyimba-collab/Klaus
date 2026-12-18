"use client";

import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { StarRating } from "@/components/shared/star-rating";
import { DURATION_BUCKETS, LEVEL_LABELS } from "@/config/site";
import { RATING_OPTIONS } from "@/lib/validations/catalog";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import { useCatalog } from "./catalog-transition";

type Category = { name: string; slug: string; count: number };
const FILTER_KEYS = ["q", "category", "level", "duration", "rating", "price"] as const;

function useMultiParam(key: string) {
  const searchParams = useSearchParams();
  return searchParams.getAll(key).flatMap((v) => v.split(","));
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function CheckboxGroup({ name, options }: { name: string; options: { value: string; label: React.ReactNode; count?: number }[] }) {
  const { setParams } = useCatalog();
  const selected = useMultiParam(name);
  const uid = useId();

  return (
    <div className="space-y-2.5">
      {options.map((o) => {
        const id = `${uid}-${o.value}`;
        const checked = selected.includes(o.value);
        return (
          <div key={o.value} className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(next) =>
                setParams({ [name]: next ? [...selected, o.value] : selected.filter((v) => v !== o.value) })
              }
            />
            <Label htmlFor={id} className="flex-1 cursor-pointer font-normal">
              {o.label}
            </Label>
            {o.count !== undefined && <span className="text-xs text-muted-foreground">{o.count}</span>}
          </div>
        );
      })}
    </div>
  );
}

function SearchBox() {
  const searchParams = useSearchParams();
  const { setParams } = useCatalog();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const pushQuery = useDebouncedCallback((q: string) => setParams({ q: q.trim() || null }), 350);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          pushQuery(e.target.value);
        }}
        placeholder="Search courses"
        aria-label="Search courses"
        className="pl-9"
      />
    </div>
  );
}

function FilterPanel({ categories }: { categories: Category[] }) {
  const searchParams = useSearchParams();
  const { setParams } = useCatalog();
  const rating = searchParams.get("rating");
  const price = searchParams.get("price");
  const hasFilters = FILTER_KEYS.some((k) => searchParams.has(k));
  const [searchKey, setSearchKey] = useState(0); // remounts the search box when filters are cleared

  return (
    <div className="space-y-6">
      <SearchBox key={searchKey} />

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          onClick={() => {
            setParams(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])));
            setSearchKey((k) => k + 1);
          }}
        >
          <X /> Clear all filters
        </Button>
      )}

      {categories.length > 0 && (
        <FilterGroup title="Category">
          <CheckboxGroup name="category" options={categories.map((c) => ({ value: c.slug, label: c.name, count: c.count }))} />
        </FilterGroup>
      )}
      <Separator />
      <FilterGroup title="Level">
        <CheckboxGroup
          name="level"
          options={(["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const).map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
        />
      </FilterGroup>
      <Separator />
      <FilterGroup title="Duration">
        <CheckboxGroup name="duration" options={Object.entries(DURATION_BUCKETS).map(([value, b]) => ({ value, label: b.label }))} />
      </FilterGroup>
      <Separator />
      <FilterGroup title="Rating">
        <div className="space-y-2.5" role="radiogroup">
          {RATING_OPTIONS.map((r) => {
            const active = rating === String(r);
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setParams({ rating: active ? null : String(r) })}
                className="flex w-full items-center gap-2 rounded-md text-sm"
              >
                <span
                  className={`size-4 rounded-full border ${active ? "border-[5px] border-primary" : "border-input"}`}
                  aria-hidden
                />
                <StarRating value={r} />
                <span>{r} & up</span>
              </button>
            );
          })}
        </div>
      </FilterGroup>
      <Separator />
      <FilterGroup title="Price">
        <div className="flex gap-2">
          {(["free", "paid"] as const).map((p) => (
            <Button
              key={p}
              size="sm"
              variant={price === p ? "default" : "outline"}
              onClick={() => setParams({ price: price === p ? null : p })}
              className="capitalize"
            >
              {p}
            </Button>
          ))}
        </div>
      </FilterGroup>
    </div>
  );
}

export function CatalogFilters({ categories }: { categories: Category[] }) {
  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">
        <FilterPanel categories={categories} />
      </aside>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline" className="lg:hidden">
            <SlidersHorizontal /> Filters
          </Button>
        </SheetTrigger>
        <SheetContent side="left">
          <SheetTitle>Filters</SheetTitle>
          <FilterPanel categories={categories} />
        </SheetContent>
      </Sheet>
    </>
  );
}
