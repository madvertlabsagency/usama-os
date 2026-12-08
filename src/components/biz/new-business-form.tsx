"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { createBusinessAction } from "@/app/actions/businesses";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { LIFECYCLE_STAGES, PRIORITIES } from "@/lib/constants";

const EVALUATION: [string, string][] = [
  ["problem", "What problem does it solve, and for whom?"],
  ["advantage", "What unfair advantage do you have here?"],
  ["capacity", "Where will the hours come from? What will you stop or slow down?"],
  ["cost", "What will it cost to reach the first milestone?"],
  ["kill", "What result by when would tell you to stop?"],
];

export function NewBusinessForm() {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await createBusinessAction(fd);
          if (report(res) && res.data) router.push(`/b/${res.data.slug}`);
        });
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Basics</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name">
            <Input name="name" required autoFocus />
          </Field>
          <Field label="Website">
            <Input name="website" placeholder="Optional" />
          </Field>
          <Field label="Relationship">
            <Select name="relationship" defaultValue="owned">
              <option value="owned">I own it</option>
              <option value="consultancy">Consultancy</option>
              <option value="client">Client work</option>
              <option value="future">Future idea</option>
            </Select>
          </Field>
          <Field label="Your role">
            <Input name="role" placeholder="Founder, Partner, Consultant…" />
          </Field>
          <Field label="Stage">
            <Select name="lifecycleStage" defaultValue="planning">
              {LIFECYCLE_STAGES.filter(([k]) => k !== "archived").map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" hint="Leave as Not set until you are sure">
            <Select name="priority" defaultValue="">
              <option value="">Not set</option>
              {PRIORITIES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="What it does">
              <Textarea name="description" rows={2} />
            </Field>
          </div>
          <Field label="Target markets" hint="Comma separated">
            <Input name="targetMarkets" />
          </Field>
          <div className="flex items-end gap-3">
            <Field label="Brand colour">
              <Input name="accentColor" type="color" defaultValue="#6366f1" className="h-10 w-20 p-1" />
            </Field>
            <Field label="Second colour">
              <Input name="secondaryColor" type="color" defaultValue="#22d3ee" className="h-10 w-20 p-1" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Checkbox name="isConfidential" label="Confidential (client or consultancy material)" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Why</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3">
          <Field label="Why are you starting this?">
            <Textarea name="whyStarted" rows={2} />
          </Field>
          <Field label="What does success look like?">
            <Textarea name="whySuccess" rows={2} />
          </Field>
          <Field label="What opportunity do you see?">
            <Textarea name="whyOpportunity" rows={2} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Honest evaluation (optional)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3">
          <p className="text-xs text-muted-foreground">A new venture competes with the ones you already run. These answers are saved with its WHY so you can revisit them.</p>
          {EVALUATION.map(([k, l]) => (
            <Field key={k} label={l}>
              <Textarea name={`eval_${k}`} rows={2} />
            </Field>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Starting point</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3">
          <Field label="Where does it stand today?">
            <Textarea name="whereNow" rows={2} />
          </Field>
          <Field label="Next step">
            <Input name="nextStep" />
          </Field>
          <Field label="First milestones" hint="One per line — added as proposed milestones">
            <Textarea name="initialMilestones" rows={3} />
          </Field>
          <Checkbox name="useTemplateFolders" label="Create standard project folders (Brand, Website, Marketing, Operations, Finance)" />
        </CardContent>
      </Card>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creating…" : "Create business"}
      </Button>
    </form>
  );
}
