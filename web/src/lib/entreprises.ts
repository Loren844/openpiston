// Saisie des listes d'entreprises en texte : une par ligne, « Nom : alias1, alias2 ».
import type { EntrepriseListee } from '@shared/types';

export function versTexte(liste: EntrepriseListee[]): string {
  return liste.map((e) => (e.alias?.length ? `${e.nom} : ${e.alias.join(', ')}` : e.nom)).join('\n');
}

export function depuisTexte(texte: string): EntrepriseListee[] {
  const vues = new Set<string>();
  const liste: EntrepriseListee[] = [];
  for (const ligne of texte.split('\n')) {
    const i = ligne.indexOf(':');
    const nom = (i < 0 ? ligne : ligne.slice(0, i)).trim();
    if (!nom || vues.has(nom.toLowerCase())) continue;
    vues.add(nom.toLowerCase());
    const alias = i < 0 ? [] : ligne.slice(i + 1).split(',').map((a) => a.trim()).filter(Boolean);
    liste.push({ nom, alias });
  }
  return liste;
}
