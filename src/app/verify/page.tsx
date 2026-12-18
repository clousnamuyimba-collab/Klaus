import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeVerificationCode } from "@/lib/certificates/code";

export const metadata: Metadata = { title: "Verify a certificate" };

async function verify(formData: FormData) {
  "use server";
  const code = normalizeVerificationCode(String(formData.get("code") ?? ""));
  redirect(code ? `/verify/${code}` : "/verify?invalid=1");
}

export default async function VerifyIndexPage({ searchParams }: { searchParams: Promise<{ invalid?: string }> }) {
  const { invalid } = await searchParams;
  return (
    <div className="space-y-6 text-center">
      <ShieldCheck className="mx-auto size-12 text-primary" />
      <h1 className="text-3xl font-bold">Verify a certificate</h1>
      <p className="text-muted-foreground">Enter the code printed on the certificate, for example LH-7K3Q-9XWD-2M4P.</p>
      <form action={verify} className="mx-auto flex max-w-md gap-2">
        <Input name="code" placeholder="LH-XXXX-XXXX-XXXX" required className="font-mono uppercase" aria-label="Certificate code" />
        <Button type="submit">Verify</Button>
      </form>
      {invalid && <p className="text-sm text-destructive">That doesn&apos;t look like a valid certificate code.</p>}
    </div>
  );
}
