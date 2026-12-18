"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function CourseTabs({ courseId }: { courseId: string }) {
  const pathname = usePathname();
  const base = `/studio/courses/${courseId}`;
  const tabs = [
    { href: base, label: "Details", active: pathname === base },
    { href: `${base}/curriculum`, label: "Curriculum", active: pathname.startsWith(`${base}/curriculum`) || pathname.includes("/lessons/") || pathname.includes("/modules/") },
    { href: `/studio/analytics?course=${courseId}`, label: "Analytics", active: false },
  ];
  return (
    <nav className="flex gap-1 border-b" aria-label="Course editor sections">
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition",
            t.active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
