import { useState } from "react";
import { BookPlus, ListPlus, Paperclip, ExternalLink, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormDialog, type Field } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { Empty } from "@/components/shared/PageHeader";
import { TaskStatusBadge } from "@/components/shared/StatusBadge";
import { ListTab } from "./Tabs";
import { uid, useApp } from "@/lib/store";
import { date, inventoryKindLabel, needLabel, taskStatusLabel, toOptions, verificationLabel } from "@/lib/labels";
import type { BeforeAfter, InventoryItem, MatrixItem, Need, ResearchNote, Vehicle, Verification } from "@/lib/types";

const needV: Record<Need, "info" | "danger" | "secondary" | "muted"> = { ungeklaert: "info", erforderlich: "danger", optional: "secondary", nicht_erforderlich: "muted" };
export const NeedBadge = ({ s }: { s: Need }) => <Badge variant={needV[s]}>{needLabel[s]}</Badge>;
const verV: Record<Verification, "muted" | "warning" | "success" | "danger"> = { unverifiziert: "muted", teilweise: "warning", verifiziert: "success", widerlegt: "danger" };
export const VerificationBadge = ({ s }: { s: Verification }) => <Badge variant={verV[s]}>{verificationLabel[s]}</Badge>;
const today = () => new Date().toISOString().slice(0, 10);
const NONE = "__none";

/* ---------- Umrüstungsmatrix ---------- */
export function MatrixTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const items = data.matrix.filter((m) => m.vehicleId === v.id);
  const tasks = data.tasks.filter((t) => t.vehicleId === v.id);
  const blank: Omit<MatrixItem, "id" | "vehicleId"> = { system: "", current: "", target: "", need: "ungeklaert", status: "zu_pruefen", source: "", evidence: "", taskIds: [] };
  const generate = () => {
    const existing = new Set(items.map((m) => m.system));
    const add = data.settings.categories.filter((c) => !existing.has(c) && c !== "Sonstiges");
    add.forEach((system) => data.upsert("matrix", { ...blank, id: uid(), vehicleId: v.id, system }, system));
    toast.success(add.length ? `${add.length} Systeme ergänzt` : "Alle Kategorien bereits vorhanden");
  };
  const counts = toOptions(needLabel).map((o) => ({ ...o, n: items.filter((m) => m.need === o.value).length }));
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2 text-xs">{counts.map((c) => <span key={c.value} className="flex items-center gap-1"><NeedBadge s={c.value} /><span className="font-mono">{c.n}</span></span>)}</div>
      <ListTab v={v} listKey="matrix" items={items} blank={blank} title="Matrix-Position" labelOf={(m) => m.system}
        toolbarExtra={<Button variant="outline" onClick={generate}><Sparkles className="size-4" />Systeme aus Kategorien</Button>}
        fields={[{ key: "system", label: "System", required: true }, { key: "need", label: "Handlungsbedarf", type: "select", options: toOptions(needLabel) },
          { key: "current", label: "Ist-Zustand", type: "textarea" }, { key: "target", label: "Zielzustand", type: "textarea" },
          { key: "status", label: "Status", type: "select", options: toOptions(taskStatusLabel) }, { key: "source", label: "Quelle" },
          { key: "evidence", label: "Nachweis (Dokument, Foto, Protokoll)", full: true },
          { key: "taskIds", label: "Verknüpfte Aufgaben", type: "multi", options: tasks.map((t) => ({ value: t.id, label: t.title })) }]}
        columns={[
          { head: "System", cell: (m) => <span className="font-medium">{m.system}</span> },
          { head: "Ist → Ziel", cell: (m) => <span className="line-clamp-2 text-xs">{m.current || <i className="text-muted-foreground">offen</i>} → {m.target || <i className="text-muted-foreground">offen</i>}</span>, className: "hidden lg:table-cell max-w-72" },
          { head: "Bedarf", cell: (m) => <NeedBadge s={m.need} /> },
          { head: "Status", cell: (m) => <TaskStatusBadge s={m.status} />, className: "hidden sm:table-cell" },
          { head: "Quelle / Nachweis", cell: (m) => <span className="text-xs">{m.source || "–"} / {m.evidence || <span className="text-primary">fehlt</span>}</span>, className: "hidden md:table-cell" },
          { head: "Aufgaben", cell: (m) => <span className="font-mono text-xs">{m.taskIds.length}</span>, className: "hidden md:table-cell" },
        ]} />
    </div>
  );
}

/* ---------- Technische Bestandsaufnahme ---------- */
export function InventoryTab({ v }: { v: Vehicle }) {
  const items = useApp((s) => s.inventory).filter((i) => i.vehicleId === v.id);
  const blank: Omit<InventoryItem, "id" | "vehicleId"> = { kind: "steuergeraet", label: "", hardware: "", software: "", code: "", notes: "" };
  return (
    <div className="grid gap-3">
      <Card className="grid gap-2 p-4 text-sm sm:grid-cols-3">
        <div><p className="text-xs text-muted-foreground">FIN / VIN</p><p className={v.vin ? "font-mono" : "italic text-muted-foreground"}>{v.vin || "nicht erfasst"}</p></div>
        <div><p className="text-xs text-muted-foreground">Herkunftsmarkt</p><p className={v.originCountry ? "" : "italic text-muted-foreground"}>{v.originCountry || "nicht erfasst"}</p></div>
        <div><p className="text-xs text-muted-foreground">Zielmarkt</p><p>{v.targetCountry || "–"}</p></div>
        <p className="text-xs text-muted-foreground sm:col-span-3">FIN und Märkte über „Bearbeiten“ pflegen. Nur ausgelesene oder belegte Werte eintragen.</p>
      </Card>
      <ListTab v={v} listKey="inventory" items={items} blank={blank} title="Bestandsposition" labelOf={(i) => i.label}
        fields={[{ key: "kind", label: "Art", type: "select", options: toOptions(inventoryKindLabel) }, { key: "label", label: "Bezeichnung", required: true },
          { key: "hardware", label: "Hardware-Nr. / Stand" }, { key: "software", label: "Software-Nr. / Stand" }, { key: "code", label: "Code (z. B. Ausstattungscode)" },
          { key: "notes", label: "Notizen / Quelle", type: "textarea" }]}
        columns={[{ head: "Art", cell: (i) => <Badge variant="secondary">{inventoryKindLabel[i.kind]}</Badge> }, { head: "Bezeichnung", cell: (i) => <span className="font-medium">{i.label}</span> },
          { head: "HW", cell: (i) => <span className="font-mono text-xs">{i.hardware || "–"}</span>, className: "hidden md:table-cell" },
          { head: "SW", cell: (i) => <span className="font-mono text-xs">{i.software || "–"}</span>, className: "hidden md:table-cell" },
          { head: "Code", cell: (i) => <span className="font-mono text-xs">{i.code || "–"}</span>, className: "hidden sm:table-cell" }]} />
    </div>
  );
}

/* ---------- Vorher / Nachher ---------- */
export function BeforeAfterTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const items = data.beforeAfter.filter((b) => b.vehicleId === v.id);
  const docs = data.docs.filter((d) => d.vehicleId === v.id);
  const docOpts = [{ value: NONE, label: "– kein Dokument –" }, ...docs.map((d) => ({ value: d.id, label: d.name }))];
  const docName = (id: string) => docs.find((d) => d.id === id)?.name;
  const blank: Omit<BeforeAfter, "id" | "vehicleId"> = { system: "", before: "", after: "", beforeDocId: NONE, afterDocId: NONE, date: today() };
  return (
    <ListTab v={v} listKey="beforeAfter" items={items} blank={blank} title="Vorher/Nachher" labelOf={(b) => b.system}
      fields={[{ key: "system", label: "System / Bereich", required: true }, { key: "date", label: "Datum", type: "date" },
        { key: "before", label: "Vorher", type: "textarea" }, { key: "after", label: "Nachher", type: "textarea" },
        { key: "beforeDocId", label: "Nachweis vorher (aus Dokumenten)", type: "select", options: docOpts }, { key: "afterDocId", label: "Nachweis nachher (aus Dokumenten)", type: "select", options: docOpts }]}
      columns={[{ head: "System", cell: (b) => <span className="font-medium">{b.system}</span> },
        { head: "Vorher", cell: (b) => <span className="line-clamp-2 text-xs">{b.before || "–"}{docName(b.beforeDocId) && <span className="block text-muted-foreground"><Paperclip className="inline size-3" /> {docName(b.beforeDocId)}</span>}</span>, className: "max-w-60" },
        { head: "Nachher", cell: (b) => <span className="line-clamp-2 text-xs">{b.after || "–"}{docName(b.afterDocId) && <span className="block text-muted-foreground"><Paperclip className="inline size-3" /> {docName(b.afterDocId)}</span>}</span>, className: "max-w-60" },
        { head: "Datum", cell: (b) => date(b.date), className: "hidden md:table-cell" }]} />
  );
}

/* ---------- Recherche-Notizen (global + pro Fahrzeug) ---------- */
export function ResearchTable({ vehicleId }: { vehicleId?: string }) {
  const data = useApp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ResearchNote | null>(null);
  const items = data.research.filter((r) => !vehicleId || r.vehicleId === vehicleId).sort((a, b) => b.date.localeCompare(a.date));
  const vName = (id: string) => { const v = data.vehicles.find((x) => x.id === id); return v ? `${v.brand} ${v.model}` : ""; };
  const tName = (id: string) => data.tasks.find((t) => t.id === id)?.title ?? "";
  const fields: Field[] = [
    { key: "title", label: "Titel", required: true, full: true }, { key: "url", label: "URL", placeholder: "https://…" }, { key: "date", label: "Datum", type: "date" },
    { key: "verification", label: "Verifizierungsstatus", type: "select", options: toOptions(verificationLabel) },
    { key: "vehicleId", label: "Fahrzeug", type: "select", options: [{ value: NONE, label: "– allgemein –" }, ...data.vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model}` }))] },
    { key: "taskId", label: "Aufgabe", type: "select", full: true, options: [{ value: NONE, label: "– keine –" }, ...data.tasks.filter((t) => !vehicleId || t.vehicleId === vehicleId).map((t) => ({ value: t.id, label: `${vName(t.vehicleId)}: ${t.title}` }))] },
    { key: "content", label: "Notiz", type: "textarea" },
  ];
  const blank: ResearchNote = { id: "", vehicleId: vehicleId ?? "", taskId: "", title: "", url: "", date: today(), verification: "unverifiziert", content: "" };
  const start = (r: ResearchNote | null) => { setEditing(r); setOpen(true); };
  const toForm = (r: ResearchNote) => ({ ...r, vehicleId: r.vehicleId || NONE, taskId: r.taskId || NONE });
  const src = (r: ResearchNote) => [r.title, r.url, `Recherche vom ${date(r.date)} (verifiziert)`].filter(Boolean).join("\n");
  const toTask = (r: ResearchNote) => {
    const id = uid();
    data.upsert("tasks", { id, vehicleId: r.vehicleId, title: r.title, category: data.settings.categories.at(-1) ?? "", status: "offen", priority: "mittel", notes: r.content, sources: src(r),
      plannedHours: null, actualHours: null, cost: null, dependsOn: [], parentId: null, isFinalCheck: false, checkResult: "offen" }, r.title);
    if (!r.taskId) data.upsert("research", { ...r, taskId: id }, r.title);
    toast.success("Als Aufgabe übernommen");
  };
  const toKnowledge = (r: ResearchNote) => {
    data.saveKnowledge({ id: uid(), title: r.title, category: data.settings.categories.at(-1) ?? "", content: r.content || r.title, sources: src(r), tags: vName(r.vehicleId), updatedAt: "" });
    toast.success("In Wissensdatenbank übernommen");
  };
  const safeUrl = (u: string) => /^https?:\/\//i.test(u);
  return (
    <div className="grid gap-3">
      <div className="flex justify-end"><Button onClick={() => start(null)}><Plus className="size-4" />Recherche-Notiz</Button></div>
      {items.length === 0 ? <Empty>Noch keine Recherche-Notizen.</Empty> : (
        <Card><Table>
          <TableHeader><TableRow><TableHead>Notiz</TableHead><TableHead className="hidden md:table-cell">Bezug</TableHead><TableHead>Status</TableHead><TableHead className="hidden sm:table-cell">Datum</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{items.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="max-w-72"><p className="truncate font-medium">{r.title}</p>
                {r.url && (safeUrl(r.url) ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate text-xs text-info hover:underline"><ExternalLink className="size-3 shrink-0" />{r.url}</a> : <p className="truncate text-xs text-muted-foreground">{r.url}</p>)}
                {r.content && <p className="line-clamp-2 text-xs text-muted-foreground">{r.content}</p>}</TableCell>
              <TableCell className="hidden md:table-cell text-xs">{vName(r.vehicleId) || "allgemein"}{r.taskId && <span className="block text-muted-foreground">{tName(r.taskId)}</span>}</TableCell>
              <TableCell><VerificationBadge s={r.verification} /></TableCell>
              <TableCell className="hidden sm:table-cell text-xs">{date(r.date)}</TableCell>
              <TableCell><div className="flex justify-end gap-1">
                {r.verification === "verifiziert" && <>
                  <Button size="icon" variant="ghost" aria-label="Als Aufgabe übernehmen" title={r.vehicleId ? "Als Aufgabe übernehmen" : "Für Aufgabe zuerst Fahrzeug zuordnen"} disabled={!r.vehicleId} onClick={() => toTask(r)}><ListPlus className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="In Wissensdatenbank übernehmen" title="In Wissensdatenbank übernehmen" onClick={() => toKnowledge(r)}><BookPlus className="size-4" /></Button>
                </>}
                <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => start(r)}><Pencil className="size-4" /></Button>
                <ConfirmDelete onConfirm={() => data.remove("research", r.id)} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} />
              </div></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></Card>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Recherche-Notiz bearbeiten" : "Neue Recherche-Notiz"} fields={fields} initial={toForm(editing ?? blank)}
        onSubmit={(vals) => {
          const r = { ...(editing ?? { ...blank, id: uid() }), ...(vals as Partial<ResearchNote>) };
          if (r.vehicleId === NONE) r.vehicleId = ""; if (r.taskId === NONE) r.taskId = "";
          if (r.taskId && !r.vehicleId) r.vehicleId = data.tasks.find((t) => t.id === r.taskId)?.vehicleId ?? "";
          data.upsert("research", r, r.title); toast.success("Notiz gespeichert");
        }} />
    </div>
  );
}
