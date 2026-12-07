<?php

declare(strict_types=1);

namespace App\Api\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class ChangePasswordInput
{
    #[Assert\NotBlank]
    public string $currentPassword = '';

    #[Assert\NotBlank]
    #[Assert\Length(min: 12, minMessage: 'Le nouveau mot de passe doit contenir au moins 12 caractères.')]
    #[Assert\Regex('/[a-z]/', message: 'Le mot de passe doit contenir au moins une minuscule.')]
    #[Assert\Regex('/[A-Z]/', message: 'Le mot de passe doit contenir au moins une majuscule.')]
    #[Assert\Regex('/\d/', message: 'Le mot de passe doit contenir au moins un chiffre.')]
    public string $newPassword = '';
}
