"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LEVEL_LABELS } from "@/config/site";
import { SUPPORTED_CURRENCIES } from "@/lib/utils";
import type { CourseDetailsInput } from "@/lib/validations/studio";
import { updateCourseDetails } from "@/server/actions/studio";

type Props = { courseId: string; categories: { id: string; name: string }[]; initial: CourseDetailsInput };

export function CourseDetailsForm({ courseId, categories, initial }: Props) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof CourseDetailsInput>(key: K, value: CourseDetailsInput[K]) => setValues((v) => ({ ...v, [key]: value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateCourseDetails(courseId, values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.message);
        return;
      }
      setErrors({});
      toast.success("Course saved");
      router.refresh();
    });
  };

  const err = (k: string) => errors[k]?.[0] && <p className="text-sm text-destructive">{errors[k]![0]}</p>;

  return (
    <form onSubmit={save} className="space-y-6">
      <Field label="Title" htmlFor="title">
        <Input id="title" value={values.title} onChange={(e) => set("title", e.target.value)} maxLength={120} required />
        {err("title")}
      </Field>
      <Field label="Subtitle" htmlFor="subtitle" hint="One sentence that sells the course.">
        <Input id="subtitle" value={values.subtitle} onChange={(e) => set("subtitle", e.target.value)} maxLength={200} />
      </Field>
      <Field label="Description" htmlFor="description">
        <Textarea id="description" rows={8} value={values.description} onChange={(e) => set("description", e.target.value)} />
      </Field>

      <div className="grid gap-6 sm:grid-cols-3">
        <Field label="Category">
          <Select value={values.categoryId ?? ""} onValueChange={(v) => set("categoryId", v)}>
            <SelectTrigger className="w-full" aria-label="Category">
              <SelectValue placeholder="Choose…" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Level">
          <Select value={values.level} onValueChange={(v) => set("level", v as CourseDetailsInput["level"])}>
            <SelectTrigger className="w-full" aria-label="Level">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(LEVEL_LABELS).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Language code" htmlFor="language" hint="e.g. en, fr, sw">
          <Input id="language" value={values.language} onChange={(e) => set("language", e.target.value)} maxLength={10} />
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <Field label="Price" htmlFor="price" hint="0 makes the course free.">
          <Input
            id="price"
            type="number"
            min={0}
            step="0.01"
            value={String(values.price)}
            onChange={(e) => set("price", e.target.value === "" ? 0 : Number(e.target.value))}
          />
          {err("price")}
        </Field>
        <Field label="Currency">
          <Select value={values.currency} onValueChange={(v) => set("currency", v as CourseDetailsInput["currency"])}>
            <SelectTrigger className="w-full" aria-label="Currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SUPPORTED_CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="flex items-center gap-3 pt-7">
          <Switch
            id="sub"
            checked={values.includedInSubscription}
            onCheckedChange={(v) => set("includedInSubscription", v)}
          />
          <Label htmlFor="sub" className="font-normal">
            Included in subscription
          </Label>
        </div>
      </div>

      <Field label="What learners will learn" htmlFor="outcomes" hint="One per line.">
        <Textarea
          id="outcomes"
          rows={4}
          value={(values.learningOutcomes ?? []).join("\n")}
          onChange={(e) => set("learningOutcomes", e.target.value.split("\n"))}
        />
      </Field>
      <Field label="Requirements" htmlFor="requirements" hint="One per line.">
        <Textarea
          id="requirements"
          rows={3}
          value={(values.requirements ?? []).join("\n")}
          onChange={(e) => set("requirements", e.target.value.split("\n"))}
        />
      </Field>

      <Button type="submit" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" />} Save changes
      </Button>
    </form>
  );
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
