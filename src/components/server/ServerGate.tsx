import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, CloudOff, Loader2, LogOut, RefreshCw, ServerCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, apiErrorText, setUnauthorizedHandler } from "@/services/api";
import { normalize } from "@/lib/migrate";
import { useApp } from "@/lib/store";
import { retry, startSync, stopSync, useSync, flush } from "@/lib/sync";

/** Loads the complete state from the server after login. No local fallback: on failure an error is shown. */
export async function loadFromServer() {
  const raw = await api.state();
  useApp.setState({ ...normalize(raw), hydrated: true });
  startSync(raw);
}

function LoginForm({ onDone, title }: { onDone: () => void; title: string }) {
  const [u, setU] = useState(""); const [p, setP] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.session(); await api.login(u.trim(), p); setP(""); onDone(); }
    catch (x) { setErr(apiErrorText(x)); }
    finally { setBusy(false); }
  };
  return (
    <Card className="mx-auto mt-10 w-full max-w-sm"><CardHeader><CardTitle className="flex items-center gap-2"><ServerCog className="size-5 text-primary" />{title}</CardTitle>
      <CardDescription>Persönlicher Zugang zum eigenen ImportFUX-Server.</CardDescription></CardHeader>
      <CardContent><form className="grid gap-3" onSubmit={(e) => void submit(e)}>
        <div className="grid gap-1.5"><Label htmlFor="lg-user">Benutzername</Label><Input id="lg-user" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} required /></div>
        <div className="grid gap-1.5"><Label htmlFor="lg-pw">Passwort</Label><Input id="lg-pw" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} required /></div>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <Button type="submit" disabled={busy || !u || !p}>{busy && <Loader2 className="size-4 animate-spin" />}Anmelden</Button>
      </form></CardContent></Card>
  );
}

export function ServerGate({ children }: { children: ReactNode }) {
  const hydrated = useApp((s) => s.hydrated);
  const [phase, setPhase] = useState<"check" | "login" | "loading" | "error" | "ready">("check");
  const [err, setErr] = useState("");
  const needsLogin = useSync((s) => s.needsLogin);

  const load = async () => {
    setPhase("loading");
    try { await loadFromServer(); setPhase("ready"); } catch (e) { setErr(apiErrorText(e)); setPhase("error"); }
  };
  const check = async () => {
    setPhase("check");
    try { const s = await api.session(); if (s.authenticated) await load(); else setPhase("login"); }
    catch (e) { setErr(apiErrorText(e)); setPhase("error"); }
  };
  useEffect(() => {
    setUnauthorizedHandler(() => useSync.setState({ needsLogin: true }));
    void check();
    const warn = (e: BeforeUnloadEvent) => { const s = useSync.getState(); if (s.pending > 0 || s.error) { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => { stopSync(); setUnauthorizedHandler(null); window.removeEventListener("beforeunload", warn); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "login") return <LoginForm title="Anmelden" onDone={() => void load()} />;
  if (phase === "error") return (
    <Card className="mx-auto mt-10 max-w-lg border-destructive/60"><CardHeader><CardTitle className="flex items-center gap-2 text-destructive"><CloudOff className="size-5" />Server nicht verfügbar</CardTitle>
      <CardDescription>Es werden keine lokalen Ersatzdaten angezeigt.</CardDescription></CardHeader>
      <CardContent className="grid gap-3"><p role="alert" className="text-sm">{err}</p><Button onClick={() => void check()}><RefreshCw className="size-4" />Erneut versuchen</Button></CardContent></Card>
  );
  if (phase !== "ready" || !hydrated) return <div className="grid gap-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div>;
  return (
    <>
      <SyncBar />
      {needsLogin && (
        <div className="fixed inset-0 z-50 grid place-items-start overflow-auto bg-background/90 p-4 backdrop-blur-sm">
          <LoginForm title="Sitzung abgelaufen – erneut anmelden" onDone={() => { useSync.setState({ needsLogin: false, error: null }); void flush(); }} />
        </div>
      )}
      {children}
    </>
  );
}

function SyncBar() {
  const { pending, error } = useSync();
  if (error) return (
    <div role="alert" className="mb-4 flex flex-col gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm sm:flex-row sm:items-center">
      <AlertTriangle className="size-4 shrink-0 text-destructive" />
      <span className="flex-1">{error} – {pending} Änderung(en) noch nicht auf dem Server gespeichert.</span>
      <Button size="sm" variant="outline" onClick={retry}><RefreshCw className="size-4" />Erneut senden</Button>
    </div>
  );
  return null;
}

export function ServerStatus() {
  const { pending, error } = useSync();
  const logout = async () => {
    if (pending > 0 || error) { if (!window.confirm("Es gibt ungespeicherte Änderungen. Trotzdem abmelden?")) return; }
    try { await api.logout(); } finally { stopSync(); window.location.reload(); }
  };
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className={error ? "text-destructive" : pending ? "" : "text-success"}>{error ? "Nicht gespeichert" : pending ? `Speichert … (${pending})` : "Server: gespeichert"}</span>
      <Button size="sm" variant="ghost" onClick={() => void logout()} aria-label="Abmelden"><LogOut className="size-4" /></Button>
    </div>
  );
}
