import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Car, CheckCircle2, Clock, Euro, Lock, Package, Wrench } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/shared/PageHeader";
import { PriorityBadge, TaskStatusBadge, VehicleStatusBadge } from "@/components/shared/StatusBadge";
import { useApp } from "@/lib/store";
import { dashboardKpis, isTaskDone, nextSteps, progress, vehicleCosts } from "@/lib/kpi";
import { dateTime, eur, num } from "@/lib/labels";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Dashboard – ImportFUX" }, { name: "description", content: "Kennzahlen aller Fahrzeugumrüstungen auf einen Blick." },
    { property: "og:title", content: "Dashboard – ImportFUX" }, { property: "og:description", content: "Kennzahlen aller Fahrzeugumrüstungen auf einen Blick." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

function Kpi({ icon: Icon, label, value, hint, tone }: { icon: typeof Car; label: string; value: string; hint?: string; tone?: "primary" }) {
  return (
    <Card className={tone === "primary" ? "border-primary/40 shadow-glow" : ""}>
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-1 font-mono text-2xl font-semibold">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <Icon className={`size-5 shrink-0 ${tone === "primary" ? "text-primary" : "text-muted-foreground"}`} />
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const data = useApp();
  const k = dashboardKpis(data);
  const chart = data.vehicles.map((v) => ({ name: `${v.brand.replace("Mercedes-Benz", "MB")} ${v.model}`, fortschritt: progress(data.tasks.filter((t) => t.vehicleId === v.id)) }));
  const urgent = data.tasks.filter((t) => !isTaskDone(t) && (t.priority === "kritisch" || t.priority === "hoch")).slice(0, 6);
  const recent = data.history.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  const vName = (id: string) => { const v = data.vehicles.find((x) => x.id === id); return v ? `${v.brand} ${v.model}` : "–"; };

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Alle Werte werden live aus den Fahrzeugakten berechnet." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Car} label="Fahrzeuge" value={String(k.vehicles)} hint={`${k.active} aktiv`} />
        <Kpi icon={CheckCircle2} label="Ø Fortschritt" value={`${k.avgProgress} %`} tone="primary" />
        <Kpi icon={Wrench} label="Offene Aufgaben" value={String(k.openTasks)} hint={`${k.toCheck} zu prüfen`} />
        <Kpi icon={AlertTriangle} label="Hoch/Kritisch" value={String(k.critical)} hint={`${k.blocked} blockiert`} />
        <Kpi icon={Euro} label="Gesamtkosten" value={eur(k.totalCost)} />
        <Kpi icon={Clock} label="Zeit Soll / Ist" value={`${num(k.plannedHours)} / ${num(k.actualHours)} h`} />
        <Kpi icon={Package} label="Teile offen" value={String(k.partsOpen)} hint="angefragt oder bestellt" />
        <Kpi icon={Lock} label="Codierung fehlgeschl." value={String(k.codingsFailed)} />
      </div>

      <Card className="mt-6">
        <CardHeader className="pb-2"><CardTitle className="text-base">Nächste Schritte je Fahrzeug</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {data.vehicles.map((v) => {
            const steps = nextSteps(data.tasks.filter((t) => t.vehicleId === v.id), data.tasks);
            return (
              <div key={v.id} className="min-w-0 rounded-md border p-3">
                <Link to="/fahrzeuge/$id" params={{ id: v.id }} search={{ tab: "aufgaben" }} className="block truncate text-sm font-medium hover:text-primary">{v.brand} {v.model}</Link>
                <ol className="mt-2 grid gap-1.5">
                  {steps.map((t, i) => <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs"><span className="font-mono text-muted-foreground">{i + 1}.</span><span className="truncate">{t.title}</span><PriorityBadge s={t.priority} /></li>)}
                  {steps.length === 0 && <li className="text-xs text-muted-foreground">Keine freien Aufgaben – alles erledigt oder blockiert.</li>}
                </ol>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Fortschritt je Fahrzeug</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval={0} />
                <YAxis domain={[0, 100]} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} unit="%" />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 }} formatter={(v) => [`${String(v)} %`, "Fortschritt"]} />
                <Bar dataKey="fortschritt" fill="var(--primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader className="pb-2"><CardTitle className="text-base">Letzte Aktivität</CardTitle></CardHeader>
          <CardContent className="grid min-w-0 gap-3">
            {recent.map((h) => (
              <div key={h.id} className="min-w-0 text-sm">
                <p className="truncate">{h.text}</p>
                <p className="text-xs text-muted-foreground">{vName(h.vehicleId)} · {dateTime(h.at)}</p>
              </div>
            ))}
            {recent.length === 0 && <p className="text-sm text-muted-foreground">Noch keine Aktivität.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Fahrzeuge</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {data.vehicles.map((v) => {
              const p = progress(data.tasks.filter((t) => t.vehicleId === v.id));
              return (
                <Link key={v.id} to="/fahrzeuge/$id" params={{ id: v.id }} className="rounded-md border p-3 transition-colors hover:border-primary/50 hover:bg-accent/40">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <div className="min-w-0"><p className="truncate font-medium">{v.brand} {v.model}</p>
                      <p className="truncate text-xs text-muted-foreground">{v.year ?? "–"} · {v.chassis || "Baureihe offen"} · {eur(vehicleCosts(data, v.id).total)}</p></div>
                    <VehicleStatusBadge s={v.status} />
                  </div>
                  <div className="mt-2 flex items-center gap-2"><Progress value={p} className="h-1.5" /><span className="w-10 text-right font-mono text-xs">{p} %</span></div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Dringende Aufgaben</CardTitle></CardHeader>
          <CardContent className="grid gap-2">
            {urgent.map((t) => (
              <Link key={t.id} to="/fahrzeuge/$id" params={{ id: t.vehicleId }} search={{ tab: "aufgaben" }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border p-2.5 hover:bg-accent/40">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{t.title}</p><p className="truncate text-xs text-muted-foreground">{vName(t.vehicleId)}</p></div>
                <TaskStatusBadge s={t.status} />
              </Link>
            ))}
            {urgent.length === 0 && <p className="text-sm text-muted-foreground">Keine offenen Aufgaben mit hoher Priorität.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
