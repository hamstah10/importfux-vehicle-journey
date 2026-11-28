import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/shared/PageHeader";
import { useApp } from "@/lib/store";
import { isTaskDone, progress, vehicleCosts } from "@/lib/kpi";
import { checkResultLabel, codingResultLabel, date, dateTime, eur, inventoryKindLabel, needLabel, num, priorityLabel, taskStatusLabel, vehicleStatusLabel } from "@/lib/labels";

export const Route = createFileRoute("/fahrzeuge/$id_/bericht")({
  head: () => ({ meta: [
    { title: "Abschlussbericht – ImportFUX" }, { name: "description", content: "Druckbarer Fahrzeugabschlussbericht mit offenen Punkten, Kosten und Prüfergebnissen." },
    { property: "og:title", content: "Abschlussbericht – ImportFUX" }, { property: "og:description", content: "Druckbarer Fahrzeugabschlussbericht mit offenen Punkten, Kosten und Prüfergebnissen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Report,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="break-inside-avoid border-t pt-4 print:pt-2"><h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">{title}</h2>{children}</section>;
}
function T({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (rows.length === 0) return <p className="text-sm italic text-muted-foreground">Keine Einträge.</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-left text-xs">
      <thead><tr className="border-b">{head.map((h) => <th key={h} className="py-1 pr-3 font-medium text-muted-foreground">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-border/50 align-top">{r.map((c, j) => <td key={j} className="py-1 pr-3">{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function Report() {
  const { id } = Route.useParams();
  const data = useApp();
  const v = data.vehicles.find((x) => x.id === id);
  if (!v) return <Empty action={<Button asChild variant="outline"><Link to="/fahrzeuge">Zur Fahrzeugliste</Link></Button>}>Fahrzeugakte nicht gefunden.</Empty>;
  const tasks = data.tasks.filter((t) => t.vehicleId === id);
  const open = tasks.filter((t) => !isTaskDone(t));
  const checks = tasks.filter((t) => t.isFinalCheck);
  const matrix = data.matrix.filter((m) => m.vehicleId === id);
  const matrixOpen = matrix.filter((m) => (m.need === "ungeklaert" || m.need === "erforderlich") && m.status !== "erledigt");
  const c = vehicleCosts(data, id);
  const planned = tasks.reduce((s, t) => s + (t.plannedHours ?? 0), 0);
  const actual = tasks.reduce((s, t) => s + (t.actualHours ?? 0), 0);
  const field = (x: string) => x || <i className="text-muted-foreground">nicht erfasst</i>;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm"><Link to="/fahrzeuge/$id" params={{ id }}><ArrowLeft className="size-4" />Zur Fahrzeugakte</Link></Button>
        <Button onClick={() => window.print()}><Printer className="size-4" />Drucken / PDF</Button>
      </div>
      <article className="grid gap-5 rounded-lg border bg-card p-6 print:border-0 print:p-0">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div><p className="text-xs uppercase tracking-widest text-muted-foreground">ImportFUX · Fahrzeugabschlussbericht</p>
            <h1 className="text-2xl font-semibold">{v.brand} {v.model}</h1>
            <p className="text-sm text-muted-foreground">{[v.year, v.chassis, v.modelNote].filter(Boolean).join(" · ")}</p></div>
          <p className="text-xs text-muted-foreground">Erstellt {dateTime(new Date().toISOString())}</p>
        </header>
        <Section title="Fahrzeug">
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {([["FIN / VIN", v.vin], ["Herkunftsmarkt", v.originCountry], ["Zielmarkt", v.targetCountry], ["Kilometerstand", v.mileage !== null ? `${num(v.mileage, 0)} km` : ""], ["Status", vehicleStatusLabel[v.status]], ["Fortschritt", `${progress(tasks)} %`]] as const)
              .map(([k, val]) => <div key={k} className="grid grid-cols-[130px_minmax(0,1fr)]"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono">{field(val)}</dd></div>)}
          </dl>
        </Section>
        <Section title={`Offene Punkte (${open.length + matrixOpen.length})`}>
          <T head={["Art", "Bezeichnung", "Status / Bedarf", "Priorität"]} rows={[
            ...open.map((t) => ["Aufgabe", t.title, taskStatusLabel[t.status], priorityLabel[t.priority]]),
            ...matrixOpen.map((m) => ["Matrix", m.system, needLabel[m.need], "–"]),
          ]} />
        </Section>
        <Section title="Prüfergebnisse (Abschlussprüfungen)">
          <T head={["Prüfung", "Status", "Ergebnis", "Notiz"]} rows={checks.map((t) => [t.title, taskStatusLabel[t.status], checkResultLabel[t.checkResult], t.notes || "–"])} />
        </Section>
        <Section title="Umrüstungsmatrix">
          <T head={["System", "Ist", "Ziel", "Bedarf", "Status", "Nachweis"]} rows={matrix.map((m) => [m.system, m.current || "–", m.target || "–", needLabel[m.need], taskStatusLabel[m.status], m.evidence || "–"])} />
        </Section>
        <Section title="Technische Bestandsaufnahme">
          <T head={["Art", "Bezeichnung", "HW", "SW", "Code"]} rows={data.inventory.filter((i) => i.vehicleId === id).map((i) => [inventoryKindLabel[i.kind], i.label, i.hardware || "–", i.software || "–", i.code || "–"])} />
        </Section>
        <Section title="Codierungsprotokoll">
          <T head={["Steuergerät", "Tool", "Original", "Ziel", "Backup", "Ergebnis", "Datum"]} rows={data.codings.filter((x) => x.vehicleId === id).map((x) => [x.ecu, x.tool || "–", x.originalValue || "–", x.targetValue || "–", x.backup || "fehlt", codingResultLabel[x.result], date(x.date)])} />
        </Section>
        <Section title="Vorher / Nachher">
          <T head={["System", "Vorher", "Nachher", "Datum"]} rows={data.beforeAfter.filter((b) => b.vehicleId === id).map((b) => [b.system, b.before || "–", b.after || "–", date(b.date)])} />
        </Section>
        <Section title="Kosten & Zeit">
          <T head={["Position", "Betrag"]} rows={[["Aufgaben", eur(c.tasks)], ["Ersatzteile (ohne storniert)", eur(c.parts)], ["Sonstige Kosten", eur(c.other)], [<b key="g">Gesamt</b>, <b key="s">{eur(c.total)}</b>], ["Zeit Soll / Ist", `${num(planned)} / ${num(actual)} h`]]} />
        </Section>
      </article>
    </div>
  );
}
