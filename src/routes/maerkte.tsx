import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { VerificationBadge } from "@/features/vehicle/TechTabs";
import { uid, useApp } from "@/lib/store";
import { date, toOptions, verificationLabel } from "@/lib/labels";
import type { MarketEntry } from "@/lib/types";

export const Route = createFileRoute("/maerkte")({
  head: () => ({ meta: [
    { title: "Marktvergleich – ImportFUX" }, { name: "description", content: "Marktvergleichsmatrix nach Region und Prüfbereich mit Quellen und Gültigkeit." },
    { property: "og:title", content: "Marktvergleich – ImportFUX" }, { property: "og:description", content: "Marktvergleichsmatrix nach Region und Prüfbereich mit Quellen und Gültigkeit." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Markets,
});

function Markets() {
  const { markets, settings, updateSettings, saveMarket, deleteMarket } = useApp();
  const [newRegion, setNewRegion] = useState("");
  const [cell, setCell] = useState<MarketEntry | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);
  const regions = settings.marketRegions;
  const areas = settings.categories;
  const find = (region: string, area: string) => markets.find((m) => m.region === region && m.area === area);
  const open = (region: string, area: string) => setCell(find(region, area) ?? { id: "", region, area, content: "", source: "", validUntil: "", verification: "unverifiziert" });
  const addRegion = () => { const r = newRegion.trim(); if (!r) return; if (regions.includes(r)) { toast.error("Region existiert bereits"); return; } updateSettings({ ...settings, marketRegions: [...regions, r] }); setNewRegion(""); };

  return (
    <div>
      <PageHeader title="Marktvergleich" subtitle="Eigene, belegte Erkenntnisse je Region und Prüfbereich. Keine Rechtsauskunft – Inhalte nur mit Quelle und Gültigkeitsdatum pflegen." />
      <Card className="mb-4"><CardContent className="flex flex-wrap items-center gap-2 p-3">
        {regions.map((r) => <Badge key={r} variant="secondary" className="gap-1 pr-1">{r}<button type="button" aria-label={`${r} entfernen`} className="rounded-sm p-0.5 hover:bg-background/40" onClick={() => updateSettings({ ...settings, marketRegions: regions.filter((x) => x !== r) })}><X className="size-3" /></button></Badge>)}
        <form className="ml-auto flex gap-2" onSubmit={(e) => { e.preventDefault(); addRegion(); }}>
          <Input aria-label="Region hinzufügen" className="h-8 w-44" placeholder="Land / Region …" value={newRegion} onChange={(e) => setNewRegion(e.target.value)} />
          <Button size="sm" type="submit"><Plus className="size-4" />Region</Button></form>
      </CardContent></Card>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-xs">
          <thead><tr className="border-b"><th className="sticky left-0 bg-card p-2 text-left font-medium text-muted-foreground">Prüfbereich</th>{regions.map((r) => <th key={r} className="p-2 text-left font-medium">{r}</th>)}</tr></thead>
          <tbody>{areas.map((a) => (
            <tr key={a} className="border-b border-border/50 align-top">
              <td className="sticky left-0 bg-card p-2 font-medium">{a}</td>
              {regions.map((r) => {
                const m = find(r, a); const expired = !!m?.validUntil && m.validUntil < todayIso;
                return (
                  <td key={r} className="p-1">
                    <button type="button" aria-label={`${a} – ${r} bearbeiten`} onClick={() => open(r, a)} className="grid min-h-14 w-full content-start justify-items-start gap-1 rounded-md border border-transparent p-1.5 text-left hover:border-border hover:bg-accent/40">
                      {m ? (<><VerificationBadge s={m.verification} /><span className="line-clamp-2">{m.content || "–"}</span>
                        <span className={expired ? "text-primary" : "text-muted-foreground"}>{m.validUntil ? `gültig bis ${date(m.validUntil)}${expired ? " (abgelaufen)" : ""}` : "ohne Gültigkeitsdatum"}</span></>)
                        : <span className="text-muted-foreground/60">+ erfassen</span>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </Card>
      <FormDialog open={!!cell} onOpenChange={(o) => !o && setCell(null)} title={cell ? `${cell.area} – ${cell.region}` : ""} initial={{ ...(cell ?? {}) }}
        fields={[{ key: "content", label: "Erkenntnis / Anforderung (nur belegt)", type: "textarea" }, { key: "source", label: "Quelle", required: true, full: true },
          { key: "validUntil", label: "Gültig bis / Stand", type: "date" }, { key: "verification", label: "Verifizierungsstatus", type: "select", options: toOptions(verificationLabel) }]}
        extra={cell?.id ? <div className="sm:col-span-2"><Button type="button" variant="ghost" className="text-primary" onClick={() => { deleteMarket(cell.id); setCell(null); toast.success("Eintrag gelöscht"); }}>Eintrag löschen</Button></div> : undefined}
        onSubmit={(vals) => { if (!cell) return; saveMarket({ ...cell, ...(vals as Partial<MarketEntry>), id: cell.id || uid() }); toast.success("Marktdaten gespeichert"); }} />
    </div>
  );
}
