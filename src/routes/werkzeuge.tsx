import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { uid, useApp } from "@/lib/store";
import type { ToolEntry } from "@/lib/types";

export const Route = createFileRoute("/werkzeuge")({
  head: () => ({ meta: [
    { title: "Werkzeuge – ImportFUX" }, { name: "description", content: "Diagnose- und Codierwerkzeuge der Werkstatt verwalten." },
    { property: "og:title", content: "Werkzeuge – ImportFUX" }, { property: "og:description", content: "Diagnose- und Codierwerkzeuge der Werkstatt verwalten." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Tools,
});

function Tools() {
  const { tools, codings, saveTool, deleteTool } = useApp();
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<ToolEntry | null>(null);
  const blank: ToolEntry = { id: "", name: "", manufacturer: "", purpose: "", version: "", license: "", notes: "" };
  const start = (t: ToolEntry | null) => { setEditing(t); setOpen(true); };
  return (
    <div>
      <PageHeader title="Werkzeuge" subtitle="Editierbare Beispiel-Einträge. Kompatibilität ist nicht verifiziert und muss selbst geprüft werden."
        actions={<Button onClick={() => start(null)}><Plus className="size-4" />Werkzeug</Button>} />
      {tools.length === 0 ? <Empty>Keine Werkzeuge erfasst.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tools.map((t) => {
            const used = codings.filter((c) => c.tool.trim().toLowerCase() === t.name.trim().toLowerCase()).length;
            return (
              <Card key={t.id}>
                <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <CardTitle className="truncate text-base">{t.name}</CardTitle>
                  <div className="flex"><Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => start(t)}><Pencil className="size-4" /></Button>
                    <ConfirmDelete onConfirm={() => deleteTool(t.id)} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} /></div>
                </div></CardHeader>
                <CardContent className="grid gap-1 text-sm">
                  {([["Hersteller", t.manufacturer], ["Einsatzzweck", t.purpose], ["Version", t.version], ["Lizenz", t.license]] as const).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[100px_minmax(0,1fr)] gap-2"><span className="text-muted-foreground">{k}</span><span className={v ? "truncate" : "italic text-muted-foreground"}>{v || "nicht erfasst"}</span></div>))}
                  <p className="mt-1 text-xs text-muted-foreground">In {used} Codierung(en) verwendet</p>
                  {t.notes && <p className="mt-1 flex gap-1.5 text-xs text-warning"><TriangleAlert className="size-3.5 shrink-0" />{t.notes}</p>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Werkzeug bearbeiten" : "Neues Werkzeug"} initial={{ ...(editing ?? blank) }}
        fields={[{ key: "name", label: "Name", required: true }, { key: "manufacturer", label: "Hersteller" }, { key: "purpose", label: "Einsatzzweck (selbst geprüft)" },
          { key: "version", label: "Version" }, { key: "license", label: "Lizenz / Ablauf" }, { key: "notes", label: "Notizen", type: "textarea" }]}
        onSubmit={(v) => { saveTool({ ...(editing ?? { ...blank, id: uid() }), ...(v as Partial<ToolEntry>) }); toast.success("Werkzeug gespeichert"); }} />
    </div>
  );
}
