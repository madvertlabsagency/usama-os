"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { logTimeAction } from "@/app/actions/planning";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";

export function LogTimeForm({ businesses, today }: { businesses: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const ref = React.useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="grid grid-cols-2 gap-3 sm:grid-cols-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const h = Number(fd.get("hours") || 0);
        const m = Number(fd.get("mins") || 0);
        fd.set("minutes", String(Math.round(h * 60 + m)));
        fd.delete("hours");
        fd.delete("mins");
        start(async () => {
          const res = await logTimeAction(fd);
          if (report(res)) {
            ref.current?.reset();
            router.refresh();
          }
        });
      }}
    >
      <div className="col-span-2">
        <Field label="Business">
          <Select name="businessId" defaultValue="">
            <option value="">General / none</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Hours">
        <Input name="hours" type="number" min={0} max={16} step={1} defaultValue={0} />
      </Field>
      <Field label="Minutes">
        <Input name="mins" type="number" min={0} max={59} step={5} defaultValue={30} />
      </Field>
      <Field label="Date">
        <Input name="date" type="date" defaultValue={today} max={today} />
      </Field>
      <Field label="Kind">
        <Select name="kind" defaultValue="work">
          <option value="work">Work</option>
          <option value="meeting">Meeting</option>
          <option value="learning">Learning</option>
          <option value="admin">Admin</option>
        </Select>
      </Field>
      <div className="col-span-2 sm:col-span-5">
        <Field label="What did you work on?">
          <Input name="description" placeholder="Optional" />
        </Field>
      </div>
      <div className="col-span-2 flex items-end sm:col-span-1">
        <Button type="submit" disabled={pending} className="w-full">
          Log time
        </Button>
      </div>
    </form>
  );
}
