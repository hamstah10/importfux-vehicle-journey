<?php

declare(strict_types=1);

namespace App\Intake;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/** Plain-text mail via Symfony Mailer (MAILER_DSN). Reports honestly whether sending is configured and whether it worked. */
final class IntakeMailer
{
    public function __construct(
        private readonly MailerInterface $mailer,
        #[Autowire('%env(default::MAILER_DSN)%')] private readonly ?string $dsn,
        #[Autowire('%env(default::MAILER_FROM)%')] private readonly ?string $from,
    ) {}

    public function isConfigured(): bool
    {
        $dsn = trim((string) $this->dsn);

        return $dsn !== '' && !str_starts_with($dsn, 'null://') && $this->fromAddress() !== null;
    }

    public function configProblem(): string
    {
        $dsn = trim((string) $this->dsn);
        if ($dsn === '' || str_starts_with($dsn, 'null://')) { return 'E-Mail-Versand ist nicht eingerichtet (MAILER_DSN fehlt in .env.local).'; }

        return $this->fromAddress() === null ? 'Absenderadresse fehlt oder ist ungültig (MAILER_FROM in .env.local).' : '';
    }

    /** @throws \Throwable when the transport fails */
    public function send(string $to, string $subject, string $body): void
    {
        $from = $this->fromAddress() ?? throw new \LogicException('MAILER_FROM fehlt.');
        $this->mailer->send((new Email())->from($from)->to($to)->subject(str_replace(["\r", "\n"], ' ', $subject))->text($body));
    }

    private function fromAddress(): ?Address
    {
        $f = trim((string) $this->from);
        if ($f === '') { return null; }
        try { return Address::create($f); } catch (\Throwable) { return null; }
    }
}
