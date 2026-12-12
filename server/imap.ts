// Client IMAP-TLS minimal, autonome et STRICTEMENT EN LECTURE SEULE (RFC 3501).
// Commandes utilisées uniquement : LOGIN, LIST, EXAMINE (lecture seule), UID SEARCH, UID FETCH BODY.PEEK[] (ne marque pas \Seen), LOGOUT.
// Aucun SMTP, aucun STORE, aucun DELETE/EXPUNGE : OpenPiston ne peut ni envoyer, ni modifier, ni supprimer un seul e-mail.
import { isIP } from 'node:net';
import tls, { type ConnectionOptions, type TLSSocket } from 'node:tls';
import { ErreurSuivi } from './suivi.ts';
import { parserMailBrut, type MailParse } from './mime.ts';

export interface ConfigImap {
  hote: string;
  port: number;
  utilisateur: string;
  motDePasse: string;
  dossier: string;
}

export interface OptionsImap {
  /** Surcharge TLS réservée aux tests automatisés (serveur IMAP local avec certificat auto-signé). */
  tlsOptions?: Partial<ConnectionOptions>;
  timeoutMs?: number;
  /** Nombre max de messages téléchargés par synchronisation. */
  limiteParSynchro?: number;
}

export interface ResultatTestImap {
  ok: boolean;
  dossier: string;
  nbMessages?: number;
  dossiers: string[];
  erreur?: string;
}

export interface MessageRecupere {
  uid: number;
  uidValidity: number;
  dateServeur?: string;
  mail: MailParse;
}

export interface ResultatSynchroImap {
  uidValidity: number;
  dernierUid: number;
  messages: MessageRecupere[];
}

const TIMEOUT_DEFAUT_MS = 20_000;
const LIMITE_MESSAGES_DEFAUT = 100;
const TAILLE_MAX_MAIL = 2 * 1024 * 1024;

// --- Modified UTF-7 (RFC 3501 §5.1.3) pour les libellés Gmail avec accents ---

export function encoderUtf7Imap(nom: string): string {
  let out = '';
  let buf = '';
  const vider = () => {
    if (!buf) return;
    const utf16be = Buffer.alloc(buf.length * 2);
    for (let i = 0; i < buf.length; i++) utf16be.writeUInt16BE(buf.charCodeAt(i), i * 2);
    const b64 = utf16be.toString('base64').replace(/=+$/, '').replace(/\//g, ',');
    out += `&${b64}-`;
    buf = '';
  };
  for (const ch of nom) {
    const code = ch.charCodeAt(0);
    if (ch === '&') {
      vider();
      out += '&-';
    } else if (code >= 0x20 && code <= 0x7e) {
      vider();
      out += ch;
    } else {
      buf += ch;
    }
  }
  vider();
  return out;
}

export function decoderUtf7Imap(nom: string): string {
  return nom.replace(/&([^-]*)-/g, (_m, contenu: string) => {
    if (contenu === '') return '&';
    const b64 = contenu.replace(/,/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const octets = Buffer.from(b64 + pad, 'base64');
    let res = '';
    for (let i = 0; i + 1 < octets.length; i += 2) res += String.fromCharCode(octets.readUInt16BE(i));
    return res;
  });
}

// --- Validation SSRF-safe de l'hôte IMAP ---

export function validerHoteImap(hoteBrut: string, autoriserLocal = false): string {
  const hote = hoteBrut.trim().toLowerCase();
  if (!hote || hote.length > 253 || /[\s\x00-\x1f\x7f/\\:@]/.test(hote)) {
    throw new ErreurSuivi(400, 'Nom de serveur IMAP invalide.');
  }
  if (!autoriserLocal) {
    if (isIP(hote) !== 0) {
      throw new ErreurSuivi(400, 'Indiquez un nom de domaine IMAP public (ex. imap.gmail.com), pas une adresse IP.');
    }
    if (hote === 'localhost' || /\.(local|internal|localhost|lan|home\.arpa)$/i.test(hote) || !hote.includes('.')) {
      throw new ErreurSuivi(400, 'Serveur IMAP local ou privé refusé depuis l’interface (utilisez les variables d’environnement si besoin).');
    }
  }
  return hote;
}

function citerImap(valeur: string): string {
  return `"${valeur.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

// --- Session IMAP binaire (gère proprement les littéraux `{N}\r\n<N octets>`) ---

interface ReponseImap {
  statut: 'OK' | 'NO' | 'BAD';
  message: string;
  lignes: string[];
  litteraux: { entete: string; contenu: Buffer }[];
}

class SessionImap {
  private socket: TLSSocket;
  private tampon: Buffer = Buffer.alloc(0);
  private compteur = 0;
  private attente: {
    tag: string;
    lignes: string[];
    litteraux: { entete: string; contenu: Buffer }[];
    resolve: (r: ReponseImap) => void;
    reject: (e: Error) => void;
  } | null = null;
  private attenteAccueil: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private litteralEnCours: { entete: string; taille: number } | null = null;
  private ferme = false;

  private constructor(socket: TLSSocket) {
    this.socket = socket;
    socket.on('data', (chunk: Buffer) => this.surDonnees(chunk));
    socket.on('error', (err: Error) => this.surErreur(err));
    socket.on('close', () => {
      this.ferme = true;
      this.surErreur(new Error('Connexion IMAP interrompue par le serveur.'));
    });
    socket.on('timeout', () => {
      socket.destroy(new Error('Délai d’attente IMAP dépassé.'));
    });
  }

  static connecter(hote: string, port: number, options: OptionsImap = {}): Promise<SessionImap> {
    const timeoutMs = options.timeoutMs ?? TIMEOUT_DEFAUT_MS;
    return new Promise((resolve, reject) => {
      const socket = tls.connect({
        host: hote,
        port,
        servername: isIP(hote) ? undefined : hote,
        rejectUnauthorized: true,
        ...options.tlsOptions,
      });
      socket.setTimeout(timeoutMs);
      const session = new SessionImap(socket);
      session.attenteAccueil = {
        resolve: () => resolve(session),
        reject,
      };
      socket.once('error', (e) => {
        if (session.attenteAccueil) {
          const r = session.attenteAccueil.reject;
          session.attenteAccueil = null;
          r(e);
        }
      });
    });
  }

  private surErreur(err: Error): void {
    if (this.attenteAccueil) {
      const r = this.attenteAccueil.reject;
      this.attenteAccueil = null;
      r(err);
    }
    if (this.attente) {
      const r = this.attente.reject;
      this.attente = null;
      r(err);
    }
  }

  private surDonnees(chunk: Buffer): void {
    this.tampon = this.tampon.length ? Buffer.concat([this.tampon, chunk]) : chunk;

    while (this.tampon.length > 0) {
      if (this.litteralEnCours) {
        if (this.tampon.length < this.litteralEnCours.taille) return;
        const contenu = Buffer.from(this.tampon.subarray(0, this.litteralEnCours.taille));
        this.tampon = this.tampon.subarray(this.litteralEnCours.taille);
        if (this.attente) {
          this.attente.litteraux.push({ entete: this.litteralEnCours.entete, contenu });
        }
        this.litteralEnCours = null;
        continue;
      }

      const finLigne = this.tampon.indexOf('\r\n');
      if (finLigne < 0) return;
      const ligne = this.tampon.subarray(0, finLigne).toString('latin1');
      this.tampon = this.tampon.subarray(finLigne + 2);

      if (this.attenteAccueil) {
        const a = this.attenteAccueil;
        this.attenteAccueil = null;
        if (ligne.startsWith('* OK') || ligne.startsWith('* PREAUTH')) a.resolve();
        else a.reject(new Error(`Accueil IMAP inattendu : ${ligne}`));
        continue;
      }

      if (!this.attente) continue;

      // Détecte un littéral IMAP en fin de ligne : `... {1234}`
      const mLit = ligne.match(/\{(\d+)\}$/);
      if (mLit && ligne.startsWith('* ')) {
        const taille = Number(mLit[1]);
        if (taille > TAILLE_MAX_MAIL * 2) {
          this.socket.destroy(new Error('Message IMAP trop volumineux.'));
          return;
        }
        this.attente.lignes.push(ligne);
        this.litteralEnCours = { entete: ligne, taille };
        continue;
      }

      const prefixe = `${this.attente.tag} `;
      if (ligne.startsWith(prefixe)) {
        const reste = ligne.slice(prefixe.length);
        const mStatut = reste.match(/^(OK|NO|BAD)\s*(.*)$/i);
        const a = this.attente;
        this.attente = null;
        a.resolve({
          statut: (mStatut ? mStatut[1].toUpperCase() : 'BAD') as 'OK' | 'NO' | 'BAD',
          message: mStatut ? mStatut[2] : reste,
          lignes: a.lignes,
          litteraux: a.litteraux,
        });
      } else {
        this.attente.lignes.push(ligne);
      }
    }
  }

  commande(cmd: string): Promise<ReponseImap> {
    if (this.ferme) return Promise.reject(new Error('Session IMAP fermée.'));
    const tag = `A${String(++this.compteur).padStart(4, '0')}`;
    return new Promise((resolve, reject) => {
      this.attente = { tag, lignes: [], litteraux: [], resolve, reject };
      this.socket.write(`${tag} ${cmd}\r\n`, 'latin1');
    });
  }

  async fermer(): Promise<void> {
    if (this.ferme) return;
    try {
      await this.commande('LOGOUT');
    } catch {
      /* fermeture déjà en cours */
    } finally {
      this.ferme = true;
      this.socket.destroy();
    }
  }
}

function parserDossiersList(lignes: string[]): string[] {
  const res: string[] = [];
  for (const l of lignes) {
    if (!l.startsWith('* LIST ')) continue;
    // * LIST (\HasNoChildren) "/" "OpenPiston"  ou  * LIST (\HasNoChildren) "/" OpenPiston
    const m = l.match(/^\* LIST \([^)]*\) (?:"[^"]*"|NIL) (?:"((?:\\.|[^"])*)"|(.+))$/i);
    if (!m) continue;
    const brut = (m[1] !== undefined ? m[1].replace(/\\(["\\])/g, '$1') : m[2]).trim();
    const nom = decoderUtf7Imap(brut);
    if (nom && !res.includes(nom)) res.push(nom);
  }
  return res.sort((a, b) => a.localeCompare(b, 'fr'));
}

function trouverNomDossierExact(demande: string, dossiers: string[]): string | null {
  const exact = dossiers.find((d) => d === demande);
  if (exact) return exact;
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ci = dossiers.find((d) => norm(d) === norm(demande));
  return ci ?? null;
}

/** Teste la connexion IMAP en lecture seule (`EXAMINE`) et vérifie que le libellé/dossier existe. */
export async function testerConnexionImap(cfg: ConfigImap, options: OptionsImap = {}): Promise<ResultatTestImap> {
  let session: SessionImap | null = null;
  try {
    session = await SessionImap.connecter(cfg.hote, cfg.port, options);
    const login = await session.commande(`LOGIN ${citerImap(cfg.utilisateur)} ${citerImap(cfg.motDePasse)}`);
    if (login.statut !== 'OK') {
      return {
        ok: false,
        dossier: cfg.dossier,
        dossiers: [],
        erreur: `Identifiants refusés par le serveur IMAP (${login.message || 'vérifiez l’adresse e-mail et le mot de passe d’application'}).`,
      };
    }

    const list = await session.commande('LIST "" "*"');
    const dossiers = list.statut === 'OK' ? parserDossiersList(list.lignes) : [];
    const dossierCible = trouverNomDossierExact(cfg.dossier, dossiers) ?? cfg.dossier;

    const ex = await session.commande(`EXAMINE ${citerImap(encoderUtf7Imap(dossierCible))}`);
    if (ex.statut !== 'OK') {
      return {
        ok: false,
        dossier: cfg.dossier,
        dossiers,
        erreur: `Le libellé ou dossier « ${cfg.dossier} » est introuvable. Créez-le dans votre boîte mail ou choisissez un des libellés détectés ci-dessous.`,
      };
    }

    let nbMessages = 0;
    for (const l of ex.lignes) {
      const m = l.match(/^\* (\d+) EXISTS$/i);
      if (m) nbMessages = Number(m[1]);
    }

    return { ok: true, dossier: dossierCible, nbMessages, dossiers };
  } catch (e) {
    return {
      ok: false,
      dossier: cfg.dossier,
      dossiers: [],
      erreur: `Connexion impossible à ${cfg.hote}:${cfg.port} (${(e as Error).message}).`,
    };
  } finally {
    await session?.fermer();
  }
}

/**
 * Récupère les nouveaux messages du dossier IMAP en lecture seule (`EXAMINE` + `BODY.PEEK[]`).
 * Ne modifie aucun drapeau (`\Seen` intact), ne supprime rien, n'envoie rien.
 */
export async function recupererMailsImap(
  cfg: ConfigImap,
  etatPrecedent: { uidValidity: number; dernierUid: number } | null = null,
  options: OptionsImap = {},
): Promise<ResultatSynchroImap> {
  const limite = options.limiteParSynchro ?? LIMITE_MESSAGES_DEFAUT;
  let session: SessionImap | null = null;
  try {
    session = await SessionImap.connecter(cfg.hote, cfg.port, options);
    const login = await session.commande(`LOGIN ${citerImap(cfg.utilisateur)} ${citerImap(cfg.motDePasse)}`);
    if (login.statut !== 'OK') {
      throw new ErreurSuivi(400, `Authentification IMAP refusée (${login.message || 'vérifiez le mot de passe d’application'}).`);
    }

    const list = await session.commande('LIST "" "*"');
    const dossiers = list.statut === 'OK' ? parserDossiersList(list.lignes) : [];
    const dossierCible = trouverNomDossierExact(cfg.dossier, dossiers) ?? cfg.dossier;

    const ex = await session.commande(`EXAMINE ${citerImap(encoderUtf7Imap(dossierCible))}`);
    if (ex.statut !== 'OK') {
      throw new ErreurSuivi(400, `Dossier/libellé IMAP « ${cfg.dossier} » introuvable.`);
    }

    let uidValidity = 0;
    for (const l of ex.lignes) {
      const m = l.match(/UIDVALIDITY (\d+)/i);
      if (m) uidValidity = Number(m[1]);
    }

    const memeBoite = etatPrecedent && etatPrecedent.uidValidity === uidValidity && etatPrecedent.dernierUid > 0;
    const reqSearch = memeBoite ? `UID SEARCH UID ${etatPrecedent.dernierUid + 1}:*` : 'UID SEARCH ALL';
    const search = await session.commande(reqSearch);
    if (search.statut !== 'OK') {
      throw new ErreurSuivi(500, `Erreur IMAP UID SEARCH : ${search.message}`);
    }

    let uids: number[] = [];
    for (const l of search.lignes) {
      const m = l.match(/^\* SEARCH(.*)$/i);
      if (!m) continue;
      uids.push(
        ...m[1]
          .trim()
          .split(/\s+/)
          .map((x) => Number(x))
          .filter((n) => Number.isInteger(n) && n > 0),
      );
    }
    if (memeBoite) uids = uids.filter((u) => u > etatPrecedent.dernierUid);
    uids = [...new Set(uids)].sort((a, b) => a - b);
    // Si trop de messages d'un coup, on prend les plus récents.
    if (uids.length > limite) uids = uids.slice(-limite);

    const messages: MessageRecupere[] = [];
    let dernierUid = memeBoite ? etatPrecedent.dernierUid : 0;

    for (const uid of uids) {
      const f = await session.commande(`UID FETCH ${uid} (UID INTERNALDATE BODY.PEEK[])`);
      if (f.statut !== 'OK') continue;
      const lit = f.litteraux[0];
      if (!lit) continue;
      if (lit.contenu.length > TAILLE_MAX_MAIL) continue;
      const mDate = lit.entete.match(/INTERNALDATE "([^"]+)"/i);
      const dServeur = mDate ? new Date(mDate[1]) : null;
      const dateSecours = dServeur && !Number.isNaN(dServeur.getTime()) ? dServeur.toISOString() : undefined;
      messages.push({
        uid,
        uidValidity,
        dateServeur: dateSecours,
        mail: parserMailBrut(lit.contenu, dateSecours),
      });
      if (uid > dernierUid) dernierUid = uid;
    }

    return { uidValidity, dernierUid, messages };
  } finally {
    await session?.fermer();
  }
}
