import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/shared/PageHeader";
import { AssistantChat } from "@/features/ai/AssistantChat";

export const Route = createFileRoute("/assistent")({
  head: () => ({ meta: [
    { title: "KI-Assistent – ImportFUX" }, { name: "description", content: "Umrüstungsassistent mit expliziter Kontextauswahl und prüfbaren Entwürfen." },
    { property: "og:title", content: "KI-Assistent – ImportFUX" }, { property: "og:description", content: "Umrüstungsassistent mit expliziter Kontextauswahl und prüfbaren Entwürfen." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => (
    <div>
      <PageHeader title="KI-Umrüstungsassistent" subtitle="Läuft über Ihr eigenes Backend. Antworten sind Vorschläge mit Quellen- und Unsicherheitsangabe – Übernahme nur nach Prüfung." />
      <AssistantChat />
    </div>
  ),
});
