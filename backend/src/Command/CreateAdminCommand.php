<?php

declare(strict_types=1);

namespace App\Command;

use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Question\Question;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Creates (or with --replace resets) the single personal admin. No default password exists; the password is never accepted as a CLI argument. */
#[AsCommand(name: 'app:admin:create', description: 'Persönlichen Admin anlegen (Single-User). Passwort wird verdeckt abgefragt.')]
final class CreateAdminCommand extends Command
{
    public const MIN_LENGTH = 12;

    public function __construct(private readonly EntityManagerInterface $em, private readonly UserPasswordHasherInterface $hasher)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('username', null, InputOption::VALUE_REQUIRED, 'Benutzername')
            ->addOption('password-stdin', null, InputOption::VALUE_NONE, 'Passwort aus STDIN lesen (für Automatisierung, z. B. aus einem Passwortmanager)')
            ->addOption('replace', null, InputOption::VALUE_NONE, 'Vorhandenen Admin ersetzen (Passwort-Reset)');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $repo = $this->em->getRepository(User::class);
        $existing = $repo->findAll();
        if ($existing && !$input->getOption('replace')) {
            $io->error('Es existiert bereits ein Admin. ImportFUX ist Single-User. Zum Zurücksetzen --replace verwenden.');

            return Command::FAILURE;
        }
        $username = (string) ($input->getOption('username') ?: $io->ask('Benutzername'));
        if (!preg_match('/^[A-Za-z0-9._@-]{3,180}$/', $username)) {
            $io->error('Benutzername: 3–180 Zeichen, A-Z a-z 0-9 . _ @ -');

            return Command::INVALID;
        }
        if ($input->getOption('password-stdin')) {
            $password = rtrim((string) stream_get_contents(\STDIN), "\r\n");
        } else {
            $q = (new Question('Passwort (min. '.self::MIN_LENGTH.' Zeichen)'))->setHidden(true)->setHiddenFallback(false);
            $password = (string) $io->askQuestion($q);
            $repeat = (string) $io->askQuestion((new Question('Passwort wiederholen'))->setHidden(true)->setHiddenFallback(false));
            if (!hash_equals($password, $repeat)) {
                $io->error('Passwörter stimmen nicht überein.');

                return Command::INVALID;
            }
        }
        if (mb_strlen($password) < self::MIN_LENGTH) {
            $io->error('Passwort zu kurz (min. '.self::MIN_LENGTH.' Zeichen).');

            return Command::INVALID;
        }
        foreach ($existing as $u) { $this->em->remove($u); }
        $this->em->flush();
        $user = new User($username);
        $user->setPassword($this->hasher->hashPassword($user, $password));
        $this->em->persist($user);
        $this->em->flush();
        $io->success("Admin „{$username}\" angelegt.");

        return Command::SUCCESS;
    }
}
