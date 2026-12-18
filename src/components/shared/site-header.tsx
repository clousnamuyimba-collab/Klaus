import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { BookOpen, ClipboardList, GraduationCap, LayoutDashboard, MessagesSquare, Shield, Sparkles, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { siteConfig } from "@/config/site";
import { HeaderSearch } from "./header-search";
import { MobileMenu } from "./mobile-menu";

export async function SiteHeader() {
  const user = await getCurrentUser();

  const links = user
    ? [
        { href: "/dashboard", label: "My learning", icon: "BookOpen" },
        { href: "/live", label: "Live", icon: "Video" },
        { href: "/chat", label: "Chat", icon: "MessagesSquare" },
        { href: "/exams", label: "Exams", icon: "ClipboardList" },
        { href: "/assistant", label: "AI", icon: "Sparkles" },
        ...(hasRole(user.role, "INSTRUCTOR") ? [{ href: "/studio", label: "Studio", icon: "LayoutDashboard" }] : []),
        ...(hasRole(user.role, "ADMIN") ? [{ href: "/admin", label: "Admin", icon: "Shield" }] : []),
      ]
    : [];
  const ICONS = { BookOpen, Video, MessagesSquare, ClipboardList, Sparkles, LayoutDashboard, Shield } as const;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <MobileMenu links={links} signedIn={!!user} />
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <GraduationCap className="size-6 text-primary" />
          <span className="hidden sm:inline">{siteConfig.name}</span>
        </Link>

        <nav className="hidden items-center lg:flex">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/courses">Explore</Link>
          </Button>
          {!user && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/pricing">Pricing</Link>
            </Button>
          )}
        </nav>

        <div className="flex-1">
          <HeaderSearch />
        </div>

        {user ? (
          <div className="flex items-center gap-0.5">
            <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
              {links.map((l) => {
                const Icon = ICONS[l.icon as keyof typeof ICONS];
                return (
                  <Button key={l.href} variant="ghost" size="sm" asChild>
                    <Link href={l.href}>
                      <Icon className="size-4" /> {l.label}
                    </Link>
                  </Button>
                );
              })}
            </nav>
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
