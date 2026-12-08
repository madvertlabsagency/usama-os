"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { logKpiAction } from "@/app/actions/planning";
import { report } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";

export type KpiData = {
  id: string;
  name: string;
  unit: string | null;
  direction: string;
  targetValue: number | null;
  frequency: string;
  isSuggested: boolean;
  measurements: { date: string; value: number }[];
};

export function KpiPanel({ kpis, today, color }: { kpis: KpiData[]; today: string; color: string }) {
  if (!kpis.length) return <p className="text-sm text-muted-foreground">No KPIs defined. Add KPI definitions below.</p>;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {kpis.map((k) => (
        <KpiCard key={k.id} kpi={k} today={today} color={color} />
      ))}
    </div>
  );
}

function KpiCard({ kpi, today, color }: { kpi: KpiData; today: string; color: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [value, setValue] = React.useState("");
  const [date, setDate] = React.useState(today);
  const last = kpi.measurements.at(-1);
  const prev = kpi.measurements.at(-2);
  const delta = last && prev ? last.value - prev.value : null;
  const good = delta == null ? null : kpi.direction === "decrease" ? delta < 0 : delta > 0;
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium">{kpi.name}</div>
          <div className="text-[11.5px] text-muted-foreground">
            {kpi.frequency} · {kpi.direction === "decrease" ? "lower is better" : "higher is better"}
            {kpi.targetValue != null ? ` · target ${kpi.targetValue}${kpi.unit ? ` ${kpi.unit}` : ""}` : ""}
          </div>
        </div>
        {kpi.isSuggested ? <Badge tone="violet">Suggested</Badge> : null}
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{last ? last.value.toLocaleString("en-US") : "—"}</span>
        <span className="text-xs text-muted-foreground">{kpi.unit}</span>
        {delta != null ? <span className={good ? "text-xs text-emerald-500" : "text-xs text-rose-400"}>{delta > 0 ? "+" : ""}{delta.toLocaleString("en-US")}</span> : null}
      </div>
      <div className="text-[11px] text-muted-foreground">{last ? `Last recorded ${formatDate(last.date)}` : "Not recorded yet — no value is assumed."}</div>
      {kpi.measurements.length > 1 ? (
        <div className="mt-2 h-20">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={kpi.measurements} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <XAxis dataKey="date" hide />
              <YAxis hide domain={["auto", "auto"]} />
              <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} labelFormatter={(d) => formatDate(String(d))} />
              <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value === "") return;
          start(async () => {
            const res = await logKpiAction(kpi.id, { date, value: Number(value), note: "" });
            if (report(res, { success: res.ok && res.data?.improved ? "Recorded — an improvement" : "Value recorded" })) {
              setValue("");
              router.refresh();
            }
          });
        }}
      >
        <Input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Actual value" aria-label={`${kpi.name} value`} className="h-8" />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" className="h-8 w-36" />
        <Button size="sm" type="submit" disabled={pending}>
          Record
        </Button>
      </form>
    </div>
  );
}
