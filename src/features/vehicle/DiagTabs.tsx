import { useRef, useState } from "react";
import { FileUp, ListChecks, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { Empty } from "@/components/shared/PageHeader";
import { ListTab } from "./Tabs";
import { uid, useApp } from "@/lib/store";
import { putDoc, deleteDoc } from "@/lib/docs-db";
import { compareDtcs, extractDtcCandidates } from "@/lib/diag";
import { checkItemLabel, date, diagPhaseLabel, dtcStatusLabel, toOptions } from "@/lib/labels";
import type { CheckItem, CheckItemResult, DiagPhase, DiagSession, Dtc, Vehicle } from "@/lib/types";

const today = () => new Date().toISOString().slice(0, 10);
const TEXT_EXT = /\.(txt|log|csv|xml|json|html?)$/i;

export function DiagTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const sessions = data.diagSessions.filter((s) => s.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const dtcs = data.dtcs.filter((d) => d.vehicleId === v.id);
  const input = useRef<HTMLInputElement>(null);
  const [importPhase, setImportPhase] = useState<DiagPhase>("vorher");
  const [cand, setCand] = useState<{ session: DiagSession; codes: string[]; picked: string[] } | null>(null);
  const cmp = compareDtcs(dtcs);
  const hasAfter = sessions.some((s) => s.phase === "nachher") || dtcs.some((d) => d.phase === "nachher");

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    const docId = uid();
    try {
      await putDoc(docId, f);
      data.upsert("docs", { id: docId, vehicleId: v.id, name: f.name, mime: f.type, size: f.size, addedAt: new Date().toISOString() }, f.name);
      const isText = f.type.startsWith("text/") || TEXT_EXT.test(f.name);
      const text = isText && f.size < 5_000_000 ? await f.text() : "";
      const session: DiagSession = { id: uid(), vehicleId: v.id, phase: importPhase, date: today(), tool: "", fileName: f.name, docId, excerpt: text.slice(0, 4000), notes: isText ? "" : "Binär-/PDF-Datei: Inhalt nicht lesbar, Fehlercodes bitte manuell erfassen." };
      data.upsert("diagSessions", session, f.name);
      const codes = extractDtcCandidates(text);
      if (codes.length) setCand({ session, codes, picked: codes }); else toast.success("Protokoll gespeichert – keine Code-Vorschläge gefunden, bitte manuell erfassen");
    } catch { toast.error("Datei konnte nicht gespeichert werden"); }
    if (input.current) input.current.value = "";
  };

  const dtcBlank: Omit<Dtc, "id" | "vehicleId"> = { sessionId: "__none", phase: "vorher", code: "", description: "", ecu: "", status: "aktiv" };
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Diagnoseprotokolle</CardTitle>
          <p className="text-xs text-muted-foreground">Lokale Datei importieren (bleibt im Browser). Bei Textdateien werden Codes im Format P/C/B/U + 4 Zeichen nur als Vorschlag erkannt.</p></CardHeader>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1"><Label htmlFor="imp-phase" className="text-xs">Zeitpunkt</Label>
              <Select value={importPhase} onValueChange={(x) => setImportPhase(x as DiagPhase)}><SelectTrigger id="imp-phase" className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>{toOptions(diagPhaseLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select></div>
            <input ref={input} type="file" className="hidden" aria-label="Diagnoseprotokoll wählen" onChange={(e) => void importFile(e.target.files?.[0])} />
            <Button onClick={() => input.current?.click()}><FileUp className="size-4" />Protokoll importieren</Button>
            <Button variant="outline" onClick={() => { data.upsert("diagSessions", { id: uid(), vehicleId: v.id, phase: importPhase, date: today(), tool: "", fileName: "", docId: "", excerpt: "", notes: "Manueller Scan ohne Datei" }, "manuell"); toast.success("Manueller Scan angelegt"); }}>
              <Plus className="size-4" />Scan ohne Datei</Button>
          </div>
          {sessions.length === 0 ? <Empty>Noch keine Diagnoseprotokolle.</Empty> : sessions.map((s) => (
            <div key={s.id} className="rounded-md border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-sm font-medium"><Badge variant={s.phase === "vorher" ? "info" : "success"}>{diagPhaseLabel[s.phase]}</Badge><span className="truncate">{s.fileName || "Manueller Scan"}</span></p>
                  <p className="text-xs text-muted-foreground">{date(s.date)} · {dtcs.filter((d) => d.sessionId === s.id).length} Fehlercode(s){s.notes && ` · ${s.notes}`}</p></div>
                <div className="flex gap-1">
                  {s.excerpt && <Button size="sm" variant="ghost" onClick={() => setCand({ session: s, codes: extractDtcCandidates(s.excerpt), picked: [] })}><ListChecks className="size-4" />Vorschläge</Button>}
                  <ConfirmDelete onConfirm={() => { if (s.docId) { void deleteDoc(s.docId); data.remove("docs", s.docId); } data.remove("diagSessions", s.id); }} trigger={<Button size="icon" variant="ghost" aria-label="Protokoll löschen"><Trash2 className="size-4" /></Button>} />
                </div>
              </div>
              {s.excerpt && <details className="mt-2"><summary className="cursor-pointer text-xs text-muted-foreground">Auszug anzeigen</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[11px]">{s.excerpt}</pre></details>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Vorher/Nachher-Vergleich Fehlercodes</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {!hasAfter ? <p className="text-sm text-muted-foreground sm:col-span-3">Noch kein Nachher-Scan erfasst – Vergleich erst nach der Durchführung aussagekräftig.</p> : ([["Behoben", cmp.resolved, "success"], ["Weiterhin vorhanden", cmp.remaining, "warning"], ["Neu aufgetreten", cmp.added, "danger"]] as const).map(([l, list, variant]) => (
            <div key={l} className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="font-mono text-xl font-semibold">{list.length}</p>
              <div className="mt-1 flex flex-wrap gap-1">{list.map((c) => <Badge key={c} variant={variant} className="font-mono">{c}</Badge>)}</div></div>
          ))}
        </CardContent>
      </Card>

      <ListTab v={v} listKey="dtcs" items={dtcs} blank={dtcBlank} title="Fehlercode" labelOf={(d) => d.code}
        fields={[{ key: "code", label: "Code", required: true }, { key: "phase", label: "Zeitpunkt", type: "select", options: toOptions(diagPhaseLabel) },
          { key: "ecu", label: "Steuergerät" }, { key: "status", label: "Status", type: "select", options: toOptions(dtcStatusLabel) },
          { key: "sessionId", label: "Protokoll", type: "select", options: [{ value: "__none", label: "– keins –" }, ...sessions.map((s) => ({ value: s.id, label: `${diagPhaseLabel[s.phase]} ${date(s.date)} ${s.fileName}` }))] },
          { key: "description", label: "Beschreibung (wie vom Tester angezeigt)", type: "textarea" }]}
        columns={[{ head: "Code", cell: (d) => <span className="font-mono font-medium">{d.code}</span> }, { head: "Zeitpunkt", cell: (d) => <Badge variant={d.phase === "vorher" ? "info" : "success"}>{diagPhaseLabel[d.phase]}</Badge> },
          { head: "Steuergerät", cell: (d) => d.ecu || "–", className: "hidden md:table-cell" }, { head: "Status", cell: (d) => dtcStatusLabel[d.status], className: "hidden sm:table-cell" },
          { head: "Beschreibung", cell: (d) => <span className="line-clamp-1 text-xs">{d.description || "–"}</span>, className: "hidden lg:table-cell max-w-64" }]} />

      <Dialog open={!!cand} onOpenChange={(o) => !o && setCand(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Code-Vorschläge prüfen</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Automatisch erkannte Muster – vor Übernahme mit dem Protokoll abgleichen.</p>
          {cand && (cand.codes.length === 0 ? <p className="text-sm">Keine Vorschläge gefunden.</p> : (
            <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{cand.codes.map((c) => (
              <label key={c} className="flex items-center gap-2 font-mono text-sm"><Checkbox checked={cand.picked.includes(c)} onCheckedChange={(x) => setCand({ ...cand, picked: x ? [...cand.picked, c] : cand.picked.filter((y) => y !== c) })} />{c}</label>))}</div>
          ))}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCand(null)}>Abbrechen</Button>
            <Button disabled={!cand?.picked.length} onClick={() => {
              if (!cand) return;
              cand.picked.forEach((code) => data.upsert("dtcs", { id: uid(), vehicleId: v.id, sessionId: cand.session.id, phase: cand.session.phase, code, description: "", ecu: "", status: "unbekannt" }, code));
              toast.success(`${cand.picked.length} Fehlercode(s) übernommen`); setCand(null);
            }}>Übernehmen</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const resV: Record<CheckItemResult, "muted" | "success" | "danger" | "secondary"> = { offen: "muted", ok: "success", nicht_ok: "danger", nicht_anwendbar: "secondary" };

export function ChecklistTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const items = data.checklist.filter((c) => c.vehicleId === v.id);
  const blank: Omit<CheckItem, "id" | "vehicleId"> = { area: data.settings.categories[0] ?? "", item: "", result: "offen", note: "" };
  const generate = () => {
    const systems = data.matrix.filter((m) => m.vehicleId === v.id && m.need !== "nicht_erforderlich").map((m) => m.system);
    const list = systems.length ? systems : data.settings.categories;
    const add = list.filter((s) => !items.some((i) => i.area === s && i.item === `Funktion ${s} prüfen`));
    add.forEach((s) => data.upsert("checklist", { ...blank, id: uid(), vehicleId: v.id, area: s, item: `Funktion ${s} prüfen` }, s));
    toast.success(add.length ? `${add.length} Prüfpunkte ergänzt` : "Alle Prüfpunkte bereits vorhanden");
  };
  const setRes = (c: CheckItem, r: CheckItemResult) => data.upsert("checklist", { ...c, result: r }, `${c.item} → ${checkItemLabel[r]}`);
  const done = items.filter((i) => i.result !== "offen").length;
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">{done} / {items.length} geprüft · {items.filter((i) => i.result === "nicht_ok").length} nicht OK. Prüfpunkte sind generisch und an das Fahrzeug anzupassen.</p>
      <ListTab v={v} listKey="checklist" items={items} blank={blank} title="Prüfpunkt" labelOf={(c) => c.item}
        toolbarExtra={<Button variant="outline" onClick={generate}><ListChecks className="size-4" />Aus Matrix erzeugen</Button>}
        fields={[{ key: "area", label: "Bereich", type: "select", options: data.settings.categories.map((c) => ({ value: c, label: c })) }, { key: "item", label: "Prüfpunkt", required: true },
          { key: "result", label: "Ergebnis", type: "select", options: toOptions(checkItemLabel) }, { key: "note", label: "Bemerkung", type: "textarea" }]}
        columns={[{ head: "Bereich", cell: (c) => <span className="text-xs text-muted-foreground">{c.area}</span>, className: "hidden sm:table-cell" },
          { head: "Prüfpunkt", cell: (c) => <span className="font-medium">{c.item}{c.note && <span className="block text-xs font-normal text-muted-foreground">{c.note}</span>}</span> },
          { head: "Ergebnis", cell: (c) => (
            <Select value={c.result} onValueChange={(r) => setRes(c, r as CheckItemResult)}>
              <SelectTrigger aria-label="Ergebnis setzen" className="h-8 w-auto border-0 bg-transparent p-0 shadow-none"><Badge variant={resV[c.result]}>{checkItemLabel[c.result]}</Badge></SelectTrigger>
              <SelectContent>{toOptions(checkItemLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>) }]} />
    </div>
  );
}
