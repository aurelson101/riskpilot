<?php

declare(strict_types=1);

namespace App\Controller;

use App\Domain\Risk\StarterRiskScenarioCatalog;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/** Bibliothèque de scénarios de risque génériques : lecture seule, identique pour toutes les organisations. */
final readonly class RiskScenarioLibraryController
{
    public function __construct(private StarterRiskScenarioCatalog $catalog)
    {
    }

    #[Route('/api/risk-scenario-library', methods: ['GET'])]
    public function index(): JsonResponse
    {
        return new JsonResponse(
            ['families' => StarterRiskScenarioCatalog::FAMILIES, 'scenarios' => $this->catalog->scenarios()],
            200,
            ['Cache-Control' => 'private, max-age=300'],
        );
    }
}
