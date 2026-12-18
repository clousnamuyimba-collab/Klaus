"use client";

import { createContext, useCallback, useContext, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

type Ctx = { isPending: boolean; setParams: (updates: Record<string, string | string[] | null>) => void };
const CatalogContext = createContext<Ctx | null>(null);

/**
 * Filters write to the URL, the server re-renders the results, and this
 * provider dims the results while that happens. The URL is the single
 * source of truth, so every filtered view is shareable and bookmarkable.
 */
export function CatalogTransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const setParams = useCallback(
    (updates: Record<string, string | string[] | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        params.delete(key);
        if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
        else if (value) params.set(key, value);
      }
      if (!("page" in updates)) params.delete("page"); // any filter change resets to page 1
      const qs = params.toString();
      startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [router, pathname, searchParams],
  );

  return <CatalogContext.Provider value={{ isPending, setParams }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error("useCatalog must be used inside CatalogTransitionProvider");
  return ctx;
}

export function CatalogResults({ children }: { children: React.ReactNode }) {
  const { isPending } = useCatalog();
  return (
    <div aria-busy={isPending} className={cn("transition-opacity", isPending && "pointer-events-none opacity-50")}>
      {children}
    </div>
  );
}
