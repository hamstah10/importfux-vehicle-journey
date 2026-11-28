import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Car, Mail, Pencil, Phone, Plus, Search, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { uid, useApp } from "@/lib/store";
import { vehicleLabel } from "@/lib/intake";
import type { Customer } from "@/lib/types";

export const Route = createFileRoute("/kunden")({
  head: () => ({ meta: [
    { title: "Kunden – ImportFUX" }, { name: "description", content: "Kunden verwalten und Fahrzeuge zuordnen." },
    { property: "og:title", content: "Kunden – ImportFUX" }, { property: "og:description", content: "Kunden verwalten und Fahrzeuge zuordnen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Customers,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Customers() {
  const { customers, vehicles, saveCustomer, deleteCustomer, assignVehicles } = useApp();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<Customer | null>(null);
  const [assignFor, setAssignFor] = useState<Customer | null>(null); const [sel, setSel] = useState<string[]>([]);
  const blank: Customer = { id: "", name: "", company: "", email: "", phone: "", notes: "", createdAt: "", updatedAt: "" };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return [...customers].sort((a, b) => a.name.localeCompare(b.name, "de")).filter((c) => !s || [c.name, c.company, c.email, c.phone].some((x) => x.toLowerCase().includes(s)));
  }, [customers, q]);
  const startAssign = (c: Customer) => { setAssignFor(c); setSel(vehicles.filter((v) => v.customerId === c.id).map((v) => v.id)); };

  return (
    <div>
      <PageHeader title="Kunden" subtitle="Kontaktdaten und zugeordnete Fahrzeuge. Grundlage für Fahrzeugdatenanfragen."
        actions={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />Kunde</Button>} />
      {customers.length > 0 && <div className="relative mb-4 max-w-sm"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Name, Firma, E-Mail, Telefon" aria-label="Kunden suchen" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {customers.length === 0 ? <Empty action={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />Ersten Kunden anlegen</Button>}>Noch keine Kunden erfasst.</Empty>
        : list.length === 0 ? <Empty>Kein Kunde passt zur Suche.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const own = vehicles.filter((v) => v.customerId === c.id);
            return (
              <Card key={c.id}>
                <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="min-w-0"><CardTitle className="truncate text-base">{c.name}</CardTitle>{c.company && <p className="truncate text-sm text-muted-foreground">{c.company}</p>}</div>
                  <div className="flex shrink-0"><Button size="icon" variant="ghost" aria-label={`${c.name} bearbeiten`} onClick={() => { setEditing(c); setOpen(true); }}><Pencil className="size-4" /></Button>
                    <ConfirmDelete onConfirm={() => { deleteCustomer(c.id); toast.success("Kunde gelöscht – Fahrzeuge bleiben erhalten"); }} trigger={<Button size="icon" variant="ghost" aria-label={`${c.name} löschen`}><Trash2 className="size-4" /></Button>} /></div>
                </div></CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  <p className="flex min-w-0 items-center gap-2"><Mail className="size-4 shrink-0 text-muted-foreground" /><span className={c.email ? "truncate" : "italic text-muted-foreground"}>{c.email || "keine E-Mail"}</span></p>
                  <p className="flex min-w-0 items-center gap-2"><Phone className="size-4 shrink-0 text-muted-foreground" /><span className={c.phone ? "truncate" : "italic text-muted-foreground"}>{c.phone || "kein Telefon"}</span></p>
                  <div className="mt-1 grid gap-1">
                    <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground"><Car className="size-3.5" />Fahrzeuge ({own.length})</p>
                    {own.length === 0 ? <p className="text-xs italic text-muted-foreground">Keine zugeordnet</p> : own.map((v) => (
                      <Link key={v.id} to="/fahrzeuge/$id" params={{ id: v.id }} className="truncate text-sm hover:text-primary">{vehicleLabel(v)}</Link>))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => startAssign(c)}>Fahrzeuge zuordnen</Button>
                    {own.length > 0 && <Button size="sm" variant="outline" asChild><Link to="/anfragen" search={{ neu: c.id }}><Send className="size-4" />Daten anfragen</Link></Button>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Kunde bearbeiten" : "Neuer Kunde"} initial={{ ...(editing ?? blank) }}
        fields={[{ key: "name", label: "Name", required: true }, { key: "company", label: "Firma" }, { key: "email", label: "E-Mail", placeholder: "name@beispiel.de" },
          { key: "phone", label: "Telefon" }, { key: "notes", label: "Interne Notizen (nie für Kunden sichtbar)", type: "textarea" }]}
        onSubmit={(v) => {
          const email = String(v["email"] ?? "").trim();
          if (email && !EMAIL_RE.test(email)) { toast.error("E-Mail-Adresse ist ungültig – nicht gespeichert"); return; }
          saveCustomer({ ...(editing ?? { ...blank, id: uid() }), ...(v as Partial<Customer>), name: String(v["name"]).trim(), email });
          toast.success("Kunde gespeichert");
        }} />
      <Dialog open={!!assignFor} onOpenChange={(o) => !o && setAssignFor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Fahrzeuge für {assignFor?.name}</DialogTitle></DialogHeader>
          <div className="grid gap-2">
            {vehicles.length === 0 && <p className="text-sm text-muted-foreground">Keine Fahrzeuge vorhanden.</p>}
            {vehicles.map((v) => {
              const other = v.customerId && v.customerId !== assignFor?.id ? customers.find((c) => c.id === v.customerId) : undefined;
              return (
                <label key={v.id} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                  <Checkbox checked={sel.includes(v.id)} onCheckedChange={(c) => setSel((p) => (c ? [...p, v.id] : p.filter((x) => x !== v.id)))} aria-label={vehicleLabel(v)} />
                  <span className="min-w-0"><span className="block truncate">{vehicleLabel(v)}</span>{other && <span className="text-xs text-warning">derzeit bei {other.name} – wird umgehängt</span>}</span>
                </label>
              );
            })}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setAssignFor(null)}>Abbrechen</Button>
            <Button onClick={() => { if (assignFor) { assignVehicles(assignFor.id, sel); toast.success("Zuordnung gespeichert"); } setAssignFor(null); }}>Speichern</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
