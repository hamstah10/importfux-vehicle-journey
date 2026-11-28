import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { VehicleStatusBadge } from "@/components/shared/StatusBadge";
import { uid, useApp } from "@/lib/store";
import { progress, vehicleCosts } from "@/lib/kpi";
import { eur, toOptions, vehicleStatusLabel } from "@/lib/labels";
import { emptyVehicle, toVehicle, vehicleFields } from "@/features/vehicle/vehicleForm";

export const Route = createFileRoute("/fahrzeuge/")({
  head: () => ({ meta: [
    { title: "Fahrzeuge – ImportFUX" }, { name: "description", content: "Alle Fahrzeugakten mit Suche, Filter und Fortschritt." },
    { property: "og:title", content: "Fahrzeuge – ImportFUX" }, { property: "og:description", content: "Alle Fahrzeugakten mit Suche, Filter und Fortschritt." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: VehicleList,
});

function VehicleList() {
  const data = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("alle");
  const [brand, setBrand] = useState("alle");
  const [open, setOpen] = useState(false);
  const brands = [...new Set(data.vehicles.map((v) => v.brand))].sort();

  const list = useMemo(() => data.vehicles.filter((v) => {
    const hay = `${v.brand} ${v.model} ${v.chassis} ${v.vin} ${v.modelNote} ${v.year ?? ""}`.toLowerCase();
    return hay.includes(q.toLowerCase()) && (status === "alle" || v.status === status) && (brand === "alle" || v.brand === brand);
  }), [data.vehicles, q, status, brand]);

  return (
    <div>
      <PageHeader title="Fahrzeuge" subtitle={`${list.length} von ${data.vehicles.length} Fahrzeugakten`}
        actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" />Fahrzeug anlegen</Button>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
        <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input aria-label="Suche" className="pl-8" placeholder="Marke, Modell, Baureihe, FIN …" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="alle">Alle Status</SelectItem>{toOptions(vehicleStatusLabel).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
        <Select value={brand} onValueChange={setBrand}><SelectTrigger aria-label="Marke"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="alle">Alle Marken</SelectItem>{brands.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select>
      </div>
      {list.length === 0 ? <Empty action={<Button variant="outline" onClick={() => { setQ(""); setStatus("alle"); setBrand("alle"); }}>Filter zurücksetzen</Button>}>Keine Fahrzeuge gefunden.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => {
            const tasks = data.tasks.filter((t) => t.vehicleId === v.id);
            const p = progress(tasks);
            return (
              <Link key={v.id} to="/fahrzeuge/$id" params={{ id: v.id }}>
                <Card className="h-full transition-colors hover:border-primary/50">
                  <CardContent className="p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <div className="min-w-0"><p className="text-xs uppercase tracking-wider text-muted-foreground">{v.brand}</p><p className="truncate text-lg font-semibold">{v.model}</p></div>
                      <div className="self-start"><VehicleStatusBadge s={v.status} /></div>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-muted-foreground">Baujahr</dt><dd className="font-mono">{v.year ?? "–"}</dd>
                      <dt className="text-muted-foreground">Baureihe</dt><dd className="font-mono">{v.chassis || "–"}</dd>
                      <dt className="text-muted-foreground">FIN</dt><dd className="truncate font-mono">{v.vin || "–"}</dd>
                      <dt className="text-muted-foreground">Zielmarkt</dt><dd>{v.targetCountry || "–"}</dd>
                      <dt className="text-muted-foreground">Kosten</dt><dd className="font-mono">{eur(vehicleCosts(data, v.id).total)}</dd>
                    </dl>
                    {v.modelNote && <p className="mt-2 truncate text-xs text-warning">{v.modelNote}</p>}
                    <div className="mt-3 flex items-center gap-2"><Progress value={p} className="h-1.5" /><span className="shrink-0 whitespace-nowrap font-mono text-xs">{p} %</span></div>
                    <p className="mt-1 text-xs text-muted-foreground">{tasks.filter((t) => t.status === "erledigt" || t.status === "nicht_erforderlich").length} / {tasks.length} Aufgaben abgeschlossen</p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="Neues Fahrzeug" fields={vehicleFields(data.settings)}
        initial={{ ...emptyVehicle(data.settings) }}
        onSubmit={(vals) => {
          const id = uid(); const ts = new Date().toISOString();
          data.saveVehicle(toVehicle({ ...emptyVehicle(data.settings), id, createdAt: ts }, vals));
          toast.success("Fahrzeug angelegt");
          void navigate({ to: "/fahrzeuge/$id", params: { id } });
        }} />
    </div>
  );
}
