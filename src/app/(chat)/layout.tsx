import { SiteHeader } from "@/components/shared/site-header";
import { requireUser } from "@/lib/auth/rbac";

export default async function ChatRootLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="flex h-dvh flex-col">
      <SiteHeader />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
