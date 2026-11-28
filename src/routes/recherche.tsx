import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/shared/PageHeader";
import { ResearchTable } from "@/features/vehicle/TechTabs";

export const Route = createFileRoute("/recherche")({
  head: () => ({ meta: [
    { title: "Recherche – ImportFUX" }, { name: "description", content: "Technische Recherche-Notizen mit Quelle und Verifizierungsstatus." },
    { property: "og:title", content: "Recherche – ImportFUX" }, { property: "og:description", content: "Technische Recherche-Notizen mit Quelle und Verifizierungsstatus." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => (
    <div>
      <PageHeader title="Recherche-Notizen" subtitle="Quellen festhalten und Verifizierungsstatus pflegen – unverifizierte Angaben nicht als Fakt übernehmen." />
      <ResearchTable />
    </div>
  ),
});
