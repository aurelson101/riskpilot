/**
 * Libellé lisible d'un code métier (statut, priorité, sévérité, criticité…) renvoyé par l'API.
 * Un code inconnu (valeur libre saisie par l'utilisateur) est affiché tel quel : on ne devine jamais.
 * Les libellés français passent ensuite par le dictionnaire d'interface pour l'anglais.
 */
const labels: Record<string, string> = {
  // Cycle de vie
  OPEN: "Ouvert",
  IN_PROGRESS: "En cours",
  CONTAINED: "Contenu",
  RESOLVED: "Résolu",
  CLOSED: "Clos",
  DRAFT: "Brouillon",
  IN_REVIEW: "En revue",
  APPROVED: "Approuvé",
  ARCHIVED: "Archivé",
  ACTIVE: "Actif",
  INACTIVE: "Inactif",
  SUSPENDED: "Suspendu",
  PLANNED: "Planifié",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
  BLOCKED: "Bloqué",
  OVERDUE: "En retard",
  PENDING: "En attente",
  ACCEPTED: "Accepté",
  REJECTED: "Refusé",
  TREATMENT_IN_PROGRESS: "Traitement en cours",
  // Niveaux
  LOW: "Faible",
  MEDIUM: "Moyenne",
  HIGH: "Élevée",
  CRITICAL: "Critique",
  // Traitement du risque
  REDUCE: "Réduire",
  ACCEPT: "Accepter",
  TRANSFER: "Transférer",
  AVOID: "Éviter",
  // Conformité
  COMPLIANT: "Conforme",
  PARTIAL: "Partiel",
  NON_COMPLIANT: "Non conforme",
  NOT_APPLICABLE: "Non applicable",
  NOT_ASSESSED: "Non évalué",
  // Droits d'accès
  READ: "Lecture",
  EDIT: "Édition",
  MANAGE: "Gestion",
  // Classification
  PUBLIC: "Public",
  INTERNAL: "Interne",
  CONFIDENTIAL: "Confidentiel",
  RESTRICTED: "Restreint",
};

export function enumLabel(code: string | null | undefined): string {
  if (code === null || code === undefined) return "";
  return labels[code] ?? code;
}
