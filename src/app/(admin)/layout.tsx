import Link from "next/link";
import { BookOpen, CreditCard, LayoutDashboard, MessageSquare, Users } from "lucide-react";
import { SiteHeader } from "@/components/shared/site-header";
import { requireRole } from "@/lib/auth/rbac";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/courses", label: "Courses", icon: BookOpen },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/reviews", label: "Reviews", icon: MessageSquare },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("ADMIN");
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-8 sm:px-6">
        <aside className="hidden w-48 shrink-0 md:block">
          <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Admin</p>
          <nav className="space-y-1 text-sm">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-accent">
                <Icon className="size-4" /> {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
