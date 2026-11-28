import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Plus, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { useApp } from "@/lib/store";
import { isApiMode } from "@/lib/mode";
import { DEFAULT_INTAKE, MAX_EXPIRY_DAYS, MIN_EXPIRY_DAYS, renderTemplate, vehicleLabel, type IntakeSettings } from "@/lib/intake";
import { requestsApi, MAIL_STATUS_LABEL, type RequestInput } from "@/services/intake";
import { apiErrorText } from "@/services/api";
import { FieldModeTable, RequestEditor, TemplateFields } from "@/features/intake/RequestEditor";
import { RequestStatusBadge } from "@/features/intake/RequestStatusBadge";

export const Route = createFileRoute("/anfragen/")({
  validateSearch: (s: Record<string, unknown>): { neu?: string } => (typeof s["neu"] === "string" ? { neu: s["neu"] } : {}),
  head: () => ({ meta: [
    { title: "Datenanfragen – ImportFUX" }, { name: "description", content: "Fahrzeugdaten bei Kunden per persönlichem Link anfragen." },
    { property: "og:title", content: "Datenanfragen – ImportFUX" }, { property: "og:description", content: "Fahrzeugdaten bei Kunden per persönlichem Link anfragen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Requests,
});

const fmt = (iso: string) => (iso ? new Date(iso).toLocaleDateString("de-DE") : "–");

function Requests() {
  return (
    <div>
      <PageHeader title="Datenanfragen" subtitle="Kunden ergänzen Fahrzeugdaten über einen persönlichen Link ohne Konto. Eingaben werden erst nach Ihrer Prüfung übernommen." />
      <Tabs defaultValue={isApiMode() ? "liste" : "vorlage"}>
        <TabsList><TabsTrigger value="liste">Anfragen</TabsTrigger><TabsTrigger value="vorlage">E-Mail-Vorlage</TabsTrigger></TabsList>
        <TabsContent value="liste" className="mt-4">{isApiMode() ? <RequestList /> : <DemoNotice />}</TabsContent>
        <TabsContent value="vorlage" className="mt-4"><TemplateEditor /></TabsContent>
      </Tabs>
    </div>
  );
}

function DemoNotice() {
  return (
    <Card className="border-primary/50"><CardContent className="flex gap-3 p-4 text-sm">
      <Info className="size-5 shrink-0 text-primary" />
      <div className="grid gap-1"><p className="font-medium">Lokale Demo: Anfragen gibt es nur auf dem eigenen Server.</p>
        <p className="text-muted-foreground">Persönliche Links, die Eingabeseite für Kunden und der E-Mail-Versand brauchen den Server (import.fux.business). Hier wird nichts versendet und kein echter Link erzeugt. Kunden, Fahrzeugzuordnung und die E-Mail-Vorlage können Sie trotzdem vorbereiten.</p></div>
    </CardContent></Card>
  );
}

function RequestList() {
  const { customers, vehicles, settings } = useApp();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { neu } = Route.useSearch();
  const q = useQuery({ queryKey: ["requests"], queryFn: requestsApi.list });
  const blank = (customerId = ""): RequestInput => ({ customerId, vehicles: [], expiryDays: settings.intake.expiryDays, inviteSubject: settings.intake.inviteSubject,
    inviteBody: settings.intake.inviteBody, reminderSubject: settings.intake.reminderSubject, reminderBody: settings.intake.reminderBody });
  const [open, setOpen] = useState(false); const [init, setInit] = useState<RequestInput>(blank());
  useEffect(() => { if (neu) { setInit(blank(neu)); setOpen(true); void navigate({ to: "/anfragen", search: {}, replace: true }); } }, [neu]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setInit(blank()); setOpen(true); }} disabled={customers.length === 0}><Plus className="size-4" />Neue Anfrage</Button>
        <Button variant="outline" onClick={() => void q.refetch()}><RefreshCw className="size-4" />Aktualisieren</Button>
        {customers.length === 0 && <p className="self-center text-sm text-muted-foreground">Zuerst unter <Link to="/kunden" className="text-primary">Kunden</Link> einen Kunden anlegen.</p>}
      </div>
      {q.isError ? <p role="alert" className="text-sm text-destructive">Anfragen konnten nicht geladen werden: {apiErrorText(q.error)}</p>
        : q.isPending ? <p className="text-sm text-muted-foreground">Lädt …</p>
        : q.data.length === 0 ? <Empty>Noch keine Anfragen.</Empty> : (
        <div className="overflow-x-auto rounded-md border"><Table>
          <TableHeader><TableRow><TableHead>Kunde</TableHead><TableHead>Status</TableHead><TableHead>Fahrzeuge</TableHead><TableHead>Abgesendet</TableHead><TableHead>Gültig bis</TableHead><TableHead>Letzte E-Mail</TableHead></TableRow></TableHeader>
          <TableBody>{q.data.map((r) => (
            <TableRow key={r.id}>
              <TableCell><Link to="/anfragen/$id" params={{ id: r.id }} className="font-medium hover:text-primary">{r.customerName || "Unbekannter Kunde"}</Link><div className="text-xs text-muted-foreground">angelegt {fmt(r.createdAt)}</div></TableCell>
              <TableCell><RequestStatusBadge s={r.status} /></TableCell>
              <TableCell className="max-w-[16rem] truncate text-sm">{r.vehicleIds.map((id) => { const v = vehicles.find((x) => x.id === id); return v ? vehicleLabel(v) : "gelöschtes Fahrzeug"; }).join(", ")}</TableCell>
              <TableCell className="font-mono text-sm">{r.submittedCount}/{r.vehicleIds.length}</TableCell>
              <TableCell className="text-sm">{fmt(r.expiresAt)}</TableCell>
              <TableCell className="text-xs">{r.lastMailAt ? `${fmt(r.lastMailAt)} · ${MAIL_STATUS_LABEL[r.lastMailStatus as keyof typeof MAIL_STATUS_LABEL] ?? r.lastMailStatus}` : "–"}</TableCell>
            </TableRow>))}</TableBody>
        </Table></div>
      )}
      <RequestEditor open={open} onOpenChange={setOpen} title="Neue Datenanfrage" initial={init} onSave={async (d) => {
        try { const r = await requestsApi.create(d); await qc.invalidateQueries({ queryKey: ["requests"] }); toast.success("Entwurf gespeichert – noch nichts versendet"); void navigate({ to: "/anfragen/$id", params: { id: r.id } }); }
        catch (e) { throw new Error(apiErrorText(e)); }
      }} />
    </div>
  );
}

function TemplateEditor() {
  const { settings, updateSettings } = useApp();
  const [t, setT] = useState<IntakeSettings>(settings.intake);
  const dirty = JSON.stringify(t) !== JSON.stringify(settings.intake);
  const sample = { name: "Max Mustermann", firma: "Mustermann GmbH", fahrzeuge: "- BMW 760 XI 2023", link: isApiMode() ? "[Persönlicher Link – wird erst beim Versand erzeugt]" : "[Lokale Demo – kein echter Link]",
    ablaufdatum: new Date(Date.now() + t.expiryDays * 864e5).toLocaleDateString("de-DE") };
  const save = () => {
    if (!t.inviteBody.includes("{{link}}") || !t.reminderBody.includes("{{link}}")) { toast.error("Beide Texte brauchen den Platzhalter {{link}}."); return; }
    updateSettings({ ...settings, intake: t }); toast.success("Vorlage gespeichert");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-base">Standardwerte für neue Anfragen</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5 sm:max-w-[12rem]"><Label htmlFor="tpl-days">Link gültig (Tage)</Label>
            <Input id="tpl-days" type="number" min={MIN_EXPIRY_DAYS} max={MAX_EXPIRY_DAYS} value={t.expiryDays} onChange={(e) => setT({ ...t, expiryDays: Math.min(MAX_EXPIRY_DAYS, Math.max(MIN_EXPIRY_DAYS, Number(e.target.value) || MIN_EXPIRY_DAYS)) })} /></div>
          <div><p className="mb-2 text-sm font-medium">Standard-Felder</p><FieldModeTable idPrefix="tpl-f" modes={t.defaultFields} onChange={(m) => setT({ ...t, defaultFields: m })} /></div>
          <TemplateFields value={t} onChange={(p) => setT({ ...t, ...p })} />
          <div className="flex flex-wrap gap-2"><Button onClick={save} disabled={!dirty}><Save className="size-4" />Vorlage speichern</Button>
            <Button variant="outline" onClick={() => setT(DEFAULT_INTAKE)}>Standardtext wiederherstellen</Button></div>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Vorschau Einladung (Beispieldaten)</CardTitle></CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p><span className="text-muted-foreground">Betreff:</span> {renderTemplate(t.inviteSubject, sample)}</p>
          <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 font-sans text-sm">{renderTemplate(t.inviteBody, sample)}</pre>
        </CardContent></Card>
    </div>
  );
}
