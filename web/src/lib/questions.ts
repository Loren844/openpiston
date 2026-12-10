// Banque de questions d'entretien (v6) : choix des questions utiles pour un entretien donné.
import { cleEntreprise } from '@shared/entreprises';
import type { Entretien, Offre, Question } from '@shared/types';

/** La question concerne-t-elle cette offre (même entreprise, ou question générale) ? */
export function pourEntreprise(q: Question, o: Pick<Offre, 'entreprise' | 'cleEntreprise'>): boolean {
  if (!q.entreprise) return true;
  const k = cleEntreprise(q.entreprise);
  return !!k && (k === o.cleEntreprise || (!!o.entreprise && k === cleEntreprise(o.entreprise)));
}

export const estPosee = (q: Question, offre: string, entretien: string) => q.posees.some((p) => p.offre === offre && p.entretien === entretien);

/**
 * Questions à préparer pour un entretien : celles de l'entreprise d'abord, puis celles du type d'entretien,
 * puis les générales ; vos questions « à poser » en dernier. Les questions d'une autre entreprise ou d'un autre type sont écartées.
 */
export function suggestions(questions: Question[], o: Pick<Offre, 'entreprise' | 'cleEntreprise'>, e: Pick<Entretien, 'type'>): Question[] {
  const score = (q: Question) => (q.categorie === 'a_poser' ? -10 : 0) + (q.entreprise ? 2 : 0) + (q.typesEntretien.length ? 1 : 0);
  return questions
    .filter((q) => pourEntreprise(q, o) && (!q.typesEntretien.length || q.typesEntretien.includes(e.type)))
    .sort((a, b) => score(b) - score(a) || a.texte.localeCompare(b.texte, 'fr'));
}
