// Parseur MIME minimal et autonome pour les e-mails reçus (RFC 5322, RFC 2045-2047).
// Produit uniquement du texte brut propre : aucun HTML exécuté, aucune image distante (anti-tracking).
import type { PieceJointeMail } from '../shared/types.ts';

export interface MailParse {
  messageId: string | null;
  date: string;
  expediteurNom: string | null;
  expediteurEmail: string;
  objet: string;
  extrait: string;
  texte: string;
  liensVisio: string[];
  piecesJointes: PieceJointeMail[];
}

const TEXTE_MAX = 30_000;
const EXTRAIT_MAX = 240;

const ENTITES_HTML: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  euro: '€',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  acirc: 'â',
  ccedil: 'ç',
  ocirc: 'ô',
  ugrave: 'ù',
  ucirc: 'û',
  icirc: 'î',
  iuml: 'ï',
  oelig: 'œ',
};

function decoderOctets(octets: Uint8Array, charsetBrut?: string): string {
  const brut = (charsetBrut ?? 'utf-8').trim().toLowerCase().replace(/^["']|["']$/g, '');
  const normalise =
    brut === 'utf8'
      ? 'utf-8'
      : brut === 'latin1' || brut === 'latin-1' || brut === 'iso8859-1'
        ? 'iso-8859-1'
        : brut === 'cp1252' || brut === 'win-1252'
          ? 'windows-1252'
          : brut;
  try {
    return new TextDecoder(normalise, { fatal: false }).decode(octets);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(octets);
  }
}

export function decoderQuotedPrintable(texte: string, enTete = false): Buffer {
  const propre = enTete ? texte.replace(/_/g, ' ') : texte.replace(/=\r?\n/g, '');
  const octets: number[] = [];
  for (let i = 0; i < propre.length; i++) {
    if (propre[i] === '=' && i + 2 < propre.length && /^[0-9a-fA-F]{2}$/.test(propre.slice(i + 1, i + 3))) {
      octets.push(parseInt(propre.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      octets.push(propre.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(octets);
}

/** Décode les mots encodés RFC 2047 (`=?UTF-8?Q?...?=` ou `=?ISO-8859-1?B?...?=`). */
export function decoderEnTeteRfc2047(valeur: string): string {
  // RFC 2047 §6.2 : les espaces entre deux mots encodés adjacents sont ignorés.
  const joint = valeur.replace(/(\?=)\s+(=\?)/g, '$1$2');
  return joint.replace(/=\?([^?]+)\?([QqBb])\?([^?]*)\?=/g, (_m, charset: string, enc: string, corps: string) => {
    try {
      const octets = enc.toUpperCase() === 'B' ? Buffer.from(corps, 'base64') : decoderQuotedPrintable(corps, true);
      return decoderOctets(octets, charset);
    } catch {
      return corps;
    }
  });
}

/** Extrait le nom d'affichage et l'adresse e-mail depuis un en-tête `From`. */
export function extraireAdresse(brut: string): { nom: string | null; email: string } {
  const decode = decoderEnTeteRfc2047(brut).replace(/[\r\n]+/g, ' ').trim();
  const entreChevrons = decode.match(/^(.*?)\s*<\s*([^\s<>@]+@[^\s<>@]+)\s*>/);
  if (entreChevrons) {
    const nom = entreChevrons[1].trim().replace(/^["']+|["']+$/g, '').trim();
    return { nom: nom || null, email: entreChevrons[2].trim().toLowerCase() };
  }
  const simple = decode.match(/([^\s<>@,;:"']+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  if (simple) {
    return { nom: null, email: simple[1].trim().toLowerCase() };
  }
  return { nom: decode || null, email: 'expediteur-inconnu@local' };
}

/** Convertit un HTML d'e-mail en texte brut lisible, sans aucun tag ni image distante. */
export function htmlVersTexte(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(head|style|script|noscript|svg|title)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|section|article|header|footer)>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, lib: string) => {
      const texteLien = lib.replace(/<[^>]+>/g, '').trim();
      if (!texteLien || texteLien.includes(href)) return href;
      return `${texteLien} (${href})`;
    })
    .replace(/<[^>]+>/g, ' ');
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (brut, code: string) => {
    const c = code.toLowerCase();
    if (c.startsWith('#x')) {
      const n = parseInt(c.slice(2), 16);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : brut;
    }
    if (c.startsWith('#')) {
      const n = parseInt(c.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : brut;
    }
    return ENTITES_HTML[c] ?? brut;
  });
  return nettoyerTexte(s);
}

function nettoyerTexte(texte: string): string {
  return texte
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function separerEntetesEtCorps(brut: Buffer): { entetes: Map<string, string>; corps: Buffer } {
  let sep = brut.indexOf('\r\n\r\n');
  let decalage = 4;
  const sepLf = brut.indexOf('\n\n');
  if (sep < 0 || (sepLf >= 0 && sepLf < sep)) {
    sep = sepLf;
    decalage = 2;
  }
  const blocEntetes = (sep >= 0 ? brut.subarray(0, sep) : brut).toString('latin1');
  const corps = sep >= 0 ? brut.subarray(sep + decalage) : Buffer.alloc(0);

  // Déplie les lignes continuées (RFC 5322 §2.2.3).
  const lignes = blocEntetes.replace(/\r\n/g, '\n').replace(/\n[ \t]+/g, ' ').split('\n');
  const entetes = new Map<string, string>();
  for (const l of lignes) {
    const idx = l.indexOf(':');
    if (idx <= 0) continue;
    const cle = l.slice(0, idx).trim().toLowerCase();
    const val = l.slice(idx + 1).trim();
    if (!entetes.has(cle)) entetes.set(cle, val);
  }
  return { entetes, corps };
}

function parametreEntete(valeur: string | undefined, nom: string): string | null {
  if (!valeur) return null;
  const re = new RegExp(`(?:^|;)\\s*${nom}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i');
  const m = valeur.match(re);
  return m ? (m[1] ?? m[2] ?? '').trim() : null;
}

function decoderCorps(corps: Buffer, encodage: string | undefined, charset: string | undefined): { octets: Buffer; texte: string } {
  const enc = (encodage ?? '').trim().toLowerCase();
  let octets: Buffer;
  if (enc === 'base64') {
    octets = Buffer.from(corps.toString('ascii').replace(/\s+/g, ''), 'base64');
  } else if (enc === 'quoted-printable') {
    octets = decoderQuotedPrintable(corps.toString('latin1'), false);
  } else {
    octets = corps;
  }
  return { octets, texte: decoderOctets(octets, charset) };
}

interface Collecte {
  textes: string[];
  htmls: string[];
  piecesJointes: PieceJointeMail[];
}

function parcourirPartie(brut: Buffer, collecte: Collecte, profondeur = 0): void {
  if (profondeur > 8) return;
  const { entetes, corps } = separerEntetesEtCorps(brut);
  const ct = entetes.get('content-type') ?? 'text/plain; charset=utf-8';
  const typeMime = ct.split(';')[0].trim().toLowerCase();
  const disp = entetes.get('content-disposition') ?? '';
  const enc = entetes.get('content-transfer-encoding');

  if (typeMime.startsWith('multipart/')) {
    const boundary = parametreEntete(ct, 'boundary');
    if (!boundary) return;
    const delim = Buffer.from(`--${boundary}`, 'latin1');
    let pos = corps.indexOf(delim);
    while (pos >= 0) {
      let debut = pos + delim.length;
      if (corps.subarray(debut, debut + 2).toString('latin1') === '--') break;
      if (corps[debut] === 0x0d && corps[debut + 1] === 0x0a) debut += 2;
      else if (corps[debut] === 0x0a) debut += 1;
      const suivant = corps.indexOf(delim, debut);
      const fin = suivant >= 0 ? suivant : corps.length;
      if (fin > debut) {
        let morceau = corps.subarray(debut, fin);
        if (morceau.length >= 2 && morceau[morceau.length - 2] === 0x0d && morceau[morceau.length - 1] === 0x0a) {
          morceau = morceau.subarray(0, morceau.length - 2);
        } else if (morceau.length >= 1 && morceau[morceau.length - 1] === 0x0a) {
          morceau = morceau.subarray(0, morceau.length - 1);
        }
        parcourirPartie(morceau, collecte, profondeur + 1);
      }
      pos = suivant;
    }
    return;
  }

  const nomFichierBrut = parametreEntete(disp, 'filename') ?? parametreEntete(ct, 'name');
  const estPieceJointe = /^attachment/i.test(disp.trim()) || (!!nomFichierBrut && typeMime !== 'text/plain' && typeMime !== 'text/html');
  if (estPieceJointe) {
    const { octets } = decoderCorps(corps, enc, undefined);
    if (collecte.piecesJointes.length < 20) {
      collecte.piecesJointes.push({
        nom: decoderEnTeteRfc2047(nomFichierBrut || 'piece-jointe').slice(0, 120),
        type: typeMime,
        taille: octets.length,
      });
    }
    return;
  }

  const charset = parametreEntete(ct, 'charset') ?? undefined;
  if (typeMime === 'text/plain') {
    const { texte } = decoderCorps(corps, enc, charset);
    const propre = nettoyerTexte(texte);
    if (propre) collecte.textes.push(propre);
  } else if (typeMime === 'text/html') {
    const { texte } = decoderCorps(corps, enc, charset);
    const propre = htmlVersTexte(texte);
    if (propre) collecte.htmls.push(propre);
  }
}

const RE_VISIO = /https:\/\/(?:meet\.google\.com\/[a-z0-9-]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s<>)"']+|(?:[a-z0-9-]+\.)?zoom\.us\/[jw]\/[^\s<>)"']+|whereby\.com\/[^\s<>)"']+|(?:[a-z0-9-]+\.)?webex\.com\/[^\s<>)"']+)/gi;

export function extraireLiensVisio(texte: string): string[] {
  const vus = new Set<string>();
  const res: string[] = [];
  for (const m of texte.matchAll(RE_VISIO)) {
    const url = m[0].replace(/[.,;:!?)]+$/, '');
    if (!vus.has(url)) {
      vus.add(url);
      res.push(url);
      if (res.length >= 5) break;
    }
  }
  return res;
}

/** Parse un e-mail brut RFC 5322/MIME en métadonnées et texte brut propre. */
export function parserMailBrut(brut: Buffer, dateSecours?: string): MailParse {
  const { entetes } = separerEntetesEtCorps(brut);
  const { nom: expediteurNom, email: expediteurEmail } = extraireAdresse(entetes.get('from') ?? '');
  const objet = decoderEnTeteRfc2047(entetes.get('subject') ?? '').replace(/\s+/g, ' ').trim().slice(0, 240) || '(Sans objet)';
  const messageIdBrut = entetes.get('message-id')?.trim() ?? '';
  const messageId = messageIdBrut ? messageIdBrut.slice(0, 240) : null;

  const dateBrute = entetes.get('date');
  const d = dateBrute ? new Date(dateBrute) : null;
  const date = d && !Number.isNaN(d.getTime()) ? d.toISOString() : dateSecours ?? new Date().toISOString();

  const collecte: Collecte = { textes: [], htmls: [], piecesJointes: [] };
  parcourirPartie(brut, collecte);

  const texteComplet = (collecte.textes.length ? collecte.textes.join('\n\n') : collecte.htmls.join('\n\n')).slice(0, TEXTE_MAX);
  const plat = texteComplet.replace(/\s+/g, ' ').trim();
  const extrait = plat.length > EXTRAIT_MAX ? `${plat.slice(0, EXTRAIT_MAX - 1).trim()}…` : plat;
  const liensVisio = extraireLiensVisio(texteComplet);

  return {
    messageId,
    date,
    expediteurNom,
    expediteurEmail,
    objet,
    extrait,
    texte: texteComplet,
    liensVisio,
    piecesJointes: collecte.piecesJointes,
  };
}
