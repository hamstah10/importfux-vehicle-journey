import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AssistantChat } from "@/features/ai/AssistantChat";
import { VinPanel } from "@/features/vin/VinPanel";
import { WorkspaceTab } from "@/features/vehicle/Workspace";
import { ChecklistTab, DiagTab } from "@/features/vehicle/DiagTabs";
import { ArrowLeft, ClipboardList, FileText, Pencil, Trash2 } from "lucide-react";
import { BeforeAfterTab, InventoryTab, MatrixTab, ResearchTable } from "@/features/vehicle/TechTabs";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { VehicleStatusBadge } from "@/components/shared/StatusBadge";
import { useApp } from "@/lib/store";
import { deleteDoc } from "@/lib/docs-db";
import { toVehicle, vehicleFields } from "@/features/vehicle/vehicleForm";
import { CodingsTab, CostsTab, DocsTab, HistoryTab, OverviewTab, PartsTab, TasksTab } from "@/features/vehicle/Tabs";

const TABS = [["uebersicht", "Übersicht"], ["arbeitsbereich", "Arbeitsbereich"], ["matrix", "Matrix"], ["bestand", "Bestand"], ["aufgaben", "Aufgaben"], ["diagnose", "Diagnose"], ["funktionspruefung", "Funktionsprüfung"], ["codierungen", "Codierungen"], ["ersatzteile", "Ersatzteile"], ["dokumente", "Dokumente"], ["vorher-nachher", "Vorher/Nachher"], ["recherche", "Recherche"], ["kosten", "Kosten"], ["fin", "FIN-Decoder"], ["assistent", "KI-Assistent"], ["verlauf", "Verlauf"]] as const;

export const Route = createFileRoute("/fahrzeuge/$id")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: () => ({ meta: [
    { title: "Fahrzeugakte – ImportFUX" }, { name: "description", content: "Fahrzeugakte mit Aufgaben, Codierungen, Teilen, Dokumenten und Kosten." },
    { property: "og:title", content: "Fahrzeugakte – ImportFUX" }, { property: "og:description", content: "Fahrzeugakte mit Aufgaben, Codierungen, Teilen, Dokumenten und Kosten." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: VehicleDetail,
});

function VehicleDetail() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const data = useApp();
  const v = data.vehicles.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  if (!v) return <Empty action={<Button asChild variant="outline"><Link to="/fahrzeuge">Zur Fahrzeugliste</Link></Button>}>Fahrzeugakte nicht gefunden.</Empty>;
  const current = TABS.some(([k]) => k === tab) ? tab! : "uebersicht";

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link to="/fahrzeuge"><ArrowLeft className="size-4" />Fahrzeuge</Link></Button>
      <PageHeader title={`${v.brand} ${v.model}`} subtitle={[v.year, v.chassis, v.modelNote].filter(Boolean).join(" · ")}
        actions={<>
          <VehicleStatusBadge s={v.status} />
          <Button asChild variant="outline"><Link to="/fahrzeuge/$id/arbeitskarte" params={{ id: v.id }}><ClipboardList className="size-4" />Arbeitskarte</Link></Button>
          <Button asChild variant="outline"><Link to="/fahrzeuge/$id/bericht" params={{ id: v.id }}><FileText className="size-4" />Abschlussbericht</Link></Button>
          <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="size-4" />Bearbeiten</Button>
          <ConfirmDelete title="Fahrzeugakte löschen?" description="Alle Aufgaben, Codierungen, Teile, Dokumente und Kosten dieses Fahrzeugs werden entfernt."
            onConfirm={() => { data.docs.filter((d) => d.vehicleId === v.id).forEach((d) => void deleteDoc(d.id)); data.deleteVehicle(v.id); toast.success("Fahrzeugakte gelöscht"); void navigate({ to: "/fahrzeuge" }); }}
            trigger={<Button variant="destructive"><Trash2 className="size-4" />Löschen</Button>} />
        </>} />
      <Tabs value={current} onValueChange={(t) => void navigate({ to: ".", search: { tab: t }, replace: true })}>
        <div className="overflow-x-auto pb-1"><TabsList>{TABS.map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList></div>
        <TabsContent value="uebersicht"><OverviewTab v={v} /></TabsContent>
        <TabsContent value="fin"><VinPanel key={v.id} vehicle={v} /></TabsContent>
        <TabsContent value="assistent"><AssistantChat key={v.id} vehicleId={v.id} /></TabsContent>
        <TabsContent value="arbeitsbereich"><WorkspaceTab v={v} /></TabsContent>
        <TabsContent value="diagnose"><DiagTab v={v} /></TabsContent>
        <TabsContent value="funktionspruefung"><ChecklistTab v={v} /></TabsContent>
        <TabsContent value="matrix"><MatrixTab v={v} /></TabsContent>
        <TabsContent value="bestand"><InventoryTab v={v} /></TabsContent>
        <TabsContent value="vorher-nachher"><BeforeAfterTab v={v} /></TabsContent>
        <TabsContent value="recherche"><ResearchTable vehicleId={v.id} /></TabsContent>
        <TabsContent value="aufgaben"><TasksTab v={v} /></TabsContent>
        <TabsContent value="codierungen"><CodingsTab v={v} /></TabsContent>
        <TabsContent value="ersatzteile"><PartsTab v={v} /></TabsContent>
        <TabsContent value="dokumente"><DocsTab v={v} /></TabsContent>
        <TabsContent value="kosten"><CostsTab v={v} /></TabsContent>
        <TabsContent value="verlauf"><HistoryTab v={v} /></TabsContent>
      </Tabs>
      <FormDialog open={edit} onOpenChange={setEdit} title="Fahrzeug bearbeiten" fields={vehicleFields(data.settings)} initial={{ ...v }}
        onSubmit={(vals) => { data.saveVehicle(toVehicle(v, vals)); toast.success("Gespeichert"); }} />
    </div>
  );
}
