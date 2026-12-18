import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { createElement } from "react";
import { CertificateDocument, type CertificateData } from "@/components/certificates/certificate-document";
import { absoluteUrl } from "@/lib/utils";
import { siteConfig } from "@/config/site";

export async function renderCertificatePdf(cert: {
  recipientName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: Date;
  verificationCode: string;
}) {
  const verifyUrl = absoluteUrl(`/verify/${cert.verificationCode}`);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 0, width: 300, errorCorrectionLevel: "M" });
  const data: CertificateData = {
    ...cert,
    verifyUrl: verifyUrl.replace(/^https?:\/\//, ""),
    qrDataUrl,
    issuerName: process.env.CERTIFICATE_ISSUER_NAME || siteConfig.name,
  };
  return renderToBuffer(createElement(CertificateDocument, data) as Parameters<typeof renderToBuffer>[0]);
}
