import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck, Download, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { normalizeVerificationCode } from "@/lib/certificates/code";
import { getCertificateByCode } from "@/server/services/certificates";
import { getCurrentUser } from "@/lib/auth/rbac";
import { LEVEL_LABELS, siteConfig } from "@/config/site";
import { formatDuration } from "@/lib/utils";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = normalizeVerificationCode((await params).code);
  const cert = code ? await getCertificateByCode(code) : null;
  if (!cert) return { title: "Certificate not found", robots: { index: false } };
  return {
    title: `${cert.recipientName} – ${cert.courseTitle}`,
    description: `Verified certificate of completion issued by ${siteConfig.name}.`,
    robots: { index: false },
  };
}

export default async function VerifyCertificatePage({ params }: Props) {
  const raw = (await params).code;
  const code = normalizeVerificationCode(raw);
  if (!code) notFound();
  if (code !== raw) redirect(`/verify/${code}`);

  const [cert, viewer] = await Promise.all([getCertificateByCode(code), getCurrentUser()]);
  if (!cert) notFound();

  const revoked = !!cert.revokedAt;
  const isOwner = viewer?.id === cert.userId;
  const shareUrl = `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(cert.courseTitle)}&organizationName=${encodeURIComponent(siteConfig.name)}&issueYear=${cert.issuedAt.getFullYear()}&issueMonth=${cert.issuedAt.getMonth() + 1}&certId=${cert.verificationCode}`;

  return (
    <div className="space-y-8">
      <div
        className={`flex items-center gap-3 rounded-xl border p-4 ${revoked ? "border-destructive/40 bg-destructive/5" : "border-success/40 bg-success/5"}`}
      >
        {revoked ? <ShieldAlert className="size-8 shrink-0 text-destructive" /> : <BadgeCheck className="size-8 shrink-0 text-success" />}
        <div>
          <p className="font-semibold">{revoked ? "This certificate has been revoked" : "Verified certificate"}</p>
          <p className="text-sm text-muted-foreground">
            {revoked
              ? (cert.revokeReason ?? "It is no longer valid.")
              : `${siteConfig.name} confirms this certificate is genuine.`}
          </p>
        </div>
      </div>

      <div className="rounded-xl border p-8 text-center shadow-sm">
        <p className="text-sm tracking-widest text-primary uppercase">Certificate of completion</p>
        <p className="mt-6 text-sm text-muted-foreground">Awarded to</p>
        <p className="mt-1 font-serif text-3xl font-bold">{cert.recipientName}</p>
        <p className="mt-6 text-sm text-muted-foreground">for completing</p>
        <p className="mt-1 text-xl font-semibold">{cert.courseTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Taught by {cert.instructorName} · {LEVEL_LABELS[cert.course.level]} · {formatDuration(cert.course.durationSeconds)}
        </p>
        <dl className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Issued</dt>
            <dd className="font-medium">{cert.issuedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Certificate ID</dt>
            <dd className="font-mono font-medium">{cert.verificationCode}</dd>
          </div>
        </dl>
      </div>

      {!revoked && (
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <a href={`/api/certificates/${cert.verificationCode}/pdf`} target="_blank" rel="noopener">
              <Download /> Download PDF
            </a>
          </Button>
          {isOwner && (
            <Button variant="outline" asChild>
              <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                Add to LinkedIn
              </a>
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href={`/courses/${cert.course.slug}`}>View the course</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
