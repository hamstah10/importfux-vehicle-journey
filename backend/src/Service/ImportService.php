<?php

declare(strict_types=1);

namespace App\Service;

use App\Entity\AppSettings;
use App\Resource\RecordMapper;
use App\Resource\ResourceRegistry;
use App\Resource\SettingsValidator;
use App\Resource\ValidationException;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Explicit one-time import of a local ImportFUX backup.
 * The whole file is validated first; any error aborts without writing. Records whose ID already
 * exists on the server are skipped (never overwritten) and reported as duplicates.
 */
final class ImportService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly RecordMapper $mapper,
        private readonly DocumentStorage $storage,
    ) {}

    /**
     * @param array<string, mixed> $payload
     * @return array{dryRun: bool, created: array<string, int>, duplicates: array<string, int>, duplicateIds: array<string, list<string>>, settings: string, files: int}
     */
    public function import(array $payload, bool $dryRun): array
    {
        if (($payload['app'] ?? null) !== 'ImportFUX' || !\is_array($payload['data'] ?? null)) {
            throw new ValidationException([['path' => '/', 'message' => 'Keine ImportFUX-Backup-Datei.']]);
        }
        $data = $payload['data'];
        $files = $payload['files'] ?? [];
        if (!\is_array($files)) { throw new ValidationException([['path' => '/files', 'message' => 'Objekt erwartet.']]); }

        $errors = [];
        $known = array_merge(array_keys(ResourceRegistry::all()), ['settings']);
        foreach (array_keys($data) as $k) {
            if (!\in_array($k, $known, true)) { $errors[] = ['path' => "/data/$k", 'message' => 'Unbekannte Sammlung.']; }
        }
        foreach (ResourceRegistry::all() as $res => $spec) {
            $list = $data[$res] ?? [];
            if (!\is_array($list) || !array_is_list($list)) { $errors[] = ['path' => "/data/$res", 'message' => 'Liste erwartet.']; continue; }
            $seen = [];
            foreach ($list as $i => $item) {
                foreach ($this->mapper->check($res, $item, "/data/$res/$i") as $e) { $errors[] = $e; }
                $id = \is_array($item) ? ($item[$spec['idField']] ?? null) : null;
                if (\is_string($id)) {
                    if (isset($seen[$id])) { $errors[] = ['path' => "/data/$res/$i", 'message' => "Doppelte ID in Datei: $id"]; }
                    $seen[$id] = true;
                }
            }
        }
        if (\array_key_exists('settings', $data)) {
            foreach (SettingsValidator::check($data['settings']) as $e) { $errors[] = $e; }
        }
        foreach ($files as $id => $url) {
            if (!\is_string($url) || !preg_match('#^data:[^;,]*(;[^,]*)?;base64,#', $url)) { $errors[] = ['path' => "/files/$id", 'message' => 'Data-URL (base64) erwartet.']; }
        }
        if ($errors) { throw new ValidationException(\array_slice($errors, 0, 100)); }

        $report = ['dryRun' => $dryRun, 'created' => [], 'duplicates' => [], 'duplicateIds' => [], 'settings' => 'nicht_enthalten', 'files' => 0];
        $newDocIds = [];
        $this->em->wrapInTransaction(function () use ($data, $files, $dryRun, &$report, &$newDocIds): void {
            foreach (ResourceRegistry::all() as $res => $spec) {
                $created = 0; $dups = [];
                foreach ($data[$res] ?? [] as $item) {
                    $id = $item[$spec['idField']];
                    if ($this->em->find($spec['class'], $id) !== null) { $dups[] = $id; continue; }
                    $created++;
                    if ($res === 'docs') { $newDocIds[] = $id; }
                    if (!$dryRun) { $this->em->persist($this->mapper->hydrate($res, $item)); }
                }
                $report['created'][$res] = $created;
                $report['duplicates'][$res] = \count($dups);
                if ($dups) { $report['duplicateIds'][$res] = \array_slice($dups, 0, 50); }
            }
            if (\array_key_exists('settings', $data)) {
                if ($this->em->find(AppSettings::class, 1) !== null) {
                    $report['settings'] = 'beibehalten';
                } else {
                    $report['settings'] = 'uebernommen';
                    if (!$dryRun) { $s = new AppSettings(); $s->data = $data['settings']; $this->em->persist($s); }
                }
            }
            foreach ($newDocIds as $id) {
                if (!isset($files[$id])) { continue; }
                $report['files']++;
                if (!$dryRun) {
                    $raw = base64_decode(substr($files[$id], strpos($files[$id], ',') + 1), true);
                    if ($raw === false) { throw new ValidationException([['path' => "/files/$id", 'message' => 'Ungültiges base64.']]); }
                    $this->storage->writeBytes($id, $raw);
                }
            }
            if (!$dryRun) { $this->em->flush(); }
        });

        return $report;
    }
}
