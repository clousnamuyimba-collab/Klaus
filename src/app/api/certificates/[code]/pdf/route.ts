import { NextResponse } from "next/server";
import { normalizeVerificationCode } from "@/lib/certificates/code";
import { renderCertificatePdf } from "@/lib/certificates/render";
import { getCertificateByCode } from "@/server/services/certificates";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Certificates are public credentials: anyone with the code can download the
 * PDF, exactly as anyone can see it on the verification page.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeVerificationCode((await params).code);
  if (!code) return NextResponse.json({ error: "Invalid code" }, { status: 400 });

  const cert = await getCertificateByCode(code);
  if (!cert || cert.revokedAt) return NextResponse.json({ error: "Certificate not found" }, { status: 404 });

  const pdf = await renderCertificatePdf(cert);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="certificate-${slugify(cert.courseTitle)}-${cert.verificationCode}.pdf"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
