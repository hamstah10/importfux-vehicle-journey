<?php

declare(strict_types=1);

namespace App\Command;

use App\Service\ImportService;
use App\Resource\ValidationException;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Optional, idempotent seed of the four initial vehicle files (plus their open check items, templates and example tools)
 * from resources/seed/initial.json (exported from the frontend seed; unknown facts stay empty). Existing IDs are never overwritten.
 */
#[AsCommand(name: 'app:seed:initial', description: 'Vier Start-Fahrzeugakten idempotent anlegen (überschreibt nichts).')]
final class SeedInitialCommand extends Command
{
    public function __construct(private readonly ImportService $import, private readonly string $seedFile)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('dry-run', null, InputOption::VALUE_NONE, 'Nur prüfen, nichts schreiben');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $payload = json_decode((string) file_get_contents($this->seedFile), true);
        if (!\is_array($payload)) { $io->error('Seed-Datei fehlt oder ist ungültig.'); return Command::FAILURE; }
        try {
            $r = $this->import->import($payload, (bool) $input->getOption('dry-run'));
        } catch (ValidationException $e) {
            $io->error($e->getMessage());
            foreach (\array_slice($e->violations, 0, 20) as $v) { $io->writeln("  {$v['path']}: {$v['message']}"); }
            return Command::FAILURE;
        }
        $rows = [];
        foreach ($r['created'] as $k => $n) { if ($n || $r['duplicates'][$k]) { $rows[] = [$k, $n, $r['duplicates'][$k]]; } }
        $io->table(['Sammlung', $r['dryRun'] ? 'würde anlegen' : 'angelegt', 'bereits vorhanden (übersprungen)'], $rows);
        $io->writeln('Einstellungen: '.$r['settings']);
        $io->success($r['dryRun'] ? 'Prüfung abgeschlossen, nichts geschrieben.' : 'Seed abgeschlossen.');

        return Command::SUCCESS;
    }
}
