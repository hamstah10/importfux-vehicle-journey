import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/shared/PageHeader";
import { useApp } from "@/lib/store";
import { isTaskDone } from "@/lib/kpi";
import { checkItemLabel, dateTime, diagPhaseLabel, num, priorityLabel, taskStatusLabel } from "@/lib/labels";

export const Route = createFileRoute("/fahrzeuge/$id_/arbeitskarte")({
  head: () => ({ meta: [
    { title: "Arbeitskarte – ImportFUX" }, { name: "description", content: "Druckbare Arbeitskarte mit offenen Aufgaben, Prüfpunkten und Fehlercodes." },
    { property: "og:title", content: "Arbeitskarte – ImportFUX" }, { property: "og:description", content: "Druckbare Arbeitskarte mit offenen Aufgaben, Prüfpunkten und Fehlercodes." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: WorkCard,
});

const Box = () => <span className="inline-block size-3.5 shrink-0 rounded-sm border border-foreground/60" />;

function WorkCard() {
  const { id } = Route.useParams();
  const data = useApp();
  const v = data.vehicles.find((x) => x.id === id);
  if (!v) return <Empty action={<Button asChild variant="outline"><Link to="/fahrzeuge">Zur Fahrzeugliste</Link></Button>}>Fahrzeugakte nicht gefunden.</Empty>;
  const tasks = data.tasks.filter((t) => t.vehicleId === id && !isTaskDone(t));
  const checks = data.checklist.filter((c) => c.vehicleId === id);
  const dtcs = data.dtcs.filter((d) => d.vehicleId === id);
  const ws = data.workspaces.find((w) => w.vehicleId === id);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm"><Link to="/fahrzeuge/$id" params={{ id }}><ArrowLeft className="size-4" />Zur Fahrzeugakte</Link></Button>
        <Button onClick={() => window.print()}><Printer className="size-4" />Drucken</Button>
      </div>
      <article className="grid gap-5 rounded-lg border bg-card p-6 text-sm print:border-0 print:p-0">
        <header className="grid gap-1 border-b pb-3">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">ImportFUX · Arbeitskarte</p>
          <h1 className="text-2xl font-semibold">{v.brand} {v.model}</h1>
          <div className="grid gap-x-6 text-xs sm:grid-cols-3">
            <span>FIN: <b className="font-mono">{v.vin || "________________"}</b></span><span>Baujahr: {v.year ?? "–"}</span><span>Zielmarkt: {v.targetCountry || "–"}</span>
            <span>Arbeitsplan: {ws?.planConfirmed ? "bestätigt" : "nicht bestätigt"}</span><span>Gedruckt: {dateTime(new Date().toISOString())}</span>
          </div>
        </header>
        <section className="break-inside-avoid"><h2 className="mb-2 font-semibold text-primary">Offene Aufgaben ({tasks.length})</h2>
          {tasks.length === 0 ? <p className="italic text-muted-foreground">Keine offenen Aufgaben.</p> : (
            <ul className="grid gap-2">{tasks.map((t) => (
              <li key={t.id} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 border-b border-border/50 pb-2 ${t.parentId ? "pl-6" : ""}`}><Box />
                <div className="min-w-0"><p className="font-medium">{t.title}</p><p className="text-xs text-muted-foreground">{t.category} · {taskStatusLabel[t.status]}{t.notes && ` · ${t.notes}`}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Ist-Zeit: ______ h &nbsp; Bemerkung: ____________________________</p></div>
                <span className="text-xs">{priorityLabel[t.priority]}{t.plannedHours !== null && ` · Soll ${num(t.plannedHours)} h`}</span></li>))}</ul>)}
        </section>
        <section className="break-inside-avoid"><h2 className="mb-2 font-semibold text-primary">Funktionsprüfung</h2>
          {checks.length === 0 ? <p className="italic text-muted-foreground">Keine Prüfpunkte angelegt.</p> : (
            <table className="w-full text-xs"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-1">Bereich</th><th>Prüfpunkt</th><th>Stand</th><th>OK</th><th>Nicht OK</th><th>n. a.</th></tr></thead>
              <tbody>{checks.map((c) => <tr key={c.id} className="border-b border-border/50"><td className="py-1.5">{c.area}</td><td>{c.item}</td><td>{checkItemLabel[c.result]}</td><td><Box /></td><td><Box /></td><td><Box /></td></tr>)}</tbody></table>)}
        </section>
        <section className="break-inside-avoid"><h2 className="mb-2 font-semibold text-primary">Fehlercodes</h2>
          {dtcs.length === 0 ? <p className="italic text-muted-foreground">Keine Fehlercodes erfasst.</p> : (
            <table className="w-full text-xs"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-1">Code</th><th>Zeitpunkt</th><th>Steuergerät</th><th>Beschreibung</th></tr></thead>
              <tbody>{dtcs.map((d) => <tr key={d.id} className="border-b border-border/50"><td className="py-1 font-mono">{d.code}</td><td>{diagPhaseLabel[d.phase]}</td><td>{d.ecu || "–"}</td><td>{d.description || "–"}</td></tr>)}</tbody></table>)}
        </section>
        <footer className="grid gap-6 pt-6 text-xs sm:grid-cols-2"><p className="border-t pt-1">Datum / Unterschrift Techniker</p><p className="border-t pt-1">Datum / Unterschrift Endkontrolle</p></footer>
      </article>
    </div>
  );
}
