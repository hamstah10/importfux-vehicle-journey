import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Check, Copy, Download, Eye, FileDown, Link2, Loader2, Mail, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { uid, useApp } from "@/lib/store";
import { isApiMode } from "@/lib/mode";
import { adoptionRows, fieldDef, intakeProgress, mileageToKm, type AdoptRow } from "@/lib/intake";
import { apiErrorText } from "@/services/api";
import { flush, useSync } from "@/lib/sync";
import { requestsApi, MAIL_STATUS_LABEL, type RequestDetail, type RequestVehicle } from "@/services/intake";
import { RequestEditor } from "@/features/intake/RequestEditor";
import { RequestStatusBadge } from "@/features/intake/RequestStatusBadge";

export const Route = createFileRoute("/anfragen/$id")({
  head: () => ({ meta: [
    { title: "Datenanfrage – ImportFUX" }, { name: "description", content: "Datenanfrage verwalten, versenden und Kundenangaben prüfen." },
    { property: "og:title", content: "Datenanfrage – ImportFUX" }, { property: "og:description", content: "Datenanfrage verwalten, versenden und Kundenangaben prüfen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: RequestPage,
});

const dt = (iso: string) => (iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "–");
const ACTION_LABEL: Record<string, string> = { angelegt: "Angelegt", bearbeitet: "Bearbeitet", link_erzeugt: "Neuer Link erzeugt", einladung_gesendet: "Einladung gesendet", erinnerung_gesendet: "Erinnerung gesendet",
  versand_fehlgeschlagen: "Versand fehlgeschlagen", versand_nicht_moeglich: "Versand nicht möglich", widerrufen: "Widerrufen", erste_eingabe: "Kunde hat begonnen", fahrzeug_abgesendet: "Fahrzeug abgesendet",
  abgeschlossen: "Alle Fahrzeuge abgesendet", pruefung: "Prüfung gespeichert", datei_hochgeladen: "Datei hochgeladen", datei_geloescht: "Datei gelöscht", datei_uebernommen: "Datei in Fahrzeugakte übernommen" };
const ACTOR_LABEL: Record<string, string> = { admin: "Sie", kunde: "Kunde", system: "System" };

function RequestPage() {
  if (!isApiMode()) return <Empty action={<Button asChild variant="outline"><Link to="/anfragen">Zurück</Link></Button>}>Lokale Demo: Datenanfragen gibt es nur auf dem eigenen Server.</Empty>;
  return <Detail />;
}

function Detail() {
  const { id } = Route.useParams();
  const qc = useQueryClient(); const navigate = useNavigate();
  const q = useQuery({ queryKey: ["requests", id], queryFn: () => requestsApi.get(id) });
  const [busy, setBusy] = useState(""); const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [preview, setPreview] = useState<{ to: string; subject: string; body: string; problem: string; kind: string } | null>(null);
  const [edit, setEdit] = useState(false);
  const set = (d: RequestDetail) => { qc.setQueryData(["requests", id], d); void qc.invalidateQueries({ queryKey: ["requests"], exact: true }); };
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e) { toast.error(apiErrorText(e)); } finally { setBusy(""); } };

  if (q.isError) return <p role="alert" className="text-sm text-destructive">Anfrage konnte nicht geladen werden: {apiErrorText(q.error)}</p>;
  if (q.isPending) return <p className="text-sm text-muted-foreground">Lädt …</p>;
  const r = q.data;
  const active = !["widerrufen", "abgeschlossen"].includes(r.status);
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast.success("Link kopiert"); } catch { toast.error("Kopieren nicht möglich – Link bitte markieren und kopieren"); } };
  const send = (kind: "einladung" | "erinnerung") => run(kind, async () => {
    const res = await requestsApi.send(id, kind); set(res.request);
    if (res.status === "gesendet") { toast.success(res.message); if (res.url) setLink({ url: res.url, expiresAt: res.request.expiresAt }); }
    else toast.error(`${MAIL_STATUS_LABEL[res.status]}: ${res.message}`);
  });
  return (
    <div className="grid gap-5">
      <Button variant="ghost" size="sm" asChild className="w-fit"><Link to="/anfragen"><ArrowLeft className="size-4" />Alle Anfragen</Link></Button>
      <PageHeader title={`Anfrage an ${r.customerName || "unbekannten Kunden"}`} subtitle={`Angelegt ${dt(r.createdAt)} · Gültigkeit ${r.expiryDays} Tage${r.expiresAt ? ` · Link gültig bis ${dt(r.expiresAt)}` : ""}`}
        actions={<RequestStatusBadge s={r.status} />} />

      <Card><CardHeader><CardTitle className="text-base">Versand und Link</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          {!r.mailConfigured && <p className="text-sm text-warning">E-Mail-Versand ist auf dem Server nicht eingerichtet (MAILER_DSN). Versandversuche werden als „nicht versendet“ protokolliert; Sie können den Link kopieren und selbst weitergeben.</p>}
          <div className="flex flex-wrap gap-2">
            {r.status === "entwurf" && <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="size-4" />Bearbeiten</Button>}
            <Button variant="outline" onClick={() => void run("preview", async () => setPreview({ ...(await requestsApi.preview(id, r.status === "entwurf" ? "einladung" : "erinnerung")), kind: r.status === "entwurf" ? "Einladung" : "Erinnerung" }))}><Eye className="size-4" />E-Mail-Vorschau</Button>
            {active && <Button onClick={() => void send(r.status === "entwurf" ? "einladung" : "erinnerung")} disabled={!!busy}>{busy === "einladung" || busy === "erinnerung" ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}{r.status === "entwurf" ? "Einladung senden" : "Erinnerung senden"}</Button>}
            {active && <ConfirmLink hasLink={r.hasLink} onConfirm={() => void run("link", async () => { const l = await requestsApi.link(id); setLink(l); set(await requestsApi.get(id)); })} />}
            {r.status !== "widerrufen" && r.status !== "entwurf" && <ConfirmDelete title="Anfrage widerrufen?" description="Der Link funktioniert danach nicht mehr. Bereits abgesendete Angaben bleiben erhalten." confirmLabel="Widerrufen"
              onConfirm={() => void run("revoke", async () => { set(await requestsApi.revoke(id)); setLink(null); toast.success("Anfrage widerrufen"); })} trigger={<Button variant="outline"><Ban className="size-4" />Widerrufen</Button>} />}
            {r.status === "entwurf" && <ConfirmDelete onConfirm={() => void run("del", async () => { await requestsApi.remove(id); await qc.invalidateQueries({ queryKey: ["requests"] }); void navigate({ to: "/anfragen" }); })}
              trigger={<Button variant="ghost"><Trash2 className="size-4" />Entwurf löschen</Button>} />}
          </div>
          {link && (
            <div className="grid gap-2 rounded-md border border-primary/50 bg-primary/5 p-3">
              <p className="text-sm font-medium">Persönlicher Link (wird nur jetzt angezeigt und nirgends gespeichert)</p>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><code className="truncate rounded bg-muted px-2 py-1.5 text-xs" data-testid="intake-link">{link.url}</code>
                <Button size="sm" onClick={() => void copy(link.url)}><Copy className="size-4" />Kopieren</Button></div>
              <p className="text-xs text-muted-foreground">Gültig bis {dt(link.expiresAt)}. Ein neuer Link oder eine Erinnerung macht diesen Link ungültig.</p>
            </div>
          )}
        </CardContent></Card>

      <div className="grid gap-4">{r.vehicles.map((v) => <VehicleReview key={v.vehicleId} r={r} v={v} onChange={set} />)}</div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle className="text-base">Versandhistorie</CardTitle></CardHeader><CardContent className="grid gap-2 text-sm">
          {r.mails.length === 0 ? <p className="text-muted-foreground">Noch kein Versand.</p> : r.mails.map((m) => (
            <div key={m.id} className="rounded border p-2"><div className="flex flex-wrap items-center gap-2"><Badge variant={m.status === "gesendet" ? "default" : "destructive"}>{MAIL_STATUS_LABEL[m.status]}</Badge>
              <span>{m.kind === "einladung" ? "Einladung" : "Erinnerung"} an {m.recipient || "–"}</span><span className="text-xs text-muted-foreground">{dt(m.at)}</span></div>
              {m.error && <p className="mt-1 text-xs text-muted-foreground">{m.error}</p>}</div>))}
          <p className="text-xs text-muted-foreground">„An Mailserver übergeben“ heißt: angenommen vom Mailserver. Ob die E-Mail im Postfach ankommt, kann das System nicht feststellen.</p>
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Protokoll</CardTitle></CardHeader><CardContent className="grid max-h-96 gap-1 overflow-y-auto text-sm">
          {r.audit.map((a) => <div key={a.id} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-2"><span className="text-xs text-muted-foreground">{dt(a.at)}</span>
            <span className="min-w-0"><span className="text-muted-foreground">{ACTOR_LABEL[a.actor] ?? a.actor}:</span> {ACTION_LABEL[a.action] ?? a.action}{typeof a.detail["datei"] === "string" ? ` (${a.detail["datei"]})` : ""}</span></div>)}
        </CardContent></Card>
      </div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Vorschau {preview?.kind}</DialogTitle></DialogHeader>
          {preview && <div className="grid gap-2 text-sm">
            {preview.problem && <p className="text-warning">{preview.problem}</p>}
            <p><span className="text-muted-foreground">An:</span> {preview.to || "–"}</p><p><span className="text-muted-foreground">Betreff:</span> {preview.subject}</p>
            <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 font-sans">{preview.body}</pre></div>}
        </DialogContent></Dialog>
      <RequestEditor open={edit} onOpenChange={setEdit} title="Entwurf bearbeiten" initial={{ customerId: r.customerId, vehicles: r.vehicles.map((v) => ({ vehicleId: v.vehicleId, fields: v.fields })), expiryDays: r.expiryDays,
        inviteSubject: r.inviteSubject, inviteBody: r.inviteBody, reminderSubject: r.reminderSubject, reminderBody: r.reminderBody }}
        onSave={async (d) => { try { set(await requestsApi.update(id, d)); toast.success("Entwurf gespeichert"); } catch (e) { throw new Error(apiErrorText(e)); } }} />
    </div>
  );
}

function ConfirmLink({ hasLink, onConfirm }: { hasLink: boolean; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (<>
    <Button variant="outline" onClick={() => (hasLink ? setOpen(true) : onConfirm())}><Link2 className="size-4" />{hasLink ? "Neuen Link erzeugen" : "Link erzeugen"}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Neuen Link erzeugen?</DialogTitle></DialogHeader>
      <p className="text-sm">Der bisher versendete oder kopierte Link funktioniert danach nicht mehr. Bereits gespeicherte Eingaben des Kunden bleiben erhalten.</p>
      <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Abbrechen</Button><Button onClick={() => { setOpen(false); onConfirm(); }}>Neuen Link erzeugen</Button></DialogFooter>
    </DialogContent></Dialog>
  </>);
}

function VehicleReview({ r, v, onChange }: { r: RequestDetail; v: RequestVehicle; onChange: (d: RequestDetail) => void }) {
  const app = useApp();
  const vehicle = app.vehicles.find((x) => x.id === v.vehicleId);
  const [sel, setSel] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const files = { foto: v.uploads.filter((u) => u.kind === "foto").length, dokument: v.uploads.filter((u) => u.kind === "dokument").length };
  const p = intakeProgress(v.values, v.fields, files);
  const rows = vehicle ? adoptionRows(vehicle, app.inventory, v.values) : [];
  const submitted = v.state === "abgesendet";

  const apply = (row: AdoptRow) => {
    if (!vehicle) return;
    const val = (v.values[row.field as keyof typeof v.values] ?? "").trim();
    const src = `Kundenangabe ${new Date(v.submittedAt || Date.now()).toLocaleDateString("de-DE")} (Anfrage, unverifiziert)`;
    if (row.target.kind === "vehicle") {
      const cur = useApp.getState().vehicles.find((x) => x.id === vehicle.id)!;
      const patch = row.target.key === "mileage" ? { mileage: mileageToKm(val, v.values.mileageUnit ?? "km") } : row.target.key === "year" ? { year: Number(val) } : row.target.key === "vin" ? { vin: val.toUpperCase() } : { originCountry: val };
      app.saveVehicle({ ...cur, ...patch });
    } else if (row.target.kind === "inventory") {
      const t = row.target;
      const ex = useApp.getState().inventory.find((i) => i.vehicleId === vehicle.id && i.label === t.label);
      app.upsert("inventory", { ...(ex ?? { id: uid(), vehicleId: vehicle.id, kind: t.invKind, label: t.label, hardware: "", software: "", code: "" }), notes: `${val}\n— ${src}` }, t.label);
    } else {
      const cur = useApp.getState().vehicles.find((x) => x.id === vehicle.id)!;
      app.saveVehicle({ ...cur, notes: `${cur.notes ? `${cur.notes}\n\n` : ""}${src}: ${val}` });
    }
  };
  const decide = async (decision: "uebernommen" | "verworfen") => {
    const chosen = rows.filter((x) => sel.includes(x.field));
    if (!chosen.length) return;
    setBusy(true);
    try {
      const d = await requestsApi.review(r.id, v.vehicleId, Object.fromEntries(chosen.map((x) => [x.field, decision])));
      if (decision === "uebernommen") {
        chosen.forEach(apply); app.log(v.vehicleId, `Kundenangaben übernommen: ${chosen.map((x) => x.label).join(", ")}`);
        await flush(); // write the vehicle file to the server right away
        const err = useSync.getState().error;
        if (err) toast.error(`Fahrzeugakte nicht gespeichert: ${err}`);
      }
      onChange(d); setSel([]);
      toast.success(decision === "uebernommen" ? `${chosen.length} Angabe(n) in die Fahrzeugakte übernommen` : "Als verworfen markiert");
    } catch (e) { toast.error(apiErrorText(e)); } finally { setBusy(false); }
  };
  const adopt = async (uploadId: string) => {
    const u = v.uploads.find((x) => x.id === uploadId); if (!u || !vehicle) return;
    try {
      const docId = uid();
      const res = await requestsApi.adoptUpload(r.id, uploadId, docId);
      app.upsert("docs", { id: res.docId, vehicleId: vehicle.id, name: res.name, mime: res.mime, size: res.size, addedAt: new Date().toISOString() }, `${res.name} (Kundenupload)`);
      await flush();
      onChange(await requestsApi.get(r.id)); toast.success("Datei in die Fahrzeugdokumente übernommen");
    } catch (e) { toast.error(apiErrorText(e)); }
  };
  const download = async (uploadId: string, name: string) => {
    try { const b = await requestsApi.downloadUpload(r.id, uploadId); const url = URL.createObjectURL(b); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch (e) { toast.error(apiErrorText(e)); }
  };
  return (
    <Card data-testid={`review-${v.vehicleId}`}>
      <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <CardTitle className="truncate text-base">{vehicle ? <Link to="/fahrzeuge/$id" params={{ id: vehicle.id }} className="hover:text-primary">{v.label}</Link> : `${v.label} (gelöscht)`}</CardTitle>
        <Badge variant={submitted ? "default" : "outline"}>{submitted ? `Abgesendet ${dt(v.submittedAt)}` : v.state === "entwurf" ? `Zwischengespeichert ${dt(v.savedAt)}` : "Noch keine Eingabe"}</Badge>
      </div></CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-1"><div className="flex justify-between text-xs text-muted-foreground"><span>{p.filled} von {p.total} Feldern</span><span>{p.requiredMissing ? `${p.requiredMissing} Pflichtfeld(er) offen` : "Pflichtfelder vollständig"}</span></div><Progress value={p.percent} /></div>
        {!submitted ? <p className="text-sm text-muted-foreground">Prüfung und Übernahme sind möglich, sobald der Kunde dieses Fahrzeug abgesendet hat.</p>
          : rows.length === 0 ? <p className="text-sm text-muted-foreground">Keine Textangaben gemacht.</p> : (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">Vergleich mit der Fahrzeugakte. Kundenangaben sind unverifiziert und werden nur übernommen, was Sie auswählen.</p>
            <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground"><tr><th className="w-8 p-2" /><th className="p-2">Feld</th><th className="p-2">Aktuell in der Akte</th><th className="p-2">Kundenangabe</th><th className="p-2">Status</th></tr></thead>
              <tbody>{rows.map((row) => {
                const rv = v.review[row.field];
                return (
                  <tr key={row.field} className="border-t align-top">
                    <td className="p-2"><Checkbox aria-label={`${row.label} auswählen`} checked={sel.includes(row.field)} disabled={!!rv} onCheckedChange={(c) => setSel((s) => (c ? [...s, row.field] : s.filter((x) => x !== row.field)))} /></td>
                    <td className="p-2 font-medium">{row.label}</td>
                    <td className="max-w-[14rem] whitespace-pre-wrap break-words p-2 text-muted-foreground">{row.current || <span className="italic">leer</span>}</td>
                    <td className={`max-w-[14rem] whitespace-pre-wrap break-words p-2 ${row.same ? "" : "text-primary"}`}>{row.proposed}</td>
                    <td className="p-2 text-xs">{rv ? (rv.decision === "uebernommen" ? "Übernommen" : "Verworfen") : row.same ? "Gleich" : "Abweichend"}</td>
                  </tr>);
              })}</tbody>
            </table></div>
            <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void decide("uebernommen")} disabled={busy || !sel.length}><Check className="size-4" />Ausgewählte übernehmen</Button>
              <Button size="sm" variant="outline" onClick={() => void decide("verworfen")} disabled={busy || !sel.length}><X className="size-4" />Ausgewählte verwerfen</Button></div>
          </div>
        )}
        {v.uploads.length > 0 && <div className="grid gap-1.5"><p className="text-sm font-medium">Dateien des Kunden</p>
          {v.uploads.map((u) => (
            <div key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border p-2 text-sm">
              <span className="min-w-0 truncate">{u.kind === "foto" ? "Foto" : "Dokument"}: {u.name} <span className="text-xs text-muted-foreground">({Math.round(u.size / 1024)} KB)</span></span>
              <div className="flex shrink-0 gap-1">
                <Button size="sm" variant="ghost" onClick={() => void download(u.id, u.name)} aria-label={`${u.name} herunterladen`}><Download className="size-4" /></Button>
                {u.adoptedDocId ? <Badge variant="secondary">übernommen</Badge> : <Button size="sm" variant="outline" disabled={!submitted || !vehicle} onClick={() => void adopt(u.id)}><FileDown className="size-4" />In Akte</Button>}
              </div>
            </div>))}
        </div>}
        <p className="text-xs text-muted-foreground">Freigegeben: {Object.entries(v.fields).filter(([, m]) => m !== "aus").map(([k, m]) => `${fieldDef(k as never).label}${m === "pflicht" ? "*" : ""}`).join(", ")}</p>
      </CardContent>
    </Card>
  );
}
