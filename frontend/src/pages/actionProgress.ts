/**
 * Progression moyenne (0-100, entier) d'un ensemble d'actions ; null s'il n'y en a aucune.
 * Une action terminée compte pour 100 % même si son champ de progression n'a pas été mis à jour.
 */
export function averageActionProgress(
  actions: ReadonlyArray<{ progress: number; status: string }>,
): number | null {
  if (actions.length === 0) {
    return null;
  }
  const total = actions.reduce((sum, action) => {
    const value = action.status === "COMPLETED" ? 100 : action.progress;
    return sum + Math.min(100, Math.max(0, value));
  }, 0);
  return Math.round(total / actions.length);
}
