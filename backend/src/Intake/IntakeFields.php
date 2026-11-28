<?php

declare(strict_types=1);

namespace App\Intake;

/** Field catalogue and validation – mirrors src/lib/intake.ts in the frontend. */
final class IntakeFields
{
    public const KEYS = ['vin', 'mileage', 'firstRegistration', 'modelYear', 'engine', 'originCountry', 'originalMarket', 'equipment', 'infotainment', 'licensePlate', 'remarks', 'photos', 'documents'];
    public const VALUE_KEYS = ['vin', 'mileage', 'mileageUnit', 'firstRegistration', 'modelYear', 'engine', 'originCountry', 'originalMarket', 'equipment', 'infotainment', 'licensePlate', 'remarks'];
    public const MODES = ['aus', 'optional', 'pflicht'];
    /** max length of free-text fields */
    private const MAX = ['engine' => 200, 'originCountry' => 100, 'originalMarket' => 100, 'equipment' => 4000, 'infotainment' => 4000, 'licensePlate' => 20, 'remarks' => 4000];
    public const LABELS = ['vin' => 'Fahrgestellnummer (VIN)', 'mileage' => 'Kilometerstand', 'firstRegistration' => 'Erstzulassung', 'modelYear' => 'Modelljahr', 'engine' => 'Motor',
        'originCountry' => 'Herkunftsland', 'originalMarket' => 'Originalmarkt', 'equipment' => 'Ausstattung', 'infotainment' => 'Infotainment / Navigation',
        'licensePlate' => 'Kennzeichen', 'remarks' => 'Bemerkungen', 'photos' => 'Fotos', 'documents' => 'Dokumente'];

    /**
     * Validates a field configuration (admin side).
     *
     * @return array<string, string> complete key → mode map
     */
    public static function modes(mixed $raw, string $path, array &$errors): array
    {
        $out = [];
        if (!\is_array($raw) || array_is_list($raw)) { $errors[] = ['path' => $path, 'message' => 'Objekt erwartet.']; return $out; }
        foreach (array_keys($raw) as $k) { if (!\in_array($k, self::KEYS, true)) { $errors[] = ['path' => "$path/$k", 'message' => 'Unbekanntes Feld.']; } }
        foreach (self::KEYS as $k) {
            $m = $raw[$k] ?? 'aus';
            if (!\in_array($m, self::MODES, true)) { $errors[] = ['path' => "$path/$k", 'message' => 'aus, optional oder pflicht erwartet.']; $m = 'aus'; }
            $out[$k] = $m;
        }
        if (!array_filter($out, static fn ($m) => $m !== 'aus')) { $errors[] = ['path' => $path, 'message' => 'Mindestens ein Feld freigeben.']; }

        return $out;
    }

    /**
     * Validates customer values against the released fields. Unknown or not-released keys are rejected (never silently stored).
     *
     * @param array<string, string> $modes
     * @param array{foto: int, dokument: int} $files
     * @return array{0: array<string, string>, 1: array<string, string>} [clean values, field → error]
     */
    public static function validate(mixed $raw, array $modes, array $files, bool $final, ?\DateTimeImmutable $now = null): array
    {
        $e = []; $clean = [];
        $year = (int) ($now ?? new \DateTimeImmutable())->format('Y');
        if (!\is_array($raw) || ($raw !== [] && array_is_list($raw))) { return [[], ['_' => 'Objekt erwartet.']]; }
        foreach ($raw as $k => $v) {
            $base = $k === 'mileageUnit' ? 'mileage' : $k;
            if (!\in_array($k, self::VALUE_KEYS, true) || ($modes[$base] ?? 'aus') === 'aus') { $e[(string) $k] = 'Dieses Feld ist nicht freigegeben.'; continue; }
            if (!\is_string($v)) { $e[$k] = 'Text erwartet.'; continue; }
            $v = trim(str_replace("\0", '', $v));
            if (mb_strlen($v) > 4000) { $e[$k] = 'Zu lang.'; continue; }
            if ($v !== '') { $clean[$k] = $v; }
        }
        $g = static fn (string $k) => $clean[$k] ?? '';
        if (($v = $g('vin')) !== '') {
            $clean['vin'] = $v = strtoupper($v);
            if (!preg_match('/^[A-HJ-NPR-Z0-9]{17}$/', $v)) { $e['vin'] = 'Die VIN hat 17 Zeichen (Buchstaben und Ziffern, ohne I, O und Q).'; }
        }
        if (($v = $g('mileage')) !== '') {
            if (!preg_match('/^\d{1,7}$/', $v)) { $e['mileage'] = 'Bitte nur ganze Zahlen ohne Punkt eingeben.'; }
            elseif (!\in_array($g('mileageUnit'), ['km', 'mi'], true)) { $e['mileage'] = 'Bitte km oder Meilen auswählen.'; }
        } elseif ($g('mileageUnit') !== '' && !\in_array($g('mileageUnit'), ['km', 'mi'], true)) { $e['mileage'] = 'Bitte km oder Meilen auswählen.'; }
        if (($v = $g('firstRegistration')) !== '') {
            $ok = preg_match('/^(\d{4})-(\d{2})(?:-(\d{2}))?$/', $v, $m) && (int) $m[2] >= 1 && (int) $m[2] <= 12 && (int) $m[1] >= 1950 && (int) $m[1] <= $year + 1;
            if (!$ok) { $e['firstRegistration'] = 'Bitte Monat und Jahr angeben.'; }
        }
        if (($v = $g('modelYear')) !== '' && (!preg_match('/^\d{4}$/', $v) || (int) $v < 1950 || (int) $v > $year + 2)) {
            $e['modelYear'] = 'Bitte ein Jahr zwischen 1950 und '.($year + 2).' angeben.';
        }
        foreach (self::MAX as $k => $max) { if (mb_strlen($g($k)) > $max) { $e[$k] = "Höchstens $max Zeichen."; } }
        if ($final) {
            foreach ($modes as $k => $m) {
                if ($m !== 'pflicht' || isset($e[$k])) { continue; }
                $filled = match ($k) { 'photos' => $files['foto'] > 0, 'documents' => $files['dokument'] > 0, default => $g($k) !== '' };
                if (!$filled) { $e[$k] = \in_array($k, ['photos', 'documents'], true) ? 'Bitte mindestens eine Datei hochladen.' : 'Pflichtfeld'; }
            }
        }

        return [$clean, $e];
    }
}
