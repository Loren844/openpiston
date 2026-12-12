// Stockage local des e-mails importés en lecture seule (/data/mails.json),
// configuration IMAP (/data/imap.json, jamais incluse dans les sauvegardes .zip)
// et moteur conservateur de rattachement automatique aux offres et contacts.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleEntreprise } from '../shared/entreprises.ts';
import type {
  ConfigImapPublique,
  Contact,
  EtatMails,
  FicheEntreprise,
  MailCandidature,
  MailResolu,
  Offre,
  PieceJointeMail,
  RattachementMail,
} from '../shared/types.ts';
import {
  recupererMailsImap,
  testerConnexionImap,
  validerHoteImap,
  type ConfigImap,
  type OptionsImap,
  type ResultatTestImap,
} from './imap.ts';
import { StockJson, estObjet, ligne } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_MAILS = 'mails.json';
/** Stocké à part dans /data (mode 0600), volontairement EXCLU des sauvegardes .zip. */
export const FICHIER_IMAP = 'imap.json';

export const MAX_MAILS = 500;
const TEXTE_MAX = 40_000;

export interface ConfigImapStockee extends ConfigImap {
  /** Synchronisation automatique en minutes (0 = manuelle uniquement). */
  synchroMinutes: number;
}

export interface DonneesMails {
  uidValidity: number;
  dernierUid: number;
  derniereSynchro: string | null;
  mails: MailCandidature[];
}

const VIDE = (): DonneesMails => ({ uidValidity: 0, dernierUid: 0, derniereSynchro: null, mails: [] });

// --- Validation de la configuration IMAP ------------------------------------

export function validerConfigImap(
  brut: unknown,
  existante: ConfigImapStockee | null = null,
  autoriserLocal = false,
): ConfigImapStockee {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['hote', 'port', 'utilisateur', 'motDePasse', 'dossier', 'synchroMinutes']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);

  const hoteBrut = typeof brut.hote === 'string' && brut.hote.trim() ? brut.hote : existante?.hote ?? '';
  const hote = validerHoteImap(hoteBrut, autoriserLocal);

  let port = existante?.port ?? 993;
  if (brut.port !== undefined && brut.port !== null && brut.port !== '') {
    const n = typeof brut.port === 'number' ? brut.port : Number(brut.port);
    if (!Number.isInteger(n) || n < 1 || n > 65535) throw new ErreurSuivi(400, 'Port IMAP invalide (attendu entre 1 et 65535, 993 pour Gmail).');
    port = n;
  }

  const utilisateurBrut =
    typeof brut.utilisateur === 'string' && brut.utilisateur.trim() ? brut.utilisateur.trim() : existante?.utilisateur ?? '';
  if (!utilisateurBrut || utilisateurBrut.length > 200 || /[\s\x00-\x1f\x7f]/.test(utilisateurBrut)) {
    throw new ErreurSuivi(400, 'Adresse e-mail ou identifiant IMAP invalide.');
  }

  let motDePasse = existante?.motDePasse ?? '';
  if (brut.motDePasse !== undefined && brut.motDePasse !== null) {
    if (typeof brut.motDePasse !== 'string') throw new ErreurSuivi(400, 'Mot de passe d’application : texte attendu.');
    const propre = brut.motDePasse.replace(/[\r\n]/g, '').trim();
    if (propre) {
      if (propre.length > 500) throw new ErreurSuivi(400, 'Mot de passe trop long.');
      // Les mots de passe d'application Google s'affichent par blocs de 4 lettres séparés d'espaces.
      motDePasse =
        hote === 'imap.gmail.com' && /^[a-z0-9]{4}(?: [a-z0-9]{4}){3}$/i.test(propre)
          ? propre.replace(/ /g, '')
          : propre;
    }
  }
  if (!motDePasse) throw new ErreurSuivi(400, 'Mot de passe d’application obligatoire.');

  let dossier = existante?.dossier ?? 'OpenPiston';
  if (brut.dossier !== undefined && brut.dossier !== null) {
    const d = ligne(brut.dossier, 'Libellé / dossier IMAP', 120, true)!;
    dossier = d;
  }

  let synchroMinutes = existante?.synchroMinutes ?? 15;
  if (brut.synchroMinutes !== undefined && brut.synchroMinutes !== null && brut.synchroMinutes !== '') {
    const m = typeof brut.synchroMinutes === 'number' ? brut.synchroMinutes : Number(brut.synchroMinutes);
    if (!Number.isFinite(m) || m < 0 || m > 1440) {
      throw new ErreurSuivi(400, 'Intervalle de synchronisation invalide (0 pour manuel, ou entre 5 et 1440 minutes).');
    }
    synchroMinutes = m === 0 ? 0 : Math.max(5, Math.round(m));
  }

  return { hote, port, utilisateur: utilisateurBrut, motDePasse, dossier, synchroMinutes };
}

export function configVersPublique(
  cfg: ConfigImapStockee | null,
  source: 'env' | 'fichier' | 'aucune',
): ConfigImapPublique {
  if (!cfg) {
    return {
      configure: false,
      source: 'aucune',
      modifiable: source !== 'env',
      hote: 'imap.gmail.com',
      port: 993,
      utilisateur: '',
      motDePasseConfigure: false,
      dossier: 'OpenPiston',
      synchroMinutes: 15,
    };
  }
  return {
    configure: true,
    source,
    modifiable: source !== 'env',
    hote: cfg.hote,
    port: cfg.port,
    utilisateur: cfg.utilisateur,
    motDePasseConfigure: Boolean(cfg.motDePasse),
    dossier: cfg.dossier,
    synchroMinutes: cfg.synchroMinutes,
  };
}

// --- Relecture sécurisée de /data/mails.json --------------------------------

function relirePieces(brut: unknown): PieceJointeMail[] {
  if (!Array.isArray(brut)) return [];
  const res: PieceJointeMail[] = [];
  for (const p of brut) {
    if (!estObjet(p) || typeof p.nom !== 'string' || typeof p.type !== 'string' || typeof p.taille !== 'number') continue;
    res.push({ nom: p.nom.slice(0, 200), type: p.type.slice(0, 100), taille: Math.max(0, Math.round(p.taille)) });
  }
  return res;
}

function relireDonnees(brut: unknown): DonneesMails {
  if (!estObjet(brut)) throw new Error('objet attendu');
  if (!Array.isArray(brut.mails)) throw new Error('liste mails attendue');
  const uidValidity = typeof brut.uidValidity === 'number' && Number.isFinite(brut.uidValidity) ? brut.uidValidity : 0;
  const dernierUid = typeof brut.dernierUid === 'number' && Number.isFinite(brut.dernierUid) ? brut.dernierUid : 0;
  const derniereSynchro = typeof brut.derniereSynchro === 'string' ? brut.derniereSynchro : null;
  const vues = new Set<string>();
  const mails: MailCandidature[] = brut.mails.map((m, i) => {
    if (
      !estObjet(m) ||
      typeof m.id !== 'string' ||
      !/^mail-[0-9a-f]{12}$/.test(m.id) ||
      typeof m.date !== 'string' ||
      typeof m.expediteurEmail !== 'string' ||
      typeof m.objet !== 'string' ||
      typeof m.texte !== 'string' ||
      typeof m.lu !== 'boolean' ||
      typeof m.ignore !== 'boolean' ||
      typeof m.importeLe !== 'string'
    ) {
      throw new Error(`mail ${i + 1} invalide`);
    }
    if (vues.has(m.id)) throw new Error('mail en double');
    vues.add(m.id);
    const mail: MailCandidature = {
      id: m.id,
      uid: typeof m.uid === 'number' ? m.uid : 0,
      uidValidity: typeof m.uidValidity === 'number' ? m.uidValidity : 0,
      messageId: typeof m.messageId === 'string' ? m.messageId : null,
      date: m.date,
      expediteurNom: typeof m.expediteurNom === 'string' ? m.expediteurNom : null,
      expediteurEmail: m.expediteurEmail,
      objet: m.objet,
      extrait: typeof m.extrait === 'string' ? m.extrait : m.texte.slice(0, 220),
      texte: m.texte.slice(0, TEXTE_MAX),
      liensVisio: Array.isArray(m.liensVisio) ? m.liensVisio.filter((x): x is string => typeof x === 'string') : [],
      piecesJointes: relirePieces(m.piecesJointes),
      lu: m.lu,
      ignore: m.ignore,
      importeLe: m.importeLe,
    };
    if (m.offreManuelle === null || typeof m.offreManuelle === 'string') {
      mail.offreManuelle = m.offreManuelle;
    }
    return mail;
  });
  return { uidValidity, dernierUid, derniereSynchro, mails };
}

export function idMailDeterministe(messageId: string | null, uidValidity: number, uid: number): string {
  const cle = messageId ? `mid:${messageId.trim().toLowerCase()}` : `uid:${uidValidity}:${uid}`;
  return `mail-${createHash('sha256').update(cle).digest('hex').slice(0, 12)}`;
}

// --- Moteur de rattachement conservateur aux offres et contacts -------------

const DOMAINES_GENERIQUES = new Set([
  // Messageries personnelles
  'gmail', 'googlemail', 'outlook', 'hotmail', 'live', 'msn', 'yahoo', 'ymail',
  'proton', 'protonmail', 'pm', 'icloud', 'me', 'mac', 'free', 'orange', 'wanadoo',
  'sfr', 'neuf', 'laposte', 'bbox', 'gmx', 'aol', 'fastmail', 'tutanota', 'tuta', 'zoho',
  // Plateformes de recrutement / ATS / outils transverses
  'greenhouse', 'greenhouse-mail', 'lever', 'workday', 'myworkday', 'smartrecruiters',
  'ashbyhq', 'welcometothejungle', 'linkedin', 'indeed', 'indeedemail', 'hellowork',
  'apec', 'taleo', 'breezy', 'recruitee', 'teamtailor', 'workable', 'workablemail',
  'bamboohr', 'icims', 'jobvite', 'successfactors', 'smartprofile', 'flatchr',
  'jobaffinity', 'digitalrecruiter', 'talentsoft', 'cornerstoneondemand', 'avature',
  'jazzhr', 'pinpointhq', 'personio', 'payfit', 'docusign', 'yousign', 'calendly',
  'zoom', 'microsoft', 'google', 'mailchimp', 'sendgrid', 'mailgun', 'amazonses',
  'brevo', 'sendinblue', 'postmarkapp', 'mandrillapp', 'notifications', 'noreply',
]);

const MOTS_POSTE_IGNORES = new Set([
  'ingenieur', 'ingenieure', 'developpeur', 'developpeuse', 'charge', 'chargee',
  'chef', 'responsable', 'consultant', 'consultante', 'analyste', 'technicien',
  'technicienne', 'architecte', 'lead', 'senior', 'junior', 'confirme', 'confirmee',
  'stage', 'stagiaire', 'alternance', 'alternant', 'alternante', 'poste', 'offre',
  'candidature', 'france', 'paris', 'lyon', 'toulouse', 'nantes', 'bordeaux', 'lille',
  'remote', 'hybride', 'presentiel', 'full', 'stack', 'software', 'engineer', 'developer',
  'manager', 'project', 'projet', 'produit', 'product', 'data', 'avec', 'pour', 'dans',
  'vous', 'votre', 'nous', 'notre', 'chez', 'plus', 'tout', 'tous',
]);

const MOTS_ENTREPRISE_INTERDITS = new Set([
  'les', 'des', 'une', 'par', 'sur', 'aux', 'est', 'son', 'ses', 'que', 'qui', 'pas',
  'non', 'oui', 'pro', 'job', 'sas', 'sarl', 'inc', 'ltd', 'gmbh', 'group', 'groupe',
  'france', 'paris', 'lyon', 'mail', 'team', 'tech', 'info', 'work', 'jobs', 'news',
]);

function normaliser(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function echapperRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function contientMotEntier(texteNorm: string, termeNorm: string): boolean {
  if (!termeNorm || termeNorm.length < 3) return false;
  const re = new RegExp(`(?:^|[^a-z0-9])${echapperRegex(termeNorm)}(?:$|[^a-z0-9])`);
  return re.test(texteNorm);
}

/** Extrait la racine du domaine d'une adresse e-mail ou d'un hôte (ex. `jobs.airbus.com` → `airbus`). */
function extraireDomaineSignificatif(emailOuHote: string): { complet: string; racine: string } | null {
  const brut = emailOuHote.includes('@') ? emailOuHote.split('@').pop()! : emailOuHote;
  const hote = brut.trim().toLowerCase().replace(/^www\./, '');
  const parts = hote.split('.').filter(Boolean);
  if (parts.length < 2) return null;
  // Gère .co.uk, .com.fr, .gouv.fr, etc.
  const tldsComposes = new Set(['co', 'com', 'org', 'net', 'gouv', 'gov', 'ac', 'edu']);
  const idx = parts.length >= 3 && parts[parts.length - 1].length === 2 && tldsComposes.has(parts[parts.length - 2])
    ? parts.length - 3
    : parts.length - 2;
  const racine = parts[idx];
  if (!racine || racine.length < 3 || DOMAINES_GENERIQUES.has(racine)) return null;
  return { complet: parts.slice(idx).join('.'), racine };
}

function extraireHoteUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function prioriserOffres(offres: Offre[]): Offre[] {
  const actives = offres.filter((o) => o.statut !== 'refus' && o.statut !== 'ecartee');
  const base = actives.length ? actives : offres;
  const enCours = base.filter((o) => o.statut === 'candidature_faite' || o.statut === 'entretien' || o.statut === 'offre');
  return enCours.length ? enCours : base;
}

function scorePoste(offre: Offre, texteNorm: string): number {
  const jetons = normaliser(offre.poste ?? '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !MOTS_POSTE_IGNORES.has(t));
  if (!jetons.length) return 0;
  let score = 0;
  for (const j of new Set(jetons)) {
    if (contientMotEntier(texteNorm, j)) score++;
  }
  return score;
}

function dateTriOffre(o: Offre): string {
  return o.dateDigest ?? o.publiee ?? o.manuelle?.ajouteeLe ?? '';
}

function choisirOffre(
  candidats: Offre[],
  texteNorm: string,
  raison: string,
  autoSiUnique: boolean,
): RattachementMail | null {
  if (!candidats.length) return null;
  const tries = prioriserOffres(candidats);
  if (tries.length === 1) {
    return {
      offreId: tries[0].id,
      confiance: autoSiUnique ? 'auto' : 'suggestion',
      raison,
    };
  }
  // Plusieurs offres pour cette entreprise : départage par mots du poste si un candidat se détache nettement.
  const scores = tries.map((o) => ({ offre: o, score: scorePoste(o, texteNorm) })).sort((a, b) => b.score - a.score);
  if (scores[0].score >= 1 && scores[0].score > scores[1].score) {
    return {
      offreId: scores[0].offre.id,
      confiance: autoSiUnique ? 'auto' : 'suggestion',
      raison: `${raison} + intitulé du poste`,
    };
  }
  // Sinon, on ne devine pas aveuglément : on propose l'offre la plus récemment mise à jour en « suggestion ».
  const plusRecente = [...tries].sort((a, b) => dateTriOffre(b).localeCompare(dateTriOffre(a)))[0];
  return {
    offreId: plusRecente.id,
    confiance: 'suggestion',
    raison: `${raison} (plusieurs offres actives : à confirmer)`,
  };
}

/**
 * Rattache un e-mail à une offre et/ou un contact de manière conservatrice :
 * - respecte toujours un choix manuel (`offreManuelle`) ;
 * - `auto` uniquement si un contact, un domaine d'entreprise ou le nom exact identifie sans ambiguïté ;
 * - `suggestion` s'il y a plusieurs offres actives de la même entreprise.
 */
export function rattacherMail(
  mail: MailCandidature,
  offres: Offre[],
  contacts: Contact[],
  fiches: FicheEntreprise[] = [],
): { rattachement: RattachementMail | null; contactId: string | null } {
  const emailExp = mail.expediteurEmail.trim().toLowerCase();
  const contact = emailExp ? contacts.find((c) => c.email?.trim().toLowerCase() === emailExp) ?? null : null;
  const contactId = contact?.id ?? null;

  // 0. Choix manuel de l'utilisateur : toujours prioritaire.
  if (mail.offreManuelle === null) {
    return { rattachement: null, contactId };
  }
  if (typeof mail.offreManuelle === 'string') {
    const existe = offres.some((o) => o.id === mail.offreManuelle);
    return {
      rattachement: existe ? { offreId: mail.offreManuelle, confiance: 'manuel', raison: 'Rattaché manuellement' } : null,
      contactId,
    };
  }

  if (!offres.length) return { rattachement: null, contactId };

  const texteObjetEtDebut = normaliser(`${mail.objet} ${mail.texte.slice(0, 600)}`);
  const enteteNorm = normaliser(`${mail.expediteurNom ?? ''} ${mail.objet}`);
  const offresParId = new Map(offres.map((o) => [o.id, o]));

  // 1. Contact connu avec offre(s) explicitement liée(s).
  if (contact && contact.offres.length) {
    const liees = contact.offres.map((id) => offresParId.get(id)).filter((o): o is Offre => Boolean(o));
    const r = choisirOffre(liees, texteObjetEtDebut, `Contact connu (${contact.nom})`, true);
    if (r) return { rattachement: r, contactId };
  }

  // Prépare un index par clé d'entreprise (incluant les alias des fiches entreprises).
  const cleAlias = new Map<string, string>();
  const fichesParCle = new Map<string, FicheEntreprise>();
  for (const f of fiches) {
    fichesParCle.set(f.cle, f);
    for (const a of f.alias) {
      const ca = cleEntreprise(a);
      if (ca) cleAlias.set(ca, f.cle);
    }
  }
  const cleOffre = (nom: string | null): string | null => {
    if (!nom) return null;
    const c = cleEntreprise(nom);
    if (!c) return null;
    return cleAlias.get(c) ?? c;
  };

  // 2. Entreprise du contact connu.
  if (contact?.entreprise) {
    const cleC = cleOffre(contact.entreprise);
    if (cleC) {
      const candidats = offres.filter((o) => cleOffre(o.entreprise) === cleC);
      const r = choisirOffre(candidats, texteObjetEtDebut, `Entreprise du contact (${contact.nom})`, true);
      if (r) return { rattachement: r, contactId };
    }
  }

  // 3. Domaine professionnel de l'expéditeur (hors webmails et ATS génériques).
  const dom = extraireDomaineSignificatif(emailExp);
  if (dom) {
    const racineCle = cleEntreprise(dom.racine);
    const candidats = offres.filter((o) => {
      const cle = cleOffre(o.entreprise);
      if (!cle) return false;
      if (racineCle && (cle === racineCle || cle.replace(/\s+/g, '') === racineCle)) return true;
      const fiche = fichesParCle.get(cle);
      const hoteSite = extraireHoteUrl(fiche?.site ?? null);
      if (hoteSite) {
        const domSite = extraireDomaineSignificatif(hoteSite);
        if (domSite && (domSite.complet === dom.complet || domSite.racine === dom.racine)) return true;
      }
      return false;
    });
    const r = choisirOffre(candidats, texteObjetEtDebut, `Domaine expéditeur (${dom.complet})`, true);
    if (r) return { rattachement: r, contactId };
  }

  // 4. Nom d'entreprise (ou alias) présent en mot entier dans le nom d'expéditeur ou l'objet.
  const parEntreprise = new Map<string, { nom: string; offres: Offre[]; termes: string[] }>();
  for (const o of offres) {
    const cle = cleOffre(o.entreprise);
    if (!cle || !o.entreprise) continue;
    let entree = parEntreprise.get(cle);
    if (!entree) {
      const fiche = fichesParCle.get(cle);
      const termes = [o.entreprise, ...(fiche?.alias ?? [])]
        .map((t) => normaliser(t).trim())
        .filter((t) => t.length >= 3 && !MOTS_ENTREPRISE_INTERDITS.has(t));
      entree = { nom: o.entreprise, offres: [], termes: [...new Set(termes)] };
      parEntreprise.set(cle, entree);
    }
    entree.offres.push(o);
  }

  const correspondances: { nom: string; offres: Offre[]; longueur: number }[] = [];
  for (const e of parEntreprise.values()) {
    const meilleur = e.termes
      .filter((t) => contientMotEntier(enteteNorm, t))
      .sort((a, b) => b.length - a.length)[0];
    if (meilleur) correspondances.push({ nom: e.nom, offres: e.offres, longueur: meilleur.length });
  }
  if (correspondances.length === 1) {
    const c = correspondances[0];
    const r = choisirOffre(c.offres, texteObjetEtDebut, `Nom « ${c.nom} » dans l’objet ou l’expéditeur`, true);
    if (r) return { rattachement: r, contactId };
  } else if (correspondances.length > 1) {
    // Plusieurs entreprises mentionnées : on garde la plus spécifique (nom le plus long) uniquement en suggestion.
    const c = correspondances.sort((a, b) => b.longueur - a.longueur)[0];
    const r = choisirOffre(c.offres, texteObjetEtDebut, `Nom « ${c.nom} » repéré`, false);
    if (r) return { rattachement: r, contactId };
  }

  return { rattachement: null, contactId };
}

// --- Classe Mails : stockage + configuration IMAP + synchronisation ---------

export class Mails extends StockJson<DonneesMails> {
  private enCoursSynchro = false;
  private derniereErreurSynchro: string | null = null;
  private derniereTentativeAuto = 0;

  constructor(
    private dossierRacine: string,
    private configEnv: ConfigImapStockee | null = null,
    private optionsImapDefaut: OptionsImap = {},
  ) {
    super(
      dossierRacine,
      FICHIER_MAILS,
      'mails',
      VIDE,
      relireDonnees,
      'e-mails importés masqués et non modifiables',
    );
  }

  private get cheminConfigImap(): string {
    return join(this.dossierRacine, FICHIER_IMAP);
  }

  private lireConfigFichier(): ConfigImapStockee | null {
    if (!existsSync(this.cheminConfigImap)) return null;
    try {
      const brut = JSON.parse(readFileSync(this.cheminConfigImap, 'utf8'));
      if (!estObjet(brut)) return null;
      return validerConfigImap(brut, null, true);
    } catch {
      return null;
    }
  }

  /** Configuration IMAP active (variables d'environnement prioritaires sur /data/imap.json). */
  configActive(): { config: ConfigImapStockee | null; source: 'env' | 'fichier' | 'aucune' } {
    if (this.configEnv) return { config: this.configEnv, source: 'env' };
    const fichier = this.lireConfigFichier();
    if (fichier) return { config: fichier, source: 'fichier' };
    return { config: null, source: 'aucune' };
  }

  /** Configuration publique pour l'interface (le mot de passe n'est jamais exposé). */
  configPublique(): ConfigImapPublique {
    const { config, source } = this.configActive();
    return configVersPublique(config, source);
  }

  enregistrerConfig(brut: unknown, autoriserLocal = false): ConfigImapPublique {
    if (this.configEnv) {
      throw new ErreurSuivi(
        409,
        'La connexion IMAP est pilotée par les variables d’environnement OPENPISTON_IMAP_* : modifiez votre fichier .env.',
      );
    }
    const existante = this.lireConfigFichier();
    const valide = validerConfigImap(brut, existante, autoriserLocal);
    mkdirSync(this.dossierRacine, { recursive: true });
    const tmp = `${this.cheminConfigImap}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(valide, null, 2) + '\n', { mode: 0o600 });
    renameSync(tmp, this.cheminConfigImap);

    // Si on change de serveur, de compte ou de libellé, on repart proprement sur les UIDs sans effacer les mails déjà importés.
    const boiteChangee =
      existante &&
      (existante.hote !== valide.hote || existante.utilisateur !== valide.utilisateur || existante.dossier !== valide.dossier);
    if (boiteChangee && !this.erreur) {
      const courant = this.donnees;
      this.ecrire({ ...courant, uidValidity: 0, dernierUid: 0 });
    }
    this.derniereErreurSynchro = null;
    return this.configPublique();
  }

  supprimerConfig(): ConfigImapPublique {
    if (this.configEnv) {
      throw new ErreurSuivi(409, 'La connexion IMAP est pilotée par les variables d’environnement OPENPISTON_IMAP_*.');
    }
    if (existsSync(this.cheminConfigImap)) rmSync(this.cheminConfigImap, { force: true });
    this.derniereErreurSynchro = null;
    return this.configPublique();
  }

  /** Teste la connexion IMAP en lecture seule (sur la saisie reçue ou sur la config déjà enregistrée). */
  async tester(brut?: unknown, options: OptionsImap = {}, autoriserLocal = false): Promise<ResultatTestImap> {
    const { config: existante } = this.configActive();
    const hasBody = estObjet(brut) && Object.keys(brut).length > 0;
    const cfg = hasBody ? validerConfigImap(brut, existante, autoriserLocal) : existante;
    if (!cfg) throw new ErreurSuivi(400, 'Aucune configuration IMAP renseignée.');
    return testerConnexionImap(cfg, { ...this.optionsImapDefaut, ...options });
  }

  /** Synchronise les nouveaux e-mails du dossier IMAP en lecture seule (`EXAMINE` + `BODY.PEEK[]`). */
  async synchroniser(options: OptionsImap = {}): Promise<{
    ajoutes: number;
    total: number;
    derniereSynchro: string;
  }> {
    if (this.enCoursSynchro) {
      throw new ErreurSuivi(409, 'Une synchronisation des e-mails est déjà en cours.');
    }
    const { config } = this.configActive();
    if (!config) {
      throw new ErreurSuivi(400, 'Connexion IMAP non configurée. Renseignez votre libellé Gmail et votre mot de passe d’application.');
    }
    const courant = this.modifiables();
    this.enCoursSynchro = true;
    try {
      const res = await recupererMailsImap(
        config,
        courant.uidValidity > 0 ? { uidValidity: courant.uidValidity, dernierUid: courant.dernierUid } : null,
        { ...this.optionsImapDefaut, ...options },
      );

      const maintenant = new Date().toISOString();
      const existantsParId = new Set(courant.mails.map((m) => m.id));
      const existantsParMid = new Set(
        courant.mails.map((m) => m.messageId?.trim().toLowerCase()).filter((x): x is string => Boolean(x)),
      );

      const nouveaux: MailCandidature[] = [];
      for (const msg of res.messages) {
        const id = idMailDeterministe(msg.mail.messageId, msg.uidValidity, msg.uid);
        const midNorm = msg.mail.messageId?.trim().toLowerCase();
        if (existantsParId.has(id) || (midNorm && existantsParMid.has(midNorm))) continue;
        existantsParId.add(id);
        if (midNorm) existantsParMid.add(midNorm);
        nouveaux.push({
          id,
          uid: msg.uid,
          uidValidity: msg.uidValidity,
          messageId: msg.mail.messageId,
          date: msg.mail.date,
          expediteurNom: msg.mail.expediteurNom,
          expediteurEmail: msg.mail.expediteurEmail,
          objet: msg.mail.objet,
          extrait: msg.mail.extrait,
          texte: msg.mail.texte.slice(0, TEXTE_MAX),
          liensVisio: msg.mail.liensVisio,
          piecesJointes: msg.mail.piecesJointes,
          lu: false,
          ignore: false,
          importeLe: maintenant,
        });
      }

      const fusionnes = [...nouveaux, ...courant.mails]
        .sort((a, b) => b.date.localeCompare(a.date) || b.uid - a.uid)
        .slice(0, MAX_MAILS);

      this.ecrire({
        uidValidity: res.uidValidity,
        dernierUid: res.dernierUid,
        derniereSynchro: maintenant,
        mails: fusionnes,
      });
      this.derniereErreurSynchro = null;
      return { ajoutes: nouveaux.length, total: fusionnes.length, derniereSynchro: maintenant };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur IMAP inconnue.';
      this.derniereErreurSynchro = message;
      if (e instanceof ErreurSuivi) throw e;
      throw new ErreurSuivi(500, `Synchronisation IMAP impossible : ${message}`);
    } finally {
      this.enCoursSynchro = false;
    }
  }

  /** Appelé par la minuterie serveur (toutes les minutes) : lance la synchro si l'intervalle est écoulé. */
  async verifierSynchroAuto(maintenantMs = Date.now()): Promise<boolean> {
    if (this.enCoursSynchro || this.erreur) return false;
    const { config } = this.configActive();
    if (!config || config.synchroMinutes <= 0) return false;
    const derniere = this.donnees.derniereSynchro ? Date.parse(this.donnees.derniereSynchro) : 0;
    const ref = Math.max(Number.isFinite(derniere) ? derniere : 0, this.derniereTentativeAuto);
    if (maintenantMs - ref < config.synchroMinutes * 60_000) return false;
    this.derniereTentativeAuto = maintenantMs;
    try {
      await this.synchroniser();
      return true;
    } catch {
      return false;
    }
  }

  modifierMail(id: string, brut: unknown): MailCandidature {
    if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
    const autorises = new Set(['lu', 'ignore', 'offreId']);
    for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);

    const courant = this.modifiables();
    const idx = courant.mails.findIndex((m) => m.id === id);
    if (idx < 0) throw new ErreurSuivi(404, 'Message introuvable.');

    const actuel = { ...courant.mails[idx] };
    if (brut.lu !== undefined) {
      if (typeof brut.lu !== 'boolean') throw new ErreurSuivi(400, 'lu : booléen attendu.');
      actuel.lu = brut.lu;
    }
    if (brut.ignore !== undefined) {
      if (typeof brut.ignore !== 'boolean') throw new ErreurSuivi(400, 'ignore : booléen attendu.');
      actuel.ignore = brut.ignore;
    }
    if ('offreId' in brut) {
      if (brut.offreId === 'auto') {
        delete actuel.offreManuelle;
      } else if (brut.offreId === null) {
        actuel.offreManuelle = null;
      } else if (typeof brut.offreId === 'string' && brut.offreId.trim()) {
        actuel.offreManuelle = brut.offreId.trim();
      } else {
        throw new ErreurSuivi(400, 'offreId invalide.');
      }
    }

    const suivants = [...courant.mails];
    suivants[idx] = actuel;
    this.ecrire({ ...courant, mails: suivants });
    return actuel;
  }

  /** Supprime un message de /data/mails.json uniquement (jamais sur le serveur IMAP). */
  supprimerMail(id: string): void {
    const courant = this.modifiables();
    const suivants = courant.mails.filter((m) => m.id !== id);
    if (suivants.length === courant.mails.length) throw new ErreurSuivi(404, 'Message introuvable.');
    this.ecrire({ ...courant, mails: suivants });
  }

  /** État complet pour GET /api/mails, avec rattachement résolu à la volée. */
  resoudre(offres: Offre[], contacts: Contact[], fiches: FicheEntreprise[] = []): EtatMails {
    const d = this.donnees;
    const mails: MailResolu[] = d.mails.map((m) => ({
      ...m,
      ...rattacherMail(m, offres, contacts, fiches),
    }));
    return {
      mails,
      config: this.configPublique(),
      derniereSynchro: d.derniereSynchro,
      derniereErreur: this.derniereErreurSynchro,
      erreurStockage: this.erreur,
      enCours: this.enCoursSynchro,
    };
  }
}
