"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { logLearningSessionAction } from "@/app/actions/learning";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";

export function SessionForm({ courses, today }: { courses: { id: string; title: string }[]; today: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const ref = React.useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="grid grid-cols-2 gap-3 sm:grid-cols-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await logLearningSessionAction(fd);
          if (report(res)) {
            ref.current?.reset();
            router.refresh();
          }
        });
      }}
    >
      <div className="col-span-2">
        <Field label="Course">
          <Select name="courseId" defaultValue="">
            <option value="">General study</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Minutes">
        <Input name="minutes" type="number" min={1} max={960} defaultValue={60} required />
      </Field>
      <Field label="Type">
        <Select name="kind" defaultValue="study">
          <option value="study">Study</option>
          <option value="revision">Revision</option>
          <option value="practice">Practice</option>
          <option value="test">Test</option>
        </Select>
      </Field>
      <Field label="Date">
        <Input name="date" type="date" defaultValue={today} max={today} />
      </Field>
      <div className="col-span-2 sm:col-span-4">
        <Field label="What did you learn?">
          <Input name="notes" placeholder="Optional" />
        </Field>
      </div>
      <div className="col-span-2 flex items-end sm:col-span-1">
        <Button type="submit" disabled={pending} className="w-full">
          Log session
        </Button>
      </div>
    </form>
  );
}
