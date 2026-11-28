<?php

declare(strict_types=1);

namespace App\Resource;

use App\Entity\AbstractRecord;
use Symfony\Component\Validator\Validator\ValidatorInterface;

/**
 * Strict JSON <-> entity mapping driven by ResourceRegistry.
 * Every field must be present with the correct type; unknown fields are rejected (no silent data loss).
 */
final class RecordMapper
{
    public function __construct(private readonly ValidatorInterface $validator) {}

    /** @return array{class: class-string<AbstractRecord>, idField: string, fields: array<string, array{0: string, 1: mixed}>} */
    public function spec(string $resource): array
    {
        $all = ResourceRegistry::all();
        if (!isset($all[$resource])) {
            throw new \InvalidArgumentException('Unbekannte Ressource.');
        }

        return $all[$resource];
    }

    /** @param array<mixed> $data @return list<array{path: string, message: string}> */
    public function check(string $resource, mixed $data, string $prefix = ''): array
    {
        $spec = $this->spec($resource);
        $errors = [];
        if (!\is_array($data) || array_is_list($data) && $data !== []) {
            return [['path' => $prefix ?: '/', 'message' => 'Objekt erwartet.']];
        }
        $idField = $spec['idField'];
        $allowed = [$idField => true];
        foreach ($spec['fields'] as $k => $_) { $allowed[$k] = true; }
        foreach (array_keys($data) as $k) {
            if (!isset($allowed[$k])) { $errors[] = ['path' => "$prefix/$k", 'message' => 'Unbekanntes Feld.']; }
        }
        $id = $data[$idField] ?? null;
        if (!\is_string($id) || !preg_match('/^[A-Za-z0-9._:-]{1,64}$/', $id)) {
            $errors[] = ['path' => "$prefix/$idField", 'message' => 'Ungültige ID (1–64 Zeichen, A-Z a-z 0-9 . _ : -).'];
        }
        foreach ($spec['fields'] as $name => [$kind, $arg]) {
            $path = "$prefix/$name";
            if (!\array_key_exists($name, $data)) { $errors[] = ['path' => $path, 'message' => 'Feld fehlt.']; continue; }
            $v = $data[$name];
            $ok = match ($kind) {
                'string' => \is_string($v) && mb_strlen($v) <= $arg,
                'nullable_string' => $v === null || \is_string($v) && mb_strlen($v) <= $arg,
                'int' => \is_int($v) && $v >= 0,
                'nullable_int' => $v === null || \is_int($v),
                'float' => \is_int($v) || \is_float($v),
                'nullable_float' => $v === null || \is_int($v) || \is_float($v),
                'bool' => \is_bool($v),
                'enum' => \is_string($v) && \in_array($v, $arg, true),
                'json' => \is_array($v) && ($arg === 'list' ? array_is_list($v) : ($v === [] || !array_is_list($v))),
                default => false,
            };
            if (!$ok) {
                $errors[] = ['path' => $path, 'message' => match ($kind) {
                    'string', 'nullable_string' => "Text (max. $arg Zeichen) erwartet.",
                    'enum' => 'Ungültiger Wert. Erlaubt: '.implode(', ', $arg),
                    'json' => $arg === 'list' ? 'Liste erwartet.' : 'Objekt erwartet.',
                    default => "Typ $kind erwartet.",
                }];
            }
        }

        return $errors;
    }

    /** @param array<string, mixed> $data */
    public function hydrate(string $resource, array $data, ?AbstractRecord $entity = null): AbstractRecord
    {
        $errors = $this->check($resource, $data);
        if ($errors) { throw new ValidationException($errors); }
        $spec = $this->spec($resource);
        $entity ??= new $spec['class']();
        $entity->id = $data[$spec['idField']];
        foreach ($spec['fields'] as $name => [$kind]) {
            $v = $data[$name];
            $entity->{$name} = \in_array($kind, ['float', 'nullable_float'], true) && $v !== null ? (float) $v : $v;
        }
        $entity->serverUpdatedAt = new \DateTimeImmutable();
        $violations = $this->validator->validate($entity);
        if (\count($violations) > 0) {
            $list = [];
            foreach ($violations as $vi) { $list[] = ['path' => '/'.$vi->getPropertyPath(), 'message' => (string) $vi->getMessage()]; }
            throw new ValidationException($list);
        }

        return $entity;
    }

    /** @return array<string, mixed> */
    public function toArray(string $resource, AbstractRecord $entity): array
    {
        $spec = $this->spec($resource);
        $out = [$spec['idField'] => $entity->id];
        foreach ($spec['fields'] as $name => [$kind]) {
            $v = $entity->{$name};
            // empty JSON maps come back from MySQL as [] – keep them objects for the frontend
            $out[$name] = $kind === 'json' && $spec['fields'][$name][1] === 'map' && $v === [] ? new \stdClass() : $v;
        }

        return $out;
    }
}
