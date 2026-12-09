// Lecture de `offres/envoyees.md` : tableau des offres envoyées et tableau des écartées.
import type { Avertissement, Statut } from '../../shared/types.ts';
import { lireTableaux } from './tableau.ts';
import { normaliser, valeurOuNull } from './texte.ts';
import { extraireLiens } from './urls.ts';

export type CleColonne =
  | 'id'
  | 'remarques'
  | 'dateDigest'
  | 'poste'
  | 'entreprise'
  | 'lieu'
  | 'contrat'
  | 'source'
  | 'publiee'
  | 'url'
  | 'statut'
  | 'motif';

export interface LigneJournal {
  type: 'envoyee' | 'ecartee';
  ligne: number;
  /** Identifiant de l'offre (colonne « ID »), aussi nom de ses fichiers. */
  id: string | null;
  remarques: string | null;
  dateDigest: string | null;
  poste: string | null;
  entreprise: string | null;
  lieu: string | null;
  contrat: string | null;
  source: string | null;
  publiee: string | null;
  /** Tous les liens de la colonne URL / Sources, avec le nom du site s'il est écrit. */
  liens: { site: string | null; url: string }[];
  statut: string | null;
  motif: string | null;
}

/** Associe un intitulé de colonne à un champ connu (insensible aux accents et à la casse). */
export function cleColonne(entete: string): CleColonne | null {
  const n = normaliser(entete).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(id|identifiant|cle|ref|reference)$/.test(n)) return 'id';
  if (/^(remarques?|notes?|commentaires?|observations?)$/.test(n)) return 'remarques';
  if (/^(sources|url|urls|lien|liens)$/.test(n)) return 'url';
  if (/publi/.test(n)) return 'publiee';
  if (/^(date|date digest|digest|date d envoi|vue le|date vue)$/.test(n) || n.startsWith('date')) return 'dateDigest';
  if (/^(poste|intitule|titre|offre)/.test(n)) return 'poste';
  if (/^(entreprise|societe|employeur|company)/.test(n)) return 'entreprise';
  if (/^(lieu|ville|localisation|location)/.test(n)) return 'lieu';
  if (/^(contrat|type de contrat)/.test(n)) return 'contrat';
  if (/^(source|site|plateforme)/.test(n)) return 'source';
  if (/^(url|lien|liens|urls)/.test(n)) return 'url';
  if (/^(statut|etat)/.test(n)) return 'statut';
  if (/^(motif|raison|pourquoi)/.test(n)) return 'motif';
  return null;
}

/** Statut écrit à la main → statut connu, ou null s'il est vide / inconnu. */
export function statutDepuisTexte(brut: string | null): Statut | null {
  if (!brut) return null;
  const n = normaliser(brut).replace(/[`*_]/g, '').trim();
  if (!n) return null;
  if (/^nouvel/.test(n)) return 'nouvelle';
  if (/^retenu/.test(n)) return 'retenue';
  if (/^a postuler/.test(n)) return 'a_postuler';
  if (/^(candidature (faite|envoyee)|postule)/.test(n)) return 'candidature_faite';
  if (/^entretien/.test(n)) return 'entretien';
  if (/^offre/.test(n)) return 'offre';
  if (/^refus/.test(n)) return 'refus';
  if (/^ecart/.test(n)) return 'ecartee';
  return null;
}

export function lireJournal(md: string, fichier: string, avertissements: Avertissement[]): LigneJournal[] {
  const tableaux = lireTableaux(md, fichier, avertissements, (entetes) => {
    const i = entetes.findIndex((e) => cleColonne(e) === 'poste');
    return i >= 0 ? i : 1;
  });
  const res: LigneJournal[] = [];

  for (const t of tableaux) {
    const cles = t.entetes.map(cleColonne);
    if (!cles.includes('poste') && !cles.includes('url')) {
      avertissements.push({ fichier, ligne: t.ligneDebut, message: 'Tableau ignoré : ni colonne « Poste » ni colonne « URL ».' });
      continue;
    }
    const inconnues = t.entetes.filter((_, i) => cles[i] === null);
    if (inconnues.length) {
      avertissements.push({
        fichier,
        ligne: t.ligneDebut,
        message: `Colonnes non reconnues, ignorées : ${inconnues.map((c) => `« ${c} »`).join(', ')}.`,
      });
    }
    const estEcartees = cles.includes('motif') || (t.section != null && /ecart/.test(normaliser(t.section)));

    for (const l of t.lignes) {
      const v: Partial<Record<CleColonne, string>> = {};
      cles.forEach((c, i) => {
        if (c && v[c] === undefined) v[c] = l.cellules[i];
      });
      const celluleUrl = v.url ?? '';
      const liens = extraireLiens(celluleUrl);
      const ligne: LigneJournal = {
        type: estEcartees ? 'ecartee' : 'envoyee',
        ligne: l.ligne,
        id: valeurOuNull(v.id),
        remarques: valeurOuNull(v.remarques),
        dateDigest: valeurOuNull(v.dateDigest),
        poste: valeurOuNull(v.poste),
        entreprise: valeurOuNull(v.entreprise),
        lieu: valeurOuNull(v.lieu),
        contrat: valeurOuNull(v.contrat),
        source: valeurOuNull(v.source),
        publiee: valeurOuNull(v.publiee),
        liens,
        statut: valeurOuNull(v.statut),
        motif: valeurOuNull(v.motif),
      };
      if (!ligne.poste && !ligne.entreprise && liens.length === 0) continue; // ligne vide
      if (liens.length === 0 && valeurOuNull(celluleUrl)) {
        avertissements.push({ fichier, ligne: l.ligne, message: `URL illisible : « ${celluleUrl} ».` });
      }
      res.push(ligne);
    }
  }
  return res;
}
