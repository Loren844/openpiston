import { cleEntreprise } from '@shared/entreprises';
import type { Contact, Entretien, Offre, Question } from '@shared/types';
import { suggestions } from './questions';

/** Adresse de la vue « Briefing d'entretien » pour une offre et un entretien donnés. */
export function urlBriefing(offreId: string, entretienId: string): string {
  return `/offres/${encodeURIComponent(offreId)}/entretiens/${encodeURIComponent(entretienId)}`;
}

/** Vrai si la chaîne ressemble à une URL http(s) cliquable (lien visio, etc.). */
export function estUrlHttp(valeur: string | null | undefined): boolean {
  return !!valeur && /^https?:\/\/\S+$/i.test(valeur.trim());
}

/**
 * Sépare les questions pertinentes pour cet entretien en deux listes prêtes à l'emploi pendant l'appel :
 * - `recruteur` : questions auxquelles répondre (entreprise → type d'entretien → générales) ;
 * - `aPoser` : questions à poser au recruteur.
 */
export function grouperQuestionsBriefing(
  questions: Question[],
  offre: Pick<Offre, 'entreprise' | 'cleEntreprise'>,
  entretien: Pick<Entretien, 'type'>,
): { recruteur: Question[]; aPoser: Question[] } {
  const pertinentes = suggestions(questions, offre, entretien);
  return {
    recruteur: pertinentes.filter((q) => q.categorie !== 'a_poser'),
    aPoser: pertinentes.filter((q) => q.categorie === 'a_poser'),
  };
}

/**
 * Contacts utiles pour le briefing, sans rien inventer :
 * - `liesEntretien` : contacts explicitement associés à cet entretien (`contactIds`) ;
 * - `autresPertinents` : autres contacts liés à l'offre ou appartenant à la même entreprise.
 */
export function contactsPourBriefing(
  contacts: Contact[],
  offre: Pick<Offre, 'id' | 'entreprise' | 'cleEntreprise'>,
  entretien: Pick<Entretien, 'contactIds'>,
): { liesEntretien: Contact[]; autresPertinents: Contact[] } {
  const idsEntretien = new Set(entretien.contactIds ?? []);
  const liesEntretien = (entretien.contactIds ?? [])
    .map((cid) => contacts.find((c) => c.id === cid))
    .filter((c): c is Contact => !!c);

  const cleOffre = offre.cleEntreprise ?? (offre.entreprise ? cleEntreprise(offre.entreprise) : '');
  const autresPertinents = contacts
    .filter((c) => {
      if (idsEntretien.has(c.id)) return false;
      if (c.offres.includes(offre.id)) return true;
      return !!cleOffre && !!c.entreprise && cleEntreprise(c.entreprise) === cleOffre;
    })
    .sort((a, b) => Number(b.offres.includes(offre.id)) - Number(a.offres.includes(offre.id)) || a.nom.localeCompare(b.nom, 'fr'));

  return { liesEntretien, autresPertinents };
}
