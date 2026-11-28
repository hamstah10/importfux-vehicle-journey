import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, CheckCircle2, Circle, ClipboardList, ExternalLink, FileText, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { emptyWorkspace, useApp } from "@/lib/store";
import { isTaskDone, progress } from "@/lib/kpi";
import { compareDtcs } from "@/lib/diag";
import { dateTime, PHASES, phaseLabel } from "@/lib/labels";
import type { Phase, Vehicle } from "@/lib/types";

type Step = { key: string; label: string; evidence: string; ok: boolean; tab?: string };

export function WorkspaceTab({ v }: { v: Vehicle }) {
  const data = useApp();
  const navigate = useNavigate({ from: "/fahrzeuge/$id" });
  const ws = data.workspaces.find((w) => w.vehicleId === v.id) ?? emptyWorkspace(v.id);
  const update = (p: Partial<typeof ws>) => data.updateWorkspace(v.id, p);
  const of = <T extends { vehicleId: string }>(l: T[]) => l.filter((x) => x.vehicleId === v.id);
  const inv = of(data.inventory), docs = of(data.docs), tasks = of(data.tasks), matrix = of(data.matrix), research = of(data.research);
  const sessions = of(data.diagSessions), dtcs = of(data.dtcs), checks = of(data.checklist), parts = of(data.parts), codings = of(data.codings);
  const cmp = compareDtcs(dtcs);
  const go = (tab: string) => void navigate({ to: ".", search: { tab }, replace: true });

  const steps: Record<Phase, Step[]> = {
    bestand: [
      { key: "vin", label: "FIN / VIN erfassen", evidence: v.vin || "nicht erfasst", ok: !!v.vin, tab: "uebersicht" },
      { key: "markt", label: "Herkunftsmarkt bestimmen", evidence: v.originCountry || "nicht erfasst", ok: !!v.originCountry, tab: "uebersicht" },
      { key: "ausstattung", label: "Ausstattung / Ausstattungscodes auslesen", evidence: `${inv.filter((i) => i.kind === "ausstattungscode").length} Code(s) erfasst`, ok: inv.some((i) => i.kind === "ausstattungscode"), tab: "bestand" },
      { key: "diagnose", label: "Diagnose-Scan (vorher) durchführen", evidence: `${sessions.filter((s) => s.phase === "vorher").length} Protokoll(e), ${dtcs.filter((d) => d.phase === "vorher").length} Fehlercode(s)`, ok: sessions.some((s) => s.phase === "vorher"), tab: "diagnose" },
      { key: "teilenummern", label: "Teilenummern dokumentieren", evidence: `${inv.filter((i) => i.hardware).length + parts.filter((p) => p.oemNumber).length} Nummer(n)`, ok: inv.some((i) => i.hardware) || parts.some((p) => p.oemNumber), tab: "bestand" },
      { key: "hwsw", label: "HW/SW-Stände der Steuergeräte erfassen", evidence: `${inv.filter((i) => i.hardware || i.software).length} Steuergerät(e)`, ok: inv.some((i) => i.software), tab: "bestand" },
      { key: "fotos", label: "Fotos aufnehmen (Typschild, Display, Verbau)", evidence: `${docs.filter((d) => d.mime.startsWith("image/")).length} Foto(s)`, ok: docs.some((d) => d.mime.startsWith("image/")), tab: "dokumente" },
      { key: "zielmarkt", label: "Zielmarkt festlegen", evidence: v.targetCountry || "nicht festgelegt", ok: !!v.targetCountry, tab: "uebersicht" },
    ],
    vergleich: [
      { key: "matrix_ist", label: "Ist-Zustand je System eintragen", evidence: `${matrix.filter((m) => m.current).length} / ${matrix.length} Systeme`, ok: matrix.length > 0 && matrix.every((m) => m.current), tab: "matrix" },
      { key: "matrix_soll", label: "Zielzustand je System eintragen", evidence: `${matrix.filter((m) => m.target).length} / ${matrix.length} Systeme`, ok: matrix.length > 0 && matrix.every((m) => m.target), tab: "matrix" },
      { key: "matrix_bedarf", label: "Handlungsbedarf klären", evidence: `${matrix.filter((m) => m.need === "ungeklaert").length} noch ungeklärt`, ok: matrix.length > 0 && !matrix.some((m) => m.need === "ungeklaert"), tab: "matrix" },
    ],
    recherche: [
      { key: "quellen", label: "Quellen sammeln", evidence: `${research.length} Notiz(en)`, ok: research.length > 0, tab: "recherche" },
      { key: "verifiziert", label: "Erkenntnisse verifizieren", evidence: `${research.filter((r) => r.verification === "verifiziert").length} verifiziert, ${research.filter((r) => r.verification === "unverifiziert").length} offen`, ok: research.some((r) => r.verification === "verifiziert"), tab: "recherche" },
    ],
    plan: [
      { key: "aufgaben", label: "Aufgaben aus bestätigten Erkenntnissen anlegen", evidence: `${tasks.length} Aufgabe(n)`, ok: tasks.length > 0, tab: "aufgaben" },
      { key: "zeiten", label: "Soll-Zeiten schätzen", evidence: `${tasks.filter((t) => t.plannedHours !== null).length} / ${tasks.length} mit Soll-Zeit`, ok: tasks.length > 0 && tasks.every((t) => t.plannedHours !== null || isTaskDone(t)), tab: "aufgaben" },
    ],
    durchfuehrung: [
      { key: "fortschritt", label: "Aufgaben abarbeiten", evidence: `${progress(tasks)} % erledigt`, ok: tasks.length > 0 && progress(tasks) === 100, tab: "aufgaben" },
      { key: "codierung", label: "Codierungen mit Backup protokollieren", evidence: `${codings.length} Codierung(en), ${codings.filter((c) => !c.backup).length} ohne Backup`, ok: codings.length > 0 && codings.every((c) => !!c.backup), tab: "codierungen" },
    ],
    funktionspruefung: [
      { key: "checkliste", label: "Funktionsprüfung abarbeiten", evidence: `${checks.filter((c) => c.result !== "offen").length} / ${checks.length} geprüft, ${checks.filter((c) => c.result === "nicht_ok").length} nicht OK`, ok: checks.length > 0 && checks.every((c) => c.result !== "offen") && !checks.some((c) => c.result === "nicht_ok"), tab: "funktionspruefung" },
      { key: "scan_nachher", label: "Diagnose-Scan (nachher)", evidence: sessions.some((s) => s.phase === "nachher") ? `${cmp.resolved.length} behoben, ${cmp.remaining.length} weiterhin, ${cmp.added.length} neu` : "noch kein Nachher-Scan", ok: sessions.some((s) => s.phase === "nachher"), tab: "diagnose" },
      { key: "vorher_nachher", label: "Vorher/Nachher dokumentieren", evidence: `${of(data.beforeAfter).length} Eintrag/Einträge`, ok: of(data.beforeAfter).length > 0, tab: "vorher-nachher" },
    ],
    abschluss: [
      { key: "offen", label: "Offene Punkte klären", evidence: `${tasks.filter((t) => !isTaskDone(t)).length} offene Aufgabe(n)`, ok: tasks.length > 0 && tasks.every(isTaskDone), tab: "aufgaben" },
      { key: "pruefungen", label: "Abschlussprüfungen bestanden", evidence: `${tasks.filter((t) => t.isFinalCheck && t.checkResult === "bestanden").length} / ${tasks.filter((t) => t.isFinalCheck).length} bestanden`, ok: tasks.some((t) => t.isFinalCheck) && tasks.filter((t) => t.isFinalCheck).every((t) => t.checkResult === "bestanden"), tab: "aufgaben" },
    ],
  };
  const current = ws.phase;
  const idx = PHASES.indexOf(current);
  const phaseDone = (p: Phase) => steps[p].every((s) => s.ok || ws.checks[`${p}.${s.key}`]);

  return (
    <div className="grid gap-4">
      <Card><CardContent className="p-3">
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {PHASES.map((p, i) => (
            <li key={p}><button type="button" onClick={() => update({ phase: p })}
              className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors ${p === current ? "border-primary bg-primary/15 text-foreground" : "hover:bg-accent/50"}`}>
              {phaseDone(p) ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <span className="flex size-4 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]">{i + 1}</span>}
              <span className="truncate">{phaseLabel[p]}</span></button></li>
          ))}
        </ol>
      </CardContent></Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">{idx + 1}. {phaseLabel[current]}</CardTitle>
            <p className="text-xs text-muted-foreground">Automatische Hinweise zeigen, was erfasst ist. Abhaken bestätigt den Schritt manuell.</p></CardHeader>
          <CardContent className="grid gap-2">
            {steps[current].map((s) => {
              const k = `${current}.${s.key}`;
              return (
                <div key={k} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border p-2.5">
                  <Checkbox aria-label={`${s.label} bestätigen`} checked={!!ws.checks[k]} onCheckedChange={(c) => update({ checks: { ...ws.checks, [k]: c === true } })} />
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{s.label}</p>
                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">{s.ok ? <Check className="size-3 shrink-0 text-success" /> : <Circle className="size-3 shrink-0" />}{s.evidence}</p></div>
                  {s.tab && <Button size="sm" variant="ghost" onClick={() => go(s.tab!)}>Öffnen<ExternalLink className="size-3.5" /></Button>}
                </div>
              );
            })}
            {current === "plan" && (
              <div className="mt-2 rounded-md border border-dashed p-3">
                {ws.planConfirmed ? (
                  <div className="flex flex-wrap items-center justify-between gap-2"><Badge variant="success"><ShieldCheck className="mr-1 size-3.5" />Arbeitsplan bestätigt {ws.planConfirmedAt && `am ${dateTime(ws.planConfirmedAt)}`}</Badge>
                    <Button size="sm" variant="outline" onClick={() => { update({ planConfirmed: false, planConfirmedAt: "" }); data.log(v.id, "Arbeitsplan-Bestätigung zurückgenommen"); }}>Bestätigung zurücknehmen</Button></div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{matrix.some((m) => m.need === "ungeklaert") ? `Achtung: ${matrix.filter((m) => m.need === "ungeklaert").length} Matrix-Positionen sind noch ungeklärt.` : "Alle Matrix-Positionen geklärt."}</p>
                    <Button size="sm" disabled={tasks.length === 0} onClick={() => { const at = new Date().toISOString(); update({ planConfirmed: true, planConfirmedAt: at }); data.log(v.id, `Arbeitsplan bestätigt (${tasks.length} Aufgaben)`); toast.success("Arbeitsplan bestätigt"); }}>
                      <ShieldCheck className="size-4" />Arbeitsplan bestätigen</Button>
                  </div>
                )}
              </div>
            )}
            {current === "abschluss" && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm"><Link to="/fahrzeuge/$id/bericht" params={{ id: v.id }}><FileText className="size-4" />Abschlussbericht</Link></Button>
                <Button asChild variant="outline" size="sm"><Link to="/fahrzeuge/$id/arbeitskarte" params={{ id: v.id }}><ClipboardList className="size-4" />Arbeitskarte</Link></Button>
                <Button size="sm" disabled={v.status === "abgeschlossen"} onClick={() => { data.saveVehicle({ ...v, status: "abgeschlossen" }); toast.success("Fahrzeug als abgeschlossen markiert"); }}>Fahrzeug abschließen</Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Phasen-Notizen</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <Textarea aria-label="Phasen-Notiz" rows={6} placeholder={`Notizen zur Phase „${phaseLabel[current]}“ …`} value={ws.notes[current] ?? ""}
              onChange={(e) => update({ notes: { ...ws.notes, [current]: e.target.value } })} />
            <div className="flex items-center gap-2"><Progress value={Math.round((PHASES.filter(phaseDone).length / PHASES.length) * 100)} className="h-1.5" />
              <span className="shrink-0 font-mono text-xs">{PHASES.filter(phaseDone).length}/{PHASES.length}</span></div>
            {idx < PHASES.length - 1 && <Button variant="outline" onClick={() => update({ phase: PHASES[idx + 1]! })}>Weiter: {phaseLabel[PHASES[idx + 1]!]}<ArrowRight className="size-4" /></Button>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
