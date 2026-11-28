import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "@/lib/store";
import { INTAKE_FIELDS, MAX_EXPIRY_DAYS, MIN_EXPIRY_DAYS, TEMPLATE_PLACEHOLDERS, vehicleLabel, type FieldMode, type FieldModes } from "@/lib/intake";
import type { RequestInput } from "@/services/intake";

export function FieldModeTable({ modes, onChange, idPrefix }: { modes: FieldModes; onChange: (m: FieldModes) => void; idPrefix: string }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {INTAKE_FIELDS.map((f) => (
        <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border px-2 py-1">
          <Label htmlFor={`${idPrefix}-${f.key}`} className="truncate text-sm font-normal">{f.label}</Label>
          <Select value={modes[f.key]} onValueChange={(v) => onChange({ ...modes, [f.key]: v as FieldMode })}>
            <SelectTrigger id={`${idPrefix}-${f.key}`} className="h-8 w-28"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="aus">Aus</SelectItem><SelectItem value="optional">Optional</SelectItem><SelectItem value="pflicht">Pflicht</SelectItem></SelectContent>
          </Select>
        </div>
      ))}
    </div>
  );
}

/** Create or edit a request draft. Nothing is sent here – sending is a separate explicit action. */
export function RequestEditor({ open, onOpenChange, initial, title, onSave }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial: RequestInput; title: string; onSave: (d: RequestInput) => Promise<void>;
}) {
  const { customers, vehicles, settings } = useApp();
  const [d, setD] = useState<RequestInput>(initial);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  useEffect(() => { if (open) { setD(initial); setErr(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = vehicles.filter((v) => v.customerId === d.customerId);
  const toggle = (vid: string, on: boolean) => setD((p) => ({ ...p, vehicles: on ? [...p.vehicles, { vehicleId: vid, fields: { ...settings.intake.defaultFields } }] : p.vehicles.filter((x) => x.vehicleId !== vid) }));
  const customer = customers.find((c) => c.id === d.customerId);
  const submit = async () => {
    setErr("");
    if (!d.customerId) return setErr("Bitte einen Kunden auswählen.");
    if (!d.vehicles.length) return setErr("Bitte mindestens ein Fahrzeug auswählen.");
    if (d.vehicles.some((v) => Object.values(v.fields).every((m) => m === "aus"))) return setErr("Je Fahrzeug mindestens ein Feld freigeben.");
    if (!d.inviteBody.includes("{{link}}") || !d.reminderBody.includes("{{link}}")) return setErr("Beide E-Mail-Texte brauchen den Platzhalter {{link}}.");
    setBusy(true);
    try { await onSave(d); onOpenChange(false); } catch (e) { setErr(e instanceof Error ? e.message : "Speichern fehlgeschlagen."); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-1.5 sm:max-w-sm"><Label htmlFor="rq-customer">Kunde</Label>
            <Select value={d.customerId} onValueChange={(v) => setD((p) => ({ ...p, customerId: v, vehicles: [] }))}>
              <SelectTrigger id="rq-customer"><SelectValue placeholder="Kunde auswählen" /></SelectTrigger>
              <SelectContent>{customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ""}</SelectItem>)}</SelectContent>
            </Select>
            {customer && !customer.email && <p className="text-xs text-warning">Für diesen Kunden ist keine E-Mail hinterlegt – Versand per E-Mail nicht möglich, nur Link kopieren.</p>}
          </div>
          {d.customerId && (
            <div className="grid gap-3">
              <Label>Fahrzeuge (nur diesem Kunden zugeordnete)</Label>
              {own.length === 0 && <p className="text-sm text-muted-foreground">Diesem Kunden sind noch keine Fahrzeuge zugeordnet (Seite Kunden → Fahrzeuge zuordnen).</p>}
              {own.map((v) => {
                const sel = d.vehicles.find((x) => x.vehicleId === v.id);
                return (
                  <div key={v.id} className="rounded-md border p-3">
                    <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={!!sel} onCheckedChange={(c) => toggle(v.id, c === true)} aria-label={`${vehicleLabel(v)} anfragen`} />{vehicleLabel(v)}</label>
                    {sel && <div className="mt-3"><p className="mb-2 text-xs text-muted-foreground">Freigegebene Felder – nur diese sieht der Kunde.</p>
                      <FieldModeTable idPrefix={`fm-${v.id}`} modes={sel.fields} onChange={(m) => setD((p) => ({ ...p, vehicles: p.vehicles.map((x) => (x.vehicleId === v.id ? { ...x, fields: m } : x)) }))} /></div>}
                  </div>
                );
              })}
            </div>
          )}
          <div className="grid gap-1.5 sm:max-w-[12rem]"><Label htmlFor="rq-days">Link gültig (Tage)</Label>
            <Input id="rq-days" type="number" min={MIN_EXPIRY_DAYS} max={MAX_EXPIRY_DAYS} value={d.expiryDays}
              onChange={(e) => setD((p) => ({ ...p, expiryDays: Math.min(MAX_EXPIRY_DAYS, Math.max(MIN_EXPIRY_DAYS, Number(e.target.value) || MIN_EXPIRY_DAYS)) }))} />
            <p className="text-xs text-muted-foreground">Zählt ab Versand bzw. Link-Erzeugung.</p></div>
          <TemplateFields value={d} onChange={(p) => setD((x) => ({ ...x, ...p }))} />
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button>
          <Button onClick={() => void submit()} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Als Entwurf speichern</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Tpl = Pick<RequestInput, "inviteSubject" | "inviteBody" | "reminderSubject" | "reminderBody">;
export function TemplateFields({ value, onChange }: { value: Tpl; onChange: (p: Partial<Tpl>) => void }) {
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">Platzhalter: {TEMPLATE_PLACEHOLDERS.join(" ")}</p>
      <div className="grid gap-1.5"><Label htmlFor="tpl-is">Betreff Einladung</Label><Input id="tpl-is" maxLength={255} value={value.inviteSubject} onChange={(e) => onChange({ inviteSubject: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="tpl-ib">Text Einladung</Label><Textarea id="tpl-ib" rows={9} value={value.inviteBody} onChange={(e) => onChange({ inviteBody: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="tpl-rs">Betreff Erinnerung</Label><Input id="tpl-rs" maxLength={255} value={value.reminderSubject} onChange={(e) => onChange({ reminderSubject: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="tpl-rb">Text Erinnerung</Label><Textarea id="tpl-rb" rows={7} value={value.reminderBody} onChange={(e) => onChange({ reminderBody: e.target.value })} /></div>
    </div>
  );
}
