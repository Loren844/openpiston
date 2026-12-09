// Coordonnées et liens lus dans profil.md : e-mails, téléphones, LinkedIn, GitHub, GitLab, sites.
// Seulement ce qui est écrit : rien n'est complété ni deviné.
import type { InfoPerso } from '../../shared/types.ts';

const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RE_TEL = /(?<![\d+])(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}(?!\d)/g;
// URL complète, ou domaine nu avec une extension courante (« linkedin.com/in/x », « mon-site.fr »).
const RE_URL = /\bhttps?:\/\/[^\s<>()\[\]"'`|,;]+|\b(?:[a-z0-9-]+\.)+(?:com|fr|dev|io|net|org|eu|me|app|tech)(?:\/[^\s<>()\[\]"'`|,;]*)?/gi;

function nettoyer(url: string): string {
  return url.replace(/[.,;:!?»”’)*_`]+$/u, '');
}

function typeUrl(u: string): InfoPerso['type'] {
  if (/linkedin\.com\/in\//i.test(u)) return 'linkedin';
  if (/github\.com\/[^/\s]+/i.test(u)) return 'github';
  if (/gitlab\.com\/[^/\s]+/i.test(u)) return 'gitlab';
  return 'site';
}

const LIBELLES: Record<InfoPerso['type'], string> = {
  email: 'E-mail',
  telephone: 'Téléphone',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  gitlab: 'GitLab',
  site: 'Site',
  autre: 'Autre',
};

const RE_TITRE_CONTACT = /^#{1,3}\s.*(identit|contact|coordonn|liens|r[ée]seaux)/i;

/** Positions des sections « Identité / Contact / Coordonnées / Liens » de profil.md (titre compris). */
export function sectionsContact(md: string): { debut: number; fin: number }[] {
  const res: { debut: number; fin: number }[] = [];
  let pos = 0;
  for (const s of md.split(/^(?=#{1,3}\s)/m)) {
    if (RE_TITRE_CONTACT.test(s.split('\n')[0])) res.push({ debut: pos, fin: pos + s.length });
    pos += s.length;
  }
  return res;
}

/** Section « Identité / Contact / Coordonnées / Liens » de profil.md, sinon tout le fichier. */
function zoneContact(md: string): { texte: string; restreinte: boolean } {
  const choisies = sectionsContact(md).map((z) => md.slice(z.debut, z.fin));
  return choisies.length ? { texte: choisies.join('\n'), restreinte: true } : { texte: md, restreinte: false };
}

export class ErreurProfil extends Error {
  constructor(
    public code: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Valeur saisie dans le dashboard : une ligne, sans caractère de contrôle ni schéma dangereux. */
export function valeurSaisie(v: unknown, nom: string, max: number): string {
  if (typeof v !== 'string' || !v.trim()) throw new ErreurProfil(400, `${nom} obligatoire.`);
  const t = v.trim();
  if (/[\x00-\x1f\x7f]/.test(t)) throw new ErreurProfil(400, `${nom} : une seule ligne, sans caractère spécial.`);
  if (t.length > max) throw new ErreurProfil(400, `${nom} trop long (${max} caractères au plus).`);
  if (/^\s*(javascript|data|vbscript):/i.test(t)) throw new ErreurProfil(400, `${nom} : adresse refusée.`);
  return t;
}

const AVANT_INTERDIT = /[\w.%+@\/-]/;

/** Occurrences de `ancien` dans les sections de contact, en mot entier (pas un morceau d'une autre adresse). */
function occurrences(md: string, ancien: string): number[] {
  const res: number[] = [];
  for (const z of sectionsContact(md)) {
    let i = md.indexOf(ancien, z.debut);
    while (i !== -1 && i + ancien.length <= z.fin) {
      const avant = md[i - 1] ?? '';
      const apres = md.slice(i + ancien.length, i + ancien.length + 2);
      const finOk = !/^[\w%+@\/-]/.test(apres) && !/^\.\w/.test(apres);
      if (!AVANT_INTERDIT.test(avant) && finOk) res.push(i);
      i = md.indexOf(ancien, i + 1);
    }
  }
  return res;
}

/** Remplace une coordonnée (texte exact lu dans profil.md, présent une seule fois) dans les sections de contact. */
export function remplacerContact(md: string, ancien: unknown, nouveau: unknown): string {
  if (typeof ancien !== 'string' || !ancien) throw new ErreurProfil(400, 'Valeur à remplacer manquante.');
  const n = valeurSaisie(nouveau, 'Nouvelle valeur', 300);
  const pos = occurrences(md, ancien);
  if (!pos.length) throw new ErreurProfil(409, 'Cette valeur n’est plus dans la section de contact de profil.md : rechargez la page.');
  // Plusieurs fois : on ne devine pas laquelle changer.
  if (pos.length > 1) throw new ErreurProfil(409, `« ${ancien} » apparaît ${pos.length} fois dans la section de contact : modifiez profil.md dans l’éditeur.`);
  return md.slice(0, pos[0]) + n + md.slice(pos[0] + ancien.length);
}

/** Ajoute « - Libellé : valeur » à la fin de la première section de contact. */
export function ajouterContact(md: string, libelle: unknown, valeur: unknown): string {
  const l = valeurSaisie(libelle, 'Libellé', 40);
  const v = valeurSaisie(valeur, 'Valeur', 300);
  const [z] = sectionsContact(md);
  if (!z) throw new ErreurProfil(409, 'profil.md n’a pas de section « Identité et contact » : ajoutez-la dans l’éditeur de profil.md.');
  const section = md.slice(z.debut, z.fin);
  const corps = section.replace(/\s+$/, '');
  const derniere = corps.split('\n').pop() ?? '';
  const puce = /^\s*([-*+])\s/.exec(derniere)?.[1];
  const ligne = `${puce ?? '-'} ${l} : ${v}`;
  const ajout = puce ? `${corps}\n${ligne}` : `${corps}\n\n${ligne}`;
  const reste = section.slice(corps.length);
  return md.slice(0, z.debut) + ajout + (reste.includes('\n') ? reste : '\n' + reste) + md.slice(z.fin);
}

export function extraireInfos(md: string): InfoPerso[] {
  const { texte, restreinte } = zoneContact(md);
  const res: InfoPerso[] = [];
  const vus = new Set<string>();
  const ajouter = (i: Omit<InfoPerso, 'origine' | 'libelle'>) => {
    const cle = `${i.type}|${i.valeur.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}`;
    if (vus.has(cle)) return;
    vus.add(cle);
    res.push({ ...i, libelle: LIBELLES[i.type], origine: 'profil' });
  };

  const emails = [...texte.matchAll(RE_EMAIL)].map((m) => m[0]);
  for (const e of emails) ajouter({ type: 'email', valeur: e, url: `mailto:${e}`, brut: e });
  for (const m of texte.matchAll(RE_TEL)) ajouter({ type: 'telephone', valeur: m[0], url: `tel:${m[0].replace(/[\s.-]/g, '')}`, brut: m[0] });

  // Les domaines d'une adresse e-mail ne sont pas des liens.
  const sansEmails = emails.reduce((t, e) => t.split(e).join(' '), texte);
  for (const m of sansEmails.matchAll(RE_URL)) {
    const brut = nettoyer(m[0]);
    const type = typeUrl(brut);
    // Hors section de contact, on ne garde que les profils (pas les sites d'offres cités ailleurs).
    if (!restreinte && type === 'site') continue;
    ajouter({ type, valeur: brut.replace(/^https?:\/\//i, ''), url: /^https?:\/\//i.test(brut) ? brut : `https://${brut}`, brut });
  }

  // Autres lignes « - Libellé : valeur » de la section de contact (langues, permis…), telles qu'écrites.
  // Les marques de vérification des agents (« ✅ (source) ») ne font pas partie de la valeur.
  if (restreinte) {
    for (const ligne of texte.split('\n')) {
      const m = /^\s*[-*+]\s+([^:\n]{1,40}?)\s*:\s+(.+)$/.exec(ligne);
      if (!m || RE_EMAIL.test(ligne) || RE_TEL.test(ligne) || RE_URL.test(ligne)) {
        RE_EMAIL.lastIndex = RE_TEL.lastIndex = RE_URL.lastIndex = 0;
        continue;
      }
      const valeur = m[2].replace(/\s*✅.*$/u, '').replace(/[\s.;,]+$/, '').trim();
      const libelle = m[1].replace(/[*_`]/g, '').trim();
      if (!valeur || !libelle) continue;
      const cle = `autre|${libelle.toLowerCase()}|${valeur.toLowerCase()}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      res.push({ type: 'autre', libelle, valeur, url: null, origine: 'profil', brut: valeur });
    }
  }
  return res;
}
