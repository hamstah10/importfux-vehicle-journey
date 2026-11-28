import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Users, Send, Bot, Globe, BookOpen, Car, Gauge, KanbanSquare, LayoutTemplate, NotebookPen, Settings, Wrench } from "lucide-react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useApp } from "@/lib/store";
import { isApiMode } from "@/lib/mode";
import { ServerStatus } from "@/components/selfhost/ServerGate";

const nav = [
  { title: "Dashboard", url: "/", icon: Gauge },
  { title: "Fahrzeuge", url: "/fahrzeuge", icon: Car },
  { title: "Aufgaben", url: "/aufgaben", icon: KanbanSquare },
  { title: "Kunden", url: "/kunden", icon: Users },
  { title: "Datenanfragen", url: "/anfragen", icon: Send },
  { title: "KI-Assistent", url: "/assistent", icon: Bot },
  { title: "Recherchecenter", url: "/recherche", icon: NotebookPen },
  { title: "Marktvergleich", url: "/maerkte", icon: Globe },
  { title: "Werkzeuge", url: "/werkzeuge", icon: Wrench },
  { title: "Wissensdatenbank", url: "/wissen", icon: BookOpen },
  { title: "Vorlagen", url: "/vorlagen", icon: LayoutTemplate },
  { title: "Einstellungen", url: "/einstellungen", icon: Settings },
] as const;

function Logo() {
  return (
    <div className="flex items-center gap-2 overflow-hidden px-1 py-1">
      <div className="bg-gradient-primary flex size-8 shrink-0 items-center justify-center rounded-md font-mono text-sm font-bold text-primary-foreground shadow-glow">IF</div>
      <div className="min-w-0 group-data-[collapsible=icon]:hidden">
        <div className="font-semibold tracking-tight">Import<span className="text-primary">FUX</span></div>
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Umrüstung intern</div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const vehicles = useApp((s) => s.vehicles.length);
  const active = (u: string) => (u === "/" ? path === "/" : path.startsWith(u));
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <div className="print:hidden"><Sidebar collapsible="icon">
          <SidebarHeader><Logo /></SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Werkstatt</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {nav.map((n) => (
                    <SidebarMenuItem key={n.url}>
                      <SidebarMenuButton asChild isActive={active(n.url)} tooltip={n.title}>
                        <Link to={n.url}><n.icon className="size-4" /><span>{n.title}</span>
                          {n.url === "/fahrzeuge" && <span className="ml-auto font-mono text-xs text-muted-foreground">{vehicles}</span>}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter><p className="px-2 text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden">{isApiMode() ? "Eigener Server · Single-User" : "Lokale Demo · nur dieser Browser"}</p></SidebarFooter>
        </Sidebar></div>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="print:hidden sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur">
            <SidebarTrigger />
            <span className="truncate text-sm text-muted-foreground">ImportFUX · Internationale Fahrzeugumrüstung</span>
            <div className="ml-auto flex items-center">
              {isApiMode()
                ? <HeaderServerStatus />
                : <span title="Daten liegen nur in diesem Browser (localStorage/IndexedDB), nicht auf dem Server." className="rounded border border-primary/50 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">Lokale Demo</span>}
            </div>
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-6 print:p-0">{children}</main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function HeaderServerStatus() {
  const hydrated = useApp((s) => s.hydrated);
  return hydrated ? <ServerStatus /> : null;
}
