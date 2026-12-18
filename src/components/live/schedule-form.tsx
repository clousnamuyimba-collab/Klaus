"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { scheduleLiveClass } from "@/server/actions/live";

function defaultStart() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleForm({ groups, defaultGroupId, startNow }: { groups: { id: string; name: string }[]; defaultGroupId?: string; startNow: boolean }) {
  const [state, action, pending] = useActionState(scheduleLiveClass, undefined);
  const [start] = useState(defaultStart);
  const [isOpen, setIsOpen] = useState(true);

  return (
    <form
      action={(fd) => {
        // Send the start time with the browser's time zone, so 9:00 means 9:00 where the teacher is.
        const local = fd.get("startsLocal") as string | null;
        if (local) fd.set("startsAt", new Date(local).toISOString());
        else fd.set("startsAt", new Date().toISOString());
        fd.set("isOpen", String(isOpen));
        return action(fd);
      }}
      className="space-y-5 rounded-xl border p-6"
    >
      {startNow && <input type="hidden" name="startNow" value="true" />}
      <div className="space-y-2">
        <Label htmlFor="title">Class title</Label>
        <Input id="title" name="title" placeholder="e.g. Week 3 revision — fractions" required minLength={3} maxLength={120} autoFocus />
      </div>
      {!startNow && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="startsLocal">Date and time</Label>
            <Input id="startsLocal" name="startsLocal" type="datetime-local" defaultValue={start} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="duration">Length</Label>
            <select id="duration" name="durationMinutes" defaultValue="60" className="h-9 w-full rounded-md border bg-background px-3 text-sm">
              {[30, 45, 60, 90, 120, 180].map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? "s" : ""}`}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {startNow && <input type="hidden" name="durationMinutes" value="60" />}
      {groups.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="group">Announce in a chat group (optional)</Label>
          <select id="group" name="groupId" defaultValue={defaultGroupId ?? ""} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
            <option value="">No group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="description">Notes for learners (optional)</Label>
        <Textarea id="description" name="description" rows={3} maxLength={2000} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <Switch checked={isOpen} onCheckedChange={setIsOpen} className="mt-0.5" />
        <span>
          <span className="font-medium">Anyone with the link can join</span>
          <span className="block text-muted-foreground">Turn off to allow only members of the selected group.</span>
        </span>
      </label>
      {state?.error && <p className="text-sm text-destructive" role="alert">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {startNow ? "Start class now" : "Schedule class"}
      </Button>
    </form>
  );
}
