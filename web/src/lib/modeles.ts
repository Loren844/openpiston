import type { ChampsModeleMessage, Contact, Offre } from '@shared/types';
import { dateFr } from './format';

/** Variables reconnues automatiquement depuis une offre ou un contact (l'utilisateur peut en utiliser d'autres librement). */
export const VARIABLES_CONNUES = ['entreprise', 'poste', 'interlocuteur', 'date_candidature'] as const;
export type VariableConnue = (typeof VARIABLES_CONNUES)[number];

export const LIBELLES_VARIABLES: Record<VariableConnue, string> = {
  entreprise: 'Entreprise',
  poste: 'Poste',
  interlocuteur: 'Interlocuteur',
  date_candidature: 'Date de candidature',
};

const MOTIF_VARIABLE = /\{\{\s*([a-zA-Z0-9_À-ÿ-]+)\s*\}\}/g;

/** Retourne les noms uniques des variables `{{nom}}` présentes dans le modèle, dans l'ordre d'apparition. */
export function extraireVariables(contenu: string): string[] {
  const vues = new Set<string>();
  const resultat: string[] = [];
  for (const m of contenu.matchAll(MOTIF_VARIABLE)) {
    const cle = m[1];
    if (!vues.has(cle)) {
      vues.add(cle);
      resultat.push(cle);
    }
  }
  return resultat;
}

/**
 * Remplace les `{{variable}}` dont une valeur non vide est fournie.
 * Les variables absentes ou vides restent visibles sous forme `{{variable}}` : rien n'est jamais deviné.
 */
export function rendreModele(contenu: string, valeurs: Record<string, string | null | undefined>): string {
  return contenu.replace(MOTIF_VARIABLE, (brut, cle: string) => {
    const v = valeurs[cle]?.trim();
    return v ? v : brut;
  });
}

/** Liste les variables du modèle encore dépourvues de valeur non vide. */
export function variablesManquantes(contenu: string, valeurs: Record<string, string | null | undefined>): string[] {
  return extraireVariables(contenu).filter((cle) => !valeurs[cle]?.trim());
}

/** Préremplit les variables connues à partir d'une offre (uniquement avec des données réellement présentes). */
export function valeursDepuisOffre(offre: Offre, interlocuteur?: string | null): Record<string, string> {
  const v: Record<string, string> = {};
  if (offre.entreprise?.trim()) v.entreprise = offre.entreprise.trim();
  if (offre.poste?.trim()) v.poste = offre.poste.trim();
  const dateCand = dateFr(offre.suivi.dateCandidature);
  if (dateCand) v.date_candidature = dateCand;
  if (interlocuteur?.trim()) v.interlocuteur = interlocuteur.trim();
  return v;
}

/** Préremplit les variables connues à partir d'un contact. */
export function valeursDepuisContact(contact: Contact): Record<string, string> {
  const v: Record<string, string> = {};
  if (contact.nom.trim()) v.interlocuteur = contact.nom.trim();
  if (contact.entreprise?.trim()) v.entreprise = contact.entreprise.trim();
  return v;
}

export function libelleVariable(cle: string): string {
  return (LIBELLES_VARIABLES as Record<string, string>)[cle] ?? cle.replace(/[_-]+/g, ' ');
}

/**
 * Squelettes de départ volontaires (uniquement insérés si l'utilisateur clique sur « Ajouter des squelettes »).
 * Ils contiennent des espaces `[à compléter]` afin de ne jamais rédiger de réponse à la place de l'utilisateur.
 */
export const SQUELETTES_DEPART: ChampsModeleMessage[] = [
  {
    titre: 'Relance après candidature',
    categorie: 'relance',
    tags: ['email', 'suivi'],
    contenu: [
      'Bonjour {{interlocuteur}},',
      '',
      "Je me permets de revenir vers vous au sujet de ma candidature au poste de {{poste}} chez {{entreprise}}, envoyée le {{date_candidature}}.",
      '',
      '[à compléter : rappel bref de votre intérêt ou disponibilité pour échanger]',
      '',
      'Bien cordialement,',
      '[à compléter : prénom nom]',
    ].join('\n'),
  },
  {
    titre: 'Remerciement après entretien',
    categorie: 'remerciement',
    tags: ['email', 'entretien'],
    contenu: [
      'Bonjour {{interlocuteur}},',
      '',
      'Merci pour notre échange de ce jour autour du poste de {{poste}} chez {{entreprise}}.',
      '',
      '[à compléter : point précis retenu de la discussion ou élément complémentaire]',
      '',
      'Au plaisir de poursuivre,',
      '[à compléter : prénom nom]',
    ].join('\n'),
  },
  {
    titre: 'Prise de contact réseau / recruteur',
    categorie: 'prise_de_contact',
    tags: ['reseau', 'linkedin'],
    contenu: [
      'Bonjour {{interlocuteur}},',
      '',
      "Je m'intéresse aux équipes de {{entreprise}} (notamment autour du poste de {{poste}}).",
      '',
      '[à compléter : raison du message et question courte ou proposition de court échange]',
      '',
      'Merci par avance,',
      '[à compléter : prénom nom]',
    ].join('\n'),
  },
  {
    titre: 'Réponse ATS — Pourquoi cette entreprise ?',
    categorie: 'ats',
    tags: ['ats', 'motivation'],
    contenu: [
      'Ce qui m’attire chez {{entreprise}} pour le poste de {{poste}} :',
      '- [à compléter : produit, mission ou contexte technique précis]',
      '- [à compléter : lien concret avec votre expérience]',
    ].join('\n'),
  },
];
