<?php

declare(strict_types=1);

namespace App\Service;

use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final class Json
{
    /** @return array<mixed> */
    public static function body(Request $request): array
    {
        if (!str_starts_with((string) $request->headers->get('Content-Type'), 'application/json')) {
            throw new BadRequestHttpException('Content-Type application/json erwartet.');
        }
        try {
            $d = json_decode($request->getContent(), true, 64, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new BadRequestHttpException('Ungültiges JSON.');
        }
        if (!\is_array($d)) { throw new BadRequestHttpException('JSON-Objekt erwartet.'); }

        return $d;
    }
}
