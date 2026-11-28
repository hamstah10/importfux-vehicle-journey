import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Download, RotateCcw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { snapshot, useApp } from "@/lib/store";
import { blobToDataUrl, dataUrlToBlob, getDoc, putDoc } from "@/lib/docs-db";
import type { AppData } from "@/lib/types";

export const Route = createFileRoute("/einstellungen")({
  head: () => ({ meta: [
    { title: "Einstellungen – ImportFUX" }, { name: "description", content: "Kategorien, Länder und Datensicherung verwalten." },
    { property: "og:title", content: "Einstellungen – ImportFUX" }, { property: "og:description", content: "Kategorien, Länder und Datensicherung verwalten." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

function ListEditor({ title, desc, items, onChange }: { title: string; desc: string; items: string[]; onChange: (x: string[]) => void }) {
  const [val, setVal] = useState("");
  const add = () => { const v = val.trim(); if (!v) return; if (items.includes(v)) { toast.error("Existiert bereits"); return; } onChange([...items, v]); setVal(""); };
  return (
    <Card><CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>{desc}</CardDescription></CardHeader>
      <CardContent>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}><Input aria-label={`${title} hinzufügen`} value={val} onChange={(e) => setVal(e.target.value)} placeholder="Neu hinzufügen …" /><Button type="submit">Hinzufügen</Button></form>
        <div className="mt-3 flex flex-wrap gap-1.5">{items.map((i) => (
          <Badge key={i} variant="secondary" className="gap-1 pr-1">{i}<button type="button" aria-label={`${i} entfernen`} onClick={() => onChange(items.filter((x) => x !== i))} className="rounded-sm p-0.5 hover:bg-background/40"><X className="size-3" /></button></Badge>))}</div>
      </CardContent></Card>
  );
}

function SettingsPage() {
  const { settings, updateSettings, replaceAll, resetDemo } = useApp();
  const file = useRef<HTMLInputElement>(null);

  const exportBackup = async () => {
    const data = snapshot();
    const files: Record<string, string> = {};
    for (const d of data.docs) { const b = await getDoc(d.id); if (b) files[d.id] = await blobToDataUrl(b); }
    const blob = new Blob([JSON.stringify({ app: "ImportFUX", version: 1, exportedAt: new Date().toISOString(), data, files })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `importfux-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    toast.success("Backup exportiert");
  };
  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      const json = JSON.parse(await f.text()) as { app?: string; data?: AppData; files?: Record<string, string> };
      if (json.app !== "ImportFUX" || !json.data || !Array.isArray(json.data.vehicles)) throw new Error("invalid");
      for (const [id, url] of Object.entries(json.files ?? {})) await putDoc(id, await dataUrlToBlob(url));
      replaceAll(json.data); toast.success(`Backup importiert (${json.data.vehicles.length} Fahrzeuge)`);
    } catch { toast.error("Ungültige Backup-Datei"); }
    if (file.current) file.current.value = "";
  };

  return (
    <div>
      <PageHeader title="Einstellungen" subtitle="Alle Daten liegen ausschließlich lokal in diesem Browser." />
      <div className="grid gap-4 lg:grid-cols-2">
        <ListEditor title="Kategorien" desc="Für Aufgaben, Vorlagen und Wissensdatenbank." items={settings.categories} onChange={(categories) => updateSettings({ ...settings, categories })} />
        <ListEditor title="Länder" desc="Für Herkunftsland und Zielmarkt." items={settings.countries} onChange={(countries) => updateSettings({ ...settings, countries })} />
        <Card><CardHeader><CardTitle className="text-base">Standard-Zielmarkt</CardTitle><CardDescription>Wird für neue Fahrzeugakten vorbelegt.</CardDescription></CardHeader>
          <CardContent><Select value={settings.defaultTargetCountry} onValueChange={(c) => { updateSettings({ ...settings, defaultTargetCountry: c }); toast.success("Standard-Zielmarkt gespeichert"); }}>
            <SelectTrigger aria-label="Standard-Zielmarkt"><SelectValue /></SelectTrigger><SelectContent>{settings.countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Datensicherung</CardTitle><CardDescription>Export enthält alle Daten inklusive Dokumente. Keine Freigabe nach außen.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button onClick={() => void exportBackup()}><Download className="size-4" />Backup exportieren</Button>
            <input ref={file} type="file" accept="application/json" className="hidden" aria-label="Backup-Datei" onChange={(e) => void importBackup(e.target.files?.[0])} />
            <Button variant="outline" onClick={() => file.current?.click()}><Upload className="size-4" />Backup importieren</Button>
            <ConfirmDelete title="Auf Startdaten zurücksetzen?" description="Alle Änderungen werden durch die vier Start-Fahrzeugakten ersetzt. Vorher ein Backup exportieren."
              onConfirm={() => { resetDemo(); toast.success("Auf Startdaten zurückgesetzt"); }} trigger={<Button variant="destructive"><RotateCcw className="size-4" />Zurücksetzen</Button>} />
          </CardContent></Card>
      </div>
    </div>
  );
}
