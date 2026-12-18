import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { siteConfig } from "@/config/site";
import { HeaderSearch } from "./header-search";

export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <GraduationCap className="size-6 text-primary" />
          <span className="hidden sm:inline">{siteConfig.name}</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/courses">Explore</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/pricing">Pricing</Link>
          </Button>
        </nav>

        <div className="flex-1">
          <HeaderSearch />
        </div>

        {user ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard">My learning</Link>
            </Button>
            {hasRole(user.role, "INSTRUCTOR") && (
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/studio">Studio</Link>
              </Button>
            )}
            {hasRole(user.role, "ADMIN") && (
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/admin">Admin</Link>
              </Button>
            )}
            <div className="ml-2">
              <UserButton />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/sign-in">Log in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/sign-up">Join for free</Link>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
