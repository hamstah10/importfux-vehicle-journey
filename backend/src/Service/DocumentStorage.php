<?php

declare(strict_types=1);

namespace App\Service;

use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** Private file storage outside the web root. Files are addressed only by validated record IDs. */
final class DocumentStorage
{
    public function __construct(private readonly string $documentDir, private readonly int $documentMaxBytes) {}

    public function maxBytes(): int { return $this->documentMaxBytes; }

    public function path(string $id): string
    {
        if (!preg_match('/^[A-Za-z0-9._:-]{1,64}$/', $id) || str_contains($id, '..')) {
            throw new BadRequestHttpException('Ungültige Dokument-ID.');
        }

        return rtrim($this->documentDir, '/').'/'.str_replace(':', '_', $id).'.bin';
    }

    public function exists(string $id): bool { return is_file($this->path($id)); }

    /** @param resource $stream */
    public function writeStream(string $id, $stream, ?int $maxBytes = null): int
    {
        $limit = min($maxBytes ?? $this->documentMaxBytes, $this->documentMaxBytes);
        $this->ensureDir();
        $target = $this->path($id);
        $tmp = $target.'.'.bin2hex(random_bytes(6)).'.tmp';
        $out = fopen($tmp, 'xb');
        if ($out === false) { throw new HttpException(500, 'Dokument konnte nicht gespeichert werden.'); }
        $size = 0;
        while (!feof($stream)) {
            $chunk = fread($stream, 1 << 16);
            if ($chunk === false) { break; }
            $size += \strlen($chunk);
            if ($size > $limit) { fclose($out); @unlink($tmp); throw new HttpException(413, 'Dokument ist zu groß.'); }
            fwrite($out, $chunk);
        }
        fclose($out);
        chmod($tmp, 0640);
        rename($tmp, $target);

        return $size;
    }

    public function writeBytes(string $id, string $bytes): int
    {
        if (\strlen($bytes) > $this->documentMaxBytes) { throw new HttpException(413, 'Dokument ist zu groß.'); }
        $s = fopen('php://memory', 'r+b');
        fwrite($s, $bytes);
        rewind($s);

        return $this->writeStream($id, $s);
    }

    /** Copies a stored blob to a new ID (never overwrites). */
    public function copy(string $fromId, string $toId): int
    {
        $src = $this->path($fromId);
        $dst = $this->path($toId);
        if (!is_file($src)) { throw new HttpException(404, 'Datei nicht gefunden.'); }
        if (is_file($dst)) { throw new HttpException(409, 'Ziel-Dokument existiert bereits.'); }
        $in = fopen($src, 'rb');
        if ($in === false) { throw new HttpException(500, 'Datei nicht lesbar.'); }
        try { return $this->writeStream($toId, $in); } finally { fclose($in); }
    }

    public function delete(string $id): void
    {
        $p = $this->path($id);
        if (is_file($p)) { unlink($p); }
    }

    private function ensureDir(): void
    {
        if (!is_dir($this->documentDir) && !mkdir($this->documentDir, 0750, true) && !is_dir($this->documentDir)) {
            throw new HttpException(500, 'Dokumentablage nicht beschreibbar.');
        }
    }
}
