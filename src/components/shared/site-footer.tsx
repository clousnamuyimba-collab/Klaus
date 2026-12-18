import Link from "next/link";
import { siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
        </p>
        <nav className="flex gap-4">
          <Link href="/courses" className="hover:text-foreground">Courses</Link>
          <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
          <Link href="/teach" className="hover:text-foreground">Teach on HubTeacher</Link>
          <Link href="/verify" className="hover:text-foreground">Verify a certificate</Link>
        </nav>
      </div>
    </footer>
  );
}
