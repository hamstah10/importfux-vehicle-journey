import { useMemo, useRef, useState } from "react";
import { Download, FileText, LayoutTemplate, Lock, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormDialog, type Field, type Values } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { Empty } from "@/components/shared/PageHeader";
import { CodingBadge, OrderBadge, PriorityBadge, TaskStatusBadge, VehicleStatusBadge } from "@/components/shared/StatusBadge";
import { uid, useApp } from "@/lib/store";
import { isBlocked, progress, vehicleCosts } from "@/lib/kpi";
import { checkResultLabel, codingResultLabel, date, dateTime, eur, num, orderStatusLabel, priorityLabel, taskStatusLabel, toOptions } from "@/lib/labels";
import { deleteDoc, getDoc, putDoc } from "@/lib/docs-db";
import type { Coding, CostEntry, Part, Task, TaskStatus, Vehicle } from "@/lib/types";

const today = () => new Date().toISOString().slice(0, 10);

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={onEdit}><Pencil className="size-4" /></Button>
      <ConfirmDelete onConfirm={onDelete} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} />
    </div>
  );
}

function useEditor<T extends { id: string }>() {
  const [editing, setEditing] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  return { editing, open, setOpen, start: (t: T | null) => { setEditing(t); setOpen(true); } };
}

/* ---------- Übersicht ---------- */
export function OverviewTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const tasks = data.tasks.filter((t) => t.vehicleId === v.id);
  const c = vehicleCosts(data, v.id);
  const byStatus = toOptions(taskStatusLabel).map((o) => ({ ...o, n: tasks.filter((t) => t.status === o.value).length }));
  const rows: [string, string][] = [["Marke", v.brand], ["Modell", v.model], ["Baujahr", v.year ? String(v.year) : ""], ["Baureihe", v.chassis],
    ["FIN / VIN", v.vin], ["Kilometerstand", v.mileage !== null ? `${num(v.mileage, 0)} km` : ""], ["Herkunftsland", v.originCountry], ["Zielmarkt", v.targetCountry], ["Modellhinweis", v.modelNote]];
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2"><CardTitle className="text-base">Stammdaten</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {rows.map(([k, val]) => <div key={k} className="grid grid-cols-[140px_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className={`truncate ${val ? "font-mono" : "italic text-muted-foreground"}`}>{val || "nicht erfasst"}</dd></div>)}
            <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">Status</dt><dd><VehicleStatusBadge s={v.status} /></dd></div>
          </dl>
          {v.notes && <p className="mt-4 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{v.notes}</p>}
        </CardContent>
      </Card>
      <div className="grid gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Fortschritt</CardTitle></CardHeader>
          <CardContent><div className="flex items-center gap-2"><Progress value={progress(tasks)} /><span className="font-mono text-sm">{progress(tasks)} %</span></div>
            <div className="mt-3 grid grid-cols-2 gap-1 text-xs">{byStatus.map((s) => <div key={s.value} className="flex justify-between gap-2"><span className="text-muted-foreground">{s.label}</span><span className="font-mono">{s.n}</span></div>)}</div>
          </CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Kosten</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Aufgaben</span><span className="font-mono">{eur(c.tasks)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Ersatzteile</span><span className="font-mono">{eur(c.parts)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Sonstige</span><span className="font-mono">{eur(c.other)}</span></div>
            <div className="mt-1 flex justify-between border-t pt-1 font-semibold"><span>Gesamt</span><span className="font-mono text-primary">{eur(c.total)}</span></div>
          </CardContent></Card>
      </div>
    </div>
  );
}

/* ---------- Aufgaben ---------- */
export function TasksTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const tasks = data.tasks.filter((t) => t.vehicleId === v.id);
  const ed = useEditor<Task>();
  const [filter, setFilter] = useState("alle");
  const [q, setQ] = useState("");
  const [tpl, setTpl] = useState("");
  const matches = (t: Task) => (filter === "alle" || t.status === filter) && `${t.title} ${t.category} ${t.notes}`.toLowerCase().includes(q.toLowerCase());
  const shown = tasks.filter((t) => !t.parentId || !tasks.some((p) => p.id === t.parentId))
    .flatMap((p) => [p, ...tasks.filter((c) => c.parentId === p.id)]).filter(matches);
  const fields: Field[] = [
    { key: "title", label: "Titel", required: true, full: true },
    { key: "category", label: "Kategorie", type: "select", options: data.settings.categories.map((c) => ({ value: c, label: c })) },
    { key: "status", label: "Status", type: "select", options: toOptions(taskStatusLabel) },
    { key: "priority", label: "Priorität", type: "select", options: toOptions(priorityLabel) },
    { key: "cost", label: "Kosten (€)", type: "number" },
    { key: "plannedHours", label: "Soll-Zeit (h)", type: "number" }, { key: "actualHours", label: "Ist-Zeit (h)", type: "number" },
    { key: "notes", label: "Notizen", type: "textarea" }, { key: "sources", label: "Quellen", type: "textarea", placeholder: "Links, Dokumente, Ansprechpartner …" },
    { key: "parentId", label: "Übergeordnete Aufgabe", type: "select", options: [{ value: "__none", label: "– keine (Hauptaufgabe) –" }, ...tasks.filter((t) => t.id !== ed.editing?.id && !t.parentId).map((t) => ({ value: t.id, label: t.title }))] },
    { key: "isFinalCheck", label: "Abschlussprüfung", type: "switch" },
    { key: "checkResult", label: "Prüfergebnis", type: "select", options: toOptions(checkResultLabel) },
    { key: "dependsOn", label: "Abhängig von", type: "multi", options: tasks.filter((t) => t.id !== ed.editing?.id).map((t) => ({ value: t.id, label: t.title })) },
  ];
  const blank: Task = { id: "", vehicleId: v.id, title: "", category: data.settings.categories[0] ?? "", status: "offen", priority: "mittel", notes: "", sources: "", plannedHours: null, actualHours: null, cost: null, dependsOn: [], parentId: null, isFinalCheck: false, checkResult: "offen" };
  const setStatus = (t: Task, s: TaskStatus) => data.upsert("tasks", { ...t, status: s }, `${t.title} → ${taskStatusLabel[s]}`);

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input aria-label="Aufgaben suchen" placeholder="Aufgaben suchen …" value={q} onChange={(e) => setQ(e.target.value)} className="lg:max-w-xs" />
        <Select value={filter} onValueChange={setFilter}><SelectTrigger aria-label="Statusfilter" className="lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="alle">Alle Status</SelectItem>{toOptions(taskStatusLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
        <div className="flex gap-2 lg:ml-auto">
          <Select value={tpl} onValueChange={setTpl}><SelectTrigger aria-label="Vorlage" className="w-48"><SelectValue placeholder="Vorlage wählen" /></SelectTrigger>
            <SelectContent>{data.templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
          <Button variant="outline" disabled={!tpl} onClick={() => { const n = data.applyTemplate(tpl, v.id); toast.success(`${n} Aufgaben aus Vorlage übernommen`); }}><LayoutTemplate className="size-4" />Übernehmen</Button>
          <Button onClick={() => ed.start(null)}><Plus className="size-4" />Aufgabe</Button>
        </div>
      </div>
      {shown.length === 0 ? <Empty>Keine Aufgaben für diese Auswahl.</Empty> : (
        <Card><Table>
          <TableHeader><TableRow><TableHead>Aufgabe</TableHead><TableHead className="hidden md:table-cell">Priorität</TableHead><TableHead>Status</TableHead><TableHead className="hidden lg:table-cell text-right">Soll/Ist h</TableHead><TableHead className="hidden lg:table-cell text-right">Kosten</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{shown.map((t) => {
            const blocked = isBlocked(t, data.tasks);
            return (
              <TableRow key={t.id}>
                <TableCell className={`max-w-64 ${t.parentId ? "pl-8" : ""}`}><p className="flex items-center gap-1.5 truncate font-medium">{t.parentId && <span className="text-muted-foreground">↳</span>}{t.isFinalCheck && <Badge variant={t.checkResult === "bestanden" ? "success" : t.checkResult === "nicht_bestanden" ? "danger" : "info"}>Prüfung: {checkResultLabel[t.checkResult]}</Badge>}{blocked && <Lock className="size-3.5 shrink-0 text-primary" aria-label="Blockiert" />}{t.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{t.category}{tasks.some((c) => c.parentId === t.id) && ` · ${tasks.filter((c) => c.parentId === t.id).length} Unteraufgabe(n)`}{t.dependsOn.length > 0 && ` · ${t.dependsOn.length} Abhängigkeit(en)`}{t.notes && ` · ${t.notes}`}</p></TableCell>
                <TableCell className="hidden md:table-cell"><PriorityBadge s={t.priority} /></TableCell>
                <TableCell>
                  <Select value={t.status} onValueChange={(s) => setStatus(t, s as TaskStatus)}>
                    <SelectTrigger aria-label="Status ändern" className="h-8 w-auto border-0 bg-transparent p-0 shadow-none"><TaskStatusBadge s={t.status} /></SelectTrigger>
                    <SelectContent>{toOptions(taskStatusLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="hidden lg:table-cell text-right font-mono text-xs">{t.plannedHours ?? "–"} / {t.actualHours ?? "–"}</TableCell>
                <TableCell className="hidden lg:table-cell text-right font-mono text-xs">{t.cost !== null ? eur(t.cost) : "–"}</TableCell>
                <TableCell><RowActions onEdit={() => ed.start(t)} onDelete={() => data.remove("tasks", t.id)} /></TableCell>
              </TableRow>
            );
          })}</TableBody>
        </Table></Card>
      )}
      <FormDialog open={ed.open} onOpenChange={ed.setOpen} title={ed.editing ? "Aufgabe bearbeiten" : "Neue Aufgabe"} fields={fields}
        initial={{ ...(ed.editing ?? blank), parentId: (ed.editing ?? blank).parentId ?? "__none" }}
        onSubmit={(vals: Values) => { const t = { ...(ed.editing ?? { ...blank, id: uid() }), ...(vals as Partial<Task>) }; if ((t.parentId as string | null) === "__none") t.parentId = null; data.upsert("tasks", t, t.title); toast.success("Aufgabe gespeichert"); }} />
    </div>
  );
}

/* ---------- Generic list tab ---------- */
export function ListTab<T extends { id: string; vehicleId: string }>({ v, listKey, items, blank, fields, title, columns, labelOf, footer, toolbarExtra }: {
  v: Vehicle; listKey: "codings" | "parts" | "costs" | "matrix" | "inventory" | "beforeAfter" | "research"; items: T[]; blank: Omit<T, "id" | "vehicleId">; fields: Field[]; title: string;
  columns: { head: string; cell: (t: T) => React.ReactNode; className?: string }[]; labelOf: (t: T) => string; footer?: React.ReactNode; toolbarExtra?: React.ReactNode;
}) {
  const data = useApp();
  const ed = useEditor<T>();
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap justify-end gap-2"><Button onClick={() => ed.start(null)}><Plus className="size-4" />{title} hinzufügen</Button>{toolbarExtra}</div>
      {items.length === 0 ? <Empty action={<Button variant="outline" onClick={() => ed.start(null)}>Ersten Eintrag anlegen</Button>}>Noch keine Einträge.</Empty> : (
        <Card><Table>
          <TableHeader><TableRow>{columns.map((c) => <TableHead key={c.head} className={c.className}>{c.head}</TableHead>)}<TableHead /></TableRow></TableHeader>
          <TableBody>{items.map((t) => (
            <TableRow key={t.id}>{columns.map((c) => <TableCell key={c.head} className={c.className}>{c.cell(t)}</TableCell>)}
              <TableCell><RowActions onEdit={() => ed.start(t)} onDelete={() => data.remove(listKey, t.id)} /></TableCell></TableRow>
          ))}</TableBody>
        </Table>{footer}</Card>
      )}
      <FormDialog open={ed.open} onOpenChange={ed.setOpen} title={`${title} ${ed.editing ? "bearbeiten" : "hinzufügen"}`} fields={fields}
        initial={{ ...(ed.editing ?? blank) }}
        onSubmit={(vals) => {
          const item = { ...(ed.editing ?? { ...blank, id: uid(), vehicleId: v.id }), ...vals } as unknown as T;
          data.upsert(listKey, item as never, labelOf(item)); toast.success(`${title} gespeichert`);
        }} />
    </div>
  );
}

export function CodingsTab({ v }: { v: Vehicle }) {
  const items = useApp((s) => s.codings).filter((c) => c.vehicleId === v.id);
  const blank: Omit<Coding, "id" | "vehicleId"> = { ecu: "", tool: "", originalValue: "", targetValue: "", backup: "", result: "geplant", date: today(), notes: "" };
  return <ListTab v={v} listKey="codings" items={items} blank={blank} title="Codierung" labelOf={(c) => c.ecu}
    fields={[{ key: "ecu", label: "Steuergerät", required: true }, { key: "tool", label: "Tool / Software" },
      { key: "originalValue", label: "Originalwert" }, { key: "targetValue", label: "Zielwert" },
      { key: "backup", label: "Backup (Datei / Ablageort)" }, { key: "result", label: "Ergebnis", type: "select", options: toOptions(codingResultLabel) },
      { key: "date", label: "Datum", type: "date" }, { key: "notes", label: "Notizen", type: "textarea" }]}
    columns={[{ head: "Steuergerät", cell: (c) => <span className="font-medium">{c.ecu}</span> }, { head: "Tool", cell: (c) => c.tool || "–", className: "hidden md:table-cell" },
      { head: "Original → Ziel", cell: (c) => <span className="font-mono text-xs">{c.originalValue || "–"} → {c.targetValue || "–"}</span>, className: "hidden lg:table-cell" },
      { head: "Backup", cell: (c) => c.backup || <span className="text-primary">fehlt</span>, className: "hidden md:table-cell" },
      { head: "Ergebnis", cell: (c) => <CodingBadge s={c.result} /> }, { head: "Datum", cell: (c) => date(c.date), className: "hidden sm:table-cell" }]} />;
}

export function PartsTab({ v }: { v: Vehicle }) {
  const items = useApp((s) => s.parts).filter((c) => c.vehicleId === v.id);
  const blank: Omit<Part, "id" | "vehicleId"> = { name: "", oemNumber: "", supplier: "", orderStatus: "angefragt", quantity: 1, unitCost: null, notes: "" };
  const total = items.filter((p) => p.orderStatus !== "storniert").reduce((s, p) => s + (p.unitCost ?? 0) * p.quantity, 0);
  return <ListTab v={v} listKey="parts" items={items} blank={blank} title="Ersatzteil" labelOf={(p) => p.name}
    fields={[{ key: "name", label: "Bezeichnung", required: true }, { key: "oemNumber", label: "OEM-Nummer" }, { key: "supplier", label: "Lieferant" },
      { key: "orderStatus", label: "Bestellstatus", type: "select", options: toOptions(orderStatusLabel) },
      { key: "quantity", label: "Menge", type: "number", required: true }, { key: "unitCost", label: "Einzelpreis (€)", type: "number" }, { key: "notes", label: "Notizen", type: "textarea" }]}
    columns={[{ head: "Teil", cell: (p) => <span className="font-medium">{p.name}</span> }, { head: "OEM-Nr.", cell: (p) => <span className="font-mono text-xs">{p.oemNumber || "–"}</span>, className: "hidden md:table-cell" },
      { head: "Lieferant", cell: (p) => p.supplier || "–", className: "hidden lg:table-cell" }, { head: "Status", cell: (p) => <OrderBadge s={p.orderStatus} /> },
      { head: "Summe", cell: (p) => <span className="font-mono">{p.unitCost !== null ? eur(p.unitCost * p.quantity) : "–"}</span>, className: "text-right" }]}
    footer={<div className="flex justify-end border-t p-3 text-sm">Summe (ohne storniert): <span className="ml-2 font-mono font-semibold">{eur(total)}</span></div>} />;
}

export function CostsTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const items = data.costs.filter((c) => c.vehicleId === v.id);
  const c = vehicleCosts(data, v.id);
  const blank: Omit<CostEntry, "id" | "vehicleId"> = { label: "", category: "Sonstiges", amount: 0, date: today() };
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([["Aufgaben", c.tasks], ["Ersatzteile", c.parts], ["Sonstige", c.other], ["Gesamt", c.total]] as const).map(([l, n]) => (
          <Card key={l}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className={`font-mono text-xl font-semibold ${l === "Gesamt" ? "text-primary" : ""}`}>{eur(n)}</p></CardContent></Card>))}
      </div>
      <ListTab v={v} listKey="costs" items={items} blank={blank} title="Kostenposition" labelOf={(x) => x.label}
        fields={[{ key: "label", label: "Bezeichnung", required: true }, { key: "category", label: "Kategorie", type: "select", options: ["Transport", "Zoll", "Zulassung", "Gutachten", "Arbeitszeit", "Sonstiges"].map((x) => ({ value: x, label: x })) },
          { key: "amount", label: "Betrag (€)", type: "number", required: true }, { key: "date", label: "Datum", type: "date" }]}
        columns={[{ head: "Bezeichnung", cell: (x) => x.label }, { head: "Kategorie", cell: (x) => x.category, className: "hidden sm:table-cell" },
          { head: "Datum", cell: (x) => date(x.date), className: "hidden md:table-cell" }, { head: "Betrag", cell: (x) => <span className="font-mono">{eur(x.amount)}</span>, className: "text-right" }]} />
    </div>
  );
}

/* ---------- Dokumente ---------- */
export function DocsTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const docs = data.docs.filter((d) => d.vehicleId === v.id);
  const input = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const id = uid();
      try { await putDoc(id, f); data.upsert("docs", { id, vehicleId: v.id, name: f.name, mime: f.type, size: f.size, addedAt: new Date().toISOString() }, f.name); }
      catch { toast.error(`${f.name} konnte nicht gespeichert werden`); }
    }
    toast.success("Dokument(e) lokal gespeichert");
    if (input.current) input.current.value = "";
  };
  const open = async (id: string, name: string) => {
    const b = await getDoc(id);
    if (!b) { toast.error("Datei nicht im lokalen Speicher gefunden"); return; }
    const url = URL.createObjectURL(b); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Dateien bleiben ausschließlich lokal in diesem Browser.</p>
        <input ref={input} type="file" multiple className="hidden" aria-label="Dateien wählen" onChange={(e) => void upload(e.target.files)} />
        <Button onClick={() => input.current?.click()}><Upload className="size-4" />Hochladen</Button>
      </div>
      {docs.length === 0 ? <Empty>Noch keine Dokumente.</Empty> : (
        <Card><Table><TableHeader><TableRow><TableHead>Datei</TableHead><TableHead className="hidden sm:table-cell">Größe</TableHead><TableHead className="hidden md:table-cell">Hinzugefügt</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{docs.map((d) => (
            <TableRow key={d.id}><TableCell className="max-w-56"><span className="flex items-center gap-2 truncate"><FileText className="size-4 shrink-0 text-muted-foreground" />{d.name}</span></TableCell>
              <TableCell className="hidden sm:table-cell font-mono text-xs">{num(d.size / 1024, 0)} KB</TableCell><TableCell className="hidden md:table-cell text-xs">{dateTime(d.addedAt)}</TableCell>
              <TableCell><div className="flex justify-end gap-1">
                <Button size="icon" variant="ghost" aria-label="Herunterladen" onClick={() => void open(d.id, d.name)}><Download className="size-4" /></Button>
                <ConfirmDelete onConfirm={() => { void deleteDoc(d.id); data.remove("docs", d.id); }} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} />
              </div></TableCell></TableRow>))}</TableBody></Table></Card>
      )}
    </div>
  );
}

/* ---------- Verlauf ---------- */
export function HistoryTab({ v }: { v: Vehicle }) {
  const all = useApp((s) => s.history);
  const log = useApp((s) => s.log);
  const [note, setNote] = useState("");
  const items = useMemo(() => all.filter((h) => h.vehicleId === v.id).sort((a, b) => b.at.localeCompare(a.at)), [all, v.id]);
  return (
    <div className="grid gap-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { log(v.id, `Notiz: ${note.trim()}`); setNote(""); } }}>
        <Input aria-label="Verlaufsnotiz" placeholder="Notiz zum Verlauf hinzufügen …" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" disabled={!note.trim()}>Eintragen</Button>
      </form>
      <Card><CardContent className="p-4"><ol className="relative grid gap-4 border-l pl-4">
        {items.map((h) => <li key={h.id} className="relative"><span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" /><p className="text-sm">{h.text}</p><p className="text-xs text-muted-foreground">{dateTime(h.at)}</p></li>)}
      </ol></CardContent></Card>
    </div>
  );
}
