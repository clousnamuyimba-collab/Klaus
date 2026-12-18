import Link from "next/link";
import { BarChart3, BookOpen, Plus } from "lucide-react";
import { SiteHeader } from "@/components/shared/site-header";
import { requireRole } from "@/lib/auth/rbac";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  await requireRole("INSTRUCTOR");
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-8 sm:px-6">
        <aside className="hidden w-52 shrink-0 md:block">
          <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Instructor Studio</p>
          <nav className="space-y-1 text-sm">
            <Link href="/studio" className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-accent">
              <BookOpen className="size-4" /> My courses
            </Link>
            <Link href="/studio/analytics" className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-accent">
              <BarChart3 className="size-4" /> Analytics
            </Link>
            <Link href="/studio/new" className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-accent">
              <Plus className="size-4" /> New course
            </Link>
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
