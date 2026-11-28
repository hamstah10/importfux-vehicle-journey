<?php

declare(strict_types=1);

namespace App\Resource;

/** Structural validation of the frontend Settings object. */
final class SettingsValidator
{
    /** @return list<array{path: string, message: string}> */
    public static function check(mixed $s): array
    {
        if (!\is_array($s) || array_is_list($s)) { return [['path' => '/settings', 'message' => 'Objekt erwartet.']]; }
        $e = [];
        $allowed = ['categories', 'countries', 'defaultTargetCountry', 'marketRegions', 'integration', 'intake'];
        foreach (array_keys($s) as $k) { if (!\in_array($k, $allowed, true)) { $e[] = ['path' => "/settings/$k", 'message' => 'Unbekanntes Feld.']; } }
        foreach (['categories', 'countries', 'marketRegions'] as $k) {
            $v = $s[$k] ?? null;
            if (!\is_array($v) || !array_is_list($v) || \count($v) > 500) { $e[] = ['path' => "/settings/$k", 'message' => 'Liste erwartet.']; continue; }
            foreach ($v as $i => $x) { if (!\is_string($x) || mb_strlen($x) > 150) { $e[] = ['path' => "/settings/$k/$i", 'message' => 'Text (max. 150) erwartet.']; } }
        }
        if (!\is_string($s['defaultTargetCountry'] ?? null) || mb_strlen($s['defaultTargetCountry']) > 150) { $e[] = ['path' => '/settings/defaultTargetCountry', 'message' => 'Text erwartet.']; }
        $e = array_merge($e, self::intake($s['intake'] ?? null));
        $i = $s['integration'] ?? null;
        if (!\is_array($i)) { $e[] = ['path' => '/settings/integration', 'message' => 'Objekt erwartet.']; return $e; }
        $types = ['backendBaseUrl' => 'string', 'aiEnabled' => 'bool', 'vinEnabled' => 'bool', 'lastTestAt' => 'string', 'lastTestOk' => '?bool', 'lastTestMessage' => 'string'];
        foreach ($types as $k => $t) {
            $v = $i[$k] ?? null;
            $ok = match ($t) { 'string' => \is_string($v) && mb_strlen($v) <= 2048, 'bool' => \is_bool($v), '?bool' => $v === null || \is_bool($v) };
            if (!$ok) { $e[] = ['path' => "/settings/integration/$k", 'message' => "Typ $t erwartet."]; }
        }
        foreach (array_keys($i) as $k) { if (!isset($types[$k])) { $e[] = ['path' => "/settings/integration/$k", 'message' => 'Unbekanntes Feld.']; } }

        return $e;
    }

    /** E-mail template and defaults for vehicle-data requests. @return list<array{path: string, message: string}> */
    private static function intake(mixed $t): array
    {
        if (!\is_array($t) || array_is_list($t)) { return [['path' => '/settings/intake', 'message' => 'Objekt erwartet.']]; }
        $e = [];
        $known = ['expiryDays', 'inviteSubject', 'inviteBody', 'reminderSubject', 'reminderBody', 'defaultFields'];
        foreach (array_keys($t) as $k) { if (!\in_array($k, $known, true)) { $e[] = ['path' => "/settings/intake/$k", 'message' => 'Unbekanntes Feld.']; } }
        $d = $t['expiryDays'] ?? null;
        if (!\is_int($d) || $d < 1 || $d > \App\Intake\IntakeService::MAX_EXPIRY_DAYS) { $e[] = ['path' => '/settings/intake/expiryDays', 'message' => 'Ganze Zahl 1–90 erwartet.']; }
        foreach (['inviteSubject' => 255, 'reminderSubject' => 255, 'inviteBody' => 20000, 'reminderBody' => 20000] as $k => $max) {
            if (!\is_string($t[$k] ?? null) || mb_strlen($t[$k]) > $max) { $e[] = ['path' => "/settings/intake/$k", 'message' => "Text (max. $max) erwartet."]; }
        }
        $f = $t['defaultFields'] ?? null;
        if (!\is_array($f) || array_is_list($f)) { $e[] = ['path' => '/settings/intake/defaultFields', 'message' => 'Objekt erwartet.']; return $e; }
        foreach ($f as $k => $m) {
            if (!\in_array($k, \App\Intake\IntakeFields::KEYS, true) || !\in_array($m, \App\Intake\IntakeFields::MODES, true)) { $e[] = ['path' => "/settings/intake/defaultFields/$k", 'message' => 'Unbekanntes Feld oder Modus.']; }
        }

        return $e;
    }
}
