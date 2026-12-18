"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Option = { id: string; title: string };

export function AnalyticsFilters({ courses, lessons }: { courses: Option[]; lessons?: Option[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "course") next.delete("lesson");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="flex flex-wrap gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Course</span>
        <select className="h-9 rounded-md border bg-background px-2" value={params.get("course") ?? ""} onChange={(e) => update("course", e.target.value)}>
          <option value="">All my courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {lessons && lessons.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Drop-off for</span>
          <select className="h-9 max-w-xs rounded-md border bg-background px-2" value={params.get("lesson") ?? lessons[0]!.id} onChange={(e) => update("lesson", e.target.value)}>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
