import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { PriorityBadge } from "@/components/shared/StatusBadge";
import { uid, useApp } from "@/lib/store";
import { priorityLabel, toOptions } from "@/lib/labels";
import type { Priority, Template } from "@/lib/types";

export const Route = createFileRoute("/vorlagen")({
  head: () => ({ meta: [
    { title: "Vorlagen – ImportFUX" }, { name: "description", content: "Wiederverwendbare Aufgabenvorlagen für Umrüstungen." },
    { property: "og:title", content: "Vorlagen – ImportFUX" }, { property: "og:description", content: "Wiederverwendbare Aufgabenvorlagen für Umrüstungen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Templates,
});

function Templates() {
  const { templates, vehicles, settings, saveTemplate, deleteTemplate, applyTemplate } = useApp();
  const [draft, setDraft] = useState<Template | null>(null);
  const [target, setTarget] = useState<Record<string, string>>({});
  const newTpl = (): Template => ({ id: uid(), name: "", description: "", tasks: [] });
  const upd = (p: Partial<Template>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const updTask = (i: number, p: Record<string, unknown>) => draft && upd({ tasks: draft.tasks.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  return (
    <div>
      <PageHeader title="Vorlagen" subtitle="Aufgabenpakete, die in jede Fahrzeugakte übernommen werden können."
        actions={<Button onClick={() => setDraft(newTpl())}><Plus className="size-4" />Vorlage</Button>} />
      {templates.length === 0 ? <Empty>Keine Vorlagen.</Empty> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {templates.map((t) => (
            <Card key={t.id}>
              <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <div className="min-w-0"><CardTitle className="truncate text-base">{t.name}</CardTitle><p className="text-xs text-muted-foreground">{t.description}</p></div>
                <div className="flex">
                  <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => setDraft(structuredClone(t))}><Pencil className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Duplizieren" onClick={() => { saveTemplate({ ...structuredClone(t), id: uid(), name: `${t.name} (Kopie)` }); toast.success("Vorlage dupliziert"); }}><Copy className="size-4" /></Button>
                  <ConfirmDelete onConfirm={() => deleteTemplate(t.id)} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} />
                </div></div></CardHeader>
              <CardContent>
                <ul className="grid gap-1 text-sm">{t.tasks.map((x, i) => <li key={i} className="flex items-center justify-between gap-2"><span className="truncate">{x.title}</span><PriorityBadge s={x.priority} /></li>)}</ul>
                <div className="mt-4 flex gap-2">
                  <Select value={target[t.id] ?? ""} onValueChange={(val) => setTarget((p) => ({ ...p, [t.id]: val }))}>
                    <SelectTrigger aria-label="Fahrzeug wählen"><SelectValue placeholder="Fahrzeug wählen" /></SelectTrigger>
                    <SelectContent>{vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.brand} {v.model}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button disabled={!target[t.id]} onClick={() => { const n = applyTemplate(t.id, target[t.id]!); toast.success(`${n} Aufgaben übernommen`); }}>Übernehmen</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>Vorlage bearbeiten</DialogTitle></DialogHeader>
          {draft && (
            <div className="grid gap-3">
              <div className="grid gap-1.5"><Label htmlFor="tpl-name">Name *</Label><Input id="tpl-name" value={draft.name} onChange={(e) => upd({ name: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="tpl-desc">Beschreibung</Label><Textarea id="tpl-desc" rows={2} value={draft.description} onChange={(e) => upd({ description: e.target.value })} /></div>
              <Label>Aufgaben</Label>
              {draft.tasks.map((t, i) => (
                <div key={i} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_150px_120px_auto]">
                  <Input aria-label="Titel" placeholder="Titel" value={t.title} onChange={(e) => updTask(i, { title: e.target.value })} />
                  <Select value={t.category} onValueChange={(c) => updTask(i, { category: c })}><SelectTrigger aria-label="Kategorie"><SelectValue placeholder="Kategorie" /></SelectTrigger>
                    <SelectContent>{settings.categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
                  <Select value={t.priority} onValueChange={(p) => updTask(i, { priority: p as Priority })}><SelectTrigger aria-label="Priorität"><SelectValue /></SelectTrigger>
                    <SelectContent>{toOptions(priorityLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
                  <Button size="icon" variant="ghost" aria-label="Aufgabe entfernen" onClick={() => upd({ tasks: draft.tasks.filter((_, j) => j !== i) })}><X className="size-4" /></Button>
                </div>
              ))}
              <Button variant="outline" onClick={() => upd({ tasks: [...draft.tasks, { title: "", category: settings.categories[0] ?? "", priority: "mittel", plannedHours: null, notes: "" }] })}><Plus className="size-4" />Aufgabe hinzufügen</Button>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Abbrechen</Button>
            <Button onClick={() => {
              if (!draft) return;
              if (!draft.name.trim()) { toast.error("Bitte einen Namen eingeben"); return; }
              saveTemplate({ ...draft, tasks: draft.tasks.filter((t) => t.title.trim()) }); setDraft(null); toast.success("Vorlage gespeichert");
            }}>Speichern</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
