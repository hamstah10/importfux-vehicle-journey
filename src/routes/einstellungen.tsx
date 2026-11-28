import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Download, Loader2, PlugZap, RotateCcw, Upload, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { backend, errorMessage, serviceState, validateBaseUrl } from "@/services/backend";
import { dateTime } from "@/lib/labels";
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
import { API_BASE, isApiMode } from "@/lib/mode";
import { normalize } from "@/lib/migrate";
import { api, apiErrorText, type ImportReport } from "@/services/api";
import { loadFromServer } from "@/components/selfhost/ServerGate";
import { useSync } from "@/lib/sync";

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

function IntegrationCard() {
  const { settings, updateSettings } = useApp();
  const integ = settings.integration;
  const [url, setUrl] = useState(integ.backendBaseUrl);
  const [busy, setBusy] = useState(false);
  const urlError = url.trim() ? validateBaseUrl(url) : null;
  const set = (p: Partial<typeof integ>) => updateSettings({ ...settings, integration: { ...integ, ...p } });
  const stateLabel = (svc: "ai" | "vin") => ({ nicht_konfiguriert: "Nicht konfiguriert", deaktiviert: "Deaktiviert", konfiguriert: "Konfiguriert" })[serviceState(integ, svc)];
  const test = async () => {
    setBusy(true);
    try {
      const r = await backend.health(integ);
      const svc = r.services ? ` · KI: ${r.services.ai ? "verfügbar" : "nicht verfügbar"}, VIN: ${r.services.vin ? "verfügbar" : "nicht verfügbar"}` : "";
      set({ lastTestAt: new Date().toISOString(), lastTestOk: true, lastTestMessage: `Verbunden${r.version ? ` (Version ${r.version})` : ""}${svc}` });
      toast.success("Verbindung erfolgreich");
    } catch (e) {
      set({ lastTestAt: new Date().toISOString(), lastTestOk: false, lastTestMessage: errorMessage(e) });
      toast.error("Verbindung fehlgeschlagen");
    } finally { setBusy(false); }
  };
  return (
    <Card className="lg:col-span-2"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><PlugZap className="size-4 text-primary" />Integrationen (eigenes Backend)</CardTitle>
      <CardDescription>KI-Assistent und VIN-Decoder laufen ausschließlich über Ihren Symfony-Proxy. Hier werden keine API-Schlüssel gespeichert – die Anmeldung erfolgt über die Backend-Session. Anfragen nur nach bewusster Aktion.</CardDescription></CardHeader>
      <CardContent className="grid gap-4">
        {isApiMode() ? (
          <div className="flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-center">
            <p className="flex-1">Server-Modus: Anfragen gehen an <span className="font-mono">{API_BASE}</span> auf dieser Domain (Anmeldung über die Server-Sitzung).</p>
            <Button type="button" disabled={busy} onClick={() => void test()}>{busy && <Loader2 className="size-4 animate-spin" />}Verbindung testen</Button>
          </div>
        ) : (
        <form className="grid gap-1.5" onSubmit={(e) => { e.preventDefault(); if (url.trim() && urlError) return; set({ backendBaseUrl: url.trim(), lastTestOk: null, lastTestMessage: "", lastTestAt: "" }); toast.success("Backend-URL gespeichert"); }}>
            <Label htmlFor="be-url">Backend-Basis-URL</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="be-url" className="font-mono" placeholder="https://importfux-backend.example.de" value={url} onChange={(e) => setUrl(e.target.value)} />
              <Button type="submit" variant="outline" disabled={!!urlError || url.trim() === integ.backendBaseUrl}>Speichern</Button>
              <Button type="button" disabled={busy || !!validateBaseUrl(integ.backendBaseUrl)} onClick={() => void test()}>{busy && <Loader2 className="size-4 animate-spin" />}Verbindung testen</Button>
            </div>
            {urlError && <p className="text-xs text-destructive">{urlError}</p>}
          </form>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {([["ai", "KI-Umrüstungsassistent", "aiEnabled"], ["vin", "VIN-Decoder", "vinEnabled"]] as const).map(([svc, label, key]) => (
            <div key={svc} className="flex items-center justify-between gap-3 rounded-md border p-3">
              <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">Status: {stateLabel(svc)}</p></div>
              <Switch aria-label={`${label} aktivieren`} checked={integ[key]} onCheckedChange={(c) => set({ [key]: c })} />
            </div>
          ))}
        </div>
        <div className="rounded-md border p-3 text-sm">
          {integ.lastTestOk === null ? <p className="text-muted-foreground">Noch kein Verbindungstest durchgeführt.</p>
            : <p className={integ.lastTestOk ? "text-success" : "text-destructive"}>{integ.lastTestOk ? "" : "Fehler: "}{integ.lastTestMessage}<span className="block text-xs text-muted-foreground">Getestet {dateTime(integ.lastTestAt)}</span></p>}
          <p className="mt-2 text-xs text-muted-foreground">Erwartete Endpunkte: GET /api/health · POST /api/ai/chat · POST /api/vin/decode (siehe Integrationsdokumentation im Projekt).</p>
        </div>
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
  const [preview, setPreview] = useState<{ report: ImportReport; payload: unknown; name: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const serverImportPreview = async (f: File) => {
    try {
      const json = JSON.parse(await f.text()) as { app?: string; data?: AppData; files?: Record<string, string> };
      if (json.app !== "ImportFUX" || !json.data || !Array.isArray(json.data.vehicles)) throw new Error("invalid");
      const payload = { app: "ImportFUX", version: 1, data: normalize(json.data), files: json.files ?? {} };
      setPreview({ report: await api.importBackup(payload, true), payload, name: f.name });
    } catch (e) { toast.error(e instanceof SyntaxError || (e instanceof Error && e.message === "invalid") ? "Keine gültige ImportFUX-Backup-Datei" : `Prüfung fehlgeschlagen: ${apiErrorText(e)}`); }
  };
  const serverImportRun = async () => {
    if (!preview) return;
    if (useSync.getState().pending > 0 || useSync.getState().error) { toast.error("Erst alle Änderungen speichern (Hinweis oben beachten)."); return; }
    setImporting(true);
    try {
      const r = await api.importBackup(preview.payload, false);
      await loadFromServer();
      toast.success(`Import abgeschlossen: ${sum(r.created)} neu, ${sum(r.duplicates)} Duplikate übersprungen`);
      setPreview(null);
    } catch (e) { toast.error(`Import fehlgeschlagen, nichts übernommen: ${apiErrorText(e)}`); }
    finally { setImporting(false); }
  };
  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    if (isApiMode()) { await serverImportPreview(f); if (file.current) file.current.value = ""; return; }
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
      <PageHeader title="Einstellungen" subtitle={isApiMode() ? "Daten liegen auf Ihrem eigenen Server." : "Lokale Demo: Alle Daten liegen ausschließlich in diesem Browser."} />
      <div className="grid gap-4 lg:grid-cols-2">
        <IntegrationCard />
        <ListEditor title="Kategorien" desc="Für Aufgaben, Vorlagen und Wissensdatenbank." items={settings.categories} onChange={(categories) => updateSettings({ ...settings, categories })} />
        <ListEditor title="Länder" desc="Für Herkunftsland und Zielmarkt." items={settings.countries} onChange={(countries) => updateSettings({ ...settings, countries })} />
        <Card><CardHeader><CardTitle className="text-base">Standard-Zielmarkt</CardTitle><CardDescription>Wird für neue Fahrzeugakten vorbelegt.</CardDescription></CardHeader>
          <CardContent><Select value={settings.defaultTargetCountry} onValueChange={(c) => { updateSettings({ ...settings, defaultTargetCountry: c }); toast.success("Standard-Zielmarkt gespeichert"); }}>
            <SelectTrigger aria-label="Standard-Zielmarkt"><SelectValue /></SelectTrigger><SelectContent>{settings.countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Datensicherung</CardTitle><CardDescription>Export enthält alle Daten inklusive Dokumente. Keine Freigabe nach außen.{isApiMode() && " Import übernimmt nur neue Datensätze – vorhandene IDs werden nie überschrieben."}</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button onClick={() => void exportBackup()}><Download className="size-4" />Backup exportieren</Button>
            <input ref={file} type="file" accept="application/json" className="hidden" aria-label="Backup-Datei" onChange={(e) => void importBackup(e.target.files?.[0])} />
            <Button variant="outline" onClick={() => file.current?.click()}><Upload className="size-4" />Backup importieren</Button>
            {!isApiMode() && <ConfirmDelete title="Auf Startdaten zurücksetzen?" description="Alle Änderungen werden durch die vier Start-Fahrzeugakten ersetzt. Vorher ein Backup exportieren."
              onConfirm={() => { resetDemo(); toast.success("Auf Startdaten zurückgesetzt"); }} trigger={<Button variant="destructive"><RotateCcw className="size-4" />Zurücksetzen</Button>} />}
          </CardContent>
          {preview && <ImportPreview preview={preview} busy={importing} onCancel={() => setPreview(null)} onConfirm={() => void serverImportRun()} />}
          </Card>
      </div>
    </div>
  );
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
const SETTINGS_LABEL = { nicht_enthalten: "nicht enthalten", beibehalten: "Server-Einstellungen bleiben unverändert", uebernommen: "werden übernommen" } as const;

function ImportPreview({ preview, busy, onCancel, onConfirm }: { preview: { report: ImportReport; name: string }; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const r = preview.report;
  const rows = Object.keys(r.created).filter((k) => (r.created[k] ?? 0) + (r.duplicates[k] ?? 0) > 0);
  return (
    <CardContent className="grid gap-3 border-t pt-4 text-sm" aria-label="Importvorschau">
      <p className="font-medium">Prüfung „{preview.name}": gültig. Noch nichts übernommen.</p>
      {rows.length === 0 ? <p className="text-muted-foreground">Die Datei enthält keine Datensätze.</p> : (
        <table className="w-full text-left text-xs"><thead><tr className="text-muted-foreground"><th className="py-1">Bereich</th><th>Neu</th><th>Duplikat (übersprungen)</th></tr></thead>
          <tbody>{rows.map((k) => <tr key={k} className="border-t"><td className="py-1 font-mono">{k}</td><td>{r.created[k]}</td><td>{r.duplicates[k]}</td></tr>)}</tbody></table>
      )}
      <p className="text-xs text-muted-foreground">Einstellungen: {SETTINGS_LABEL[r.settings]} · Dokumentdateien: {r.files}</p>
      <div className="flex gap-2">
        <Button onClick={onConfirm} disabled={busy || sum(r.created) === 0}>{busy && <Loader2 className="size-4 animate-spin" />}{sum(r.created)} Datensätze importieren</Button>
        <Button variant="outline" onClick={onCancel} disabled={busy}>Abbrechen</Button>
      </div>
    </CardContent>
  );
}
