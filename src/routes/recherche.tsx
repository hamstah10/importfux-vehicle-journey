import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, ExternalLink, Info, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { ResearchTable } from "@/features/vehicle/TechTabs";
import { uid, useApp } from "@/lib/store";
import { searchLinks } from "@/lib/diag";
import type { ResearchTemplate } from "@/lib/types";

export const Route = createFileRoute("/recherche")({
  head: () => ({ meta: [
    { title: "Recherchecenter – ImportFUX" }, { name: "description", content: "Suchbegriffe, externe Suchlinks, Quellen und Recherchevorlagen je Fahrzeug." },
    { property: "og:title", content: "Recherchecenter – ImportFUX" }, { property: "og:description", content: "Suchbegriffe, externe Suchlinks, Quellen und Recherchevorlagen je Fahrzeug." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ResearchCenter,
});

function SearchTerms() {
  const data = useApp();
  const [vid, setVid] = useState(data.vehicles[0]?.id ?? "");
  const [custom, setCustom] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  const v = data.vehicles.find((x) => x.id === vid);
  if (!v) return <Empty>Keine Fahrzeuge vorhanden.</Empty>;
  const base = [`${v.brand} ${v.model} ${v.year ?? ""}`.trim(), v.chassis && `${v.brand} ${v.chassis} Umrüstung ${v.targetCountry}`, v.chassis && `${v.brand} ${v.chassis} Ländercodierung`, `${v.brand} ${v.model} Import ${v.targetCountry} Zulassung`].filter(Boolean) as string[];
  const tplTerms = data.researchTemplates.filter((t) => t.vehicleId === v.id).flatMap((t) => t.approaches.map((a) => ({ term: a.searchTerms, topic: a.topic })));
  const rows = [...base.map((term) => ({ term, topic: "Allgemein" })), ...tplTerms, ...extra.map((term) => ({ term, topic: "Eigener Begriff" }))].filter((r) => r.term);
  return (
    <div className="grid gap-3">
      <div className="flex gap-2 rounded-md border border-info/30 bg-info/10 p-3 text-xs"><Info className="size-4 shrink-0 text-info" />
        <p>Die Links öffnen die jeweilige Suchmaschine in einem neuen Tab. ImportFUX recherchiert nicht automatisch – Ergebnisse bitte selbst prüfen und als Quelle erfassen.</p></div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={vid} onValueChange={setVid}><SelectTrigger aria-label="Fahrzeug" className="sm:w-72"><SelectValue /></SelectTrigger>
          <SelectContent>{data.vehicles.map((x) => <SelectItem key={x.id} value={x.id}>{x.brand} {x.model}</SelectItem>)}</SelectContent></Select>
        <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { setExtra([...extra, custom.trim()]); setCustom(""); } }}>
          <Input aria-label="Eigener Suchbegriff" placeholder="Eigenen Suchbegriff ergänzen …" value={custom} onChange={(e) => setCustom(e.target.value)} />
          <Button type="submit" variant="outline"><Plus className="size-4" />Hinzufügen</Button></form>
      </div>
      <Card><CardContent className="grid gap-2 p-3">
        {rows.map((r, i) => (
          <div key={`${r.term}-${i}`} className="grid gap-2 rounded-md border p-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0"><p className="truncate font-mono text-sm">{r.term}</p><p className="text-xs text-muted-foreground">{r.topic}</p></div>
            <div className="flex flex-wrap gap-1">
              {searchLinks(r.term).map((l) => <Button key={l.label} asChild size="sm" variant="ghost"><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}<ExternalLink className="size-3" /></a></Button>)}
              <Button size="icon" variant="ghost" aria-label="Kopieren" onClick={() => { void navigator.clipboard.writeText(r.term); toast.success("Suchbegriff kopiert"); }}><Copy className="size-4" /></Button>
            </div>
          </div>
        ))}
      </CardContent></Card>
    </div>
  );
}

function TemplatesPanel() {
  const { researchTemplates, vehicles, saveResearchTemplate, deleteResearchTemplate } = useApp();
  const [draft, setDraft] = useState<ResearchTemplate | null>(null);
  const upd = (p: Partial<ResearchTemplate>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const vName = (id: string) => { const v = vehicles.find((x) => x.id === id); return v ? `${v.brand} ${v.model}` : "allgemein"; };
  return (
    <div className="grid gap-3">
      <div className="flex justify-end"><Button onClick={() => setDraft({ id: uid(), name: "", vehicleId: "", description: "", approaches: [] })}><Plus className="size-4" />Recherchevorlage</Button></div>
      {researchTemplates.length === 0 ? <Empty>Keine Recherchevorlagen.</Empty> : (
        <div className="grid gap-3 lg:grid-cols-2">{researchTemplates.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <div className="min-w-0"><CardTitle className="truncate text-base">{t.name}</CardTitle><p className="text-xs text-muted-foreground">{vName(t.vehicleId)} · {t.description}</p></div>
              <div className="flex"><Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => setDraft(structuredClone(t))}><Pencil className="size-4" /></Button>
                <ConfirmDelete onConfirm={() => deleteResearchTemplate(t.id)} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} /></div>
            </div></CardHeader>
            <CardContent className="grid gap-2">{t.approaches.map((a, i) => (
              <div key={i} className="rounded-md border p-2 text-sm"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{a.topic}</span><Badge variant="warning">unbestätigt</Badge></div>
                <p className="font-mono text-xs text-muted-foreground">{a.searchTerms}</p>{a.notes && <p className="text-xs text-muted-foreground">{a.notes}</p>}</div>))}</CardContent>
          </Card>))}</div>
      )}
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>Recherchevorlage bearbeiten</DialogTitle></DialogHeader>
          {draft && (<div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5"><Label htmlFor="rt-name">Name *</Label><Input id="rt-name" value={draft.name} onChange={(e) => upd({ name: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="rt-veh">Fahrzeug</Label>
                <Select value={draft.vehicleId || "__none"} onValueChange={(x) => upd({ vehicleId: x === "__none" ? "" : x })}><SelectTrigger id="rt-veh"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="__none">– allgemein –</SelectItem>{vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.brand} {v.model}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="grid gap-1.5"><Label htmlFor="rt-desc">Beschreibung</Label><Textarea id="rt-desc" rows={2} value={draft.description} onChange={(e) => upd({ description: e.target.value })} /></div>
            <Label>Rechercheansätze</Label>
            {draft.approaches.map((a, i) => (
              <div key={i} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_1.5fr_auto]">
                <Input aria-label="Thema" placeholder="Thema" value={a.topic} onChange={(e) => upd({ approaches: draft.approaches.map((x, j) => (j === i ? { ...x, topic: e.target.value } : x)) })} />
                <Input aria-label="Suchbegriffe" placeholder="Suchbegriffe" value={a.searchTerms} onChange={(e) => upd({ approaches: draft.approaches.map((x, j) => (j === i ? { ...x, searchTerms: e.target.value } : x)) })} />
                <Button size="icon" variant="ghost" aria-label="Ansatz entfernen" onClick={() => upd({ approaches: draft.approaches.filter((_, j) => j !== i) })}><X className="size-4" /></Button>
                <Input aria-label="Notiz" placeholder="Notiz" className="sm:col-span-2" value={a.notes} onChange={(e) => upd({ approaches: draft.approaches.map((x, j) => (j === i ? { ...x, notes: e.target.value } : x)) })} />
              </div>
            ))}
            <Button variant="outline" onClick={() => upd({ approaches: [...draft.approaches, { topic: "", searchTerms: "", notes: "Unbestätigter Rechercheansatz" }] })}><Plus className="size-4" />Ansatz hinzufügen</Button>
          </div>)}
          <DialogFooter><Button variant="outline" onClick={() => setDraft(null)}>Abbrechen</Button>
            <Button onClick={() => { if (!draft) return; if (!draft.name.trim()) { toast.error("Bitte einen Namen eingeben"); return; } saveResearchTemplate({ ...draft, approaches: draft.approaches.filter((a) => a.topic.trim() || a.searchTerms.trim()) }); setDraft(null); toast.success("Recherchevorlage gespeichert"); }}>Speichern</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResearchCenter() {
  return (
    <div>
      <PageHeader title="Recherchecenter" subtitle="Suchbegriffe je Fahrzeug, Quellenverwaltung mit Verifizierung und Übernahme bestätigter Erkenntnisse." />
      <Tabs defaultValue="suche">
        <TabsList><TabsTrigger value="suche">Suchbegriffe & Links</TabsTrigger><TabsTrigger value="quellen">Quellen</TabsTrigger><TabsTrigger value="vorlagen">Recherchevorlagen</TabsTrigger></TabsList>
        <TabsContent value="suche"><SearchTerms /></TabsContent>
        <TabsContent value="quellen"><p className="mb-2 text-xs text-muted-foreground">Verifizierte Quellen lassen sich per Symbol als Aufgabe oder in die Wissensdatenbank übernehmen.</p><ResearchTable /></TabsContent>
        <TabsContent value="vorlagen"><TemplatesPanel /></TabsContent>
      </Tabs>
    </div>
  );
}
