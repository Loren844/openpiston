// Fiches d'entreprise (v6), dans /data/fiches-entreprises.json : catégorie, tags, alias, site et notes.
// Une fiche regroupe toutes les offres d'une même entreprise (même clé, voir `cleEntreprise`, ou un de ses alias).
// Le dépôt n'est jamais modifié.
import { cleEntreprise } from '../shared/entreprises.ts';
import { CATEGORIES_ENTREPRISE, type CategorieEntreprise, type ChampsFicheEntreprise, type FicheEntreprise, type Offre } from '../shared/types.ts';
import { validerUrlCv } from './infos.ts';
import { StockJson, estObjet, ligne, listeCourte, texte } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_FICHES_ENTREPRISES = 'fiches-entreprises.json';
const MAX_FICHES = 2000;
const MAX_TAGS = 20;
const MAX_ALIAS = 20;
const NOTES_MAX = 20_000;

export function validerFicheEntreprise(brut: unknown): ChampsFicheEntreprise {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['nom', 'categorie', 'tags', 'alias', 'site', 'notes']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const nom = ligne(brut.nom, 'Nom', 200, true)!;
  if (!cleEntreprise(nom)) throw new ErreurSuivi(400, 'Nom : au moins une lettre ou un chiffre.');
  let categorie: CategorieEntreprise | null = null;
  if (brut.categorie !== undefined && brut.categorie !== null && brut.categorie !== '') {
    if (typeof brut.categorie !== 'string' || !(CATEGORIES_ENTREPRISE as readonly string[]).includes(brut.categorie)) {
      throw new ErreurSuivi(400, 'Catégorie invalide.');
    }
    categorie = brut.categorie as CategorieEntreprise;
  }
  let site: string | null = null;
  if (typeof brut.site === 'string' && brut.site.trim()) {
    try {
      site = validerUrlCv(brut.site);
    } catch (e) {
      throw new ErreurSuivi(400, `Site : ${(e as Error).message.replace(/^Adresse du CV/, 'adresse')}`);
    }
  } else if (brut.site !== undefined && brut.site !== null && brut.site !== '') {
    throw new ErreurSuivi(400, 'Site invalide.');
  }
  const cle = cleEntreprise(nom);
  const alias = listeCourte(brut.alias, 'Alias', MAX_ALIAS, 120).filter((a) => cleEntreprise(a) && cleEntreprise(a) !== cle);
  return {
    nom,
    categorie,
    tags: listeCourte(brut.tags, 'Tags', MAX_TAGS, 40),
    alias,
    site,
    notes: texte(brut.notes, 'Notes', NOTES_MAX),
  };
}

function relire(brut: unknown): FicheEntreprise[] {
  if (!Array.isArray(brut)) throw new Error('liste attendue');
  const vues = new Set<string>();
  return brut.map((f, i) => {
    if (!estObjet(f) || typeof f.cle !== 'string' || typeof f.modifieLe !== 'string') throw new Error(`fiche ${i + 1} invalide`);
    try {
      const { cle, modifieLe, ...champs } = f;
      const fiche = { cle, ...validerFicheEntreprise(champs), modifieLe } as FicheEntreprise;
      if (cleEntreprise(fiche.nom) !== cle) throw new Error('clé différente du nom');
      if (vues.has(cle)) throw new Error('fiche en double');
      vues.add(cle);
      return fiche;
    } catch (e) {
      throw new Error(`fiche ${i + 1} : ${(e as Error).message}`);
    }
  });
}

export class FichesEntreprises extends StockJson<FicheEntreprise[]> {
  constructor(dossier: string) {
    super(dossier, FICHIER_FICHES_ENTREPRISES, 'entreprises', () => [], relire, 'catégories, tags et notes d’entreprise masqués et non modifiables');
  }

  get fiches(): FicheEntreprise[] {
    return this.donnees;
  }

  /** Clé de la fiche à laquelle se rattache un nom (par sa clé ou un alias), ou la clé du nom lui-même. */
  resoudre(nom: string): string {
    const cle = cleEntreprise(nom);
    return this.tableAlias().get(cle) ?? cle;
  }

  /** Alias → clé de fiche. */
  tableAlias(fiches = this.fiches): Map<string, string> {
    const t = new Map<string, string>();
    for (const f of fiches) for (const a of f.alias) t.set(cleEntreprise(a), f.cle);
    return t;
  }

  /** Crée ou remplace la fiche `cle` ; la clé est toujours recalculée depuis le nom. */
  enregistrer(cle: string, brut: unknown, maintenant = new Date()): FicheEntreprise {
    const liste = this.modifiables();
    const champs = validerFicheEntreprise(brut);
    if (cleEntreprise(champs.nom) !== cle) throw new ErreurSuivi(400, 'Le nom ne correspond pas à cette entreprise.');
    const autres = liste.filter((f) => f.cle !== cle);
    if (autres.length >= MAX_FICHES) throw new ErreurSuivi(400, `${MAX_FICHES} fiches au plus.`);
    for (const a of champs.alias) {
      const k = cleEntreprise(a);
      const conflit = autres.find((f) => f.cle === k || f.alias.some((x) => cleEntreprise(x) === k));
      if (conflit) throw new ErreurSuivi(400, `Alias « ${a} » déjà utilisé par ${conflit.nom}.`);
    }
    const proprietaire = autres.find((f) => f.alias.some((x) => cleEntreprise(x) === cle));
    if (proprietaire) throw new ErreurSuivi(400, `« ${champs.nom} » est un alias de ${proprietaire.nom}.`);
    const fiche: FicheEntreprise = { cle, ...champs, modifieLe: maintenant.toISOString() };
    const i = liste.findIndex((f) => f.cle === cle);
    this.ecrire(i === -1 ? [...liste, fiche] : liste.map((f, k) => (k === i ? fiche : f)));
    return fiche;
  }

  supprimer(cle: string): void {
    const liste = this.modifiables();
    if (!liste.some((f) => f.cle === cle)) throw new ErreurSuivi(404, 'Fiche introuvable.');
    this.ecrire(liste.filter((f) => f.cle !== cle));
  }
}

const dateOffre = (o: Offre) => o.dateDigest ?? o.publiee ?? o.fiche?.date ?? '';

/**
 * Applique les fiches aux offres : clé de regroupement (alias compris), catégorie et tags.
 * Catégorie, par ordre : choisie dans la page Entreprises (`saisie`), sinon la fiche du dépôt la plus récente parmi
 * les offres de l'entreprise (`fiche`), sinon la liste des grands groupes (`liste`). Rien n'est deviné.
 */
export function appliquerEntreprises(offres: Offre[], fiches: FicheEntreprise[]): Offre[] {
  const parCle = new Map(fiches.map((f) => [f.cle, f]));
  const alias = new Map<string, string>();
  for (const f of fiches) for (const a of f.alias) alias.set(cleEntreprise(a), f.cle);
  const cles = offres.map((o) => (o.cleEntreprise ? (alias.get(o.cleEntreprise) ?? o.cleEntreprise) : null));

  const depuisFiche = new Map<string, { type: CategorieEntreprise; date: string }>();
  offres.forEach((o, i) => {
    const k = cles[i];
    if (!k || o.classification.origine !== 'fiche' || o.classification.type === 'non_classee') return;
    const d = dateOffre(o);
    const deja = depuisFiche.get(k);
    if (!deja || d > deja.date) depuisFiche.set(k, { type: o.classification.type, date: d });
  });

  return offres.map((o, i) => {
    const k = cles[i];
    if (!k) return o;
    const fiche = parCle.get(k);
    let { type, origine } = o.classification;
    if (fiche?.categorie) {
      type = fiche.categorie;
      origine = 'saisie';
    } else if (depuisFiche.has(k)) {
      type = depuisFiche.get(k)!.type;
      origine = 'fiche';
    }
    return { ...o, cleEntreprise: k, classification: { ...o.classification, type, origine, tags: fiche?.tags ?? [] } };
  });
}
