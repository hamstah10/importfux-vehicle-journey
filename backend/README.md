# ImportFUX Backend (Symfony 8, PHP ≥ 8.4.1)

Selbst gehostetes Single-User-Backend für ImportFUX. Deployment (CloudPanel, import.fux.business): `../docs/DEPLOYMENT.md` + `../deploy/cloudpanel/` · API: `../docs/BACKEND_API.md`.

```bash
composer install
cp .env.example .env.local          # ausfüllen
php bin/console doctrine:migrations:migrate
php bin/console app:admin:create
php bin/console app:seed:initial    # optional
php vendor/bin/phpunit              # Tests (SQLite, .env.test)
```

Schemaänderung im Frontend (`src/lib/types.ts`): Spec in `tools/gen_entities.py` anpassen, `python3 tools/gen_entities.py`,
dann eine neue Migration erzeugen (`php bin/console doctrine:migrations:diff` gegen MySQL) – die initiale Migration nie ändern.
Start-Seed aktualisieren: im Repo-Root `bun scripts/export-seed.ts`.
