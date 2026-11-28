import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, Check, ExternalLink, Loader2, PlugZap, Send, Trash2, User, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDelete } from "@/components/shared/ConfirmDelete";
import { FormDialog, type Field } from "@/components/shared/FormDialog";
import { uid, useApp, snapshot } from "@/lib/store";
import { buildContext, CONTEXT_KEYS, type ContextKey } from "@/lib/ai-context";
import { PROMPT_TEMPLATES } from "@/lib/prompts";
import { backend, errorMessage, serviceState } from "@/services/backend";
import { dateTime, needLabel, priorityLabel, toOptions } from "@/lib/labels";
import type { AiDraft, ChatMessage, Need, Priority } from "@/lib/types";

const draftLabel = { task: "Aufgabe", matrix: "Matrix-Position", knowledge: "Wissensartikel" } as const;
const safeUrl = (u: string) => /^https?:\/\//i.test(u);
const PRIOS: Priority[] = ["niedrig", "mittel", "hoch", "kritisch"];
const NEEDS: Need[] = ["ungeklaert", "erforderlich", "optional", "nicht_erforderlich"];

export function AssistantChat({ vehicleId: fixedVehicle }: { vehicleId?: string }) {
  const data = useApp();
  const threadId = fixedVehicle ?? "global";
  const thread = data.chats.find((c) => c.id === threadId);
  const messages = thread?.messages ?? [];
  const [vehicleId, setVehicleId] = useState(fixedVehicle ?? "");
  const [keys, setKeys] = useState<ContextKey[]>(fixedVehicle ? ["vehicle", "tasks"] : ["knowledge"]);
  const [template, setTemplate] = useState("frei");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ msgId: string; draft: AiDraft } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const state = serviceState(data.settings.integration, "ai");
  const connected = state === "konfiguriert";
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  useEffect(() => { input.current?.focus(); }, [busy]);

  const send = async () => {
    const content = text.trim();
    if (!content || busy || !connected) return;
    const user: ChatMessage = { id: uid(), role: "user", content, at: new Date().toISOString(), contextKeys: keys, template, sources: [], uncertainty: "", missingInfo: [], drafts: [] };
    data.appendChat(threadId, vehicleId, user);
    setText(""); setBusy(true);
    try {
      const history = [...messages, user].filter((m) => m.role !== "error").slice(-20).map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      const res = await backend.aiChat(data.settings.integration, { locale: "de-DE", template, messages: history, context: buildContext(snapshot(), vehicleId, keys) });
      data.appendChat(threadId, vehicleId, { id: uid(), role: "assistant", content: res.message.content, at: new Date().toISOString(), contextKeys: keys, template,
        sources: res.sources, uncertainty: res.uncertainty, missingInfo: res.missingInfo,
        drafts: res.drafts.map((d) => ({ id: uid(), type: d.type, status: "offen", data: Object.fromEntries(Object.entries(d.data).map(([k, v]) => [k, v === null ? "" : String(v)])) })) });
    } catch (e) {
      data.appendChat(threadId, vehicleId, { id: uid(), role: "error", content: errorMessage(e), at: new Date().toISOString(), contextKeys: [], template, sources: [], uncertainty: "", missingInfo: [], drafts: [] });
    } finally { setBusy(false); }
  };

  const setDraftStatus = (msgId: string, draftId: string, status: AiDraft["status"]) => {
    const m = messages.find((x) => x.id === msgId); if (!m) return;
    data.updateChatMessage(threadId, msgId, { drafts: m.drafts.map((d) => (d.id === draftId ? { ...d, status } : d)) });
  };

  const vehicleOpts = data.vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model}` }));
  const cats = data.settings.categories.map((c) => ({ value: c, label: c }));
  const reviewFields = (t: AiDraft["type"]): Field[] => t === "task"
    ? [{ key: "vehicleId", label: "Fahrzeug", type: "select", options: vehicleOpts, required: true }, { key: "title", label: "Titel", required: true }, { key: "category", label: "Kategorie", type: "select", options: cats },
      { key: "priority", label: "Priorität", type: "select", options: toOptions(priorityLabel) }, { key: "notes", label: "Notizen", type: "textarea" }, { key: "sources", label: "Quellen", type: "textarea" }]
    : t === "matrix"
    ? [{ key: "vehicleId", label: "Fahrzeug", type: "select", options: vehicleOpts, required: true }, { key: "system", label: "System", required: true }, { key: "need", label: "Handlungsbedarf", type: "select", options: toOptions(needLabel) },
      { key: "current", label: "Ist-Zustand", type: "textarea" }, { key: "target", label: "Zielzustand", type: "textarea" }, { key: "source", label: "Quelle", full: true }]
    : [{ key: "title", label: "Titel", required: true, full: true }, { key: "category", label: "Kategorie", type: "select", options: cats }, { key: "tags", label: "Schlagworte" },
      { key: "content", label: "Inhalt", type: "textarea", required: true }, { key: "sources", label: "Quellen", type: "textarea" }];

  const accept = (vals: Record<string, unknown>) => {
    if (!review) return;
    const g = (k: string) => String(vals[k] ?? "");
    const src = `KI-Entwurf übernommen am ${dateTime(new Date().toISOString())} – vor Umsetzung prüfen.`;
    if (review.draft.type === "task") {
      data.upsert("tasks", { id: uid(), vehicleId: g("vehicleId"), title: g("title"), category: g("category"), status: "zu_pruefen", priority: PRIOS.includes(g("priority") as Priority) ? (g("priority") as Priority) : "mittel",
        notes: g("notes"), sources: [g("sources"), src].filter(Boolean).join("\n"), plannedHours: null, actualHours: null, cost: null, dependsOn: [], parentId: null, isFinalCheck: false, checkResult: "offen" }, g("title"));
    } else if (review.draft.type === "matrix") {
      data.upsert("matrix", { id: uid(), vehicleId: g("vehicleId"), system: g("system"), current: g("current"), target: g("target"), need: NEEDS.includes(g("need") as Need) ? (g("need") as Need) : "ungeklaert",
        status: "zu_pruefen", source: [g("source"), "KI-Entwurf"].filter(Boolean).join(" · "), evidence: "", taskIds: [] }, g("system"));
    } else {
      data.saveKnowledge({ id: uid(), title: g("title"), category: g("category"), content: g("content"), sources: [g("sources"), src].filter(Boolean).join("\n"), tags: g("tags"), updatedAt: "" });
    }
    setDraftStatus(review.msgId, review.draft.id, "uebernommen");
    toast.success(`${draftLabel[review.draft.type]} übernommen`);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <Card className="flex min-h-[560px] flex-col">
        {!connected && (
          <div className="flex flex-wrap items-center gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">
            <PlugZap className="size-4 text-warning" /><span className="font-medium">KI nicht verbunden</span>
            <span className="text-muted-foreground">{state === "nicht_konfiguriert" ? "Keine Backend-URL konfiguriert." : "KI-Integration ist deaktiviert."} Es werden keine Antworten erzeugt oder simuliert.</span>
            <Button asChild size="sm" variant="outline" className="ml-auto"><Link to="/einstellungen">Einstellungen</Link></Button>
          </div>
        )}
        <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {messages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Noch keine Nachrichten. Kontext wählen, Vorlage nutzen oder Frage eingeben.</p>}
          {messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`flex size-7 shrink-0 items-center justify-center rounded-md ${m.role === "user" ? "bg-secondary" : m.role === "error" ? "bg-destructive/20 text-destructive" : "bg-gradient-primary text-primary-foreground"}`}>
                {m.role === "user" ? <User className="size-4" /> : m.role === "error" ? <AlertTriangle className="size-4" /> : <Bot className="size-4" />}</div>
              <div className={`min-w-0 max-w-[85%] ${m.role === "user" ? "rounded-lg bg-secondary px-3 py-2" : ""}`}>
                {m.role === "error" && <p className="text-xs font-medium text-destructive">Anfrage fehlgeschlagen – keine KI-Antwort</p>}
                <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{dateTime(m.at)}{m.role === "user" && m.contextKeys.length > 0 && ` · Kontext: ${m.contextKeys.map((k) => CONTEXT_KEYS.find((c) => c.key === k)?.label).join(", ")}`}</p>
                {m.role === "assistant" && (
                  <div className="mt-2 grid gap-2">
                    <div className="flex flex-wrap gap-1.5"><Badge variant={m.uncertainty === "niedrig" ? "success" : m.uncertainty === "mittel" ? "warning" : "danger"}>Unsicherheit: {m.uncertainty || "unbekannt"}</Badge>
                      {m.sources.length === 0 && <Badge variant="danger">Keine Quellen angegeben</Badge>}</div>
                    {m.sources.length > 0 && <div className="text-xs"><p className="text-muted-foreground">Quellen:</p><ul className="grid gap-0.5">{m.sources.map((s, i) => <li key={i}>{safeUrl(s.url) ? <a className="inline-flex items-center gap-1 text-info hover:underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.title || s.url}<ExternalLink className="size-3" /></a> : s.title}</li>)}</ul></div>}
                    {m.missingInfo.length > 0 && <div className="rounded-md border border-warning/30 bg-warning/10 p-2 text-xs"><p className="font-medium text-warning">Fehlende Angaben</p><ul className="list-disc pl-4">{m.missingInfo.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                    {m.drafts.map((d) => (
                      <div key={d.id} className="rounded-md border border-dashed p-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2"><Badge variant="info">Entwurf: {draftLabel[d.type]}</Badge><span className="truncate font-medium">{d.data["title"] ?? d.data["system"] ?? ""}</span>
                          {d.status === "offen" ? <span className="ml-auto flex gap-1">
                            <Button size="sm" variant="outline" className="h-7" onClick={() => setReview({ msgId: m.id, draft: d })}><Check className="size-3.5" />Prüfen & übernehmen</Button>
                            <Button size="sm" variant="ghost" className="h-7" onClick={() => setDraftStatus(m.id, d.id, "verworfen")}><X className="size-3.5" />Verwerfen</Button></span>
                            : <Badge variant={d.status === "uebernommen" ? "success" : "muted"} className="ml-auto">{d.status === "uebernommen" ? "Übernommen" : "Verworfen"}</Badge>}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Anfrage an Backend läuft …</div>}
          <div ref={end} />
        </div>
        <form className="grid gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <Textarea ref={input} aria-label="Nachricht" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={connected ? "Frage an den Umrüstungsassistenten …" : "Nicht verbunden – Senden ist deaktiviert"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">Antworten sind Vorschläge. Nichts wird automatisch übernommen.</p>
            <Button type="submit" disabled={!connected || busy || !text.trim()}><Send className="size-4" />Senden</Button>
          </div>
        </form>
      </Card>
      <div className="grid content-start gap-4">
        <Card><CardContent className="grid gap-3 p-4">
          {!fixedVehicle && (<div className="grid gap-1.5"><Label htmlFor="ai-veh">Fahrzeug (für Fahrzeugkontext)</Label>
            <Select value={vehicleId || "__none"} onValueChange={(x) => setVehicleId(x === "__none" ? "" : x)}><SelectTrigger id="ai-veh"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__none">– kein Fahrzeug –</SelectItem>{vehicleOpts.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select></div>)}
          <div className="grid gap-1.5"><Label>Kontext mitsenden</Label>
            {CONTEXT_KEYS.map((c) => {
              const needsVehicle = c.key !== "knowledge" && !vehicleId;
              return <label key={c.key} className={`flex items-center gap-2 text-sm ${needsVehicle ? "opacity-50" : ""}`}>
                <Checkbox disabled={needsVehicle} checked={keys.includes(c.key) && !needsVehicle} onCheckedChange={(x) => setKeys(x ? [...keys, c.key] : keys.filter((k) => k !== c.key))} />{c.label}</label>;
            })}
            <p className="text-[11px] text-muted-foreground">Nur ausgewählte Bereiche werden beim Senden an Ihr Backend übertragen.</p>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="ai-tpl">Promptvorlage</Label>
            <Select value={template} onValueChange={(t) => { setTemplate(t); const tpl = PROMPT_TEMPLATES.find((p) => p.id === t); if (tpl?.text) setText(tpl.text); input.current?.focus(); }}>
              <SelectTrigger id="ai-tpl"><SelectValue /></SelectTrigger>
              <SelectContent>{PROMPT_TEMPLATES.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent></Select></div>
          <ConfirmDelete title="Chatverlauf löschen?" onConfirm={() => data.clearChat(threadId)} trigger={<Button variant="outline" size="sm" disabled={messages.length === 0}><Trash2 className="size-4" />Verlauf löschen</Button>} />
        </CardContent></Card>
      </div>
      <FormDialog open={!!review} onOpenChange={(o) => !o && setReview(null)} title={review ? `${draftLabel[review.draft.type]} prüfen und übernehmen` : ""}
        fields={review ? reviewFields(review.draft.type) : []} initial={review ? { vehicleId, ...review.draft.data } : {}} onSubmit={accept}
        extra={<p className="text-xs text-warning sm:col-span-2">KI-Entwurf: Inhalte vor dem Speichern prüfen und korrigieren. Keine ungeprüften Codierwerte übernehmen.</p>} />
    </div>
  );
}
