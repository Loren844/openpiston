// Recherche plein texte côté navigateur : sans accents, sans casse, tous les mots doivent apparaître.
// Tout se passe dans la page, sur les données déjà chargées : aucune requête de plus.
import {
  LIBELLES_CATEGORIE,
  LIBELLES_MODELE,
  LIBELLES_PIECE,
  LIBELLES_QUESTION,
  type Contact,
  type DocumentCandidature,
  type MailResolu,
  type ModeleMessage,
  type Offre,
  type PieceAnnexe,
  type Question,
  type SourceVeille,
} from '@shared/types';
import type { GroupeEntreprise } from './entreprises';

/** Minuscules, sans accents, espaces simples. */
export function normaliserRecherche(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mots de la requête, normalisés. */
export const motsRecherche = (q: string) => normaliserRecherche(q).split(' ').filter(Boolean);

/** Vrai si chaque mot de la requête apparaît dans le texte (déjà normalisé). */
export const correspond = (texteNormalise: string, mots: string[]) => mots.every((m) => texteNormalise.includes(m));

// --- Recherche globale -----------------------------------------------------------

export type TypeResultat = 'page' | 'offre' | 'mail' | 'entreprise' | 'contact' | 'question' | 'modele' | 'piece' | 'source' | 'document';

export interface Resultat {
  type: TypeResultat;
  cle: string;
  titre: string;
  sousTitre: string;
  /** Adresse dans l'application. */
  lien: string;
  /** Où le texte a été trouvé, quand ce n'est pas dans le titre : « Notes : …extrait… ». */
  extrait: string | null;
  score: number;
}

interface Champ {
  nom: string;
  texte: string | null | undefined;
  /** Champ « titre » : un mot trouvé ici compte plus. */
  titre?: boolean;
  /** Déjà affiché dans le sous-titre : pas d'extrait pour lui. */
  visible?: boolean;
}

interface Element {
  type: TypeResultat;
  cle: string;
  titre: string;
  sousTitre: string;
  lien: string;
  champs: Champ[];
}

export const PAGES: { titre: string; lien: string; motsCles: string }[] = [
  { titre: 'Vue d’ensemble', lien: '/', motsCles: 'accueil tableau de bord resume' },
  { titre: 'Offres', lien: '/offres', motsCles: 'annonces liste' },
  { titre: 'Triage des nouvelles offres', lien: '/offres/triage', motsCles: 'triage inbox trier nouvelles file' },
  { titre: 'Candidatures', lien: '/candidatures', motsCles: 'kanban tableau relances envoyees' },
  { titre: 'Comparateur d’offres', lien: '/candidatures?vue=comparateur', motsCles: 'comparer comparateur package salaire conditions avantages negociation' },
  { titre: 'Messages (e-mails)', lien: '/messages', motsCles: 'mails emails gmail imap boite reception recruteurs libelle' },
  { titre: 'Agenda', lien: '/agenda', motsCles: 'entretiens tests techniques relances calendrier ics' },
  { titre: 'Entreprises', lien: '/entreprises', motsCles: 'societes categories tags startup pme eti esn grands groupes cabinets' },
  { titre: 'Carte', lien: '/carte', motsCles: 'map monde distance km lieu depart vie expatriation' },
  { titre: 'Questions d’entretien', lien: '/questions', motsCles: 'banque reponses preparer entretiens' },
  { titre: 'Modèles de messages', lien: '/modeles', motsCles: 'templates relance remerciement ats messages copier' },
  { titre: 'Contacts', lien: '/contacts', motsCles: 'reseau recruteurs personnes' },
  { titre: 'Documents & coffre à pièces', lien: '/documents', motsCles: 'cv lettres latex editeur coffre pieces annexes diplomes releves attestations portfolio' },
  { titre: 'Statistiques', lien: '/statistiques', motsCles: 'graphiques taux delais export' },
  { titre: 'Profil', lien: '/profil', motsCles: 'coordonnees cv entreprises cibles prioritaires grands groupes' },
  { titre: 'Données', lien: '/donnees', motsCles: 'sauvegarde restauration zip' },
];

function elementsOffre(o: Offre): Element {
  const texteAnnonce = o.fiche?.texteAnnonce ?? o.manuelle?.texteAnnonce;
  const pkg = o.suivi.package;
  return {
    type: 'offre',
    cle: `o:${o.id}`,
    titre: o.poste ?? 'Poste non indiqué',
    sousTitre: [o.entreprise ?? 'Entreprise non indiquée', o.ville].filter(Boolean).join(' · '),
    lien: `/offres/${o.id}`,
    champs: [
      { nom: 'Poste', texte: o.poste, titre: true },
      { nom: 'Entreprise', texte: o.entreprise, titre: true },
      { nom: 'Lieu', texte: o.lieu, visible: true },
      { nom: 'Contrat', texte: o.contrat },
      { nom: 'Remarques', texte: o.remarques },
      { nom: 'Notes', texte: o.suivi.notes },
      { nom: 'Motif', texte: o.motifEcart },
      { nom: 'Entretien', texte: o.suivi.entretiens.map((e) => [e.interlocuteurs, e.preparation, e.compteRendu].join(' ')).join(' ') },
      { nom: 'Test', texte: (o.suivi.tests ?? []).map((t) => [t.titre, t.notes].join(' ')).join(' ') },
      {
        nom: 'Package',
        texte: pkg ? [pkg.variable, pkg.interessement, pkg.avantages, pkg.teletravailConfirme, pkg.notesNegociation].join(' ') : null,
      },
      { nom: 'Annonce', texte: texteAnnonce },
      { nom: 'ID', texte: o.id },
    ],
  };
}

function elementsContact(c: Contact): Element {
  return {
    type: 'contact',
    cle: `c:${c.id}`,
    titre: c.nom,
    sousTitre: [c.role, c.entreprise].filter(Boolean).join(', ') || 'Contact',
    lien: `/contacts?c=${c.id}`,
    champs: [
      { nom: 'Nom', texte: c.nom, titre: true },
      { nom: 'Entreprise', texte: c.entreprise, titre: true },
      { nom: 'Fonction', texte: c.role, visible: true },
      { nom: 'E-mail', texte: c.email },
      { nom: 'Origine', texte: c.origine },
      { nom: 'Notes', texte: c.notes },
      { nom: 'Échange', texte: c.echanges.map((e) => e.resume).join(' ') },
    ],
  };
}

function elementsEntreprise(g: GroupeEntreprise): Element {
  return {
    type: 'entreprise',
    cle: `e:${g.cle}`,
    titre: g.nom,
    sousTitre: [LIBELLES_CATEGORIE[g.type], `${g.offres.length} offre${g.offres.length > 1 ? 's' : ''}`, ...g.tags.map((t) => `#${t}`)].join(' · '),
    lien: `/entreprises?e=${encodeURIComponent(g.cle)}`,
    champs: [
      { nom: 'Nom', texte: g.nom, titre: true },
      { nom: 'Alias', texte: g.fiche?.alias.join(' ') },
      { nom: 'Tags', texte: g.tags.join(' '), visible: true },
      { nom: 'Catégorie', texte: g.type === 'non_classee' ? null : LIBELLES_CATEGORIE[g.type], visible: true },
      { nom: 'Notes', texte: g.fiche?.notes },
    ],
  };
}

function elementsQuestion(q: Question): Element {
  return {
    type: 'question',
    cle: `q:${q.id}`,
    titre: q.texte,
    sousTitre: [LIBELLES_QUESTION[q.categorie], q.entreprise].filter(Boolean).join(' · '),
    lien: `/questions?question=${q.id}#${q.id}`,
    champs: [
      { nom: 'Question', texte: q.texte, titre: true },
      { nom: 'Réponse', texte: q.reponse },
      { nom: 'Entreprise', texte: q.entreprise, visible: true },
    ],
  };
}

function elementsModele(m: ModeleMessage): Element {
  return {
    type: 'modele',
    cle: `m:${m.id}`,
    titre: m.titre,
    sousTitre: [LIBELLES_MODELE[m.categorie], ...m.tags.map((t) => `#${t}`)].join(' · '),
    lien: `/modeles?m=${m.id}#${m.id}`,
    champs: [
      { nom: 'Titre', texte: m.titre, titre: true },
      { nom: 'Catégorie', texte: LIBELLES_MODELE[m.categorie], visible: true },
      { nom: 'Tags', texte: m.tags.join(' '), visible: true },
      { nom: 'Texte', texte: m.contenu },
    ],
  };
}

function elementsPiece(p: PieceAnnexe): Element {
  return {
    type: 'piece',
    cle: `pi:${p.id}`,
    titre: p.titre,
    sousTitre: `${LIBELLES_PIECE[p.categorie]} · ${p.nomFichier}`,
    lien: `/documents?piece=${p.id}#${p.id}`,
    champs: [
      { nom: 'Titre', texte: p.titre, titre: true },
      { nom: 'Fichier', texte: p.nomFichier, visible: true },
      { nom: 'Catégorie', texte: LIBELLES_PIECE[p.categorie], visible: true },
      { nom: 'Notes', texte: p.notes },
    ],
  };
}

function elementsSource(s: SourceVeille): Element {
  return {
    type: 'source',
    cle: `s:${s.id}`,
    titre: s.nom,
    sousTitre: s.url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    lien: '/offres?sources=1',
    champs: [
      { nom: 'Source', texte: s.nom, titre: true },
      { nom: 'URL', texte: s.url, visible: true },
      { nom: 'Notes', texte: s.notes },
    ],
  };
}

function elementsDocument(d: DocumentCandidature): Element {
  return {
    type: 'document',
    cle: `d:${d.id}`,
    titre: d.nom,
    sousTitre: d.type === 'cv' ? 'CV' : 'Lettre',
    lien: d.tex ? `/documents/editer?fichier=${encodeURIComponent(d.tex)}` : '/documents',
    champs: [{ nom: 'Nom', texte: `${d.nom} ${d.jetons.join(' ')}`, titre: true }],
  };
}

function elementsMail(m: MailResolu): Element {
  return {
    type: 'mail',
    cle: `ml:${m.id}`,
    titre: m.objet,
    sousTitre: [m.expediteurNom ?? m.expediteurEmail, m.expediteurNom ? m.expediteurEmail : null].filter(Boolean).join(' · '),
    lien: `/messages?m=${encodeURIComponent(m.id)}#${m.id}`,
    champs: [
      { nom: 'Objet', texte: m.objet, titre: true },
      { nom: 'Expéditeur', texte: m.expediteurNom, titre: true },
      { nom: 'E-mail', texte: m.expediteurEmail, visible: true },
      { nom: 'Message', texte: m.texte },
    ],
  };
}

/** Un extrait d'environ 90 caractères autour du premier mot trouvé. */
export function extraire(texte: string, mot: string): string {
  // Une fois les espaces fusionnés, retirer les accents ne change pas la longueur d'un texte en français :
  // la position trouvée dans la version normalisée vaut pour le texte d'origine.
  const plat = texte.replace(/\s+/g, ' ').trim();
  const n = normaliserRecherche(plat);
  const i = Math.max(0, n.indexOf(mot));
  const debut = Math.max(0, i - 35);
  const fin = Math.min(plat.length, i + mot.length + 55);
  return `${debut > 0 ? '…' : ''}${plat.slice(debut, fin).trim()}${fin < plat.length ? '…' : ''}`;
}

/** Cherche dans les pages, les offres, les messages, les entreprises, les contacts, les questions, les modèles, les pièces annexes, les sources de veille et les documents. Tous les mots doivent apparaître. */
export function rechercher(
  q: string,
  sources: {
    offres: Offre[];
    contacts: Contact[];
    documents: DocumentCandidature[];
    entreprises?: GroupeEntreprise[];
    questions?: Question[];
    modeles?: ModeleMessage[];
    pieces?: PieceAnnexe[];
    sourcesVeille?: SourceVeille[];
    mails?: MailResolu[];
  },
  max: Partial<Record<TypeResultat, number>> = { page: 3, offre: 8, mail: 5, entreprise: 4, contact: 5, question: 4, modele: 4, piece: 4, source: 4, document: 5 },
): Resultat[] {
  const mots = motsRecherche(q);
  if (!mots.length) return [];
  const elements: Element[] = [
    ...PAGES.map((p) => ({ type: 'page' as const, cle: `p:${p.lien}`, titre: p.titre, sousTitre: 'Page', lien: p.lien, champs: [{ nom: 'Page', texte: `${p.titre} ${p.motsCles}`, titre: true }] })),
    ...sources.offres.map(elementsOffre),
    ...(sources.mails ?? []).filter((m) => !m.ignore).map(elementsMail),
    ...(sources.entreprises ?? []).map(elementsEntreprise),
    ...sources.contacts.map(elementsContact),
    ...(sources.questions ?? []).map(elementsQuestion),
    ...(sources.modeles ?? []).map(elementsModele),
    ...(sources.pieces ?? []).map(elementsPiece),
    ...(sources.sourcesVeille ?? []).map(elementsSource),
    ...sources.documents.map(elementsDocument),
  ];
  const res: Resultat[] = [];
  for (const el of elements) {
    const champs = el.champs.filter((c) => c.texte).map((c) => ({ ...c, n: normaliserRecherche(c.texte!) }));
    if (!correspond(champs.map((c) => c.n).join(' \u0000 '), mots)) continue;
    let score = 0;
    let extrait: string | null = null;
    for (const m of mots) {
      const dansTitre = champs.some((c) => c.titre && c.n.includes(m));
      score += dansTitre ? 3 : 1;
      if (champs.some((c) => c.titre && c.n.split(' ').some((x) => x.startsWith(m)))) score += 1;
      if (!dansTitre && !extrait) {
        const c = champs.find((x) => x.n.includes(m) && !x.visible);
        if (c) extrait = `${c.nom} : ${extraire(c.texte!, m)}`;
      }
    }
    res.push({ type: el.type, cle: el.cle, titre: el.titre, sousTitre: el.sousTitre, lien: el.lien, extrait, score });
  }
  const ordre: TypeResultat[] = ['page', 'offre', 'mail', 'entreprise', 'contact', 'question', 'modele', 'piece', 'source', 'document'];
  return ordre.flatMap((t) =>
    res
      .filter((r) => r.type === t)
      .sort((a, b) => b.score - a.score || a.titre.localeCompare(b.titre, 'fr'))
      .slice(0, max[t] ?? 5),
  );
}
