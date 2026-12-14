// Sauvegarde et restauration de /data en un fichier .zip.
// Le zip est écrit et lu ici, sans dépendance : deflate de Node, CRC-32 calculé à la main.
// La restauration n'accepte qu'une liste fermée de fichiers (aucun chemin choisi par le zip n'est
// jamais utilisé tel quel), valide tout avant de toucher à /data et garde d'abord une copie de l'état actuel.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { validerListes } from './parse/entreprises.ts';
import { DOSSIER_CV, FICHIER_INFOS, InfosPerso, TAILLE_MAX_CV } from './infos.ts';
import { Contacts, FICHIER_CONTACTS } from './contacts.ts';
import { FICHIER_OFFRES, OffresManuelles } from './manuelles.ts';
import { FICHIER_FICHES_ENTREPRISES, FichesEntreprises } from './fiches-entreprises.ts';
import { FICHIER_QUESTIONS, Questions } from './questions.ts';
import { Carte, FICHIER_CARTE } from './carte.ts';
import { Checklist, FICHIER_CHECKLIST } from './checklist.ts';
import { FICHIER_SOURCES, SourcesVeille } from './sources-veille.ts';
import { FICHIER_MODELES, Modeles } from './modeles.ts';
import { DOSSIER_PIECES, FICHIER_PIECES, Pieces, TAILLE_MAX_PIECE, detecterFormatPiece } from './pieces.ts';
import { FICHIER_MAILS, Mails } from './mails.ts';
import { ErreurSuivi, FICHIER_SUIVI, Suivi } from './suivi.ts';
import type { CopieAuto, ResultatRestauration } from '../shared/types.ts';

export const FORMAT_SAUVEGARDE = 'openpiston-sauvegarde';
export const MANIFESTE = 'openpiston-sauvegarde.json';
/**
 * Note de sécurité : imap.json (mot de passe d'application IMAP) et calendrier.json (jeton de l'abonnement calendrier)
 * sont volontairement EXCLUS des sauvegardes .zip.
 */
export const FICHIERS_JSON = [
  FICHIER_SUIVI,
  FICHIER_INFOS,
  'entreprises.json',
  FICHIER_OFFRES,
  FICHIER_CONTACTS,
  FICHIER_FICHES_ENTREPRISES,
  FICHIER_QUESTIONS,
  FICHIER_CARTE,
  FICHIER_CHECKLIST,
  FICHIER_SOURCES,
  FICHIER_MODELES,
  FICHIER_PIECES,
  FICHIER_MAILS,
] as const;
const RE_CV = new RegExp(`^${DOSSIER_CV}/[0-9a-f]{16}\\.pdf$`);
const RE_PIECE = new RegExp(`^${DOSSIER_PIECES}/p-[0-9a-f]{12}\\.(pdf|png|jpg|webp|zip)$`);
/** Taille maximale d'un zip envoyé pour restauration. */
export const TAILLE_MAX_ZIP = 120 * 1024 * 1024;
const TAILLE_MAX_JSON = 20 * 1024 * 1024;
const TOTAL_MAX = 400 * 1024 * 1024;
const ENTREES_MAX = 2000;
/** Copies « avant restauration » gardées dans /data/sauvegardes. */
export const COPIES_AVANT_GARDEES = 10;
export const RE_COPIE_AVANT = /^avant-restauration-\d{4}-\d{2}-\d{2}-\d{6}(-[0-9a-f]{4})?\.zip$/;
const RE_COPIE_SUIVI = /^suivi-\d{4}-\d{2}-\d{2}\.json$/;

// --- CRC-32 et zip ---------------------------------------------------------

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(donnees: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < donnees.length; i++) c = TABLE_CRC[(c ^ donnees[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dateDos(d: Date): { heure: number; jour: number } {
  const annee = Math.max(1980, d.getFullYear());
  return {
    heure: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    jour: ((annee - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export interface EntreeZip {
  nom: string;
  contenu: Buffer;
  date?: Date;
}

/** Écrit un zip (méthode deflate, ou stockée si la compression ne gagne rien). Noms en UTF-8. */
export function creerZip(entrees: EntreeZip[]): Buffer {
  const locaux: Buffer[] = [];
  const centraux: Buffer[] = [];
  let decalage = 0;
  for (const e of entrees) {
    const nom = Buffer.from(e.nom, 'utf8');
    const compresse = deflateRawSync(e.contenu, { level: 9 });
    const stocke = compresse.length >= e.contenu.length;
    const donnees = stocke ? e.contenu : compresse;
    const crc = crc32(e.contenu);
    const { heure, jour } = dateDos(e.date ?? new Date());
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // noms en UTF-8
    local.writeUInt16LE(stocke ? 0 : 8, 8);
    local.writeUInt16LE(heure, 10);
    local.writeUInt16LE(jour, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(donnees.length, 18);
    local.writeUInt32LE(e.contenu.length, 22);
    local.writeUInt16LE(nom.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // créé sous Unix, version 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(stocke ? 0 : 8, 10);
    central.writeUInt16LE(heure, 12);
    central.writeUInt16LE(jour, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(donnees.length, 20);
    central.writeUInt32LE(e.contenu.length, 24);
    central.writeUInt16LE(nom.length, 28);
    central.writeUInt32LE((0o100600 << 16) >>> 0, 38); // fichier ordinaire, rw-------
    central.writeUInt32LE(decalage, 42);
    locaux.push(local, nom, donnees);
    centraux.push(central, nom);
    decalage += local.length + nom.length + donnees.length;
  }
  const repertoire = Buffer.concat(centraux);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entrees.length, 8);
  fin.writeUInt16LE(entrees.length, 10);
  fin.writeUInt32LE(repertoire.length, 12);
  fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, repertoire, fin]);
}

export class ErreurZip extends Error {}

/**
 * Lit un zip en mémoire. Refuse ce qui n'est pas un zip simple : chiffrement, zip64, archive en
 * plusieurs morceaux, méthode autre que stockée/deflate, CRC faux, tailles annoncées dépassées
 * (une « bombe » de décompression s'arrête à la taille annoncée, plafonnée).
 */
export function lireZip(zip: Buffer, tailleMax: (nom: string) => number = () => TAILLE_MAX_JSON): Map<string, Buffer> {
  const debutRecherche = Math.max(0, zip.length - 22 - 0xffff);
  let fin = -1;
  for (let i = zip.length - 22; i >= debutRecherche; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new ErreurZip('ce fichier n’est pas un zip');
  if (zip.readUInt16LE(fin + 4) !== 0 || zip.readUInt16LE(fin + 6) !== 0) throw new ErreurZip('zip en plusieurs morceaux non pris en charge');
  const nb = zip.readUInt16LE(fin + 10);
  const tailleRep = zip.readUInt32LE(fin + 12);
  let p = zip.readUInt32LE(fin + 16);
  if (nb === 0xffff || p === 0xffffffff) throw new ErreurZip('zip64 non pris en charge');
  if (nb > ENTREES_MAX) throw new ErreurZip(`trop d’entrées (${nb})`);
  if (p + tailleRep > fin) throw new ErreurZip('répertoire du zip incohérent');
  const res = new Map<string, Buffer>();
  let total = 0;
  for (let k = 0; k < nb; k++) {
    if (p + 46 > fin || zip.readUInt32LE(p) !== 0x02014b50) throw new ErreurZip('répertoire du zip abîmé');
    const drapeaux = zip.readUInt16LE(p + 8);
    const methode = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const tailleC = zip.readUInt32LE(p + 20);
    const tailleD = zip.readUInt32LE(p + 24);
    const lNom = zip.readUInt16LE(p + 28);
    const lExtra = zip.readUInt16LE(p + 30);
    const lComm = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const nom = zip.subarray(p + 46, p + 46 + lNom).toString(drapeaux & 0x0800 ? 'utf8' : 'latin1');
    p += 46 + lNom + lExtra + lComm;
    if (nom.endsWith('/')) continue; // dossier
    if (drapeaux & 0x0001) throw new ErreurZip(`${nom} : fichier chiffré`);
    if (tailleC === 0xffffffff || tailleD === 0xffffffff || local === 0xffffffff) throw new ErreurZip('zip64 non pris en charge');
    if (res.has(nom)) throw new ErreurZip(`${nom} présent deux fois`);
    if (tailleD > tailleMax(nom)) throw new ErreurZip(`${nom} trop gros (${tailleD} octets)`);
    total += tailleD;
    if (total > TOTAL_MAX) throw new ErreurZip('contenu décompressé trop gros');
    if (local + 30 > fin || zip.readUInt32LE(local) !== 0x04034b50) throw new ErreurZip(`${nom} : en-tête local introuvable`);
    const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (debut + tailleC > fin) throw new ErreurZip(`${nom} : données tronquées`);
    const brut = zip.subarray(debut, debut + tailleC);
    let contenu: Buffer;
    if (methode === 0) contenu = Buffer.from(brut);
    else if (methode === 8) {
      try {
        contenu = inflateRawSync(brut, { maxOutputLength: Math.max(1, tailleD) });
      } catch (e) {
        throw new ErreurZip(`${nom} : décompression impossible (${(e as Error).message})`);
      }
    } else throw new ErreurZip(`${nom} : méthode de compression ${methode} non prise en charge`);
    if (contenu.length !== tailleD || crc32(contenu) !== crc) throw new ErreurZip(`${nom} : contenu abîmé (CRC ou taille)`);
    res.set(nom, contenu);
  }
  return res;
}

// --- Sauvegarde -----------------------------------------------------------

export interface ManifesteSauvegarde {
  format: typeof FORMAT_SAUVEGARDE;
  version: 1;
  creeeLe: string;
  fichiers: string[];
}

/** Fichiers de /data qui font partie d'une sauvegarde (chemins relatifs, avec « / »). */
export function fichiersSauvegardes(dossier: string): string[] {
  const res: string[] = FICHIERS_JSON.filter((f) => existsSync(join(dossier, f)));
  const cv = join(dossier, DOSSIER_CV);
  if (existsSync(cv)) {
    for (const f of readdirSync(cv).sort()) if (RE_CV.test(`${DOSSIER_CV}/${f}`)) res.push(`${DOSSIER_CV}/${f}`);
  }
  const pieces = join(dossier, DOSSIER_PIECES);
  if (existsSync(pieces)) {
    for (const f of readdirSync(pieces).sort()) if (RE_PIECE.test(`${DOSSIER_PIECES}/${f}`)) res.push(`${DOSSIER_PIECES}/${f}`);
  }
  return res;
}

/**
 * Zip de /data : suivi, infos, liste des grands groupes, offres ajoutées à la main, CV importés et pièces annexes.
 * Les fichiers sont copiés tels quels, même illisibles (une sauvegarde ne corrige rien).
 * Les copies automatiques de /data/sauvegardes n'y sont pas.
 */
export function creerSauvegarde(dossier: string, maintenant = new Date()): Buffer {
  const fichiers = fichiersSauvegardes(dossier);
  const manifeste: ManifesteSauvegarde = { format: FORMAT_SAUVEGARDE, version: 1, creeeLe: maintenant.toISOString(), fichiers };
  return creerZip([
    { nom: MANIFESTE, contenu: Buffer.from(JSON.stringify(manifeste, null, 2) + '\n'), date: maintenant },
    ...fichiers.map((f) => {
      const chemin = join(dossier, f);
      return { nom: f, contenu: readFileSync(chemin), date: statSync(chemin).mtime };
    }),
  ]);
}

// --- Restauration ---------------------------------------------------------


function horodatage(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Remplace le contenu sauvegardable de /data par celui du zip.
 * Ordre : lecture et validation complètes dans un dossier temporaire, copie de l'état actuel dans
 * /data/sauvegardes, puis échange fichier par fichier (renommages, opérations synchrones : aucune
 * requête ne peut s'intercaler). Au moindre problème avant l'échange, /data n'est pas touché.
 */
export function restaurerSauvegarde(dossier: string, zip: Buffer, maintenant = new Date()): ResultatRestauration {
  let entrees: Map<string, Buffer>;
  try {
    entrees = lireZip(zip, (nom) =>
      nom.startsWith(`${DOSSIER_PIECES}/`) ? TAILLE_MAX_PIECE : nom.startsWith(`${DOSSIER_CV}/`) ? TAILLE_MAX_CV : TAILLE_MAX_JSON,
    );
  } catch (e) {
    throw new ErreurSuivi(400, `Restauration refusée : ${(e as Error).message}.`);
  }
  const brutManifeste = entrees.get(MANIFESTE);
  if (!brutManifeste) throw new ErreurSuivi(400, `Restauration refusée : ce zip n’est pas une sauvegarde OpenPiston (${MANIFESTE} absent).`);
  let manifeste: ManifesteSauvegarde;
  try {
    manifeste = JSON.parse(brutManifeste.toString('utf8'));
  } catch {
    throw new ErreurSuivi(400, `Restauration refusée : ${MANIFESTE} illisible.`);
  }
  if (manifeste?.format !== FORMAT_SAUVEGARDE || manifeste.version !== 1) {
    throw new ErreurSuivi(400, 'Restauration refusée : format de sauvegarde inconnu (sauvegarde d’une version plus récente ?).');
  }

  const retenues: [string, Buffer][] = [];
  const ignores: string[] = [];
  for (const [nom, contenu] of entrees) {
    if (nom === MANIFESTE) continue;
    if ((FICHIERS_JSON as readonly string[]).includes(nom) || RE_CV.test(nom) || RE_PIECE.test(nom)) retenues.push([nom, contenu]);
    else ignores.push(nom);
  }
  const avertissements: string[] = [];
  if (Array.isArray(manifeste.fichiers)) {
    const absents = manifeste.fichiers.filter((f) => typeof f === 'string' && !entrees.has(f));
    if (absents.length) throw new ErreurSuivi(400, `Restauration refusée : sauvegarde incomplète (absent : ${absents.slice(0, 5).join(', ')}).`);
  }

  mkdirSync(dossier, { recursive: true });
  const prep = join(dossier, `.restauration-${randomBytes(6).toString('hex')}`);
  let echangeCommence = false;
  try {
    mkdirSync(join(prep, DOSSIER_CV), { recursive: true, mode: 0o700 });
    mkdirSync(join(prep, DOSSIER_PIECES), { recursive: true, mode: 0o700 });
    for (const [nom, contenu] of retenues) writeFileSync(join(prep, nom), contenu, { mode: 0o600 });

    // Validation avec les mêmes lecteurs que l'application.
    const problemes: string[] = [];
    for (const [nom, contenu] of retenues) {
      if (nom.startsWith(`${DOSSIER_CV}/`) && contenu.subarray(0, 5).toString('latin1') !== '%PDF-') problemes.push(`${nom} n’est pas un PDF`);
      else if (nom.startsWith(`${DOSSIER_PIECES}/`)) {
        const format = detecterFormatPiece(contenu);
        const ext = nom.split('.').pop();
        if (!format || format.extension !== ext) problemes.push(`${nom} : format invalide ou incohérent`);
      } else if (nom.endsWith('.json')) {
        try {
          JSON.parse(contenu.toString('utf8'));
        } catch (e) {
          problemes.push(`${nom} : JSON invalide (${(e as Error).message})`);
        }
      }
    }
    if (!problemes.length) {
      const suivi = new Suivi(prep);
      if (suivi.erreur) problemes.push(`${FICHIER_SUIVI} illisible`);
      const manuelles = new OffresManuelles(prep);
      if (manuelles.erreur) problemes.push(`${FICHIER_OFFRES} illisible`);
      const contacts = new Contacts(prep);
      if (contacts.erreur) problemes.push(`${FICHIER_CONTACTS} illisible`);
      if (new FichesEntreprises(prep).erreur) problemes.push(`${FICHIER_FICHES_ENTREPRISES} illisible`);
      if (new Questions(prep).erreur) problemes.push(`${FICHIER_QUESTIONS} illisible`);
      if (new Carte(prep).erreur) problemes.push(`${FICHIER_CARTE} illisible`);
      if (new Checklist(prep).erreur) problemes.push(`${FICHIER_CHECKLIST} illisible`);
      if (new SourcesVeille(prep).erreur) problemes.push(`${FICHIER_SOURCES} illisible`);
      if (new Modeles(prep).erreur) problemes.push(`${FICHIER_MODELES} illisible`);
      if (new Mails(prep).erreur) problemes.push(`${FICHIER_MAILS} illisible`);
      const pieces = new Pieces(prep);
      const listePieces = pieces.pieces;
      if (pieces.erreur) problemes.push(`${FICHIER_PIECES} illisible`);
      else {
        const manquantes = listePieces.filter((p) => !entrees.has(`${DOSSIER_PIECES}/${p.id}.${p.extension}`));
        if (manquantes.length) avertissements.push(`${manquantes.length} pièce(s) annexe(s) sans fichier dans la sauvegarde.`);
      }
      const infos = new InfosPerso(prep);
      const d = infos.lireTout();
      if (infos.erreur) problemes.push(`${FICHIER_INFOS} illisible`);
      else {
        const manquants = d.cvs.filter((c) => c.type === 'fichier' && !entrees.has(`${DOSSIER_CV}/${c.id}.pdf`));
        if (manquants.length) avertissements.push(`${manquants.length} CV importé(s) sans leur PDF dans la sauvegarde : ils apparaîtront sans aperçu.`);
      }
      if (entrees.has('entreprises.json')) {
        try {
          validerListes(JSON.parse(entrees.get('entreprises.json')!.toString('utf8')));
        } catch (e) {
          problemes.push(`entreprises.json : ${(e as Error).message}`);
        }
      }
    }
    if (problemes.length) throw new ErreurSuivi(400, `Restauration refusée, /data n’a pas été modifié : ${problemes.join(' ; ')}.`);

    // Copie de l'état actuel, puis ménage des anciennes copies.
    const dossierCopies = join(dossier, 'sauvegardes');
    mkdirSync(dossierCopies, { recursive: true });
    let copieAvant = `avant-restauration-${horodatage(maintenant)}.zip`;
    if (existsSync(join(dossierCopies, copieAvant))) copieAvant = copieAvant.replace('.zip', `-${randomBytes(2).toString('hex')}.zip`);
    writeFileSync(join(dossierCopies, copieAvant), creerSauvegarde(dossier, maintenant), { mode: 0o600 });
    const copies = readdirSync(dossierCopies).filter((f) => RE_COPIE_AVANT.test(f)).sort();
    for (const f of copies.slice(0, Math.max(0, copies.length - COPIES_AVANT_GARDEES))) rmSync(join(dossierCopies, f), { force: true });

    // Échange.
    echangeCommence = true;
    const restaures: string[] = [];
    const supprimes: string[] = [];
    for (const f of FICHIERS_JSON) {
      if (existsSync(join(prep, f))) {
        renameSync(join(prep, f), join(dossier, f));
        restaures.push(f);
      } else if (existsSync(join(dossier, f))) {
        rmSync(join(dossier, f), { force: true });
        supprimes.push(f);
      }
    }
    const echangerDossier = (nomDossier: string) => {
      const ancien = join(dossier, `.${nomDossier}-ancien-${randomBytes(6).toString('hex')}`);
      const avant = existsSync(join(dossier, nomDossier)) ? fichiersSauvegardes(dossier).filter((f) => f.startsWith(`${nomDossier}/`)) : [];
      if (existsSync(join(dossier, nomDossier))) renameSync(join(dossier, nomDossier), ancien);
      renameSync(join(prep, nomDossier), join(dossier, nomDossier));
      rmSync(ancien, { recursive: true, force: true });
      const apres = retenues.map(([n]) => n).filter((n) => n.startsWith(`${nomDossier}/`)).sort();
      restaures.push(...apres);
      supprimes.push(...avant.filter((f) => !apres.includes(f)));
    };
    echangerDossier(DOSSIER_CV);
    echangerDossier(DOSSIER_PIECES);

    return { restaures, supprimes, ignores, avertissements, copieAvant, creeeLe: typeof manifeste.creeeLe === 'string' ? manifeste.creeeLe : '' };
  } catch (e) {
    if (echangeCommence) {
      throw new ErreurSuivi(500, `Restauration interrompue (${(e as Error).message}). L’état d’avant est dans /data/sauvegardes : restaurez-le.`);
    }
    throw e;
  } finally {
    rmSync(prep, { recursive: true, force: true });
  }
}

// --- État de /data --------------------------------------------------------


/** Copies automatiques présentes dans /data/sauvegardes (les plus récentes d'abord). */
export function listerCopies(dossier: string): CopieAuto[] {
  const d = join(dossier, 'sauvegardes');
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => RE_COPIE_SUIVI.test(f) || RE_COPIE_AVANT.test(f))
    .map((f) => {
      const st = statSync(join(d, f));
      return { nom: f, taille: st.size, date: st.mtime.toISOString(), type: f.startsWith('suivi-') ? ('suivi' as const) : ('avant-restauration' as const) };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.nom.localeCompare(a.nom));
}

/** Chemin d'une copie automatique, ou null si le nom ne correspond pas exactement à une copie connue. */
export function cheminCopie(dossier: string, nom: string): string | null {
  if (!RE_COPIE_SUIVI.test(nom) && !RE_COPIE_AVANT.test(nom)) return null;
  const chemin = join(dossier, 'sauvegardes', nom);
  return existsSync(chemin) ? chemin : null;
}
