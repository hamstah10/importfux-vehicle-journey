import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { FormDialog } from "@/components/shared/FormDialog";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { uid, useApp } from "@/lib/store";
import { date } from "@/lib/labels";
import type { KnowledgeEntry } from "@/lib/types";

export const Route = createFileRoute("/wissen")({
  head: () => ({ meta: [
    { title: "Wissensdatenbank – ImportFUX" }, { name: "description", content: "Gesammeltes Umrüstungswissen mit Quellen." },
    { property: "og:title", content: "Wissensdatenbank – ImportFUX" }, { property: "og:description", content: "Gesammeltes Umrüstungswissen mit Quellen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Knowledge,
});

function Knowledge() {
  const { knowledge, settings, saveKnowledge, deleteKnowledge } = useApp();
  const [q, setQ] = useState(""); const [cat, setCat] = useState("alle");
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<KnowledgeEntry | null>(null);
  const list = knowledge.filter((k) => (cat === "alle" || k.category === cat) && `${k.title} ${k.content} ${k.tags}`.toLowerCase().includes(q.toLowerCase()));
  const blank: KnowledgeEntry = { id: "", title: "", category: settings.categories[0] ?? "", content: "", sources: "", tags: "", updatedAt: "" };
  return (
    <div>
      <PageHeader title="Wissensdatenbank" subtitle="Eigene, belegte Erkenntnisse – nur mit Quelle eintragen."
        actions={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />Eintrag</Button>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
        <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Suche" className="pl-8" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={cat} onValueChange={setCat}><SelectTrigger aria-label="Kategorie"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="alle">Alle Kategorien</SelectItem>{settings.categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
      </div>
      {list.length === 0 ? <Empty action={<Button variant="outline" onClick={() => { setEditing(null); setOpen(true); }}>Ersten Eintrag anlegen</Button>}>Keine Einträge vorhanden.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((k) => (
            <Card key={k.id}>
              <CardHeader className="pb-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <CardTitle className="truncate text-base">{k.title}</CardTitle>
                <div className="flex"><Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => { setEditing(k); setOpen(true); }}><Pencil className="size-4" /></Button>
                  <ConfirmDelete onConfirm={() => deleteKnowledge(k.id)} trigger={<Button size="icon" variant="ghost" aria-label="Löschen"><Trash2 className="size-4" /></Button>} /></div>
              </div><div className="flex flex-wrap gap-1"><Badge variant="danger">{k.category}</Badge>{k.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <Badge key={t} variant="muted">{t}</Badge>)}</div></CardHeader>
              <CardContent className="text-sm"><p className="whitespace-pre-wrap">{k.content}</p>
                {k.sources && <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">Quellen: {k.sources}</p>}
                <p className="mt-2 text-xs text-muted-foreground">Aktualisiert {date(k.updatedAt)}</p></CardContent>
            </Card>
          ))}
        </div>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title={editing ? "Eintrag bearbeiten" : "Neuer Eintrag"} initial={{ ...(editing ?? blank) }}
        fields={[{ key: "title", label: "Titel", required: true, full: true }, { key: "category", label: "Kategorie", type: "select", options: settings.categories.map((c) => ({ value: c, label: c })) },
          { key: "tags", label: "Schlagworte (kommagetrennt)" }, { key: "content", label: "Inhalt", type: "textarea", required: true }, { key: "sources", label: "Quellen", type: "textarea" }]}
        onSubmit={(v) => { saveKnowledge({ ...(editing ?? { ...blank, id: uid() }), ...(v as Partial<KnowledgeEntry>) }); toast.success("Eintrag gespeichert"); }} />
    </div>
  );
}
