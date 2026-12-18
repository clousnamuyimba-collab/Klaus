import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

/**
 * The certificate PDF (landscape A4). Uses the built-in Helvetica and Times
 * fonts so no font files need to be downloaded at render time.
 */
export type CertificateData = {
  recipientName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: Date;
  verificationCode: string;
  verifyUrl: string;
  qrDataUrl: string;
  issuerName: string;
};

const BLUE = "#1d4ed8";
const INK = "#0f172a";
const MUTED = "#64748b";

const s = StyleSheet.create({
  page: { padding: 28, backgroundColor: "#ffffff", fontFamily: "Helvetica", color: INK },
  frame: { flex: 1, borderWidth: 3, borderColor: BLUE, padding: 6 },
  inner: { flex: 1, borderWidth: 1, borderColor: "#bfdbfe", paddingVertical: 40, paddingHorizontal: 56, alignItems: "center" },
  issuer: { fontSize: 13, letterSpacing: 3, color: BLUE, fontFamily: "Helvetica-Bold", textTransform: "uppercase" },
  title: { marginTop: 26, fontSize: 34, fontFamily: "Times-Bold" },
  presented: { marginTop: 22, fontSize: 12, color: MUTED },
  name: { marginTop: 10, fontSize: 32, fontFamily: "Times-BoldItalic", color: BLUE },
  rule: { marginTop: 6, width: 360, borderBottomWidth: 1, borderBottomColor: "#cbd5e1" },
  body: { marginTop: 18, fontSize: 12, color: MUTED },
  course: { marginTop: 8, fontSize: 20, fontFamily: "Helvetica-Bold", textAlign: "center", maxWidth: 560 },
  footer: { position: "absolute", bottom: 36, left: 56, right: 56, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  sigBlock: { width: 200, alignItems: "center" },
  sigLine: { width: 200, borderBottomWidth: 1, borderBottomColor: INK, marginBottom: 6 },
  sigName: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  sigLabel: { fontSize: 9, color: MUTED, marginTop: 2 },
  verify: { alignItems: "center" },
  qr: { width: 74, height: 74 },
  code: { marginTop: 4, fontSize: 9, fontFamily: "Courier-Bold" },
  verifyText: { fontSize: 7, color: MUTED, marginTop: 2 },
});

export function CertificateDocument(d: CertificateData) {
  const date = d.issuedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <Document title={`Certificate – ${d.courseTitle}`} author={d.issuerName} subject={`Certificate ${d.verificationCode}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.frame}>
          <View style={s.inner}>
            <Text style={s.issuer}>{d.issuerName}</Text>
            <Text style={s.title}>Certificate of Completion</Text>
            <Text style={s.presented}>This certifies that</Text>
            <Text style={s.name}>{d.recipientName}</Text>
            <View style={s.rule} />
            <Text style={s.body}>has successfully completed every lesson and assessment of</Text>
            <Text style={s.course}>{d.courseTitle}</Text>

            <View style={s.footer}>
              <View style={s.sigBlock}>
                <View style={s.sigLine} />
                <Text style={s.sigName}>{d.instructorName}</Text>
                <Text style={s.sigLabel}>Instructor</Text>
              </View>
              <View style={s.verify}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
                <Image src={d.qrDataUrl} style={s.qr} />
                <Text style={s.code}>{d.verificationCode}</Text>
                <Text style={s.verifyText}>Verify at {d.verifyUrl}</Text>
              </View>
              <View style={s.sigBlock}>
                <View style={s.sigLine} />
                <Text style={s.sigName}>{date}</Text>
                <Text style={s.sigLabel}>Date issued</Text>
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}
