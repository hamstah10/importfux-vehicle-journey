// Exports the frontend initial seed as backend/resources/seed/initial.json for `bin/console app:seed:initial`.
// Run after changing src/lib/seed.ts:  bun scripts/export-seed.ts
import { writeFileSync } from "node:fs";
import { seedData } from "../src/lib/seed";
import { normalize } from "../src/lib/migrate";

const data = normalize(seedData());
writeFileSync(new URL("../backend/resources/seed/initial.json", import.meta.url), JSON.stringify({ app: "ImportFUX", version: 1, exportedAt: "seed", data, files: {} }, null, 2) + "\n");
console.log(`seed exported: ${data.vehicles.length} vehicles, ${data.tasks.length} tasks`);
