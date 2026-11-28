<?php

declare(strict_types=1);

namespace App\Resource;

final class ValidationException extends \RuntimeException
{
    /** @param list<array{path: string, message: string}> $violations */
    public function __construct(public readonly array $violations, string $message = 'Validierung fehlgeschlagen.')
    {
        parent::__construct($message);
    }
}
