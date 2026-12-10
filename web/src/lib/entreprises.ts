// Saisie des listes d'entreprises en texte : une par ligne, « Nom : alias1, alias2 ».
import { cleEntreprise } from '@shared/entreprises';
import type { Classification, Contact, EntrepriseListee, FicheEntreprise, Offre, TypeEntreprise } from '@shared/types';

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

// --- Regroupement par entreprise (page Entreprises, v6) -----------------------------------------------

/** Une entreprise vue par l'interface : ses offres, ses contacts et sa fiche s'il y en a une. */
export interface GroupeEntreprise {
  cle: string;
  nom: string;
  fiche: FicheEntreprise | null;
  type: TypeEntreprise;
  origine: Classification['origine'];
  tags: string[];
  cible: string | null;
  offres: Offre[];
  contacts: Contact[];
}

/** Regroupe les offres (déjà classées par le serveur), les fiches et les contacts par clé d'entreprise. */
export function regrouperEntreprises(offres: Offre[], fiches: FicheEntreprise[], contacts: Contact[]): GroupeEntreprise[] {
  const alias = new Map<string, string>();
  for (const f of fiches) for (const a of f.alias) alias.set(cleEntreprise(a), f.cle);
  const resoudre = (nom: string) => {
    const k = cleEntreprise(nom);
    return k ? (alias.get(k) ?? k) : null;
  };
  const groupes = new Map<string, GroupeEntreprise>();
  const groupe = (cle: string, nom: string) => {
    let g = groupes.get(cle);
    if (!g) {
      g = { cle, nom, fiche: null, type: 'non_classee', origine: null, tags: [], cible: null, offres: [], contacts: [] };
      groupes.set(cle, g);
    }
    return g;
  };
  for (const f of fiches) {
    const g = groupe(f.cle, f.nom);
    g.fiche = f;
    g.tags = f.tags;
    if (f.categorie) {
      g.type = f.categorie;
      g.origine = 'saisie';
    }
  }
  const noms = new Map<string, Map<string, number>>();
  for (const o of offres) {
    if (!o.cleEntreprise || !o.entreprise) continue;
    const g = groupe(o.cleEntreprise, o.entreprise);
    g.offres.push(o);
    if (!g.fiche || !g.fiche.categorie) {
      if (o.classification.type !== 'non_classee' && (g.type === 'non_classee' || o.classification.origine === 'fiche')) {
        g.type = o.classification.type;
        g.origine = o.classification.origine;
      }
    }
    g.cible ??= o.classification.cible;
    const n = noms.get(g.cle) ?? new Map<string, number>();
    n.set(o.entreprise, (n.get(o.entreprise) ?? 0) + 1);
    noms.set(g.cle, n);
  }
  // Sans fiche, le nom le plus fréquent parmi les offres.
  for (const [cle, n] of noms) {
    const g = groupes.get(cle)!;
    if (!g.fiche) g.nom = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0];
  }
  const parOffre = new Map(offres.map((o) => [o.id, o.cleEntreprise]));
  for (const c of contacts) {
    const cles = new Set<string>();
    if (c.entreprise) {
      const k = resoudre(c.entreprise);
      if (k && groupes.has(k)) cles.add(k);
    }
    for (const id of c.offres) {
      const k = parOffre.get(id);
      if (k) cles.add(k);
    }
    for (const k of cles) groupes.get(k)?.contacts.push(c);
  }
  return [...groupes.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Tous les tags utilisés, du plus fréquent au moins fréquent. */
export function tagsUtilises(groupes: GroupeEntreprise[]): string[] {
  const n = new Map<string, number>();
  for (const g of groupes) for (const t of g.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([t]) => t);
}
