import { useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";

export type Field = {
  key: string; label: string; type?: "text" | "textarea" | "number" | "select" | "multi" | "date" | "switch";
  options?: { value: string; label: string }[]; required?: boolean; full?: boolean; placeholder?: string;
};
export type Values = Record<string, unknown>;

export function FormDialog({ open, onOpenChange, title, fields, initial, onSubmit, extra }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; fields: Field[]; initial: Values;
  onSubmit: (v: Values) => void; extra?: ReactNode;
}) {
  const [vals, setVals] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (open) { setVals(initial); setErrors({}); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: unknown) => setVals((p) => ({ ...p, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const out: Values = { ...vals };
    // never hand back the record id from `initial` (an empty id of a new record would overwrite the caller's fresh uid)
    if (!fields.some((f) => f.key === "id")) delete out["id"];
    for (const f of fields) {
      const v = vals[f.key];
      if (f.type === "number") {
        const raw = v === null || v === undefined ? "" : String(v).replace(",", ".").trim();
        if (raw === "") out[f.key] = null;
        else if (Number.isNaN(Number(raw))) errs[f.key] = "Bitte eine gültige Zahl eingeben";
        else out[f.key] = Number(raw);
      }
      if (f.required && (v === "" || v === null || v === undefined)) errs[f.key] = "Pflichtfeld";
    }
    setErrors(errs);
    if (Object.keys(errs).length === 0) { onSubmit(out); onOpenChange(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => {
            const v = vals[f.key];
            const id = `f-${f.key}`;
            return (
              <div key={f.key} className={`grid gap-1.5 ${f.full || f.type === "textarea" || f.type === "multi" ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={id}>{f.label}{f.required && <span className="text-primary"> *</span>}</Label>
                {f.type === "textarea" ? (
                  <Textarea id={id} rows={3} value={String(v ?? "")} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
                ) : f.type === "select" ? (
                  <Select value={String(v ?? "")} onValueChange={(x) => set(f.key, x)}>
                    <SelectTrigger id={id}><SelectValue placeholder="Auswählen" /></SelectTrigger>
                    <SelectContent>{f.options?.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                ) : f.type === "switch" ? (
                  <div className="flex h-9 items-center"><Switch id={id} checked={v === true} onCheckedChange={(c) => set(f.key, c)} /></div>
                ) : f.type === "multi" ? (
                  <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
                    {f.options?.length ? f.options.map((o) => {
                      const arr = Array.isArray(v) ? (v as string[]) : [];
                      return (
                        <label key={o.value} className="flex items-center gap-2 text-sm">
                          <Checkbox checked={arr.includes(o.value)} onCheckedChange={(c) => set(f.key, c ? [...arr, o.value] : arr.filter((x) => x !== o.value))} />
                          <span className="truncate">{o.label}</span>
                        </label>
                      );
                    }) : <span className="text-sm text-muted-foreground">Keine Auswahl verfügbar</span>}
                  </div>
                ) : (
                  <Input id={id} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "number" ? "decimal" : undefined}
                    value={v === null || v === undefined ? "" : String(v)} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
                )}
                {errors[f.key] && <p className="text-xs text-primary">{errors[f.key]}</p>}
              </div>
            );
          })}
          {extra}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button>
            <Button type="submit">Speichern</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
