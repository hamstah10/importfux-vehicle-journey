import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Columns3, List, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, Empty } from "@/components/shared/PageHeader";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/StatusBadge";
import { useApp } from "@/lib/store";
import { isBlocked } from "@/lib/kpi";
import { priorityLabel, taskStatusLabel, toOptions } from "@/lib/labels";
import type { Task, TaskStatus } from "@/lib/types";

export const Route = createFileRoute("/aufgaben")({
  head: () => ({ meta: [
    { title: "Aufgaben – ImportFUX" }, { name: "description", content: "Alle Aufgaben fahrzeugübergreifend als Liste oder Kanban." },
    { property: "og:title", content: "Aufgaben – ImportFUX" }, { property: "og:description", content: "Alle Aufgaben fahrzeugübergreifend als Liste oder Kanban." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AllTasks,
});

const STATUSES = toOptions(taskStatusLabel);

function AllTasks() {
  const data = useApp();
  const [view, setView] = useState<"liste" | "kanban">("kanban");
  const [q, setQ] = useState(""); const [veh, setVeh] = useState("alle"); const [prio, setPrio] = useState("alle");
  const [cat, setCat] = useState("alle"); const [status, setStatus] = useState("alle"); const [extra, setExtra] = useState("alle");
  const [dragId, setDragId] = useState<string | null>(null);
  const vName = (id: string) => { const v = data.vehicles.find((x) => x.id === id); return v ? `${v.brand} ${v.model}` : "–"; };
  const list = useMemo(() => data.tasks.filter((t) =>
    `${t.title} ${t.notes} ${t.category}`.toLowerCase().includes(q.toLowerCase()) && (veh === "alle" || t.vehicleId === veh) &&
    (prio === "alle" || t.priority === prio) && (cat === "alle" || t.category === cat) && (status === "alle" || t.status === status) &&
    (extra === "alle" || (extra === "blockiert" && isBlocked(t, data.tasks)) || (extra === "pruefung" && t.isFinalCheck))), [data.tasks, q, veh, prio, cat, status, extra]);
  const move = (t: Task, s: TaskStatus) => { if (t.status !== s) data.upsert("tasks", { ...t, status: s }, `${t.title} → ${taskStatusLabel[s]}`); };
  const reset = () => { setQ(""); setVeh("alle"); setPrio("alle"); setCat("alle"); setStatus("alle"); setExtra("alle"); };

  const Filter = ({ label, value, onChange, opts }: { label: string; value: string; onChange: (v: string) => void; opts: { value: string; label: string }[] }) => (
    <Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="alle">{label}: alle</SelectItem>{opts.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
  );

  return (
    <div>
      <PageHeader title="Aufgaben" subtitle={`${list.length} von ${data.tasks.length} Aufgaben`}
        actions={<div className="flex rounded-md border p-0.5">
          <Button size="sm" variant={view === "kanban" ? "secondary" : "ghost"} onClick={() => setView("kanban")}><Columns3 className="size-4" />Kanban</Button>
          <Button size="sm" variant={view === "liste" ? "secondary" : "ghost"} onClick={() => setView("liste")}><List className="size-4" />Liste</Button></div>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <Input aria-label="Suche" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} className="xl:col-span-2" />
        <Filter label="Fahrzeug" value={veh} onChange={setVeh} opts={data.vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model}` }))} />
        <Filter label="Status" value={status} onChange={setStatus} opts={STATUSES} />
        <Filter label="Priorität" value={prio} onChange={setPrio} opts={toOptions(priorityLabel)} />
        <Filter label="Kategorie" value={cat} onChange={setCat} opts={data.settings.categories.map((c) => ({ value: c, label: c }))} />
        <Filter label="Merkmal" value={extra} onChange={setExtra} opts={[{ value: "blockiert", label: "Blockiert" }, { value: "pruefung", label: "Abschlussprüfung" }]} />
      </div>
      {list.length === 0 ? <Empty action={<Button variant="outline" onClick={reset}>Filter zurücksetzen</Button>}>Keine Aufgaben für diese Filter.</Empty> : view === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {STATUSES.filter((s) => status === "alle" || s.value === status).map((s) => {
            const col = list.filter((t) => t.status === s.value);
            return (
              <div key={s.value} className="flex w-64 shrink-0 flex-col rounded-lg border bg-card/50" onDragOver={(e) => e.preventDefault()}
                onDrop={() => { const t = data.tasks.find((x) => x.id === dragId); if (t) move(t, s.value); setDragId(null); }} aria-label={`Spalte ${s.label}`}>
                <div className="flex items-center justify-between border-b px-3 py-2"><TaskStatusBadge s={s.value} /><span className="font-mono text-xs text-muted-foreground">{col.length}</span></div>
                <div className="grid gap-2 p-2">
                  {col.map((t) => (
                    <div key={t.id} draggable onDragStart={() => setDragId(t.id)} className="cursor-grab rounded-md border bg-card p-2.5 text-sm active:cursor-grabbing">
                      <Link to="/fahrzeuge/$id" params={{ id: t.vehicleId }} search={{ tab: "aufgaben" }} className="flex items-start gap-1 font-medium hover:text-primary">
                        {isBlocked(t, data.tasks) && <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-label="Blockiert" />}{t.parentId && "↳ "}{t.title}</Link>
                      <p className="truncate text-xs text-muted-foreground">{vName(t.vehicleId)}</p>
                      <div className="mt-2 flex items-center justify-between gap-1"><PriorityBadge s={t.priority} />
                        <Select value={t.status} onValueChange={(x) => move(t, x as TaskStatus)}>
                          <SelectTrigger aria-label="Status verschieben" className="h-7 w-auto gap-1 px-2 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>{STATUSES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                        </Select></div>
                    </div>
                  ))}
                  {col.length === 0 && <p className="p-2 text-center text-xs text-muted-foreground">Hierher ziehen</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card><Table>
          <TableHeader><TableRow><TableHead>Aufgabe</TableHead><TableHead className="hidden md:table-cell">Fahrzeug</TableHead><TableHead className="hidden sm:table-cell">Priorität</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>{list.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="max-w-64"><Link to="/fahrzeuge/$id" params={{ id: t.vehicleId }} search={{ tab: "aufgaben" }} className="flex items-center gap-1 truncate font-medium hover:text-primary">{isBlocked(t, data.tasks) && <Lock className="size-3.5 shrink-0 text-primary" />}{t.title}</Link><p className="truncate text-xs text-muted-foreground">{t.category}</p></TableCell>
              <TableCell className="hidden md:table-cell text-xs">{vName(t.vehicleId)}</TableCell>
              <TableCell className="hidden sm:table-cell"><PriorityBadge s={t.priority} /></TableCell>
              <TableCell><Select value={t.status} onValueChange={(x) => move(t, x as TaskStatus)}>
                <SelectTrigger aria-label="Status ändern" className="h-8 w-auto border-0 bg-transparent p-0 shadow-none"><TaskStatusBadge s={t.status} /></SelectTrigger>
                <SelectContent>{STATUSES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></Card>
      )}
    </div>
  );
}
