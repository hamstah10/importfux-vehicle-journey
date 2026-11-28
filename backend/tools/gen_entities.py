#!/usr/bin/env python3
"""Generates Doctrine record entities, the resource registry and the initial MySQL migration
from one schema spec that mirrors src/lib/types.ts. Re-run after every frontend schema change:
    python3 backend/tools/gen_entities.py
Then add a NEW migration for the delta (never edit an applied migration)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TS = ["zu_pruefen", "nicht_erforderlich", "offen", "in_arbeit", "wartet", "erledigt"]
PRIO = ["niedrig", "mittel", "hoch", "kritisch"]
VER = ["unverifiziert", "teilweise", "verifiziert", "widerlegt"]
DIAG = ["vorher", "nachher"]
V = ("vehicleId", "s", 64)
T = 1_000_000  # max chars for long text

# field: (name, kind, arg, column_override)
# kinds: s=string(len) t=text(max) i=int? I=int f=float? F=float b=bool e=enum j=json list/map
SPEC = {
 "vehicles": ("Vehicle", "vehicle", [("brand","s",100),("model","s",150),("modelNote","s",255),("chassis","s",50),("year","i",None),("vin","s",17),
   ("originCountry","s",100),("targetCountry","s",100),("status","e",["eingang","in_arbeit","wartet","abgeschlossen"]),("mileage","i",None),("notes","t",T),
   ("createdAt","s",40),("updatedAt","s",40),("customerId","s",64)]),
 "tasks": ("Task", "task", [V,("title","s",255),("category","s",100),("status","e",TS),("priority","e",PRIO),("notes","t",T),("sources","t",T),
   ("plannedHours","f",None),("actualHours","f",None),("cost","f",None),("dependsOn","j","list"),("parentId","n",64),("isFinalCheck","b",None),
   ("checkResult","e",["offen","bestanden","nicht_bestanden"])]),
 "codings": ("Coding", "coding", [V,("ecu","s",150),("tool","s",150),("originalValue","t",T),("targetValue","t",T),("backup","t",T),
   ("result","e",["geplant","erfolgreich","fehlgeschlagen","zurueckgesetzt"]),("date","s",40,"entry_date"),("notes","t",T)]),
 "parts": ("Part", "part", [V,("name","s",255),("oemNumber","s",100),("supplier","s",150),("orderStatus","e",["angefragt","bestellt","geliefert","verbaut","storniert"]),
   ("quantity","I",None),("unitCost","f",None),("notes","t",T)]),
 "costs": ("CostEntry", "cost_entry", [V,("label","s",255),("category","s",100),("amount","F",None),("date","s",40,"entry_date")]),
 "docs": ("DocumentMeta", "document", [V,("name","s",255),("mime","s",150),("size","I",None,"size_bytes"),("addedAt","s",40)]),
 "history": ("HistoryEntry", "history_entry", [V,("at","s",40,"at_time"),("text","t",T,"entry_text")]),
 "knowledge": ("KnowledgeEntry", "knowledge_entry", [("title","s",255),("category","s",100),("content","t",T),("sources","t",T),("tags","s",500),("updatedAt","s",40)]),
 "templates": ("TaskTemplate", "task_template", [("name","s",255),("description","t",T),("tasks","j","list")]),
 "matrix": ("MatrixItem", "matrix_item", [V,("system","s",150,"system_name"),("current","t",T,"current_state"),("target","t",T,"target_state"),
   ("need","e",["ungeklaert","erforderlich","optional","nicht_erforderlich"]),("status","e",TS),("source","t",T),("evidence","t",T),("taskIds","j","list")]),
 "inventory": ("InventoryItem", "inventory_item", [V,("kind","e",["infotainment","steuergeraet","ausstattungscode","markt","sonstiges"]),("label","s",255),
   ("hardware","s",255),("software","s",255),("code","s",100,"code_value"),("notes","t",T)]),
 "beforeAfter": ("BeforeAfter", "before_after", [V,("system","s",150,"system_name"),("before","t",T,"before_state"),("after","t",T,"after_state"),
   ("beforeDocId","s",64),("afterDocId","s",64),("date","s",40,"entry_date")]),
 "research": ("ResearchNote", "research_note", [V,("taskId","s",64),("title","s",255),("url","s",2048),("date","s",40,"entry_date"),("verification","e",VER),("content","t",T)]),
 "tools": ("ToolEntry", "tool_entry", [("name","s",150),("manufacturer","s",150),("purpose","t",T),("version","s",100),("license","s",150),("notes","t",T)]),
 "workspaces": ("Workspace", "workspace", [("phase","e",["bestand","vergleich","recherche","plan","durchfuehrung","funktionspruefung","abschluss"]),
   ("checks","j","map"),("planConfirmed","b",None),("planConfirmedAt","s",40),("notes","j","map")]),
 "researchTemplates": ("ResearchTemplate", "research_template", [V,("name","s",255),("description","t",T),("approaches","j","list")]),
 "markets": ("MarketEntry", "market_entry", [("region","s",100),("area","s",150),("content","t",T),("source","t",T),("validUntil","s",40),("verification","e",VER)]),
 "diagSessions": ("DiagSession", "diag_session", [V,("phase","e",DIAG),("date","s",40,"entry_date"),("tool","s",150),("fileName","s",255),("docId","s",64),
   ("excerpt","t",T),("notes","t",T)]),
 "dtcs": ("Dtc", "dtc", [V,("sessionId","s",64),("phase","e",DIAG),("code","s",20,"code_value"),("description","t",T),("ecu","s",150),
   ("status","e",["aktiv","passiv","geloescht","unbekannt"])]),
 "checklist": ("CheckItem", "check_item", [V,("area","s",150),("item","s",255,"item_name"),("result","e",["offen","ok","nicht_ok","nicht_anwendbar"]),("note","t",T)]),
 "chats": ("ChatThread", "chat_thread", [V,("messages","j","list")]),
 "customers": ("Customer", "customer", [("name","s",150),("company","s",150),("email","s",254),("phone","s",50),("notes","t",T),("createdAt","s",40),("updatedAt","s",40)]),
 "vinDecodes": ("VinDecodeRecord", "vin_decode", [V,("vin","s",17),("provider","s",100),("decodedAt","s",40),("fields","j","map"),("appliedFields","j","list"),("appliedAt","s",40)]),
}
ID_FIELD = {"workspaces": "vehicleId"}

def snake(n):
    out = ""
    for c in n:
        out += ("_" + c.lower()) if c.isupper() else c
    return out

def php_field(f):
    name, kind, arg = f[0], f[1], f[2]
    col = f[3] if len(f) > 3 else snake(name)
    a = []
    if kind == "s":
        a += [f"#[ORM\\Column(name: '{col}', type: 'string', length: {arg})]", f"#[Assert\\Length(max: {arg})]"]; decl = f"public string ${name} = '';"
    elif kind == "n":
        a += [f"#[ORM\\Column(name: '{col}', type: 'string', length: {arg}, nullable: true)]", f"#[Assert\\Length(max: {arg})]"]; decl = f"public ?string ${name} = null;"
    elif kind == "t":
        a += [f"#[ORM\\Column(name: '{col}', type: 'text')]", f"#[Assert\\Length(max: {arg})]"]; decl = f"public string ${name} = '';"
    elif kind == "i":
        a += [f"#[ORM\\Column(name: '{col}', type: 'integer', nullable: true)]", "#[Assert\\Range(min: -2147483648, max: 2147483647)]"]; decl = f"public ?int ${name} = null;"
    elif kind == "I":
        a += [f"#[ORM\\Column(name: '{col}', type: 'integer')]", "#[Assert\\Range(min: 0, max: 2147483647)]"]; decl = f"public int ${name} = 0;"
    elif kind == "f":
        a += [f"#[ORM\\Column(name: '{col}', type: 'float', nullable: true)]"]; decl = f"public ?float ${name} = null;"
    elif kind == "F":
        a += [f"#[ORM\\Column(name: '{col}', type: 'float')]"]; decl = f"public float ${name} = 0.0;"
    elif kind == "b":
        a += [f"#[ORM\\Column(name: '{col}', type: 'boolean')]"]; decl = f"public bool ${name} = false;"
    elif kind == "e":
        ch = ", ".join(f"'{c}'" for c in arg)
        a += [f"#[ORM\\Column(name: '{col}', type: 'string', length: 32)]", f"#[Assert\\Choice(choices: [{ch}])]"]; decl = f"public string ${name} = '{arg[0]}';"
    elif kind == "j":
        a += [f"#[ORM\\Column(name: '{col}', type: 'json')]"]; decl = f"/** @var array<mixed> */\n    public array ${name} = [];"
    return "\n".join("    " + x for x in a) + "\n    " + decl

def sql_col(f):
    name, kind, arg = f[0], f[1], f[2]
    col = f[3] if len(f) > 3 else snake(name)
    t = {"s": f"VARCHAR({arg}) NOT NULL", "n": f"VARCHAR({arg}) DEFAULT NULL", "t": "LONGTEXT NOT NULL", "i": "INT DEFAULT NULL", "I": "INT NOT NULL",
         "f": "DOUBLE PRECISION DEFAULT NULL", "F": "DOUBLE PRECISION NOT NULL", "b": "TINYINT(1) NOT NULL", "e": "VARCHAR(32) NOT NULL", "j": "JSON NOT NULL"}[kind]
    return f"{col} {t}"

edir = ROOT / "src/Entity/Record"; edir.mkdir(parents=True, exist_ok=True)
reg, sqls = [], []
for res, (cls, table, fields) in SPEC.items():
    has_vehicle = any(f[0] == "vehicleId" for f in fields)
    idx = f"#[ORM\\Index(name: 'idx_{table}_vehicle', columns: ['vehicle_id'])]\n" if has_vehicle else ""
    body = "\n\n".join(php_field(f) for f in fields)
    (edir / f"{cls}.php").write_text(f"""<?php

declare(strict_types=1);

// GENERATED by backend/tools/gen_entities.py – do not edit by hand.

namespace App\\Entity\\Record;

use App\\Entity\\AbstractRecord;
use Doctrine\\ORM\\Mapping as ORM;
use Symfony\\Component\\Validator\\Constraints as Assert;

#[ORM\\Entity]
#[ORM\\Table(name: '{table}')]
{idx}class {cls} extends AbstractRecord
{{
{body}
}}
""")
    fs = []
    for f in fields:
        k, arg = f[1], f[2]
        if k == "e": spec = "['enum', [" + ", ".join(f"'{c}'" for c in arg) + "]]"
        elif k in ("s", "n", "t"): spec = f"['{ {'s':'string','n':'nullable_string','t':'string'}[k] }', {arg}]"
        elif k == "j": spec = f"['json', '{arg}']"
        else: spec = f"['{ {'i':'nullable_int','I':'int','f':'nullable_float','F':'float','b':'bool'}[k] }', null]"
        fs.append(f"                '{f[0]}' => {spec},")
    reg.append(f"""            '{res}' => ['class' => Record\\{cls}::class, 'idField' => '{ID_FIELD.get(res, 'id')}', 'fields' => [
{chr(10).join(fs)}
            ]],""")
    cols = ["id VARCHAR(64) NOT NULL"] + [sql_col(f) for f in fields] + ["server_updated_at DATETIME NOT NULL"]
    if has_vehicle: cols.append(f"INDEX idx_{table}_vehicle (vehicle_id)")
    cols.append("PRIMARY KEY(id)")
    sqls.append(f"CREATE TABLE {table} ({', '.join(cols)}) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`")

(ROOT / "src/Resource").mkdir(parents=True, exist_ok=True)
(ROOT / "src/Resource/ResourceRegistry.php").write_text(f"""<?php

declare(strict_types=1);

// GENERATED by backend/tools/gen_entities.py – do not edit by hand.

namespace App\\Resource;

use App\\Entity\\Record;

/**
 * Maps the frontend AppData collections to Doctrine entities and field rules.
 * Field kinds: string|nullable_string (max length), int|nullable_int, float|nullable_float, bool, enum (choices), json (list|map).
 */
final class ResourceRegistry
{{
    /** @return array<string, array{{class: class-string<\\App\\Entity\\AbstractRecord>, idField: string, fields: array<string, array{{0: string, 1: mixed}}>}}> */
    public static function all(): array
    {{
        return [
{chr(10).join(reg)}
        ];
    }}
}}
""")

sqls += [
 "CREATE TABLE app_settings (id INT NOT NULL, data JSON NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`",
 "CREATE TABLE app_user (id INT AUTO_INCREMENT NOT NULL, username VARCHAR(180) NOT NULL, roles JSON NOT NULL, password VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, UNIQUE INDEX uniq_app_user_username (username), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`",
]
tables = [t for _, t, _ in SPEC.values()] + ["app_settings", "app_user"]
ups = "\n".join(f"        $this->addSql(\"{s}\");" for s in sqls)
downs = "\n".join(f"        $this->addSql('DROP TABLE {t}');" for t in reversed(tables))
import sys
mdir = ROOT / "migrations"; mdir.mkdir(exist_ok=True)
mig = mdir / "Version20261128000000.php"
if not mig.exists() or "--rewrite-initial-migration" in sys.argv:
  mig.write_text(f"""<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\\DBAL\\Platforms\\AbstractMySQLPlatform;
use Doctrine\\DBAL\\Schema\\Schema;
use Doctrine\\Migrations\\AbstractMigration;

/** Initial ImportFUX schema (MySQL 8 / MariaDB 10.6+). Generated once by backend/tools/gen_entities.py. */
final class Version20261128000000 extends AbstractMigration
{{
    public function getDescription(): string
    {{
        return 'Initial ImportFUX schema: all frontend data models, settings and single admin user';
    }}

    public function up(Schema $schema): void
    {{
        $this->abortIf(!$this->connection->getDatabasePlatform() instanceof AbstractMySQLPlatform, 'Diese Migration ist für MySQL/MariaDB geschrieben.');
{ups}
    }}

    public function down(Schema $schema): void
    {{
{downs}
    }}
}}
""")
print(f"generated {len(SPEC)} entities")
