<?php

declare(strict_types=1);

namespace App\Command;

use App\Application\NotificationService;
use App\Repository\IsmsDocumentRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:isms:remind-reviews', description: 'Prévient les propriétaires de documents SMSI dont la revue est en retard ou arrive dans les 30 jours.')]
final class RemindIsmsDocumentReviewsCommand extends Command
{
    private const WINDOW_DAYS = 30;

    public function __construct(
        private readonly IsmsDocumentRepository $documents,
        private readonly NotificationService $notifications,
        private readonly EntityManagerInterface $entityManager,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $today = new \DateTimeImmutable('today');
        $limit = $today->modify(sprintf('+%d days', self::WINDOW_DAYS));
        $count = 0;
        foreach ($this->documents->findBy(['status' => 'APPROVED']) as $document) {
            $due = $document->getNextReviewAt();
            if (null === $due || $due > $limit) {
                continue;
            }
            $owner = $document->getOwner();
            $english = 'en' === $owner->getLocale();
            $overdue = $due < $today;
            $date = $due->format('Y-m-d');
            $title = $english
                ? ($overdue ? 'ISMS document review overdue' : 'ISMS document review due soon')
                : ($overdue ? 'Document SMSI : revue en retard' : 'Document SMSI : revue à planifier');
            $message = $english
                ? sprintf('"%s": review %s %s.', $document->getTitle(), $overdue ? 'was due on' : 'is due on', $date)
                : sprintf('« %s » : revue %s le %s.', $document->getTitle(), $overdue ? 'attendue depuis' : 'prévue', $date);
            // Une relance par semaine et par document, tant que la revue n'est pas faite (une nouvelle approbation remet la date à zéro).
            $this->notifications->notify($owner, 'ISMS_DOCUMENT_REVIEW', $title, $message, '/isms-documents', implode('|', ['isms-review', $document->getId(), $today->format('o-W'), $date]));
            ++$count;
        }
        $this->entityManager->flush();
        $output->writeln(sprintf('%d rappel(s) de revue documentaire émis.', $count));

        return Command::SUCCESS;
    }
}
