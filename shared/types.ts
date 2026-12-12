// Types partagés entre le serveur (parseur, API) et l'interface.
// Règle : une valeur absente est `null`, jamais une valeur par défaut inventée.
// L'interface affiche « non indiqué » pour tout `null`.

export const STATUTS = [
  'nouvelle',
  'retenue',
  'a_postuler',
  'candidature_faite',
  'entretien',
  'offre',
  'refus',
  'ecartee',
] as const;
export type Statut = (typeof STATUTS)[number];

export const LIBELLES_STATUT: Record<Statut, string> = {
  nouvelle: 'Nouvelle',
  retenue: 'Retenue',
  a_postuler: 'À postuler',
  candidature_faite: 'Candidature faite',
  entretien: 'Entretien',
  offre: 'Offre',
  refus: 'Refus',
  ecartee: 'Écartée',
};

/** Un site où l'offre est répertoriée. */
export interface SourceLien {
  /** Nom lisible du site : « LinkedIn », « Welcome to the Jungle », « Site Orbitane »… */
  site: string;
  url: string;
  /** URL canonique (sans paramètres de suivi), clé de déduplication. */
  canonique: string;
  /** D'où vient ce lien. `saisie` : offre ajoutée à la main dans le dashboard. */
  origine: 'journal' | 'fiche' | 'saisie';
}

export type NiveauExperience = 'ok' | 'alerte' | 'a_verifier' | 'non_indique';

export interface InfoExperience {
  niveau: NiveauExperience;
  /** Nombre d'années minimum lu dans le texte, s'il est écrit. */
  annees: number | null;
  /** Extrait du texte qui justifie le niveau, tel qu'écrit. */
  extrait: string | null;
  /** Où l'extrait a été trouvé. */
  origine: 'fiche' | 'annonce' | 'remarques' | 'motif' | 'poste' | null;
}

export interface InfoSalaire {
  /** Texte du salaire tel qu'écrit, ou null si non indiqué. */
  texte: string | null;
  origine: 'fiche' | 'annonce' | null;
}

/** Mode de travail lu dans l'offre (jamais deviné). */
export const MODES_TRAVAIL = ['teletravail', 'hybride', 'presentiel'] as const;
export type ModeTravail = (typeof MODES_TRAVAIL)[number];
export type ModeTravailOuInconnu = ModeTravail | 'non_indique';
export const LIBELLES_MODE_TRAVAIL: Record<ModeTravailOuInconnu, string> = {
  teletravail: 'Télétravail',
  hybride: 'Hybride',
  presentiel: 'Présentiel',
  non_indique: 'Non indiqué',
};

export interface InfoTeletravail {
  mode: ModeTravailOuInconnu;
  /** Extrait du texte qui justifie le mode, tel qu'écrit. */
  extrait: string | null;
  origine: 'fiche' | 'lieu' | 'annonce' | 'remarques' | 'poste' | null;
}

/** Catégories d'entreprise (v6). Une entreprise sans catégorie connue est « non classée ». */
export const CATEGORIES_ENTREPRISE = ['startup', 'pme', 'eti', 'grand_groupe', 'esn', 'cabinet'] as const;
export type CategorieEntreprise = (typeof CATEGORIES_ENTREPRISE)[number];
export type TypeEntreprise = CategorieEntreprise | 'non_classee';
export const LIBELLES_CATEGORIE: Record<TypeEntreprise, string> = {
  startup: 'Startup',
  pme: 'PME',
  eti: 'ETI',
  grand_groupe: 'Grand groupe',
  esn: 'ESN',
  cabinet: 'Cabinet de conseil',
  non_classee: 'Non classée',
};
/** Libellé court pour les badges des listes. */
export const COURTS_CATEGORIE: Record<CategorieEntreprise, string> = {
  startup: 'Startup',
  pme: 'PME',
  eti: 'ETI',
  grand_groupe: 'GG',
  esn: 'ESN',
  cabinet: 'Conseil',
};

/** Ce que vous savez d'une entreprise (/data/fiches-entreprises.json), commun à toutes ses offres. */
export interface FicheEntreprise {
  /** Clé de regroupement : le nom sans accents, sans casse ni forme juridique (voir `cleEntreprise`). */
  cle: string;
  nom: string;
  /** Catégorie choisie par vous ; null : celle de la fiche du dépôt ou de la liste des grands groupes. */
  categorie: CategorieEntreprise | null;
  tags: string[];
  /** Autres noms sous lesquels ses offres apparaissent. */
  alias: string[];
  site: string | null;
  notes: string;
  modifieLe: string;
}
export type ChampsFicheEntreprise = Pick<FicheEntreprise, 'nom' | 'categorie' | 'tags' | 'alias' | 'site' | 'notes'>;

/** Une entreprise de `/data/entreprises.json` : son nom et d'autres façons de l'écrire. */
export interface EntrepriseListee {
  nom: string;
  alias?: string[];
}

/** Les deux listes de `/data/entreprises.json`, modifiables dans la page Profil. */
export interface ListesEntreprises {
  grandsGroupes: EntrepriseListee[];
  ciblesPrioritaires: EntrepriseListee[];
}

export interface Classification {
  type: TypeEntreprise;
  /**
   * D'où vient la catégorie : `saisie` (page Entreprises), `fiche` (champ « Type d'entreprise » d'une fiche du
   * dépôt, éventuellement celle d'une autre offre de la même entreprise), `liste` (grands groupes), ou rien.
   */
  origine: 'saisie' | 'fiche' | 'liste' | null;
  /** Tags donnés à l'entreprise dans la page Entreprises. */
  tags: string[];
  /** Nom de la cible prioritaire (liste de `entreprises.json`) à laquelle l'entreprise correspond. */
  cible: string | null;
}

export interface DocumentCandidature {
  id: string;
  type: 'cv' | 'lettre';
  /** Nom de base, sans extension (ex. `cv-orbitane-integrateur-temps-reel-2026-12-08`). */
  nom: string;
  dossier: 'cv' | 'lettres';
  tex: string | null; // chemin relatif au dépôt
  pdf: string | null;
  autres: string[]; // .md, etc.
  date: string | null; // AAAA-MM-JJ lue dans le nom
  jetons: string[];
}

export interface Rattachement {
  documentId: string;
  /** Score de similarité 0..1. */
  score: number;
  /** `auto` : lien sûr. `suggestion` : à confirmer (score moyen ou ambigu). `manuel` : choisi dans le dashboard. */
  confiance: 'auto' | 'suggestion' | 'manuel';
}

export interface PointChecklist {
  id: string;
  libelle: string;
  aide: string;
}

/** Points à vérifier avant d'envoyer une candidature (par défaut). Tous cochés = bouton « candidature faite » actif. */
export const CHECKLIST: PointChecklist[] = [
  { id: 'entreprise', libelle: 'Entreprise et poste exacts', aide: 'Nom de l’entreprise et intitulé du poste identiques à l’annonce, dans le CV et la lettre.' },
  { id: 'copier-coller', libelle: 'Aucune trace d’une autre candidature', aide: 'Pas d’autre entreprise, d’autre poste ni d’autre ville oubliés d’un envoi précédent.' },
  { id: 'adequation', libelle: 'Compétences de l’annonce mises en avant', aide: 'Les points clés de l’annonce apparaissent dans le CV et la lettre.' },
  { id: 'lettre', libelle: 'Lettre datée et adressée', aide: 'Date du jour, destinataire ou formule d’appel adaptés.' },
  { id: 'relecture', libelle: 'Orthographe relue', aide: 'Relecture complète des deux documents.' },
  { id: 'coordonnees', libelle: 'Coordonnées et liens à jour', aide: 'Téléphone, e-mail, LinkedIn, GitHub, disponibilité.' },
  { id: 'pdf', libelle: 'PDF corrects', aide: 'Mise en page intacte, CV sur une page, fichiers bien nommés.' },
];

export interface EtatChecklist {
  points: PointChecklist[];
  /** true si personnalisée dans /data/checklist.json, false si liste par défaut. */
  personnalisee: boolean;
  erreur: string | null;
}

export const TYPES_ENTRETIEN = ['telephone', 'visio', 'sur_place', 'technique', 'rh', 'autre'] as const;
export type TypeEntretien = (typeof TYPES_ENTRETIEN)[number];
export const LIBELLES_ENTRETIEN: Record<TypeEntretien, string> = {
  telephone: 'Téléphone',
  visio: 'Visio',
  sur_place: 'Sur place',
  technique: 'Technique',
  rh: 'RH',
  autre: 'Autre',
};

/** Thèmes de la banque de questions d'entretien (v6). `a_poser` : vos questions au recruteur. */
export const CATEGORIES_QUESTION = ['presentation', 'motivation', 'technique', 'projets', 'comportement', 'entreprise', 'salaire', 'a_poser', 'autre'] as const;
export type CategorieQuestion = (typeof CATEGORIES_QUESTION)[number];
export const LIBELLES_QUESTION: Record<CategorieQuestion, string> = {
  presentation: 'Présentation',
  motivation: 'Motivation',
  technique: 'Technique',
  projets: 'Projets et expériences',
  comportement: 'Mises en situation',
  entreprise: 'Entreprise et poste',
  salaire: 'Salaire et conditions',
  a_poser: 'À poser au recruteur',
  autre: 'Autre',
};

/** Une question de la banque (/data/questions.json) et la réponse que vous avez préparée. */
export interface Question {
  id: string;
  texte: string;
  /** Réponse préparée (Markdown) ; vide si pas encore écrite. */
  reponse: string;
  categorie: CategorieQuestion;
  /** Question propre à une entreprise (son nom) ; null : vaut pour toutes. */
  entreprise: string | null;
  /** Types d'entretien où elle est utile ; vide : tous. */
  typesEntretien: TypeEntretien[];
  /** Entretiens où elle a été posée (ou que vous avez posée, pour `a_poser`). */
  posees: { offre: string; entretien: string }[];
  ajouteeLe: string;
  modifieeLe: string;
}
export type ChampsQuestion = Pick<Question, 'texte' | 'reponse' | 'categorie' | 'entreprise' | 'typesEntretien'>;

export interface EtatQuestions {
  questions: Question[];
  /** questions.json illisible : banque masquée et non modifiable. */
  erreur: string | null;
}

/** Une ville de GeoNames (embarquée, CC BY 4.0). `pays` : code ISO 3166-1 alpha-2. */
export interface Ville {
  nom: string;
  pays: string;
  lat: number;
  lon: number;
  population: number;
}

/**
 * Où une offre est placée sur la carte. `ville` : centre de la ville trouvée dans le lieu de l'offre ;
 * `manuel` : placée par vous (ville choisie ou clic sur la carte). Jamais l'adresse exacte.
 */
export interface Position {
  nom: string;
  pays: string | null;
  lat: number;
  lon: number;
  origine: 'ville' | 'manuel';
}

/** Point de départ choisi pour mesurer les distances. */
export interface PointDepart {
  nom: string;
  lat: number;
  lon: number;
}

/** Un lieu tel qu'écrit dans les offres, et où il est placé. */
export interface LieuCarte {
  /** Texte du lieu (champ « lieu » de l'offre), null si absent. */
  lieu: string | null;
  offres: string[];
  position: Position | null;
  /** Pourquoi le lieu n'est pas placé automatiquement. */
  motif: 'absent' | 'vague' | 'inconnu' | 'ambigu' | null;
  candidats: Ville[];
}

export interface EtatCarte {
  /** Données de villes embarquées présentes (sinon : placement manuel seulement). */
  villesDisponibles: boolean;
  depart: PointDepart | null;
  lieux: LieuCarte[];
  /** carte.json illisible : réglages masqués et non modifiables. */
  erreur: string | null;
}

/** Un entretien saisi dans le dashboard. */
export interface Entretien {
  id: string;
  /** AAAA-MM-JJ. */
  date: string;
  /** HH:MM, ou null si l'heure n'est pas connue. */
  heure: string | null;
  type: TypeEntretien;
  /** Adresse, lien de visio ou numéro, tel que saisi. */
  lieu: string;
  interlocuteurs: string;
  /** Identifiants de contacts (/data/contacts.json) liés à cet entretien (facultatif). */
  contactIds?: string[];
  /** Préparation (Markdown). */
  preparation: string;
  /** Compte rendu après l'entretien (Markdown). */
  compteRendu: string;
}

export const TYPES_TEST = ['maison', 'live_coding', 'etude_de_cas', 'qcm', 'autre'] as const;
export type TypeTest = (typeof TYPES_TEST)[number];
export const LIBELLES_TEST: Record<TypeTest, string> = {
  maison: 'Exercice à la maison',
  live_coding: 'Live coding',
  etude_de_cas: 'Étude de cas',
  qcm: 'QCM / test en ligne',
  autre: 'Autre',
};

export const STATUTS_TEST = ['a_faire', 'en_cours', 'rendu', 'corrige'] as const;
export type StatutTest = (typeof STATUTS_TEST)[number];
export const LIBELLES_STATUT_TEST: Record<StatutTest, string> = {
  a_faire: 'À faire',
  en_cours: 'En cours',
  rendu: 'Rendu',
  corrige: 'Corrigé',
};

/** Un test technique ou une étude de cas associé à une offre (/data/suivi.json). */
export interface TestTechnique {
  /** `x-` suivi de 8 caractères hexadécimaux. */
  id: string;
  titre: string;
  type: TypeTest;
  statut: StatutTest;
  /** Date limite de rendu (AAAA-MM-JJ), ou null si pas d'échéance. */
  echeance: string | null;
  /** Lien vers un dépôt, un énoncé ou une plateforme (jamais interrogé par OpenPiston). */
  lien: string;
  /** Consignes, pistes, débriefing (Markdown). */
  notes: string;
}

/** Conditions et package négociés ou proposés pour une offre (/data/suivi.json). Tous les champs sont facultatifs ; rien n'est calculé ni deviné. */
export interface PackageOffre {
  /** Salaire fixe brut annuel en euros (entier), ou null si non indiqué. */
  fixeBrutAnnuel: number | null;
  /** Variable / bonus tel qu'annoncé (ex. « 10 % sur objectifs », « 3 000 € »). */
  variable: string;
  /** Intéressement, participation, PEE, BSPCE… */
  interessement: string;
  /** Avantages (tickets-resto, mutuelle, transport, RTT / congés…). */
  avantages: string;
  /** Rythme de télétravail confirmé. */
  teletravailConfirme: string;
  /** Date de début envisagée (AAAA-MM-JJ), ou null. */
  dateDebut: string | null;
  /** Date limite de réponse à l'offre (AAAA-MM-JJ), ou null. */
  dateLimiteReponse: string | null;
  /** Notes de négociation (Markdown). */
  notesNegociation: string;
}

/** Un événement de l'historique d'une offre, enregistré par le dashboard. */
export interface EvenementSuivi {
  /** Horodatage ISO. */
  date: string;
  type: 'statut' | 'candidature' | 'relance_prevue' | 'relance_faite' | 'rattachement' | 'entretien' | 'test' | 'package';
  de?: Statut | null;
  vers?: Statut | null;
  /** Détail lisible (« relance prévue le 2026-12-20 », « CV : cv-orbitane… »). */
  texte?: string;
}

export const MOTIFS_CLOTURE = ['sans_reponse', 'profil', 'salaire', 'poste_pourvu', 'abandon', 'autre'] as const;
export type MotifCloture = (typeof MOTIFS_CLOTURE)[number];
export const LIBELLES_MOTIF_CLOTURE: Record<MotifCloture, string> = {
  sans_reponse: 'Sans réponse (ghosting)',
  profil: 'Profil / expérience',
  salaire: 'Salaire / conditions',
  poste_pourvu: 'Poste pourvu',
  abandon: 'Abandon de ma part',
  autre: 'Autre',
};

/** Ce que vous avez saisi dans le dashboard pour une offre (stocké dans /data/suivi.json). */
export interface SuiviOffre {
  /** Statut choisi dans le dashboard ; null = celui du dépôt. Il prime sur le dépôt. */
  statut: Statut | null;
  /** Date d'envoi de la candidature (AAAA-MM-JJ). */
  dateCandidature: string | null;
  /** Relance prévue le (AAAA-MM-JJ). */
  relance: string | null;
  /** Motif facultatif de clôture / refus (jamais deviné). */
  motifCloture?: MotifCloture | null;
  /** Précision libre facultative sur le motif de clôture. */
  detailCloture?: string;
  notes: string;
  checklist: Record<string, boolean>;
  historique: EvenementSuivi[];
  /** Rattachement choisi à la main : absent = automatique, null = aucun document, sinon l'id du document. */
  rattachements: { cv?: string | null; lettre?: string | null };
  /** Entretiens, du plus ancien au plus récent. */
  entretiens: Entretien[];
  /** Tests techniques et études de cas associés à l'offre. */
  tests: TestTechnique[];
  /** Conditions et package de l'offre (facultatif). */
  package?: PackageOffre | null;
  /** Dernière modification (horodatage ISO), null si jamais modifié. */
  misAJour: string | null;
}

export function suiviVide(): SuiviOffre {
  return { statut: null, dateCandidature: null, relance: null, notes: '', checklist: {}, historique: [], rattachements: {}, entretiens: [], tests: [], misAJour: null };
}

export interface PatchSuivi {
  statut?: Statut | null;
  dateCandidature?: string | null;
  relance?: string | null;
  /** Enregistre la relance comme faite et efface la date prévue. */
  relanceFaite?: true;
  motifCloture?: MotifCloture | null;
  detailCloture?: string;
  notes?: string;
  checklist?: Record<string, boolean>;
  rattachement?: { type: 'cv' | 'lettre'; mode: 'auto' | 'aucun' | 'document'; documentId?: string };
  /** Ajoute ou modifie un entretien (sans `id` : nouvel entretien), ou le supprime. */
  entretien?: { action: 'enregistrer'; entretien: Omit<Entretien, 'id'> & { id?: string } } | { action: 'supprimer'; id: string };
  /** Ajoute ou modifie un test technique (sans `id` : nouveau test), ou le supprime. */
  test?: { action: 'enregistrer'; test: Omit<TestTechnique, 'id'> & { id?: string } } | { action: 'supprimer'; id: string };
  /** Conditions et package de l'offre (`null` pour effacer). */
  package?: PackageOffre | null;
}

/** Résultat d'un contrôle automatique avant envoi. */
export interface ControleEnvoi {
  /** `erreur` : à corriger ; `attention` : à vérifier ; `info` : pour information ; `ok` : contrôle passé. */
  niveau: 'erreur' | 'attention' | 'info' | 'ok';
  document: 'cv' | 'lettre' | null;
  message: string;
}

/** Offre ajoutée à la main dans le dashboard (/data/offres.json), jamais écrite dans le dépôt. */
export interface OffreManuelle {
  /** `m-` suivi de 10 caractères hexadécimaux. */
  id: string;
  poste: string;
  entreprise: string;
  lieu: string | null;
  contrat: string | null;
  url: string | null;
  /** D'où vient l'offre : « Candidature spontanée », « Salon », « Réseau »… */
  origine: string | null;
  /** Date de publication (AAAA-MM-JJ) si connue. */
  publiee: string | null;
  texteAnnonce: string | null;
  /** Horodatage ISO de l'ajout. */
  ajouteeLe: string;
}

/** Champs saisis pour une offre ajoutée à la main. */
export type ChampsOffreManuelle = Omit<OffreManuelle, 'id' | 'ajouteeLe'>;

/** Copie automatique gardée dans /data/sauvegardes. */
export interface CopieAuto {
  nom: string;
  taille: number;
  date: string;
  type: 'suivi' | 'avant-restauration';
}

/** Contenu sauvegardable de /data et copies automatiques. */
export interface EtatDonnees {
  dossier: string;
  fichiers: { nom: string; taille: number; modifieLe: string }[];
  copies: CopieAuto[];
  offresSuivies: number;
  offresManuelles: number;
  cvImportes: number;
}

export interface ResultatRestauration {
  restaures: string[];
  /** Fichiers de /data supprimés parce qu'absents de la sauvegarde. */
  supprimes: string[];
  /** Entrées du zip ignorées (hors de la liste des fichiers connus). */
  ignores: string[];
  avertissements: string[];
  /** Copie de l'état d'avant, dans /data/sauvegardes. */
  copieAvant: string;
  /** Date de la sauvegarde restaurée (ISO), telle qu'écrite dans son manifeste. */
  creeeLe: string;
  versionSuivi?: number;
}

export interface Fiche {
  chemin: string;
  titre: string | null;
  date: string | null;
  /** Lignes « Clé : valeur » de l'en-tête, telles qu'écrites. */
  champs: { cle: string; valeur: string }[];
  /** Sections `## Titre` → contenu Markdown brut. */
  sections: { titre: string; contenu: string }[];
  texteAnnonce: string | null;
  adequation: string | null;
  angle: string | null;
  missions: string | null;
  stack: string | null;
}

export interface Offre {
  /** Identifiant stable : l'ID du journal s'il existe, sinon le nom de la fiche, sinon un hash de l'URL. */
  id: string;
  /** Colonne « ID » du journal (convention `AAAA-MM-JJ_entreprise_poste`), telle qu'écrite. */
  idDepot: string | null;
  /** Colonne « Remarques » du journal. */
  remarques: string | null;
  poste: string | null;
  entreprise: string | null;
  lieu: string | null;
  ville: string | null;
  contrat: string | null;
  /** Date du digest (AAAA-MM-JJ). */
  dateDigest: string | null;
  /** Date de publication telle qu'écrite (ex. « 2026-12-07 (republiée) »). */
  publieeBrut: string | null;
  publiee: string | null; // AAAA-MM-JJ si lisible
  sources: SourceLien[];
  /** Statut écrit dans `envoyees.md` (brut). */
  statutDepot: string | null;
  /** Statut effectif : celui du suivi s'il est défini, sinon celui du dépôt. */
  statut: Statut;
  /** Statut déduit du dépôt seul. */
  statutLu: Statut;
  /**
   * `envoyee` : tableau principal ; `ecartee` : tableau des écartées ; `fiche` : fiche sans ligne de journal ;
   * `manuelle` : ajoutée à la main dans le dashboard.
   */
  provenance: 'envoyee' | 'ecartee' | 'fiche' | 'manuelle';
  /** Offre ajoutée à la main : ce qui a été saisi. Null pour une offre du dépôt. */
  manuelle: OffreManuelle | null;
  motifEcart: string | null;
  fiche: Fiche | null;
  /** Clé de l'entreprise (regroupe ses offres sur la page Entreprises), null si l'entreprise n'est pas indiquée. */
  cleEntreprise: string | null;
  classification: Classification;
  experience: InfoExperience;
  salaire: InfoSalaire;
  teletravail: InfoTeletravail;
  cv: Rattachement | null;
  lettre: Rattachement | null;
  /** Saisies du dashboard (vides tant que rien n'a été saisi). */
  suivi: SuiviOffre;
}

export interface Avertissement {
  fichier: string;
  ligne?: number;
  message: string;
}

export interface JeuDeDonnees {
  offres: Offre[];
  documents: DocumentCandidature[];
  /** Documents qu'aucune offre n'a pu rattacher automatiquement. */
  documentsNonRattaches: string[];
  avertissements: Avertissement[];
  profilPresent: boolean;
  /** État du fichier de suivi. */
  etatSuivi: { lectureSeule: boolean; erreur: string | null; nbSuivies: number };
  /** Checklist avant envoi active (personnalisée dans /data/checklist.json, ou par défaut). */
  checklist?: PointChecklist[];
  /** Horodatage ISO de la dernière lecture du dépôt. */
  luLe: string;
  version: number;
}

export interface MetaDepot {
  version: number;
  luLe: string;
  mode: 'depot' | 'exemple';
  dernierCommit: { hash: string; date: string; message: string } | null;
  synchronisationPossible: boolean;
  /** Incrémentée à chaque modification du suivi. */
  versionSuivi: number;
}

/** Une coordonnée ou un lien personnel affiché sur la page Profil. */
export interface InfoPerso {
  type: 'email' | 'telephone' | 'linkedin' | 'github' | 'gitlab' | 'site' | 'autre';
  libelle: string;
  valeur: string;
  /** Adresse cliquable (https:, mailto:, tel:), ou null. */
  url: string | null;
  /** `profil` : lu dans profil.md ; `ajout` : ajouté dans le dashboard (/data/infos.json). */
  origine: 'profil' | 'ajout';
  /** Texte exact trouvé dans profil.md (pour le remplacer sur place). Absent pour un ajout. */
  brut?: string;
}

/** CV ajouté dans le dashboard : un lien (jamais téléchargé par OpenPiston) ou un PDF importé dans /data/cv. */
export type SourceCv =
  | { id: string; type: 'lien'; libelle: string; url: string; ajouteLe: string }
  | { id: string; type: 'fichier'; libelle: string; nomFichier: string; taille: number; ajouteLe: string };

/** Un CV de la page Profil : celui du dépôt ou une source ajoutée. */
export interface CvProfil {
  /** `depot:<id du document>` ou l'id d'une source ajoutée. */
  id: string;
  origine: 'depot' | 'lien' | 'fichier';
  libelle: string;
  /** Adresse du PDF servi par OpenPiston (dépôt ou fichier importé), sinon null. */
  pdf: string | null;
  /** Lien externe (source « lien »), ouvert seulement par vous, jamais téléchargé par OpenPiston. */
  url: string | null;
  detail: string | null;
  principal: boolean;
}

export interface ProfilComplet {
  /** Contenu de profil.md, ou null s'il est absent. */
  markdown: string | null;
  infos: InfoPerso[];
  /** CV de base (fichier générique le plus récent), ou null. */
  cvBase: { id: string; nom: string; pdf: boolean } | null;
  /** CV du dépôt puis sources ajoutées ; un seul est principal. */
  cvs: CvProfil[];
  lectureSeule: boolean;
  /** Empreinte SHA-256 de profil.md, à renvoyer pour le modifier. */
  empreinte: string | null;
  /** profil.md modifiable depuis le dashboard (clone Git) ? Sinon, la raison. */
  modifiable: boolean;
  raison: string | null;
}

// --- Éditeur .tex -----------------------------------------------------------

/** Une erreur ou un avertissement lu dans le journal de pdflatex. */
export interface MessageLatex {
  fichier: string | null;
  ligne: number | null;
  message: string;
  /** Texte de la ligne fautive tel que pdflatex l'affiche (`l.12 …`). */
  extrait: string | null;
}

export interface ResultatCompilation {
  ok: boolean;
  /** Identifiant de l'aperçu PDF (GET /api/editeur/apercu/:id), si la compilation a réussi. */
  apercu: string | null;
  /** Empreinte SHA-256 du source compilé. */
  empreinte: string;
  erreurs: MessageLatex[];
  avertissements: MessageLatex[];
  passes: number;
  dureeMs: number;
  /** Fin du journal de pdflatex. */
  journal: string;
  /** Version de pdflatex. */
  version: string;
}

/** Un commit du clone local. */
export interface CommitGit {
  hash: string;
  date: string;
  auteur: string;
  message: string;
  /** true : commit fait sur le serveur et pas encore sur GitHub. */
  local: boolean;
  fichiers?: string[];
}

/** Un fichier .tex ouvert dans l'éditeur. */
export interface FichierTex {
  /** Chemin relatif au dépôt (`cv/….tex`). */
  chemin: string;
  contenu: string;
  /** Empreinte SHA-256 du contenu sur le disque, à renvoyer à l'enregistrement. */
  empreinte: string;
  /** Document (CV ou lettre) auquel appartient le fichier. */
  documentId: string | null;
  type: 'cv' | 'lettre' | 'profil';
  /** `latex` : compilé avant d'être enregistré ; `markdown` : enregistré tel quel (profil.md). */
  format: 'latex' | 'markdown';
  /** PDF du dépôt, s'il existe. */
  pdf: string | null;
  /** Enregistrement possible ? Sinon, la raison. */
  enregistrable: boolean;
  raison: string | null;
  /** Derniers commits qui ont touché ce fichier. */
  historique: CommitGit[];
}

export interface EtatEditeur {
  /** Version de pdflatex, ou null s'il n'est pas installé. */
  compilateur: string | null;
  /** Le dossier du dépôt est un clone Git (enregistrement possible). */
  git: boolean;
  branche: string | null;
  /** Commits faits sur le serveur, pas encore sur GitHub. */
  commitsLocaux: CommitGit[];
  /** Le bouton « Envoyer sur GitHub » est autorisé (OPENPISTON_PUSH_MANUEL=oui). */
  pushManuel: boolean;
  /** Dernier problème de synchronisation (conflit entre vos commits et le dépôt), ou null. */
  conflit: string | null;
}

export interface ResultatEnregistrement {
  commit: CommitGit;
  fichier: FichierTex;
}

// --- Contacts (v5) -----------------------------------------------------------

export const TYPES_ECHANGE = ['email', 'telephone', 'visio', 'rencontre', 'linkedin', 'autre'] as const;
export type TypeEchange = (typeof TYPES_ECHANGE)[number];
export const LIBELLES_ECHANGE: Record<TypeEchange, string> = {
  email: 'E-mail',
  telephone: 'Téléphone',
  visio: 'Visio',
  rencontre: 'Rencontre',
  linkedin: 'LinkedIn',
  autre: 'Autre',
};

/** Un échange noté avec un contact (fait ailleurs : OpenPiston n'envoie rien). */
export interface Echange {
  id: string;
  /** AAAA-MM-JJ. */
  date: string;
  type: TypeEchange;
  resume: string;
}

/** Une personne de votre réseau (recruteur, rencontre, ancien collègue…), dans /data/contacts.json. */
export interface Contact {
  /** `c-` suivi de 10 caractères hexadécimaux. */
  id: string;
  nom: string;
  entreprise: string | null;
  /** Fonction : « Responsable recrutement », « Ingénieure logiciel »… */
  role: string | null;
  email: string | null;
  telephone: string | null;
  /** Profil LinkedIn ou autre page, http(s). */
  lien: string | null;
  /** Comment vous vous êtes connus : salon, école, recommandation… */
  origine: string | null;
  /** Notes libres (Markdown). */
  notes: string;
  /** Offres liées (ID d'offre). */
  offres: string[];
  /** Date à laquelle reprendre contact (AAAA-MM-JJ), ou null. */
  aRecontacter: string | null;
  echanges: Echange[];
  ajouteLe: string;
  modifieLe: string;
}

/** Champs saisis pour un contact (les échanges ont leurs propres routes). */
export type ChampsContact = Omit<Contact, 'id' | 'echanges' | 'ajouteLe' | 'modifieLe'>;

export interface EtatFichesEntreprises {
  fiches: FicheEntreprise[];
  /** fiches-entreprises.json illisible : fiches masquées et non modifiables. */
  erreur: string | null;
}

export interface EtatContacts {
  contacts: Contact[];
  /** contacts.json illisible : contacts masqués et non modifiables. */
  erreur: string | null;
}

// --- Sources de veille manuelle ----------------------------------------------

/** Une source de veille manuelle (recherche enregistrée, page carrières…), dans /data/sources.json. */
export interface SourceVeille {
  /** `s-` suivi de 8 caractères hexadécimaux. */
  id: string;
  nom: string;
  url: string;
  notes: string;
  /** Date de dernière consultation (AAAA-MM-JJ), ou null si jamais marquée. */
  vueLe: string | null;
  ajouteeLe: string;
  modifieeLe: string;
}

export type ChampsSourceVeille = Pick<SourceVeille, 'nom' | 'url' | 'notes' | 'vueLe'>;

export interface EtatSourcesVeille {
  sources: SourceVeille[];
  /** sources.json illisible : sources masquées et non modifiables. */
  erreur: string | null;
}

// --- Bibliothèque de modèles de messages & réponses ATS ----------------------

export const CATEGORIES_MODELE = ['relance', 'remerciement', 'prise_de_contact', 'ats', 'presentation', 'autre'] as const;
export type CategorieModele = (typeof CATEGORIES_MODELE)[number];
export const LIBELLES_MODELE: Record<CategorieModele, string> = {
  relance: 'Relance',
  remerciement: 'Remerciement post-entretien',
  prise_de_contact: 'Prise de contact',
  ats: 'Réponse courte ATS',
  presentation: 'Présentation',
  autre: 'Autre',
};

/** Un modèle de message ou réponse courte (/data/modeles.json). OpenPiston ne l'envoie jamais : copie uniquement. */
export interface ModeleMessage {
  /** `t-` suivi de 8 caractères hexadécimaux. */
  id: string;
  titre: string;
  categorie: CategorieModele;
  contenu: string;
  tags: string[];
  ajouteLe: string;
  modifieLe: string;
}

export type ChampsModeleMessage = Pick<ModeleMessage, 'titre' | 'categorie' | 'contenu' | 'tags'>;

export interface EtatModeles {
  modeles: ModeleMessage[];
  /** modeles.json illisible : modèles masqués et non modifiables. */
  erreur: string | null;
}

// --- Coffre à pièces annexes --------------------------------------------------

export const CATEGORIES_PIECE = ['diplome', 'releve_notes', 'recommandation', 'attestation', 'portfolio', 'autre'] as const;
export type CategoriePiece = (typeof CATEGORIES_PIECE)[number];
export const LIBELLES_PIECE: Record<CategoriePiece, string> = {
  diplome: 'Diplôme',
  releve_notes: 'Relevé de notes',
  recommandation: 'Lettre de recommandation',
  attestation: 'Attestation',
  portfolio: 'Portfolio',
  autre: 'Autre',
};

/** Extensions autorisées pour les pièces annexes (vérifiées par octets d'en-tête sur le serveur). */
export const EXTENSIONS_PIECE = ['pdf', 'png', 'jpg', 'webp', 'zip'] as const;
export type ExtensionPiece = (typeof EXTENSIONS_PIECE)[number];

/** Une pièce annexe stockée localement dans /data/pieces/ (métadonnées dans /data/pieces.json). */
export interface PieceAnnexe {
  /** `p-` suivi de 12 caractères hexadécimaux. */
  id: string;
  titre: string;
  categorie: CategoriePiece;
  notes: string;
  nomFichier: string;
  extension: ExtensionPiece;
  mime: string;
  taille: number;
  /** Identifiants d'offres auxquelles la pièce est rattachée (facultatif). */
  offres: string[];
  ajouteeLe: string;
  modifieeLe: string;
}

export type ChampsPieceAnnexe = Pick<PieceAnnexe, 'titre' | 'categorie' | 'notes'>;

export interface EtatPieces {
  pieces: PieceAnnexe[];
  /** pieces.json illisible : pièces masquées et non modifiables. */
  erreur: string | null;
}

// --- Boîte de réception IMAP lecture seule (Messages) -------------------------

/** Configuration IMAP exposée à l'interface (le mot de passe n'est jamais renvoyé). */
export interface ConfigImapPublique {
  configure: boolean;
  /** `env` : défini par variables d'environnement ; `fichier` : /data/imap.json ; `aucune` : non configuré. */
  source: 'env' | 'fichier' | 'aucune';
  /** Modifiable depuis l'interface (false quand piloté par variables d'environnement). */
  modifiable: boolean;
  hote: string;
  port: number;
  utilisateur: string;
  motDePasseConfigure: boolean;
  /** Nom du dossier ou libellé Gmail à lire (ex. « OpenPiston »). */
  dossier: string;
  /** Synchronisation automatique en minutes (0 = manuelle uniquement). */
  synchroMinutes: number;
}

export interface PieceJointeMail {
  nom: string;
  type: string;
  taille: number;
}

/** Un e-mail importé en lecture seule depuis le dossier IMAP configuré (/data/mails.json). */
export interface MailCandidature {
  /** `mail-` suivi de 12 caractères hexadécimaux (déterministe pour éviter les doublons). */
  id: string;
  uid: number;
  uidValidity: number;
  messageId: string | null;
  /** Horodatage ISO de réception / envoi. */
  date: string;
  expediteurNom: string | null;
  expediteurEmail: string;
  objet: string;
  extrait: string;
  /** Texte brut nettoyé (aucun HTML ni image externe). */
  texte: string;
  /** Liens visio repérés dans le texte (Meet, Teams, Zoom…), à titre indicatif. */
  liensVisio: string[];
  piecesJointes: PieceJointeMail[];
  /** État lu dans OpenPiston uniquement (le drapeau \Seen du serveur mail n'est jamais modifié). */
  lu: boolean;
  /** Masqué dans OpenPiston uniquement (jamais supprimé sur le serveur mail). */
  ignore: boolean;
  /** Rattachement choisi à la main : absent = automatique, null = détaché, sinon ID de l'offre. */
  offreManuelle?: string | null;
  importeLe: string;
}

export interface RattachementMail {
  offreId: string;
  confiance: 'auto' | 'suggestion' | 'manuel';
  raison: string;
}

export interface MailResolu extends MailCandidature {
  rattachement: RattachementMail | null;
  /** Identifiant du contact correspondant dans /data/contacts.json (par adresse e-mail exacte), ou null. */
  contactId: string | null;
}

export interface EtatMails {
  mails: MailResolu[];
  config: ConfigImapPublique;
  derniereSynchro: string | null;
  derniereErreur: string | null;
  erreurStockage: string | null;
  enCours: boolean;
}
