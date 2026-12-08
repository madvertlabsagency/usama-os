"use client";
import { useActionState } from "react";
import { loginAction, setupAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/input";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="glass sheen space-y-4 rounded-2xl p-6">
      <input type="hidden" name="next" value={next ?? "/"} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SetupForm({ needsToken }: { needsToken: boolean }) {
  const [state, action, pending] = useActionState(setupAction, undefined);
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Karachi";
  return (
    <form action={action} className="glass sheen space-y-4 rounded-2xl p-6">
      <p className="text-sm text-muted-foreground">Create the owner account for this Founder OS. Only one account can be created here.</p>
      <Field label="Your name">
        <Input name="name" autoComplete="name" required defaultValue="Usama Abbas Dahri" />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint="At least 10 characters.">
        <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Timezone">
        <Input name="timezone" defaultValue={tz || "Asia/Karachi"} required />
      </Field>
      {needsToken ? (
        <Field label="Setup token" hint="The SETUP_TOKEN value configured on the server.">
          <Input name="token" type="password" required />
        </Field>
      ) : null}
      <Checkbox name="seed" defaultChecked label="Set up my businesses, vision areas and Mission 90 from my business context" />
      {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Creating your workspace…" : "Create account"}
      </Button>
    </form>
  );
}
