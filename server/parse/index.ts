// Assemblage : journal + fiches + documents → jeu de données de l'application.
// Fonction pure (le système de fichiers est abstrait par `Lecteur`) pour être testable.
import { suiviVide, type Avertissement, type JeuDeDonnees, type Offre, type OffreManuelle, type SourceLien } from '../../shared/types.ts';
import { analyserExperience, analyserSalaire, analyserTeletravail, type SourceTeletravail, type TexteSource } from './analyse.ts';
import { lireDate } from './dates.ts';
import { inventorierDocuments, rattacherDocuments, scoreDocument, estGenerique, type CibleRattachement } from './documents.ts';
import { classifier, type ListesEntreprises } from './entreprises.ts';
import { cleEntreprise } from '../../shared/entreprises.ts';
import { lireFiche, trouverChamp, type FicheLue } from './fiche.ts';
import { lireJournal, statutDepuisTexte, type LigneJournal } from './journal.ts';
import { hashCourt, jetons, normaliser } from './texte.ts';
import { siteDepuisUrl, urlCanonique } from './urls.ts';

export interface Lecteur {
  /** Chemins relatifs à la racine du dépôt, séparés par `/`. */
  lister(): string[];
  lire(chemin: string): string | null;
}

export const CHEMIN_JOURNAL = 'offres/envoyees.md';

/** « Gennevilliers (92) » → « Gennevilliers » ; « Paris 13e » → « Paris ». */
export function villeDepuisLieu(lieu: string | null): string | null {
  if (!lieu) return null;
  let v = lieu.replace(/\([^)]*\)/g, ' ').split(/[,;/]| - | – /)[0].replace(/\s+/g, ' ').trim();
  if (/^paris\b/i.test(v)) v = 'Paris';
  v = v.replace(/\s+\d{1,2}(e|er|ème)?$/i, '').replace(/\s+\d{5}$/, '').trim();
  return v || null;
}

interface Brouillon {
  lignes: LigneJournal[];
  sources: SourceLien[];
  fiche: FicheLue | null;
}

function ajouterSource(sources: SourceLien[], s: SourceLien) {
  if (!sources.some((x) => x.canonique === s.canonique)) sources.push(s);
}

/** Offre ajoutée à la main, mise au format des offres du dépôt (même analyse, même rattachement des documents). */
function depuisManuelle(m: OffreManuelle, listes: ListesEntreprises): Offre {
  const canonique = m.url ? urlCanonique(m.url) : null;
  return {
    id: m.id,
    idDepot: null,
    remarques: null,
    poste: m.poste,
    entreprise: m.entreprise,
    lieu: m.lieu,
    ville: villeDepuisLieu(m.lieu),
    contrat: m.contrat,
    dateDigest: null,
    publieeBrut: m.publiee,
    publiee: m.publiee,
    sources: m.url && canonique ? [{ site: siteDepuisUrl(m.url), url: m.url, canonique, origine: 'saisie' }] : [],
    statutDepot: null,
    // Ajoutée par vous : elle vous intéresse, donc « retenue » tant que vous ne changez pas le statut.
    statut: 'retenue',
    statutLu: 'retenue',
    provenance: 'manuelle',
    manuelle: m,
    motifEcart: null,
    fiche: null,
    cleEntreprise: cleEntreprise(m.entreprise) || null,
    classification: classifier(m.entreprise, null, listes),
    experience: analyserExperience([
      { texte: m.texteAnnonce, origine: 'annonce' },
      { texte: m.poste, origine: 'poste' },
    ]),
    salaire: analyserSalaire(null, m.texteAnnonce),
    teletravail: analyserTeletravail([
      { texte: m.lieu, origine: 'lieu' },
      { texte: m.texteAnnonce, origine: 'annonce' },
      { texte: m.poste, origine: 'poste' },
    ]),
    cv: null,
    lettre: null,
    suivi: suiviVide(),
  };
}

export function construireJeu(lecteur: Lecteur, listes: ListesEntreprises, version = 1, manuelles: OffreManuelle[] = []): JeuDeDonnees {
  const avertissements: Avertissement[] = [];
  const chemins = lecteur.lister();

  // 1. Journal.
  const md = lecteur.lire(CHEMIN_JOURNAL);
  const lignes = md ? lireJournal(md, CHEMIN_JOURNAL, avertissements) : [];
  if (!md) avertissements.push({ fichier: CHEMIN_JOURNAL, message: 'Fichier absent : aucune offre du journal.' });

  const brouillons: Brouillon[] = [];
  const parCanonique = new Map<string, Brouillon>();
  const parId = new Map<string, Brouillon>();

  for (const l of lignes) {
    const sources: SourceLien[] = l.liens
      .map(({ site, url }): SourceLien | null => {
        const canonique = urlCanonique(url);
        if (!canonique) return null;
        const nom = site ?? (l.source && l.liens.length === 1 ? l.source : siteDepuisUrl(url));
        return { site: nom, url, canonique, origine: 'journal' };
      })
      .filter((s): s is SourceLien => s !== null);

    const memeId = l.id ? parId.get(l.id) : undefined;
    const existant = memeId ?? sources.map((s) => parCanonique.get(s.canonique)).find(Boolean);
    if (existant) {
      const premiere = existant.lignes[0];
      if (premiere.type === l.type) {
        avertissements.push({
          fichier: CHEMIN_JOURNAL,
          ligne: l.ligne,
          message: memeId
            ? `Même ID que la ligne ${premiere.ligne} (« ${l.id} ») : fusionnées en une seule offre.`
            : `Même URL canonique que la ligne ${premiere.ligne} : fusionnées en une seule offre.`,
        });
      }
      // Une ligne « envoyée » passe devant une ligne « écartée » pour les champs.
      if (l.type === 'envoyee' && premiere.type === 'ecartee') existant.lignes.unshift(l);
      else existant.lignes.push(l);
      for (const s of sources) {
        ajouterSource(existant.sources, s);
        parCanonique.set(s.canonique, existant);
      }
      continue;
    }
    const b: Brouillon = { lignes: [l], sources: [], fiche: null };
    if (l.id) parId.set(l.id, b);
    for (const s of sources) {
      ajouterSource(b.sources, s);
      parCanonique.set(s.canonique, b);
    }
    brouillons.push(b);
  }

  // 2. Fiches.
  const cheminsFiches = chemins.filter(
    (c) => /^offres\/[^/]+\.md$/i.test(c) && c !== CHEMIN_JOURNAL && !/^offres\/(_|\.|readme)/i.test(c),
  );
  for (const chemin of cheminsFiches) {
    const contenu = lecteur.lire(chemin);
    if (contenu == null) continue;
    const fiche = lireFiche(chemin, contenu);
    const canons = fiche.liens.map((l) => urlCanonique(l.url)).filter((c): c is string => !!c);
    // 1) nom de fichier = ID du journal (convention) ; 2) une URL commune ; 3) rapprochement approximatif.
    const nomFiche = chemin.split('/').pop()!.replace(/\.md$/i, '');
    let cible = parId.get(nomFiche) ?? canons.map((c) => parCanonique.get(c)).find(Boolean) ?? null;

    if (!cible) {
      // Rapprochement par le nom du fichier et le titre (entreprise obligatoire).
      const nom = chemin.split('/').pop()!.replace(/\.md$/i, '');
      const pseudoDoc = {
        id: chemin,
        type: 'cv' as const,
        nom,
        dossier: 'cv' as const,
        tex: null,
        pdf: null,
        autres: [],
        date: fiche.date,
        jetons: [...new Set([...jetons(nom.replace(/\d{4}-\d{2}-\d{2}/, ' ')), ...jetons(fiche.titrePoste)])],
      };
      const scores = brouillons
        .map((b) => {
          const l = b.lignes[0];
          const c: CibleRattachement = {
            id: '',
            entreprise: l.entreprise,
            poste: l.poste,
            jetonsEnPlus: [],
            dates: [l.dateDigest, lireDate(l.publiee)].filter((d): d is string => !!d),
          };
          return { b, s: scoreDocument(pseudoDoc, c) };
        })
        .sort((x, y) => y.s - x.s);
      if (scores[0] && scores[0].s >= 0.7 && (!scores[1] || scores[0].s - scores[1].s >= 0.15)) {
        cible = scores[0].b;
      }
    }

    if (cible) {
      if (cible.fiche) {
        avertissements.push({
          fichier: chemin,
          message: `Une autre fiche (${cible.fiche.chemin}) décrit déjà cette offre ; la plus récente est gardée.`,
        });
        if ((cible.fiche.date ?? '') > (fiche.date ?? '')) continue;
      }
      cible.fiche = fiche;
    } else {
      cible = { lignes: [], sources: [], fiche };
      brouillons.push(cible);
    }
    for (const lien of fiche.liens) {
      const canonique = urlCanonique(lien.url);
      if (!canonique) continue;
      ajouterSource(cible.sources, { site: lien.site, url: lien.url, canonique, origine: 'fiche' });
      parCanonique.set(canonique, cible);
    }
  }

  // 3. Offres.
  const ids = new Set<string>();
  const offres: Offre[] = brouillons.map((b) => {
    const l = b.lignes[0] as LigneJournal | undefined;
    const ecartee = b.lignes.find((x) => x.type === 'ecartee');
    const f = b.fiche;
    const entreprise = l?.entreprise ?? f?.titreEntreprise ?? null;
    const poste = l?.poste ?? f?.titrePoste ?? null;
    const lieu = l?.lieu ?? f?.titreLieu ?? null;
    const publieeBrut = l?.publiee ?? f?.publiee ?? null;
    const dateDigest = l?.dateDigest ? lireDate(l.dateDigest) : null;
    const provenance: Offre['provenance'] = !l ? 'fiche' : l.type;

    // Identifiant : l'ID du journal (ou le nom de la fiche) s'il est sûr pour une URL, sinon un hash.
    const idLisible = [l?.id, !l ? f?.chemin.split('/').pop()!.replace(/\.md$/i, '') : null].find(
      (x): x is string => !!x && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,120}$/.test(x),
    );
    const base = b.sources[0]?.canonique ?? `${normaliser(entreprise ?? '')}|${normaliser(poste ?? '')}|${dateDigest ?? f?.date ?? ''}`;
    let id = idLisible ?? hashCourt(base);
    for (let n = 2; ids.has(id); n++) id = idLisible ? `${idLisible}-${n}` : hashCourt(`${base}#${n}`);
    ids.add(id);

    const statutDepot = l?.type === 'envoyee' ? l.statut : null;
    const connu = statutDepuisTexte(statutDepot);
    if (statutDepot && !connu) {
      avertissements.push({ fichier: CHEMIN_JOURNAL, ligne: l?.ligne, message: `Statut inconnu « ${statutDepot} » : affiché comme « nouvelle ».` });
    }
    const statut = provenance === 'ecartee' ? 'ecartee' : (connu ?? 'nouvelle');

    const sourcesExp: TexteSource[] = [];
    if (f) {
      const champExp = trouverChamp(f.champs, /^exp[ée]?rience/);
      sourcesExp.push({ texte: champExp ? `Expérience : ${champExp}` : null, origine: 'fiche' });
      const sectionExp = f.sections.find((s) => /^experience/.test(normaliser(s.titre)))?.contenu;
      sourcesExp.push({ texte: sectionExp ? `Expérience : ${sectionExp}` : null, origine: 'fiche' });
      sourcesExp.push({ texte: f.texteAnnonce, origine: 'annonce' });
    }
    sourcesExp.push({ texte: l?.remarques ?? null, origine: 'remarques' });
    sourcesExp.push({ texte: poste, origine: 'poste' });
    sourcesExp.push({ texte: ecartee?.motif ?? null, origine: 'motif' });

    const champSalaire = f
      ? (trouverChamp(f.champs, /^(salaire|remuneration|fourchette)/) ??
        (f.sections.find((s) => /^(salaire|remuneration)/.test(normaliser(s.titre)))?.contenu.trim() || null))
      : null;

    const sourcesTt: SourceTeletravail[] = [];
    if (f) {
      const champTt = trouverChamp(f.champs, /^(teletravail|mode de travail|travail a distance|remote)/);
      if (champTt) sourcesTt.push({ texte: champTt, origine: 'fiche' });
      const champContrat = trouverChamp(f.champs, /^contrat/);
      if (champContrat) sourcesTt.push({ texte: champContrat, origine: 'annonce' });
    }
    sourcesTt.push({ texte: lieu, origine: 'lieu' });
    if (f) sourcesTt.push({ texte: f.texteAnnonce, origine: 'annonce' });
    sourcesTt.push({ texte: l?.remarques ?? null, origine: 'remarques' });
    sourcesTt.push({ texte: poste, origine: 'poste' });

    return {
      id,
      idDepot: l?.id ?? null,
      remarques: l?.remarques ?? null,
      poste,
      entreprise,
      lieu,
      ville: villeDepuisLieu(lieu),
      contrat: l?.contrat ?? null,
      dateDigest,
      publieeBrut,
      publiee: lireDate(publieeBrut),
      sources: b.sources,
      statutDepot,
      statut,
      statutLu: statut,
      provenance,
      manuelle: null,
      motifEcart: ecartee?.motif ?? null,
      fiche: f
        ? {
            chemin: f.chemin,
            titre: f.titre,
            date: f.date,
            champs: f.champs,
            sections: f.sections,
            texteAnnonce: f.texteAnnonce,
            adequation: f.adequation,
            angle: f.angle,
            missions: f.missions,
            stack: f.stack,
          }
        : null,
      cleEntreprise: entreprise ? cleEntreprise(entreprise) || null : null,
      classification: classifier(entreprise, f?.categorie ?? null, listes),
      experience: analyserExperience(sourcesExp),
      salaire: analyserSalaire(champSalaire, f?.texteAnnonce ?? null),
      teletravail: analyserTeletravail(sourcesTt),
      cv: null,
      lettre: null,
      suivi: suiviVide(),
    };
  });

  // 3 bis. Offres ajoutées à la main.
  for (const m of manuelles) {
    const o = depuisManuelle(m, listes);
    const doublon = o.sources[0] && offres.find((x) => x.sources.some((s) => s.canonique === o.sources[0].canonique));
    if (doublon) {
      avertissements.push({
        fichier: 'offres.json',
        message: `L’offre ajoutée à la main « ${m.poste} — ${m.entreprise} » a le même lien qu’une offre du dépôt (« ${doublon.poste ?? doublon.id} ») : vous pouvez la supprimer.`,
      });
    }
    offres.push(o);
  }

  // 4. Documents.
  const documents = inventorierDocuments(chemins);
  const cibles: CibleRattachement[] = offres.map((o) => ({
    id: o.id,
    entreprise: o.entreprise,
    poste: o.poste,
    jetonsEnPlus: o.fiche ? jetons(o.fiche.chemin.split('/').pop()!.replace(/\.md$/, '').replace(/\d{4}-\d{2}-\d{2}/, ' ')) : [],
    dates: [o.fiche?.date, o.dateDigest, o.publiee].filter((d): d is string => !!d),
    ecartee: o.provenance === 'ecartee',
    noms: [o.idDepot, o.fiche?.chemin.split('/').pop()!.replace(/\.md$/i, '')].filter((n): n is string => !!n),
  }));
  const { parOffre, nonRattaches } = rattacherDocuments(documents, cibles);
  for (const o of offres) {
    const r = parOffre.get(o.id);
    if (r) {
      o.cv = r.cv;
      o.lettre = r.lettre;
    }
  }

  offres.sort(
    (a, b) =>
      (b.dateDigest ?? b.fiche?.date ?? b.manuelle?.ajouteeLe.slice(0, 10) ?? '').localeCompare(a.dateDigest ?? a.fiche?.date ?? a.manuelle?.ajouteeLe.slice(0, 10) ?? '') ||
      (a.provenance === 'ecartee' ? 1 : 0) - (b.provenance === 'ecartee' ? 1 : 0) ||
      (a.entreprise ?? '').localeCompare(b.entreprise ?? ''),
  );

  return {
    offres,
    documents,
    documentsNonRattaches: nonRattaches.filter((id) => !estGenerique(documents.find((d) => d.id === id)!)),
    avertissements,
    profilPresent: lecteur.lire('profil.md') != null,
    etatSuivi: { lectureSeule: false, erreur: null, nbSuivies: 0 },
    luLe: new Date().toISOString(),
    version,
  };
}
