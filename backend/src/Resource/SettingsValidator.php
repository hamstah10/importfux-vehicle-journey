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
        $allowed = ['categories', 'countries', 'defaultTargetCountry', 'marketRegions', 'integration'];
        foreach (array_keys($s) as $k) { if (!\in_array($k, $allowed, true)) { $e[] = ['path' => "/settings/$k", 'message' => 'Unbekanntes Feld.']; } }
        foreach (['categories', 'countries', 'marketRegions'] as $k) {
            $v = $s[$k] ?? null;
            if (!\is_array($v) || !array_is_list($v) || \count($v) > 500) { $e[] = ['path' => "/settings/$k", 'message' => 'Liste erwartet.']; continue; }
            foreach ($v as $i => $x) { if (!\is_string($x) || mb_strlen($x) > 150) { $e[] = ['path' => "/settings/$k/$i", 'message' => 'Text (max. 150) erwartet.']; } }
        }
        if (!\is_string($s['defaultTargetCountry'] ?? null) || mb_strlen($s['defaultTargetCountry']) > 150) { $e[] = ['path' => '/settings/defaultTargetCountry', 'message' => 'Text erwartet.']; }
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
}
