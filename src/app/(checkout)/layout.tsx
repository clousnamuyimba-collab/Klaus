import { SiteHeader } from "@/components/shared/site-header";
import { requireUser } from "@/lib/auth/rbac";

export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
