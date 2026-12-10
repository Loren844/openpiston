// Lecture d'une fiche d'offre `offres/AAAA-MM-JJ_entreprise_poste.md`.
import { categorieDepuisTexte } from '../../shared/entreprises.ts';
import type { CategorieEntreprise, Fiche } from '../../shared/types.ts';
import { lireDate } from './dates.ts';
import { normaliser, valeurOuNull } from './texte.ts';
import { extraireUrls, siteDepuisUrl } from './urls.ts';

export interface LienFiche {
  site: string;
  url: string;
}

export interface FicheLue extends Fiche {
  liens: LienFiche[];
  /** Nom de site indiqué dans le champ « Source » (ex. « Welcome to the Jungle »). */
  sourceNommee: string | null;
  publiee: string | null;
  /** Entreprise / poste / lieu tirés du titre `# Offre — Entreprise, Poste, Lieu`, si lisibles. */
  titreEntreprise: string | null;
  titrePoste: string | null;
  titreLieu: string | null;
  /** Catégorie lue dans le champ « Type d'entreprise », null si absent ou non reconnu. */
  categorie: CategorieEntreprise | null;
}

const RE_CHAMP = /^\s*[-*]\s+(?:\*\*)?([^:*]{1,60}?)(?:\*\*)?\s*:\s+(.*)$/;

function trouverSection(sections: Fiche['sections'], re: RegExp, exclure?: RegExp): string | null {
  const s = sections.find((x) => re.test(normaliser(x.titre)) && !(exclure && exclure.test(normaliser(x.titre))));
  return s ? valeurOuNull(s.contenu) && s.contenu.trim() : null;
}

export function trouverChamp(champs: Fiche['champs'], re: RegExp): string | null {
  const c = champs.find((x) => re.test(normaliser(x.cle)));
  return c ? valeurOuNull(c.valeur) : null;
}

export function lireFiche(chemin: string, md: string): FicheLue {
  const lignes = md.split(/\r?\n/);
  let titre: string | null = null;
  const champs: Fiche['champs'] = [];
  const sections: Fiche['sections'] = [];
  let section: { titre: string; lignes: string[] } | null = null;

  for (const l of lignes) {
    const h1 = l.match(/^#\s+(.*)$/);
    if (h1 && titre === null && !section) {
      titre = h1[1].trim();
      continue;
    }
    const h2 = l.match(/^#{2,3}\s+(.*?)\s*#*\s*$/);
    if (h2) {
      if (section) sections.push({ titre: section.titre, contenu: section.lignes.join('\n').trim() });
      section = { titre: h2[1], lignes: [] };
      continue;
    }
    if (section) {
      section.lignes.push(l);
    } else {
      const c = l.match(RE_CHAMP);
      if (c) champs.push({ cle: c[1].trim(), valeur: c[2].trim() });
    }
  }
  if (section) sections.push({ titre: section.titre, contenu: section.lignes.join('\n').trim() });

  // Liens : chaque URL des champs d'en-tête. « Candidature (site Orbitane) » → « Site Orbitane ».
  const liens: LienFiche[] = [];
  for (const c of champs) {
    for (const url of extraireUrls(c.valeur)) {
      const precise = c.cle.match(/\(\s*site\s+([^)]+)\)/i);
      liens.push({ url, site: precise ? `Site ${precise[1].trim()}` : siteDepuisUrl(url) });
    }
  }
  // Section « Autres sources » ou « Liens », si elle existe.
  for (const s of sections) {
    if (/^(autres sources|sources|liens)/.test(normaliser(s.titre))) {
      for (const url of extraireUrls(s.contenu)) liens.push({ url, site: siteDepuisUrl(url) });
    }
  }

  const champSource = trouverChamp(champs, /^source/);
  const sourceNommee = champSource ? valeurOuNull(champSource.split(/[,;(]/)[0]) : null;
  const publiee =
    lireDate(trouverChamp(champs, /^(publiee|date de publication|publication)/)) ??
    (champSource && /publi/i.test(champSource) ? lireDate(champSource.slice(champSource.search(/publi/i))) : null);

  let titreEntreprise: string | null = null;
  let titrePoste: string | null = null;
  let titreLieu: string | null = null;
  if (titre) {
    const apres = titre.replace(/^offre\s*[—–:-]\s*/i, '');
    if (apres !== titre) {
      const parts = apres.split(/,\s+/);
      titreEntreprise = valeurOuNull(parts[0]);
      if (parts.length >= 3) {
        titreLieu = valeurOuNull(parts[parts.length - 1]);
        titrePoste = valeurOuNull(parts.slice(1, -1).join(', '));
      } else if (parts.length === 2) {
        titrePoste = valeurOuNull(parts[1]);
      }
    }
  }

  const type = trouverChamp(champs, /^(type d.?entreprise|taille|categorie|type de societe)/);
  const categorie = type ? categorieDepuisTexte(type) : null;

  const nomFichier = chemin.split('/').pop() ?? chemin;
  return {
    chemin,
    titre,
    date: lireDate(nomFichier),
    champs,
    sections,
    texteAnnonce: trouverSection(sections, /(texte|annonce|description)/, /angle/),
    adequation: trouverSection(sections, /adequation|correspondance|fit/),
    angle: trouverSection(sections, /^angle/),
    missions: trouverSection(sections, /^missions?/),
    stack: trouverSection(sections, /^(stack|technos?|technologies|outils)/),
    liens,
    sourceNommee,
    publiee,
    titreEntreprise,
    titrePoste,
    titreLieu,
    categorie,
  };
}
