"use client";

import { useActionState, useState } from "react";
import { CreditCard, Loader2, Lock, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { startCheckout } from "@/server/actions/checkout";

type Props = {
  kind: "course" | "plan";
  id: string;
  priceLabel: string;
  stripeEnabled: boolean;
  flutterwaveEnabled: boolean;
  /** e.g. "MTN or Airtel Mobile Money" for UGX. */
  mobileMoneyLabel: string;
};

export function CheckoutForm({ kind, id, priceLabel, stripeEnabled, flutterwaveEnabled, mobileMoneyLabel }: Props) {
  const [provider, setProvider] = useState<"stripe" | "flutterwave">(flutterwaveEnabled && !stripeEnabled ? "flutterwave" : "stripe");
  const [state, action, isPending] = useActionState(async (_: { error: string } | null, fd: FormData) => startCheckout(fd), null);

  if (!stripeEnabled && !flutterwaveEnabled) {
    return <p className="rounded-md bg-muted p-4 text-sm">Online payments aren&apos;t set up yet. Please check back soon.</p>;
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="provider" value={provider} />

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">Payment method</legend>
        {flutterwaveEnabled && (
          <MethodOption
            selected={provider === "flutterwave"}
            onSelect={() => setProvider("flutterwave")}
            icon={<Smartphone className="size-5" />}
            title="Mobile Money"
            description={`${mobileMoneyLabel}, or card — via Flutterwave`}
          />
        )}
        {stripeEnabled && (
          <MethodOption
            selected={provider === "stripe"}
            onSelect={() => setProvider("stripe")}
            icon={<CreditCard className="size-5" />}
            title="Credit or debit card"
            description="Visa, Mastercard and more — via Stripe"
          />
        )}
      </fieldset>

      {provider === "flutterwave" && (
        <div className="space-y-2">
          <Label htmlFor="phone">Mobile Money number (optional)</Label>
          <Input id="phone" name="phone" type="tel" inputMode="tel" placeholder="+256 7XX XXX XXX" autoComplete="tel" />
          <p className="text-xs text-muted-foreground">You&apos;ll confirm the payment with your PIN on your phone.</p>
        </div>
      )}

      {state?.error && <p className="text-sm text-destructive" role="alert">{state.error}</p>}

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? <Loader2 className="animate-spin" /> : <Lock />} Pay {priceLabel}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        You&apos;ll be taken to a secure payment page. We never see or store your card details or PIN.
      </p>
    </form>
  );
}

function MethodOption(props: { selected: boolean; onSelect: () => void; icon: React.ReactNode; title: string; description: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.selected}
      onClick={props.onSelect}
      className={cn("flex w-full items-center gap-4 rounded-lg border p-4 text-left transition hover:bg-accent", props.selected && "border-primary bg-primary/5 ring-1 ring-primary")}
    >
      <span className="text-primary">{props.icon}</span>
      <span className="flex-1">
        <span className="block font-medium">{props.title}</span>
        <span className="block text-sm text-muted-foreground">{props.description}</span>
      </span>
      <span className={cn("size-4 rounded-full border", props.selected ? "border-[5px] border-primary" : "border-input")} aria-hidden />
    </button>
  );
}
