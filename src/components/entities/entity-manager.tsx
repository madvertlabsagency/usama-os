"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Plus, Search, Trash2 } from "lucide-react";
import { deleteEntityAction, saveEntityAction } from "@/app/actions/entities";
import { report } from "@/components/feedback";
import { BusinessLogo } from "@/components/biz/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/misc";
import { getDef, type EntityDef, type FieldDef } from "@/lib/entities/defs";
import { labelOf } from "@/lib/constants";
import { formatDate, formatInstant } from "@/lib/dates";
import { cn, truncate } from "@/lib/utils";

export type EntityRow = Record<string, unknown> & { id: string };
export type RefOpts = Partial<Record<string, { id: string; name: string; businessId?: string | null }[]>>;
export type BrandMap = Record<string, { name: string; accentColor: string; secondaryColor: string | null; logoAssetId: string | null }>;

function toLocalInput(v: unknown, tz: string) {
  if (!v) return "";
  const d = new Date(v as string);
  if (Number.isNaN(d.getTime())) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function FieldInput({ f, value, refs, tz, fixedBusinessId }: { f: FieldDef; value: unknown; refs: RefOpts; tz: string; fixedBusinessId?: string | null }) {
  const name = f.name;
  const dv = value ?? f.default ?? "";
  switch (f.type) {
    case "textarea":
      return <Textarea name={name} defaultValue={String(dv ?? "")} rows={name === "body" || name === "steps" || name === "content" ? 8 : 3} required={f.required} placeholder={f.placeholder} />;
    case "date":
      return <Input type="date" name={name} defaultValue={String(dv ?? "")} required={f.required} />;
    case "datetime":
      return <Input type="datetime-local" name={name} defaultValue={toLocalInput(value, tz)} required={f.required} />;
    case "number":
      return <Input type="number" step="any" name={name} defaultValue={dv === null ? "" : String(dv)} required={f.required} />;
    case "int":
      return <Input type="number" step={1} min={0} name={name} defaultValue={dv === null ? "" : String(dv)} />;
    case "percent":
      return <Input type="number" step={5} min={0} max={100} name={name} defaultValue={String(dv ?? 0)} />;
    case "rating":
      return (
        <Select name={name} defaultValue={String(dv ?? 3)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} — {["Just heard of it", "Basic", "Understand it", "Can apply it", "Can teach it"][n - 1]}
            </option>
          ))}
        </Select>
      );
    case "select":
      return (
        <Select name={name} defaultValue={String(dv ?? "")} required={f.required}>
          {f.default === undefined && !f.required && !(f.options ?? []).some((o) => o[0] === "") ? <option value="">Not set</option> : null}
          {(f.options ?? []).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      );
    case "boolean":
      return <Checkbox name={name} defaultChecked={Boolean(value ?? f.default)} label={f.label} />;
    case "tags":
      return <Input name={name} defaultValue={Array.isArray(dv) ? dv.join(", ") : String(dv ?? "")} placeholder="Comma separated" />;
    case "url":
      return <Input type="url" name={name} defaultValue={String(dv ?? "")} placeholder="https://" />;
    case "ref": {
      const opts = refs[f.ref!] ?? [];
      const def = (value as string | null) ?? (f.ref === "business" ? (fixedBusinessId ?? "") : "");
      return (
        <Select name={name} defaultValue={def ?? ""} required={f.required}>
          {!f.required ? <option value="">None</option> : <option value="">Choose…</option>}
          {opts.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
      );
    }
    case "refs": {
      const opts = refs[f.ref!] ?? [];
      const selected = new Set((value as string[] | null) ?? (fixedBusinessId ? [fixedBusinessId] : []));
      return (
        <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border border-border p-2.5">
          {opts.map((o) => (
            <Checkbox key={o.id} name={`${name}[]`} value={o.id} defaultChecked={selected.has(o.id)} label={o.name} />
          ))}
        </div>
      );
    }
    default:
      return <Input name={name} defaultValue={String(dv ?? "")} required={f.required} maxLength={f.max} placeholder={f.placeholder} />;
  }
}

export function EntityForm({
  def,
  row,
  refs,
  tz,
  fixedBusinessId,
  onDone,
  extraValues,
}: {
  def: EntityDef;
  row: EntityRow | null;
  refs: RefOpts;
  tz: string;
  fixedBusinessId?: string | null;
  onDone: () => void;
  extraValues?: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <form
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        for (const [k, v] of Object.entries(extraValues ?? {})) fd.set(k, v);
        start(async () => {
          const res = await saveEntityAction(def.key, row?.id ?? null, fd);
          if (report(res, { undo: !row ? false : true })) {
            onDone();
            router.refresh();
          }
        });
      }}
    >
      {def.confidentialHint ? <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Confidential client information stays private. Founder OS never suggests sharing it without your explicit permission.</p> : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {def.fields.map((f) =>
          f.type === "boolean" ? (
            <div key={f.name} className={cn("flex items-end pb-2", f.wide && "sm:col-span-2")}>
              <FieldInput f={f} value={row?.[f.name]} refs={refs} tz={tz} fixedBusinessId={fixedBusinessId} />
            </div>
          ) : (
            <Field key={f.name} label={f.label + (f.required ? "" : "")} hint={f.hint} className={cn(f.wide && "sm:col-span-2")}>
              <FieldInput f={f} value={row?.[f.name]} refs={refs} tz={tz} fixedBusinessId={fixedBusinessId} />
            </Field>
          ),
        )}
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : row ? "Save" : `Add ${def.singular}`}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {row ? (
          <Button
            variant="ghost"
            className="ml-auto text-danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteEntityAction(def.key, row.id);
                if (report(res)) {
                  onDone();
                  router.refresh();
                }
              })
            }
          >
            <Trash2 /> Delete
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function metaText(f: FieldDef, v: unknown, refs: RefOpts, tz: string): string | null {
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return null;
  switch (f.type) {
    case "select":
      return labelOf(f.options ?? [], String(v));
    case "date":
      return `${f.label}: ${formatDate(String(v))}`;
    case "datetime":
      return formatInstant(v as string, tz);
    case "ref":
      return (refs[f.ref!] ?? []).find((o) => o.id === v)?.name ?? null;
    case "refs":
      return (v as string[]).map((id) => (refs[f.ref!] ?? []).find((o) => o.id === id)?.name).filter(Boolean).join(", ") || null;
    case "boolean":
      return v ? f.label : null;
    case "tags":
      return (v as string[]).map((t) => `#${t}`).join(" ");
    case "percent":
      return `${v}%`;
    case "rating":
      return `Understanding ${v}/5`;
    case "number":
      return f.name === "amount" ? null : `${f.label}: ${v}`;
    case "url":
      return null;
    default:
      return String(v);
  }
}

export function EntityManager({
  defKey,
  rows,
  refs,
  tz,
  brands = {},
  businessId,
  layout = "cards",
  title,
  hideHeader = false,
}: {
  defKey: string;
  rows: EntityRow[];
  refs: RefOpts;
  tz: string;
  brands?: BrandMap;
  businessId?: string | null;
  layout?: "cards" | "list";
  title?: string;
  hideHeader?: boolean;
}) {
  const def = getDef(defKey);
  const [editing, setEditing] = React.useState<EntityRow | "new" | null>(null);
  const initialQ = useSearchParams().get("q") ?? "";
  const [q, setQ] = React.useState(initialQ);
  const [status, setStatus] = React.useState<string>("");
  const [biz, setBiz] = React.useState<string>("");
  const statusField = def.statusField ? def.fields.find((f) => f.name === def.statusField) : undefined;
  const hasBusiness = def.fields.some((f) => f.ref === "business" && f.type === "ref");
  const bodyFields = def.fields.filter((f) => f.body);
  const metaFields = def.fields.filter((f) => f.meta && f.name !== def.statusField && f.ref !== "business");

  const filtered = rows.filter((r) => {
    if (status && String(r[def.statusField!]) !== status) return false;
    if (biz && r.businessId !== biz) return false;
    if (q) {
      const hay = def.fields.map((f) => (typeof r[f.name] === "string" ? (r[f.name] as string) : "")).join(" ").toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div>
      {!hideHeader ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {title ? <h2 className="mr-2 text-[15px] font-semibold">{title}</h2> : null}
          <div className="relative min-w-40 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${def.title.toLowerCase()}`} className="h-8 pl-8" aria-label="Search" />
          </div>
          {statusField ? (
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-auto" aria-label="Filter by status">
              <option value="">All statuses</option>
              {(statusField.options ?? []).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          ) : null}
          {hasBusiness && !businessId && (refs.business?.length ?? 0) > 1 ? (
            <Select value={biz} onChange={(e) => setBiz(e.target.value)} className="h-8 w-auto" aria-label="Filter by business">
              <option value="">All businesses</option>
              {(refs.business ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Button size="sm" className="ml-auto" onClick={() => setEditing("new")}>
            <Plus /> New {def.singular}
          </Button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState title={rows.length ? "Nothing matches these filters" : def.empty} action={!rows.length ? <Button size="sm" onClick={() => setEditing("new")}><Plus /> New {def.singular}</Button> : undefined} />
      ) : (
        <div className={cn(layout === "cards" ? "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" : "glass divide-y divide-border overflow-hidden rounded-2xl")}>
          {filtered.map((r) => {
            const brand = r.businessId ? brands[r.businessId as string] : undefined;
            const st = statusField ? labelOf(statusField.options ?? [], String(r[statusField.name] ?? "")) : null;
            const metas = metaFields.map((f) => metaText(f, r[f.name], refs, tz)).filter(Boolean) as string[];
            const body = bodyFields.map((f) => r[f.name]).find((v) => typeof v === "string" && v.trim()) as string | undefined;
            const url = def.fields.find((f) => f.type === "url") ? (r[def.fields.find((f) => f.type === "url")!.name] as string | null) : null;
            const amount = def.key === "transaction" ? `${r.kind === "income" ? "+" : "−"}${r.currency} ${Number(r.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : null;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setEditing(r)}
                className={cn("text-left transition-colors", layout === "cards" ? "glass sheen flex flex-col gap-2 rounded-2xl p-4 hover:-translate-y-0.5" : "flex w-full items-start gap-3 px-4 py-3 hover:bg-muted")}
              >
                <div className="flex w-full items-start gap-2.5">
                  {brand ? <BusinessLogo business={brand} size="sm" /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13.5px] font-medium">{String(r[def.titleField] ?? "Untitled")}</span>
                      {amount ? <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums", r.kind === "income" ? "text-emerald-400" : "")}>{amount}</span> : null}
                    </div>
                    {brand ? <div className="text-[11.5px] text-muted-foreground">{brand.name}</div> : null}
                  </div>
                </div>
                {body ? <p className={cn("text-[12.5px] whitespace-pre-line text-muted-foreground", layout === "cards" ? "line-clamp-4" : "line-clamp-2")}>{truncate(body, 400)}</p> : null}
                <div className="flex flex-wrap items-center gap-1.5">
                  {st ? <Badge tone="primary">{st}</Badge> : null}
                  {metas.map((m, i) => (
                    <Badge key={i} tone="neutral">
                      {m}
                    </Badge>
                  ))}
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline">
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent title={editing === "new" ? `New ${def.singular}` : `Edit ${def.singular}`} side="right">
          {editing !== null ? (
            <EntityForm key={editing === "new" ? "new" : editing.id} def={def} row={editing === "new" ? null : editing} refs={refs} tz={tz} fixedBusinessId={businessId} onDone={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
