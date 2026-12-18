import type { Metadata } from "next";
import Link from "next/link";
import { Award, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";

export const metadata: Metadata = { title: "My certificates" };

export default async function CertificatesPage() {
  const user = await requireUser();
  const certificates = await db.certificate.findMany({
    where: { userId: user.id, revokedAt: null },
    orderBy: { issuedAt: "desc" },
    select: { id: true, verificationCode: true, courseTitle: true, issuedAt: true },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">My certificates</h1>
      {certificates.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <Award className="size-10 text-muted-foreground" />
          <p className="font-medium">No certificates yet</p>
          <p className="text-sm text-muted-foreground">Finish every lesson and pass every quiz in a course to earn one.</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {certificates.map((c) => (
            <li key={c.id} className="flex items-center gap-4 rounded-xl border p-5">
              <Award className="size-10 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <Link href={`/verify/${c.verificationCode}`} className="font-semibold hover:text-primary">
                  {c.courseTitle}
                </Link>
                <p className="text-sm text-muted-foreground">
                  Issued {c.issuedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                  <span className="font-mono">{c.verificationCode}</span>
                </p>
              </div>
              <Button variant="outline" size="icon" asChild>
                <a href={`/api/certificates/${c.verificationCode}/pdf`} target="_blank" rel="noopener" aria-label="Download PDF">
                  <Download />
                </a>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
