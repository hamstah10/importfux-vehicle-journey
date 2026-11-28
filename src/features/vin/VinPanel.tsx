import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Info, Loader2, PlugZap, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { uid, useApp } from "@/lib/store";
import { checkVin } from "@/lib/vin";
import { backend, errorMessage, serviceState } from "@/services/backend";
import { dateTime } from "@/lib/labels";
import type { Vehicle, VinDecodeRecord } from "@/lib/types";

/** Decoder keys that map onto vehicle fields; everything else can be stored as an inventory item. */
const VEHICLE_MAP: Record<string, { field: keyof Vehicle; label: string }> = {
  brand: { field: "brand", label: "Marke" }, model: { field: "model", label: "Modell" }, year: { field: "year", label: "Baujahr" },
  chassis: { field: "chassis", label: "Baureihe" }, market: { field: "originCountry", label: "Herkunftsmarkt" },
};

export function VinPanel({ vehicle }: { vehicle: Vehicle }) {
  const data = useApp();
  const [vin, setVin] = useState(vehicle.vin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<VinDecodeRecord | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const check = checkVin(vin);
  const state = serviceState(data.settings.integration, "vin");
  const history = data.vinDecodes.filter((d) => d.vehicleId === vehicle.id);

  const saveManual = () => { data.saveVehicle({ ...vehicle, vin: check.vin }); toast.success("FIN manuell übernommen"); };
  const decode = async () => {
    setBusy(true); setError(""); setResult(null);
    try {
      const r = await backend.vinDecode(data.settings.integration, check.vin);
      const fields = Object.fromEntries(Object.entries(r.fields).filter(([, v]) => v !== null && String(v).trim() !== "").map(([k, v]) => [k, String(v)]));
      const rec: VinDecodeRecord = { id: uid(), vehicleId: vehicle.id, vin: r.vin, provider: r.provider, decodedAt: r.decodedAt, fields, appliedFields: [], appliedAt: "" };
      data.addVinDecode(rec); setResult(rec); setPicked([]);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const apply = () => {
    if (!result) return;
    const origin = `Quelle: ${result.provider}, decodiert ${dateTime(result.decodedAt)}`;
    const patch: Partial<Vehicle> = {};
    for (const k of picked) {
      const m = VEHICLE_MAP[k]; const val = result.fields[k] ?? "";
      if (m) { if (m.field === "year") { const n = Number(val); if (Number.isInteger(n)) patch.year = n; } else (patch as Record<string, unknown>)[m.field] = val; }
      else data.upsert("inventory", { id: uid(), vehicleId: vehicle.id, kind: "sonstiges", label: k, hardware: "", software: "", code: val, notes: origin }, k);
    }
    if (Object.keys(patch).length) data.saveVehicle({ ...vehicle, ...patch, vin: vehicle.vin || result.vin });
    const rec = { ...result, appliedFields: picked, appliedAt: new Date().toISOString() };
    data.addVinDecode(rec); setResult(rec);
    data.log(vehicle.id, `VIN-Decoder-Felder übernommen (${picked.join(", ")}) – ${origin}`);
    toast.success(`${picked.length} Feld(er) übernommen`); setPicked([]);
  };
  const current = (k: string) => { const m = VEHICLE_MAP[k]; return m ? String(vehicle[m.field] ?? "") : ""; };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">FIN prüfen</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1.5"><Label htmlFor="vin-in">FIN / VIN</Label>
            <Input id="vin-in" className="font-mono uppercase" maxLength={24} value={vin} onChange={(e) => setVin(e.target.value)} placeholder="17 Zeichen" /></div>
          {vin.trim() && (check.valid ? (
            <div className="grid gap-2 text-sm">
              <p className="flex items-center gap-2 text-success"><CheckCircle2 className="size-4" />Syntax gültig (17 Zeichen, keine I/O/Q)</p>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded border p-2"><p className="text-muted-foreground">WMI (1–3)</p>{check.wmi}</div>
                <div className="rounded border p-2"><p className="text-muted-foreground">VDS (4–9)</p>{check.vds}</div>
                <div className="rounded border p-2"><p className="text-muted-foreground">VIS (10–17)</p>{check.vis}</div>
              </div>
              <p className="flex gap-2 text-xs text-muted-foreground"><Info className="size-3.5 shrink-0" />
                Prüfziffer Position 9 nach nordamerikanischem Verfahren: {check.checkDigit.matches ? "stimmt überein" : `erwartet ${check.checkDigit.expected}, vorhanden ${check.checkDigit.actual}`}. Nur für Nordamerika verpflichtend – in anderen Märkten kein Fehler.</p>
            </div>
          ) : <ul className="grid gap-1 text-sm text-destructive">{check.errors.map((e) => <li key={e} className="flex items-center gap-2"><XCircle className="size-4 shrink-0" />{e}</li>)}</ul>)}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!check.valid || check.vin === vehicle.vin} onClick={saveManual}>Manuell übernehmen</Button>
            <Button disabled={!check.valid || busy || state !== "konfiguriert"} onClick={() => void decode()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Decoder abfragen</Button>
          </div>
          {state !== "konfiguriert" && <p className="flex flex-wrap items-center gap-2 text-xs text-warning"><PlugZap className="size-3.5" />VIN-Decoder nicht verbunden ({state === "nicht_konfiguriert" ? "keine Backend-URL" : "deaktiviert"}). <Link to="/einstellungen" className="underline">Einstellungen</Link></p>}
          {error && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Decoder-Vorschau</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          {!result ? <p className="text-sm text-muted-foreground">Noch keine Abfrage in dieser Sitzung. Ergebnisse werden erst nach Auswahl übernommen.</p> : (<>
            <p className="text-xs text-muted-foreground">{result.provider} · {dateTime(result.decodedAt)} · FIN {result.vin}</p>
            {Object.keys(result.fields).length === 0 ? <p className="text-sm">Der Decoder lieferte keine Felder.</p> : (
              <Table><TableHeader><TableRow><TableHead className="w-8" /><TableHead>Feld</TableHead><TableHead>Aktuell</TableHead><TableHead>Decoder</TableHead></TableRow></TableHeader>
                <TableBody>{Object.entries(result.fields).map(([k, v]) => (
                  <TableRow key={k}><TableCell><Checkbox aria-label={`${k} übernehmen`} disabled={result.appliedFields.includes(k)} checked={picked.includes(k) || result.appliedFields.includes(k)} onCheckedChange={(c) => setPicked(c ? [...picked, k] : picked.filter((x) => x !== k))} /></TableCell>
                    <TableCell className="text-xs">{VEHICLE_MAP[k]?.label ?? <span>{k} <Badge variant="muted">Bestand</Badge></span>}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{current(k) || "–"}</TableCell><TableCell className="font-mono text-xs">{v}</TableCell></TableRow>))}</TableBody></Table>
            )}
            <Button disabled={picked.length === 0} onClick={apply}>Auswahl übernehmen ({picked.length})</Button>
          </>)}
          {history.length > 0 && <div className="border-t pt-2 text-xs text-muted-foreground"><p className="mb-1 font-medium">Abfrageverlauf</p>
            {history.slice(0, 5).map((h) => <p key={h.id}>{dateTime(h.decodedAt)} · {h.provider} · {Object.keys(h.fields).length} Felder{h.appliedFields.length > 0 && ` · übernommen: ${h.appliedFields.join(", ")}`}</p>)}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
