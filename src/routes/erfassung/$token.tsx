import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Lock, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { isApiMode } from "@/lib/mode";
import { INTAKE_FIELDS, intakeProgress, normFieldModes, validateIntake, type FieldModes, type FileKind, type IntakeValues } from "@/lib/intake";
import { ApiError } from "@/services/api";
import { publicIntake, type PublicVehicle, type PublicView } from "@/services/intake";

export const Route = createFileRoute("/erfassung/$token")({
  head: () => ({ meta: [
    { title: "Fahrzeugdaten ergänzen" }, { name: "description", content: "Persönliche Seite zur Eingabe von Fahrzeugdaten." },
    { name: "robots", content: "noindex, nofollow, noarchive" }, { name: "referrer", content: "no-referrer" },
    { property: "og:title", content: "Fahrzeugdaten ergänzen" }, { property: "og:description", content: "Persönliche Seite zur Eingabe von Fahrzeugdaten." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: IntakePage,
});

/** Modes as sent by the server contain only released fields; everything else counts as "aus". */
const fullModes = (f: Partial<FieldModes>): FieldModes => {
  const m = normFieldModes({});
  for (const k of Object.keys(m) as (keyof FieldModes)[]) m[k] = f[k] ?? "aus";
  return m;
};
const errFields = (e: unknown, prefix = ""): Record<string, string> => {
  if (!(e instanceof ApiError) || !e.violations.length) return {};
  return Object.fromEntries(e.violations.filter((v) => v.path.startsWith(`/${prefix}`)).map((v) => [v.path.slice(prefix.length + 1), v.message]));
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b"><div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
        <div className="bg-gradient-primary flex size-8 items-center justify-center rounded-md font-mono text-sm font-bold text-primary-foreground">IF</div>
        <span className="font-semibold">Import<span className="text-primary">FUX</span></span><span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3.5" />Persönlicher Link</span>
      </div></header>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-6">{children}</main>
    </div>
  );
}

function IntakePage() {
  const { token } = Route.useParams();
  if (!isApiMode()) return <Shell><Card><CardContent className="p-5 text-sm"><p className="font-medium">Lokale Demo</p><p className="mt-1 text-muted-foreground">Diese Eingabeseite funktioniert nur auf dem eigenen Server. In der Demo gibt es keine echten Links.</p></CardContent></Card></Shell>;
  return <Live token={token} />;
}

function Live({ token }: { token: string }) {
  const client = useMemo(() => publicIntake(token), [token]);
  const [view, setView] = useState<PublicView | null>(null);
  const [fatal, setFatal] = useState("");
  const [values, setValues] = useState<Record<string, IntakeValues>>({});
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState(false);

  const apply = (v: PublicView, keepLocal = false) => {
    setView(v);
    setValues((cur) => Object.fromEntries(v.vehicles.map((x) => [x.vehicleId, keepLocal && x.state !== "abgesendet" && cur[x.vehicleId] ? cur[x.vehicleId]! : { ...(x.values ?? {}) }])));
  };
  useEffect(() => { client.view().then((v) => apply(v)).catch((e) => setFatal(e instanceof Error ? e.message : "Fehler beim Laden.")); }, [client]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fatal) return <Shell><Card className="border-destructive/60"><CardContent className="flex gap-3 p-5"><AlertTriangle className="size-5 shrink-0 text-destructive" /><div><p className="font-medium">Seite nicht verfügbar</p><p className="mt-1 text-sm text-muted-foreground">{fatal}</p></div></CardContent></Card></Shell>;
  if (!view) return <Shell><p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lädt …</p></Shell>;

  const open = view.vehicles.filter((v) => v.state !== "abgesendet");
  const act = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } finally { setBusy(""); } };
  const localCheck = (v: PublicVehicle, final: boolean) => {
    const files = { foto: v.uploads.filter((u) => u.kind === "foto").length, dokument: v.uploads.filter((u) => u.kind === "dokument").length };
    return validateIntake(values[v.vehicleId] ?? {}, fullModes(v.fields), files, final);
  };
  const save = (v: PublicVehicle, submit: boolean) => act(`${submit ? "s" : "d"}-${v.vehicleId}`, async () => {
    const e = localCheck(v, submit);
    setErrors((p) => ({ ...p, [v.vehicleId]: e }));
    if (Object.keys(e).length) { toast.error("Bitte die markierten Angaben prüfen."); return; }
    try {
      const nv = await (submit ? client.submit(v.vehicleId, values[v.vehicleId] ?? {}) : client.save(v.vehicleId, values[v.vehicleId] ?? {}));
      apply(nv, true); toast.success(submit ? "Angaben abgesendet. Vielen Dank!" : "Zwischengespeichert");
      if (nv.readOnly) setDone(true);
    } catch (x) { setErrors((p) => ({ ...p, [v.vehicleId]: errFields(x) })); toast.error(x instanceof Error ? x.message : "Fehler"); }
  });
  const submitAll = () => act("all", async () => {
    const all: Record<string, Record<string, string>> = {};
    for (const v of open) { const e = localCheck(v, true); if (Object.keys(e).length) all[v.vehicleId] = e; }
    setErrors(all);
    if (Object.keys(all).length) { toast.error("Bei einigen Fahrzeugen fehlen noch Angaben."); return; }
    try { const nv = await client.submitAll(Object.fromEntries(open.map((v) => [v.vehicleId, values[v.vehicleId] ?? {}]))); apply(nv); setDone(true); }
    catch (x) {
      const per: Record<string, Record<string, string>> = {};
      if (x instanceof ApiError) for (const vi of x.violations) { const [, vid, f] = vi.path.split("/"); if (vid && f) (per[vid] ??= {})[f] = vi.message; }
      setErrors(per); toast.error(x instanceof Error ? x.message : "Fehler");
    }
  });

  return (
    <Shell>
      <div><h1 className="text-xl font-semibold">Guten Tag{view.customerName ? ` ${view.customerName}` : ""},</h1>
        <p className="mt-1 text-sm text-muted-foreground">bitte ergänzen Sie die Angaben zu {view.vehicles.length === 1 ? "Ihrem Fahrzeug" : `Ihren ${view.vehicles.length} Fahrzeugen`}. Sie können zwischenspeichern und später mit demselben Link weitermachen. Felder mit * sind Pflicht.</p>
        {view.expiresAt && !view.readOnly && <p className="mt-1 text-xs text-muted-foreground">Link gültig bis {new Date(view.expiresAt).toLocaleDateString("de-DE")}.</p>}</div>
      {(done || view.readOnly) && <Card className="border-success/60"><CardContent className="flex gap-3 p-4"><CheckCircle2 className="size-5 shrink-0 text-success" /><div><p className="font-medium">Vielen Dank – alle Angaben sind abgesendet.</p><p className="text-sm text-muted-foreground">Wir prüfen die Daten und melden uns bei Rückfragen. Änderungen sind über diesen Link nicht mehr möglich.</p></div></CardContent></Card>}
      {view.vehicles.map((v) => (
        <VehicleCard key={v.vehicleId} v={v} view={view} values={values[v.vehicleId] ?? {}} errors={errors[v.vehicleId] ?? {}} busy={busy}
          onChange={(k, val) => setValues((p) => ({ ...p, [v.vehicleId]: { ...(p[v.vehicleId] ?? {}), [k]: val } }))}
          onSave={(s) => void save(v, s)} client={client} onView={(nv) => apply(nv, true)} />
      ))}
      {open.length > 1 && <Button size="lg" onClick={() => void submitAll()} disabled={!!busy}>{busy === "all" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Alle {open.length} Fahrzeuge absenden</Button>}
      <p className="pb-6 text-center text-xs text-muted-foreground">Ihre Angaben werden nur für die Bearbeitung Ihres Fahrzeugs verwendet. Bitte geben Sie diesen Link nicht weiter.</p>
    </Shell>
  );
}

function VehicleCard({ v, view, values, errors, busy, onChange, onSave, client, onView }: {
  v: PublicVehicle; view: PublicView; values: IntakeValues; errors: Record<string, string>; busy: string;
  onChange: (k: keyof IntakeValues, val: string) => void; onSave: (submit: boolean) => void; client: ReturnType<typeof publicIntake>; onView: (v: PublicView) => void;
}) {
  const modes = fullModes(v.fields);
  const ro = v.state === "abgesendet" || view.readOnly;
  const files = { foto: v.uploads.filter((u) => u.kind === "foto").length, dokument: v.uploads.filter((u) => u.kind === "dokument").length };
  const p = intakeProgress(values, modes, files);
  return (
    <Card data-testid={`vehicle-${v.vehicleId}`}>
      <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <CardTitle className="truncate text-base">{v.label}</CardTitle>
        <span className={`text-xs ${ro ? "text-success" : "text-muted-foreground"}`}>{ro ? "Abgesendet" : v.state === "entwurf" ? "Zwischengespeichert" : "Offen"}</span>
      </div>
        <div className="mt-2 grid gap-1"><Progress value={p.percent} aria-label={`Fortschritt ${v.label}`} /><p className="text-xs text-muted-foreground">{p.filled} von {p.total} ausgefüllt{p.requiredMissing ? ` · ${p.requiredMissing} Pflichtfeld(er) offen` : ""}</p></div>
      </CardHeader>
      <CardContent className="grid gap-4">
        {INTAKE_FIELDS.filter((f) => modes[f.key] !== "aus").map((f) => {
          const id = `${v.vehicleId}-${f.key}`; const req = modes[f.key] === "pflicht";
          const label = <Label htmlFor={id}>{f.label}{req && <span className="text-primary"> *</span>}</Label>;
          const err = errors[f.key] && <p className="text-xs text-destructive">{errors[f.key]}</p>;
          if (f.kind === "files") return <FileField key={f.key} id={id} label={f.label} req={req} hint={f.hint} kind={f.key === "photos" ? "foto" : "dokument"} v={v} view={view} ro={ro} client={client} onView={onView} error={errors[f.key]} />;
          const val = values[f.key as keyof IntakeValues] ?? "";
          return (
            <div key={f.key} className="grid gap-1.5">
              {label}
              {f.kind === "textarea" ? <Textarea id={id} rows={3} maxLength={f.max} value={val} disabled={ro} onChange={(e) => onChange(f.key as keyof IntakeValues, e.target.value)} />
                : f.kind === "mileage" ? (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Input id={id} inputMode="numeric" value={val} disabled={ro} onChange={(e) => onChange("mileage", e.target.value.replace(/\D/g, "").slice(0, 7))} />
                    <div role="radiogroup" aria-label="Einheit" className="flex rounded-md border">
                      {(["km", "mi"] as const).map((u) => <button key={u} type="button" role="radio" aria-checked={(values.mileageUnit ?? "km") === u} disabled={ro}
                        className={`px-3 text-sm ${(values.mileageUnit ?? "km") === u ? "bg-primary text-primary-foreground" : ""}`} onClick={() => onChange("mileageUnit", u)}>{u === "km" ? "km" : "Meilen"}</button>)}
                    </div>
                  </div>)
                : <Input id={id} type={f.kind === "month" ? "month" : "text"} inputMode={f.kind === "year" ? "numeric" : undefined} maxLength={f.max || undefined} autoCapitalize={f.kind === "vin" ? "characters" : undefined}
                    value={val} disabled={ro} onChange={(e) => onChange(f.key as keyof IntakeValues, f.kind === "vin" ? e.target.value.toUpperCase().replace(/\s/g, "") : e.target.value)} />}
              {!err && <p className="text-xs text-muted-foreground">{f.hint}</p>}{err}
            </div>
          );
        })}
        {!ro && <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onSave(false)} disabled={!!busy}>{busy === `d-${v.vehicleId}` ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Zwischenspeichern</Button>
          <Button onClick={() => { if (!values.mileageUnit && values.mileage) onChange("mileageUnit", "km"); onSave(true); }} disabled={!!busy}>{busy === `s-${v.vehicleId}` ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Dieses Fahrzeug absenden</Button>
        </div>}
      </CardContent>
    </Card>
  );
}

function FileField({ id, label, req, hint, kind, v, view, ro, client, onView, error }: {
  id: string; label: string; req: boolean; hint: string; kind: FileKind; v: PublicVehicle; view: PublicView; ro: boolean; client: ReturnType<typeof publicIntake>; onView: (v: PublicView) => void; error?: string | undefined;
}) {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false);
  const list = v.uploads.filter((u) => u.kind === kind);
  const accept = kind === "foto" ? "image/jpeg,image/png,image/webp,image/heic,image/heif" : "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        if (f.size > view.maxUploadBytes) { toast.error(`${f.name}: zu groß (max. ${Math.round(view.maxUploadBytes / 1048576)} MB)`); continue; }
        try { onView(await client.upload(v.vehicleId, kind, f)); toast.success(`${f.name} hochgeladen`); } catch (e) { toast.error(`${f.name}: ${e instanceof Error ? e.message : "Fehler"}`); }
      }
    } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}{req && <span className="text-primary"> *</span>}</Label>
      {list.map((u) => (
        <div key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border px-2 py-1.5 text-sm">
          <span className="truncate">{u.name} <span className="text-xs text-muted-foreground">({Math.round(u.size / 1024)} KB)</span></span>
          {!ro && <Button size="icon" variant="ghost" aria-label={`${u.name} entfernen`} onClick={() => void client.deleteUpload(u.id).then(onView).catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Fehler"))}><Trash2 className="size-4" /></Button>}
        </div>))}
      {!ro && list.length < view.maxFilesPerKind && <>
        <input ref={ref} id={id} type="file" accept={accept} multiple className="sr-only" onChange={(e) => void upload(e.target.files)} />
        <Button type="button" variant="outline" className="w-fit" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}{kind === "foto" ? "Fotos hinzufügen" : "Dokumente hinzufügen"}</Button>
      </>}
      {error ? <p className="text-xs text-destructive">{error}</p> : <p className="text-xs text-muted-foreground">{hint}, max. {Math.round(view.maxUploadBytes / 1048576)} MB je Datei</p>}
    </div>
  );
}
