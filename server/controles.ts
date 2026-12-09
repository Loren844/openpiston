// Contrôles automatiques avant l'envoi d'une candidature : erreurs faciles à rater et chères à l'envoi.
// Tout est calculé sur le serveur, à partir des .tex, des PDF et de profil.md : rien ne sort.
// Un contrôle signale, il ne bloque jamais : la décision reste la vôtre (checklist).
import { inflateSync } from 'node:zlib';
import type { ControleEnvoi, DocumentCandidature, Offre } from '../shared/types.ts';
import { extraireInfos } from './parse/contacts.ts';
import { normaliser } from './parse/texte.ts';

/** Accès aux fichiers du dépôt et à l'historique git, pour pouvoir tester sans dépôt réel. */
export interface SourceControles {
  lireTexte(chemin: string): string | null;
  lireBinaire(chemin: string): Buffer | null;
  /** Date (ISO) du dernier commit qui a touché le fichier, ou de sa modification sur disque sans git. */
  dateFichier(chemin: string): Promise<string | null>;
}

const MOTS_LETTRE_MAX = 450;
const LETTRE_ANCIENNE_JOURS = 14;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
/** Mots trop courants pour désigner une entreprise à eux seuls. */
const MOTS_GENERIQUES = new Set([
  'groupe', 'group', 'societe', 'systemes', 'systems', 'solutions', 'technologies', 'technology', 'france', 'international',
  'services', 'industries', 'electronique', 'engineering', 'ingenierie', 'consulting', 'mobilite', 'software', 'digital',
]);

/** Texte lisible d'un source LaTeX : sans commentaires ni commandes (approximatif, suffisant pour chercher des mots). */
export function texteDuTex(tex: string): string {
  return tex
    .replace(/(^|[^\\])%.*$/gm, '$1')
    .replace(/\\\\/g, '\n')
    .replace(/\\(begin|end)\{[^}]*\}/g, ' ')
    .replace(/\\[a-zA-Z@]+\*?(\[[^\]]*\])?/g, ' ')
    .replace(/[{}~]/g, ' ')
    .replace(/\\[&%$#_]/g, (m) => m.slice(1))
    .replace(/[ \t]+/g, ' ');
}

/** Nombre de pages d'un PDF (objets `/Type /Page`, y compris dans les flux d'objets compressés). */
export function nombrePages(pdf: Buffer): number | null {
  const textes = [pdf.toString('latin1')];
  let i = 0;
  while ((i = pdf.indexOf('stream', i)) !== -1) {
    let debut = i + 6;
    if (pdf[debut] === 0x0d) debut++;
    if (pdf[debut] === 0x0a) debut++;
    const fin = pdf.indexOf('endstream', debut);
    if (fin === -1) break;
    try {
      textes.push(inflateSync(pdf.subarray(debut, fin)).toString('latin1'));
    } catch {
      /* flux non compressé, image… */
    }
    i = fin + 9;
  }
  const n = textes.reduce((t, x) => t + (x.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0), 0);
  return n > 0 ? n : null;
}

const motEntier = (texte: string, mot: string) => new RegExp(`(^|[^a-z0-9])${mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texte);

/** Mots qui désignent une entreprise : le nom entier, et son premier mot s'il est assez distinctif. */
function formesEntreprise(nom: string): string[] {
  const n = normaliser(nom).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9&]+/g, ' ').trim();
  if (!n) return [];
  const formes = [n];
  const premier = n.split(' ')[0];
  if (premier !== n && premier.length >= 4 && !MOTS_GENERIQUES.has(premier)) formes.push(premier);
  return formes;
}

/** Dates écrites en toutes lettres (« 3 décembre 2026 ») → AAAA-MM-JJ. */
export function datesEcrites(texte: string): string[] {
  const n = normaliser(texte);
  const res: string[] = [];
  for (const m of n.matchAll(/\b(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4})\b/g)) {
    const p = (x: number) => String(x).padStart(2, '0');
    res.push(`${m[3]}-${p(MOIS.indexOf(m[2]) + 1)}-${p(Number(m[1]))}`);
  }
  return res;
}

const ecartJours = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export async function controler(
  offre: Offre,
  documents: DocumentCandidature[],
  autresEntreprises: string[],
  profil: string | null,
  source: SourceControles,
  aujourdhui: string,
): Promise<ControleEnvoi[]> {
  const res: ControleEnvoi[] = [];
  const ajouter = (c: ControleEnvoi) => res.push(c);
  const doc = (r: Offre['cv']) => (r ? (documents.find((d) => d.id === r.documentId) ?? null) : null);
  const cv = doc(offre.cv);
  const lettre = doc(offre.lettre);

  if (!cv) ajouter({ niveau: 'erreur', document: 'cv', message: 'Aucun CV rattaché à cette offre.' });
  if (!lettre) ajouter({ niveau: 'info', document: 'lettre', message: 'Aucune lettre rattachée (pas toujours demandée).' });

  for (const [type, d] of [['cv', cv], ['lettre', lettre]] as const) {
    if (!d) continue;
    const nom = type === 'cv' ? 'CV' : 'lettre';
    // PDF à jour par rapport au .tex.
    if (d.tex && d.pdf) {
      const [dTex, dPdf] = await Promise.all([source.dateFichier(d.tex), source.dateFichier(d.pdf)]);
      if (dTex && dPdf && Date.parse(dTex) - Date.parse(dPdf) > 60_000) {
        ajouter({ niveau: 'attention', document: type, message: `Le .tex du ${nom} a été modifié après son PDF : le PDF n’est peut-être pas à jour. Recompilez-le dans l’éditeur.` });
      } else if (dTex && dPdf) {
        ajouter({ niveau: 'ok', document: type, message: `PDF du ${nom} plus récent que son .tex.` });
      }
    }
    if (!d.pdf) ajouter({ niveau: 'erreur', document: type, message: `Pas de PDF pour ${type === 'cv' ? 'le CV' : 'la lettre'}.` });
    // Nombre de pages.
    const pdf = d.pdf ? source.lireBinaire(d.pdf) : null;
    const pages = pdf ? nombrePages(pdf) : null;
    if (pages !== null) {
      if (pages > 1) ajouter({ niveau: 'attention', document: type, message: `${type === 'cv' ? 'Le CV' : 'La lettre'} fait ${pages} pages.` });
      else ajouter({ niveau: 'ok', document: type, message: `${type === 'cv' ? 'CV' : 'Lettre'} sur une page.` });
    }
    // Contrôles du texte (sur le .tex).
    const tex = d.tex ? source.lireTexte(d.tex) : null;
    if (!tex) {
      ajouter({ niveau: 'info', document: type, message: `Pas de .tex pour ${type === 'cv' ? 'le CV' : 'la lettre'} : le texte n’a pas pu être contrôlé.` });
      continue;
    }
    const texte = texteDuTex(tex);
    const n = normaliser(texte);
    const trous = [...texte.matchAll(/\b(XXX+|TODO|TBD|[ÀA] COMPL[ÉE]TER)\b|\[(?:entreprise|poste|nom|date|ville)[^\]]{0,20}\]|<(?:entreprise|poste|nom)>/gi)].map((m) => m[0]);
    if (trous.length) {
      ajouter({ niveau: 'erreur', document: type, message: `Texte à compléter dans ${type === 'cv' ? 'le CV' : 'la lettre'} : ${[...new Set(trous)].slice(0, 3).join(', ')}.` });
    }

    if (type === 'lettre') {
      // L'entreprise de l'offre est-elle citée ?
      const formes = offre.entreprise ? formesEntreprise(offre.entreprise) : [];
      if (formes.length && !formes.some((f) => motEntier(n, f))) {
        ajouter({ niveau: 'attention', document: 'lettre', message: `La lettre ne cite pas « ${offre.entreprise} ».` });
      } else if (formes.length) {
        ajouter({ niveau: 'ok', document: 'lettre', message: `La lettre cite « ${offre.entreprise} ».` });
      }
      // D'autres entreprises de vos offres (reste d'une autre candidature ?). Celles de profil.md (vos
      // expériences) ne comptent pas.
      const p = profil ? normaliser(profil) : '';
      const actuelles = new Set(formes);
      const citees = new Set<string>();
      for (const autre of autresEntreprises) {
        const fs = formesEntreprise(autre);
        if (!fs.length || fs.some((f) => actuelles.has(f) || motEntier(p, f))) continue;
        if (fs.some((f) => motEntier(n, f))) citees.add(autre);
      }
      if (citees.size) {
        ajouter({
          niveau: 'erreur',
          document: 'lettre',
          message: `La lettre cite ${[...citees].slice(0, 3).map((c) => `« ${c} »`).join(', ')}, entreprise d’une autre de vos offres : reste d’une autre candidature ?`,
        });
      }
      // Longueur.
      const mots = texte.split(/\s+/).filter((m) => /[a-zà-ÿ]/i.test(m)).length;
      if (mots > MOTS_LETTRE_MAX) ajouter({ niveau: 'attention', document: 'lettre', message: `Lettre longue : environ ${mots} mots (${MOTS_LETTRE_MAX} au plus conseillés).` });
      // Date.
      if (/\\today\b/.test(tex)) {
        ajouter({ niveau: 'ok', document: 'lettre', message: 'Lettre datée automatiquement (\\today) : recompilez-la le jour de l’envoi.' });
      } else {
        const dates = datesEcrites(texte).sort();
        const derniere = dates.at(-1);
        if (derniere && ecartJours(derniere, aujourdhui) > LETTRE_ANCIENNE_JOURS) {
          ajouter({ niveau: 'attention', document: 'lettre', message: `La lettre est datée du ${derniere.split('-').reverse().join('/')} : mettez la date du jour.` });
        } else if (derniere) {
          ajouter({ niveau: 'ok', document: 'lettre', message: `Lettre datée du ${derniere.split('-').reverse().join('/')}.` });
        }
      }
    }

    if (type === 'cv' && profil) {
      // Coordonnées : au moins une adresse et le téléphone de profil.md doivent figurer sur le CV.
      const infos = extraireInfos(profil);
      const emails = infos.filter((i) => i.type === 'email').map((i) => i.valeur.toLowerCase());
      const tels = infos.filter((i) => i.type === 'telephone').map((i) => i.valeur.replace(/\D/g, '').slice(-9));
      const chiffres = texte.replace(/\D/g, '');
      if (emails.length && !emails.some((e) => texte.toLowerCase().includes(e))) {
        ajouter({ niveau: 'attention', document: 'cv', message: 'Aucune adresse e-mail de profil.md n’apparaît sur le CV : coordonnées à jour ?' });
      } else if (emails.length) {
        ajouter({ niveau: 'ok', document: 'cv', message: 'Adresse e-mail de profil.md présente sur le CV.' });
      }
      if (tels.length && !tels.some((t) => chiffres.includes(t))) {
        ajouter({ niveau: 'attention', document: 'cv', message: 'Le téléphone de profil.md n’apparaît pas sur le CV.' });
      }
    }
  }

  const ordre = { erreur: 0, attention: 1, info: 2, ok: 3 } as const;
  return res.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]);
}
