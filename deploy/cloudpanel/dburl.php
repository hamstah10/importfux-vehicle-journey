<?php
// Helper for the shell scripts. Reads DATABASE_URL (env, .env.local.php or .env.local) without printing the password.
// Usage: php dburl.php <project_root> params|mycnf|check
declare(strict_types=1);

[$_, $root, $mode] = $argv + [null, '', ''];
$url = (string) getenv('DATABASE_URL');
if ($url === '' && is_file("$root/.env.local.php")) { $e = include "$root/.env.local.php"; $url = (string) ($e['DATABASE_URL'] ?? ''); }
if ($url === '' && is_file("$root/.env.local")) {
    foreach (file("$root/.env.local", FILE_IGNORE_NEW_LINES) ?: [] as $l) {
        if (preg_match('/^\s*DATABASE_URL\s*=\s*(.*)$/', $l, $m)) { $url = trim($m[1], " \"'"); }
    }
}
if ($url === '') { fwrite(STDERR, "DATABASE_URL fehlt in .env.local\n"); exit(2); }
$p = parse_url($url);
if ($p === false) { fwrite(STDERR, "DATABASE_URL ist ungültig\n"); exit(2); }
parse_str($p['query'] ?? '', $q);
$c = ['scheme' => $p['scheme'] ?? '', 'host' => $p['host'] ?? '', 'port' => (int) ($p['port'] ?? 3306), 'name' => ltrim($p['path'] ?? '', '/'),
    'user' => rawurldecode($p['user'] ?? ''), 'pass' => rawurldecode($p['pass'] ?? ''), 'serverVersion' => (string) ($q['serverVersion'] ?? '')];

switch ($mode) {
    case 'params':
        foreach (['DB_SCHEME' => 'scheme', 'DB_HOST' => 'host', 'DB_PORT' => 'port', 'DB_NAME' => 'name', 'DB_USER' => 'user', 'DB_SERVER_VERSION' => 'serverVersion'] as $k => $f) {
            echo $k, '=', escapeshellarg((string) $c[$f]), "\n";
        }
        echo 'DB_PASS_SET=', $c['pass'] !== '' ? '1' : '0', "\n";
        break;
    case 'mycnf':
        $q2 = fn (string $v): string => '"'.addcslashes($v, "\\\"").'"';
        echo "[client]\nuser=", $q2($c['user']), "\npassword=", $q2($c['pass']), "\nhost=", $c['host'], "\nport=", $c['port'], "\nprotocol=tcp\ndefault-character-set=utf8mb4\n";
        break;
    case 'check':
        try {
            $pdo = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], $c['port'], $c['name']), $c['user'], $c['pass'], [PDO::ATTR_TIMEOUT => 5, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
            echo $pdo->query('SELECT VERSION()')->fetchColumn(), "\n";
        } catch (Throwable $e) {
            fwrite(STDERR, 'DB-Verbindung fehlgeschlagen: '.$e->getMessage()."\n");
            exit(3);
        }
        break;
    default:
        fwrite(STDERR, "Modus: params|mycnf|check\n");
        exit(2);
}
