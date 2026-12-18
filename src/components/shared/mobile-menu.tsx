"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, ClipboardList, Compass, CreditCard, LayoutDashboard, Menu, MessagesSquare, Shield, Sparkles, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const ICONS = { BookOpen, Video, MessagesSquare, ClipboardList, Sparkles, LayoutDashboard, Shield } as const;

export function MobileMenu({ links, signedIn }: { links: { href: string; label: string; icon: string }[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const all = [{ href: "/courses", label: "Explore courses", icon: "Compass" }, ...links, ...(signedIn ? [] : [{ href: "/pricing", label: "Pricing", icon: "CreditCard" }])];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetTitle>Menu</SheetTitle>
        <nav className="space-y-1">
          {all.map((l) => {
            const Icon = l.icon === "Compass" ? Compass : l.icon === "CreditCard" ? CreditCard : ICONS[l.icon as keyof typeof ICONS];
            return (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-base hover:bg-accent">
                <Icon className="size-5 text-primary" /> {l.label}
              </Link>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
