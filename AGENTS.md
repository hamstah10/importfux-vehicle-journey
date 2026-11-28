<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Data mode is fixed at build time (`src/lib/mode.ts`, `VITE_DATA_MODE`): `demo` keeps the persisted zustand store in localStorage (labelled "Lokale Demo"); `api` loads `/api/state` after login, never touches localStorage and syncs diffs via `src/lib/sync.ts`, stopping with a visible error on failure. Why: self-hosted server is the source of truth, no silent fallbacks.
- Self-hosted backend lives in `backend/` (Symfony, own `backend/AGENTS.md`); frontend schema changes must be mirrored in `backend/tools/gen_entities.py` plus a new migration, and seed changes re-exported with `scripts/export-seed.ts`. Why: strict server validation rejects unknown/missing fields.
- Self-host frontend is a static SPA (`npm run build:selfhost`, output `dist/client`); client code must not live in folders named `server`. Why: TanStack import protection blocks them in the client bundle.
- Production target is CloudPanel (`deploy/cloudpanel/`, `docs/DEPLOYMENT.md`): Symfony project root = site root, SPA copied into `public/` beside `index.php` (never overwritten), Nginx `/api/` uses `rewrite ^ /index.php last;` (try_files would serve PHP source), CloudPanel's PHP/FPM block is never edited. Scripts run as site user, change nothing without `--apply`, back up first. Why: user's real VPS layout; no destructive defaults.
- `src/lib/sync.ts` compares records with key-order independent `canon()` JSON and counts pending changes immediately on every store change. Why: avoid spurious PUTs after load and protect the debounce window from reloads.
- Customer intake (`/erfassung/$token`, `src/lib/intake.ts`, backend `src/Intake/`): token only in header `X-Intake-Token` for API calls, only its SHA-256 in the DB, new token on every link/reminder (sent only after mail success), proposals stored separately and adopted per field by the admin via normal sync; field rules mirrored in `IntakeFields.php`. Demo mode shows no links or sending. Why: no-account customer access without leaking internal data or tokens.
- `FormDialog` never returns the `id` from `initial` unless `id` is a field. Why: new records spread `{...blank, id: uid()}` first and an empty id overwrote it.
- Persisted store is versioned; `src/lib/migrate.ts` `normalize()` upgrades any stored or imported data (fills defaults, never drops records) and, only during version migration, re-adds missing initial seed vehicles by ID. Bump the persist version and extend `normalize()` for every schema change. Why: user data must survive upgrades and backup restores.
- Search/diagnostic helpers (`src/lib/diag.ts`) only build external search URLs and suggest DTC patterns for user review; the app never fetches research or claims automatic results. Why: no external APIs, no fabricated findings.
- AI assistant and VIN decoder call only the user's own backend proxy via `src/services/backend.ts` (contracts in `src/services/contracts.ts`, documented in `docs/INTEGRATION.md`); session-cookie auth, no API keys in the frontend, requests only on explicit user action, responses Zod-validated, results applied only after per-item confirmation. Why: user requires own Symfony proxy and no automatic changes.
- Document blobs live in IndexedDB in demo mode and in the backend's private storage in api mode (`src/lib/docs-db.ts` dispatches); only metadata is in the store. Backup export embeds blobs as data URLs. Why: localStorage size limits.
- KPI/progress/cost math lives in pure functions in `src/lib/kpi.ts` with tests in `src/test/kpi.test.ts`. Why: dashboard values must be computed, not hardcoded.
- Seed data uses deterministic IDs and leaves unknown facts (VIN, origin country, equipment, coding parameters) empty. Why: never fabricate vehicle data.
