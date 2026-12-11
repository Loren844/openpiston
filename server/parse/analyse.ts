// Expérience demandée et salaire : uniquement ce qui est écrit, avec l'extrait qui le prouve.
import type { InfoExperience, InfoSalaire, InfoTeletravail } from '../../shared/types.ts';

export interface TexteSource {
  texte: string | null;
  origine: NonNullable<InfoExperience['origine']>;
}

const RE_ANNEES =
  /(?:(?:au\s+moins|minimum|min\.?|plus\s+de|at\s+least)\s+)?(\d{1,2})\s*(?:\+\s*)?(?:(?:à|a|-|–|to)\s*\d{1,2}\s*)?(?:\+\s*)?(?:ans?|années?|years?|yrs?)\b/giu;
const RE_CONTEXTE_EXP = /exp[ée]rien|experience|expérimenté|seniorit/i;
const RE_QUALITATIF =
  /(exp[ée]rience\s+(?:significative|confirm[ée]e|solide|importante|r[ée]ussie|av[ée]r[ée]e|probante|approfondie)|forte\s+exp[ée]rience|(?<!\b(?:sources?|infos?|informations?|dates?|liens?|offres?|annonces?|publications?|url)\s+)confirm[ée](?:e|s|es|\(e\))?(?![a-zà-ÿ])|exp[ée]riment[ée]|\bsenior\b|\blead\b|\bexpert\b)/i;
const RE_JUNIOR = /\b(junior|d[ée]butant|jeune\s+dipl[ôo]m[ée]|premi[èe]re\s+exp[ée]rience|graduate|entry[-\s]level)\b/i;

/** Phrase qui contient la position donnée (bornée à ~220 caractères). */
function phraseAutour(texte: string, debut: number, fin: number): string {
  let a = debut;
  while (a > 0 && !/[.!?\n]/.test(texte[a - 1]) && debut - a < 160) a--;
  let b = fin;
  while (b < texte.length && !/[.!?\n]/.test(texte[b]) && b - fin < 160) b++;
  return texte.slice(a, b + (b < texte.length && /[.!?]/.test(texte[b]) ? 1 : 0)).trim();
}

function analyserChiffre(src: TexteSource): InfoExperience | null {
  const texte = src.texte;
  if (!texte) return null;
  // 1. Durées chiffrées liées à l'expérience.
  let max: number | null = null;
  let extrait: string | null = null;
  for (const m of texte.matchAll(RE_ANNEES)) {
    const debut = m.index ?? 0;
    const avant = texte.slice(Math.max(0, debut - 6), debut);
    if (/bac\s*\+\s*$/i.test(avant) || /\+\s*$/.test(avant)) continue; // « Bac+5 »
    const contexte = texte.slice(Math.max(0, debut - 90), debut + m[0].length + 90);
    if (src.origine !== 'motif' && !RE_CONTEXTE_EXP.test(contexte)) continue;
    const n = parseInt(m[1], 10);
    if (Number.isNaN(n) || n > 30) continue;
    if (max === null || n > max) {
      max = n;
      extrait = phraseAutour(texte, debut, debut + m[0].length);
    }
  }
  if (max !== null) {
    return { niveau: max > 2 ? 'alerte' : 'ok', annees: max, extrait, origine: src.origine };
  }
  return null;
}

function analyserFormulation(src: TexteSource): InfoExperience | null {
  const texte = src.texte;
  if (!texte) return null;
  // 2. Formulations qualitatives.
  const q = texte.match(RE_QUALITATIF);
  if (q && q.index !== undefined) {
    return { niveau: 'a_verifier', annees: null, extrait: phraseAutour(texte, q.index, q.index + q[0].length), origine: src.origine };
  }
  const j = texte.match(RE_JUNIOR);
  if (j && j.index !== undefined) {
    return { niveau: 'ok', annees: null, extrait: phraseAutour(texte, j.index, j.index + j[0].length), origine: src.origine };
  }
  return null;
}

/**
 * Une durée chiffrée, dans n'importe quelle source, l'emporte sur une formulation vague.
 * À égalité, l'ordre des sources décide (fiche, annonce, intitulé, motif).
 */
export function analyserExperience(sources: TexteSource[]): InfoExperience {
  for (const analyse of [analyserChiffre, analyserFormulation]) {
    for (const s of sources) {
      const r = analyse(s);
      if (r) return r;
    }
  }
  return { niveau: 'non_indique', annees: null, extrait: null, origine: null };
}

const RE_MONTANT = /(\d{2,3}(?:[\s  .]?\d{3})?\s?(?:k\s?€|k€|keur|€|euros?)|\d{2,3}\s?k\b)/i;
const RE_CONTEXTE_SALAIRE = /salaire|r[ée]mun[ée]ration|brut|annuel|\/\s?an\b|par an|k€|package/i;

/** Salaire : champ ou section de la fiche, sinon une ligne de l'annonce qui affiche un montant. */
export function analyserSalaire(champFiche: string | null, texteAnnonce: string | null): InfoSalaire {
  if (champFiche) return { texte: champFiche, origine: 'fiche' };
  if (texteAnnonce) {
    for (const ligne of texteAnnonce.split(/\n/)) {
      if (RE_MONTANT.test(ligne) && RE_CONTEXTE_SALAIRE.test(ligne) && !/milliards?|millions?/i.test(ligne)) {
        return { texte: ligne.trim().replace(/^[-*]\s*/, '').slice(0, 220), origine: 'annonce' };
      }
    }
  }
  return { texte: null, origine: null };
}

export interface SourceTeletravail {
  texte: string | null;
  origine: NonNullable<InfoTeletravail['origine']>;
}

const RE_TT_NON_INDIQUE = /t[ée]l[ée]travail\s*:?\s*non\s+(?:pr[ée]cis[ée]|indiqu[ée]|renseign[ée]|communiqu[ée]|sp[ée]cifi[ée])/gi;
const RE_PRESENTIEL_STRICT =
  /\b(?:pas\s+de\s+(?:t[ée]l[ée]travail|remote)|sans\s+(?:t[ée]l[ée]travail|remote)|aucun\s+(?:t[ée]l[ée]travail|remote)|non\s+[ée]ligible\s+au\s+t[ée]l[ée]travail|t[ée]l[ée]travail\s*(?::\s*)?(?:non|impossible|exclu|interdit)\b|no\s+remote|100\s*%\s*pr[ée]sentiel|pr[ée]sentiel\s+(?:uniquement|obligatoire|int[ée]gral|complet)|sur\s+site\s+uniquement|on[-\s]?site\s+only|full\s+on[-\s]?site)\b/i;
const RE_HYBRIDE_EXPLICITE =
  /\b(?:(?:mode|travail|organisation|rythme|format|poste|politique|fonctionnement)\s+hybride|en\s+hybride|hybrid\s+(?:work|mode|role|position)|t[ée]l[ée]travail\s+(?:partiel|possible|ponctuel|occasionnel|flexible|autoris[ée]|envisageable|r[ée]gulier|hybride)|remote\s+partiel|partial\s+remote|\d\s*(?:[àa-]\s*\d\s*)?j(?:ours?)?(?:\s*\/\s*sem(?:aine)?|\s+par\s+semaine)?\s+(?:de\s+|en\s+)?(?:t[ée]l[ée]travail|remote)|(?:t[ée]l[ée]travail|remote)\s*:?\s*(?:jusqu['’][àa]\s+)?\d\s*(?:[àa-]\s*\d\s*)?j(?:ours?)?)\b/i;
const RE_HYBRIDE_CHAMP = /\bhybride?\b/i;
const RE_FULL_REMOTE =
  /\b(?:full[\s-]?remote|fully\s+remote|100\s*%\s*(?:t[ée]l[ée]travail|remote|[àa]\s+distance)|t[ée]l[ée]travail\s+(?:total|complet|int[ée]gral|permanent)|enti[èe]rement\s+[àa]\s+distance)\b/i;
const RE_SUR_SITE = /\b(?:sur\s+site|pr[ée]sentiel|on[-\s]?site)\b/i;
const RE_LIEU_REMOTE = /^\s*(?:t[ée]l[ée]travail|remote|[àa]\s+distance)\s*$/i;

/** Mode de travail (télétravail, hybride, présentiel) : uniquement ce qui est explicitement écrit. */
export function analyserTeletravail(sources: SourceTeletravail[]): InfoTeletravail {
  for (const s of sources) {
    if (!s.texte) continue;
    const texte = s.texte.replace(RE_TT_NON_INDIQUE, ' ');
    const strict = texte.match(RE_PRESENTIEL_STRICT);
    if (strict && strict.index !== undefined) {
      return { mode: 'presentiel', extrait: phraseAutour(texte, strict.index, strict.index + strict[0].length), origine: s.origine };
    }
    const hybride = texte.match(RE_HYBRIDE_EXPLICITE) ?? (s.origine === 'lieu' || s.origine === 'fiche' ? texte.match(RE_HYBRIDE_CHAMP) : null);
    if (hybride && hybride.index !== undefined) {
      return { mode: 'hybride', extrait: phraseAutour(texte, hybride.index, hybride.index + hybride[0].length), origine: s.origine };
    }
    const remote = texte.match(RE_FULL_REMOTE);
    if (remote && remote.index !== undefined) {
      return { mode: 'teletravail', extrait: phraseAutour(texte, remote.index, remote.index + remote[0].length), origine: s.origine };
    }
    if (s.origine === 'lieu' || s.origine === 'fiche') {
      if (RE_LIEU_REMOTE.test(texte)) {
        return { mode: 'teletravail', extrait: s.texte.trim(), origine: s.origine };
      }
      const surSite = texte.match(RE_SUR_SITE);
      if (surSite && surSite.index !== undefined) {
        return { mode: 'presentiel', extrait: phraseAutour(texte, surSite.index, surSite.index + surSite[0].length), origine: s.origine };
      }
    }
  }
  return { mode: 'non_indique', extrait: null, origine: null };
}
