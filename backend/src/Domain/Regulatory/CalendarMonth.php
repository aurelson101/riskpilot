<?php

declare(strict_types=1);

namespace App\Domain\Regulatory;

/**
 * « Un mois après » au sens des textes : même quantième du mois suivant, ou dernier jour de ce mois s'il n'existe pas.
 * Le `+1 month` de PHP déborde (31 janvier devient 3 mars), ce qui repousserait indûment une échéance réglementaire.
 */
final class CalendarMonth
{
    public static function after(\DateTimeImmutable $date): \DateTimeImmutable
    {
        $firstOfNextMonth = $date->modify('first day of next month'); // l'heure est conservée
        $day = min((int) $date->format('j'), (int) $firstOfNextMonth->format('t'));

        return $firstOfNextMonth->setDate((int) $firstOfNextMonth->format('Y'), (int) $firstOfNextMonth->format('n'), $day);
    }
}
