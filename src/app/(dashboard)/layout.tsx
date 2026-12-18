import Link from "next/link";
import { SiteHeader } from "@/components/shared/site-header";
import { requireUser } from "@/lib/auth/rbac";

const NAV = [
  { href: "/dashboard", label: "My learning" },
  { href: "/dashboard/certificates", label: "Certificates" },
  { href: "/dashboard/billing", label: "Billing" },
  { href: "/live", label: "Live classes" },
  { href: "/exams", label: "Exams" },
  { href: "/assistant", label: "AI assistant" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="border-b">
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6" aria-label="Dashboard">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="px-3 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
