<?php

declare(strict_types=1);

namespace App\Command;

use App\Application\NotificationService;
use App\Domain\Resilience\ContinuityReadiness;
use App\Repository\ContinuityProcessRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:continuity:remind-exercises', description: 'Alerte les responsables de processus dont le PCA/PRA est en retard d’exercice ou dont le RTO/RPO n’est pas tenu.')]
final class RemindContinuityExercisesCommand extends Command
{
    /** Écarts qui justifient une alerte (les autres restent visibles sur la page Résilience sans relance). */
    private const ALERTING = ['EXERCISE_OVERDUE', 'EXERCISE_STALE', 'RTO_NOT_MET', 'RPO_NOT_MET', 'SUPPLIER_NO_EXIT_PLAN', 'SUPPLIER_CONTRACT_ENDING'];

    public function __construct(
        private readonly ContinuityProcessRepository $processes,
        private readonly ContinuityReadiness $readiness,
        private readonly NotificationService $notifications,
        private readonly EntityManagerInterface $entityManager,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $now = new \DateTimeImmutable('today');
        $count = 0;
        foreach ($this->processes->findAll() as $process) {
            $readiness = $this->readiness->forProcess($process, $now);
            $codes = [];
            $subjects = [];
            foreach ($readiness['issues'] as $issue) {
                if (in_array($issue['code'], self::ALERTING, true) || ('HIGH' === $issue['severity'] && 'NO_EXERCISE' === $issue['code'])) {
                    $codes[] = $issue['code'];
                    $subjects[$issue['code']][] = $issue['subject'] ?? null;
                }
            }
            $codes = array_values(array_unique($codes));
            if ([] === $codes) {
                continue;
            }
            $owner = $process->getOwner();
            $english = 'en' === $owner->getLocale();
            $labels = ContinuityReadiness::ISSUE_LABELS[$english ? 'en' : 'fr'];
            $details = implode(', ', array_map(static fn (string $code): string => $labels[$code].([] === array_filter($subjects[$code]) ? '' : ' ('.implode(', ', array_filter($subjects[$code])).')'), $codes));
            $title = $english ? 'BCP/DRP exercise needs attention' : 'PCA/PRA : exercice à traiter';
            $message = $english
                ? sprintf('Process "%s": %s.', $process->getName(), $details)
                : sprintf('Processus « %s » : %s.', $process->getName(), $details);
            // Une relance par semaine et par processus : assez pour ne pas être oubliée, trop peu pour devenir du bruit.
            $this->notifications->notify($owner, 'CONTINUITY_EXERCISE', $title, $message, '/continuity', implode('|', ['continuity', $process->getId(), $now->format('o-W'), implode(',', $codes)]));
            ++$count;
        }
        $this->entityManager->flush();
        $output->writeln(sprintf('%d alerte(s) PCA/PRA émise(s).', $count));

        return Command::SUCCESS;
    }
}
