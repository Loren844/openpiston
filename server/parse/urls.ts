// URL canonique (clé de déduplication) et nom lisible du site.

/** Paramètres de suivi retirés de toutes les URL. */
const PARAMS_SUIVI = [
  /^utm_/i,
  /^mc_/i,
  /^_hs/i,
  /^(gclid|fbclid|msclkid|dclid|yclid|igshid)$/i,
  /^(trk|trkinfo|trackingid|refid|ref|referer|referrer|src|source|from|origin|origine)$/i,
  /^(lipi|midtoken|midsig|eid|otptoken|ebp|savesearchid|geoid)$/i,
  /^(currentjobid|originalsubdomain|alternatechannel|tk|vjs|advn|sjdu|acatk|pub|xkcb|from_|cmp|sid|campaign)$/i,
];

function estSuivi(nom: string): boolean {
  return PARAMS_SUIVI.some((re) => re.test(nom));
}

/** Extrait toutes les URL http(s) d'un texte (Markdown compris). */
export function extraireUrls(texte: string): string[] {
  const res: string[] = [];
  for (const m of texte.matchAll(/https?:\/\/[^\s<>()\[\]"'`|]+/gi)) {
    res.push(m[0].replace(/[.,;:!?»”’)]+$/u, ''));
  }
  return res;
}

/**
 * Liens d'une cellule « Sources » : `Site : URL ; Site : URL`, `[Site](URL)`, ou URL nues.
 * Le libellé est le texte qui précède l'URL depuis le lien précédent ; null s'il est vide.
 */
export function extraireLiens(texte: string): { site: string | null; url: string }[] {
  const res: { site: string | null; url: string }[] = [];
  let fin = 0;
  for (const m of texte.matchAll(/https?:\/\/[^\s<>()\[\]"'`|;]+/gi)) {
    const url = m[0].replace(/[.,;:!?»”’)]+$/u, '');
    const avant = texte.slice(fin, m.index);
    fin = (m.index ?? 0) + m[0].length;
    const md = avant.match(/\[([^\]]+)\]\($/);
    const libelle = (md ? md[1] : avant)
      .replace(/^[\s;,·|\-–—)>]+/, '')
      .replace(/[\s:;,·|(<\-–—]+$/, '')
      .trim();
    res.push({ site: libelle || null, url });
  }
  return res;
}

/**
 * URL canonique : https, hôte en minuscules sans `www.`, sans fragment,
 * sans paramètres de suivi, sans barre finale. Règles propres à quelques sites.
 * Retourne null si le texte n'est pas une URL http(s).
 */
export function urlCanonique(brute: string | null | undefined): string | null {
  if (!brute) return null;
  const texte = brute.trim().replace(/^<|>$/g, '');
  let u: URL;
  try {
    u = new URL(texte);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const hote = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^[a-z]{2}\.linkedin\.com$/, 'linkedin.com');
  let chemin = u.pathname;
  try {
    chemin = decodeURIComponent(chemin);
  } catch {
    /* pourcentage mal formé dans l'URL : on garde le chemin tel quel */
  }
  chemin = chemin.replace(/\/+$/, '') || '';
  const params = new URLSearchParams();

  if (hote === 'linkedin.com') {
    // /jobs/view/4491284786, /jobs/view/titre-de-l-offre-4491284786, ou ?currentJobId=…
    const id = chemin.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/)?.[1] ?? u.searchParams.get('currentJobId');
    if (id) return `https://linkedin.com/jobs/view/${id}`;
  }
  if (/(^|\.)indeed\.[a-z.]+$/.test(hote)) {
    const jk = u.searchParams.get('jk') ?? u.searchParams.get('vjk');
    if (jk) return `https://indeed.com/viewjob?jk=${jk.toLowerCase()}`;
  }
  if (hote === 'welcometothejungle.com') {
    // La langue (/fr/, /en/) ne change pas l'offre.
    chemin = chemin.replace(/^\/(fr|en|es|cs|sk)(?=\/)/, '');
    return `https://welcometothejungle.com${chemin}`;
  }

  const gardes = [...u.searchParams.entries()].filter(([k]) => !estSuivi(k)).sort(([a], [b]) => a.localeCompare(b));
  for (const [k, v] of gardes) params.append(k, v);
  const q = params.toString();
  return `https://${hote}${chemin}${q ? '?' + q : ''}`;
}

const SITES: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)welcometothejungle\.com$/, 'Welcome to the Jungle'],
  [/(^|\.)indeed\.[a-z.]+$/, 'Indeed'],
  [/(^|\.)hellowork\.com$/, 'HelloWork'],
  [/(^|\.)apec\.fr$/, 'APEC'],
  [/(^|\.)(francetravail\.fr|pole-emploi\.fr)$/, 'France Travail'],
  [/(^|\.)welovedevs\.com$/, 'WeLoveDevs'],
  [/(^|\.)greenhouse\.io$/, 'Greenhouse'],
  [/(^|\.)lever\.co$/, 'Lever'],
  [/(^|\.)myworkdayjobs\.com$/, 'Workday'],
  [/(^|\.)glassdoor\.[a-z.]+$/, 'Glassdoor'],
  [/(^|\.)jobteaser\.com$/, 'JobTeaser'],
  [/(^|\.)smartrecruiters\.com$/, 'SmartRecruiters'],
  [/(^|\.)teamtailor\.com$/, 'Teamtailor'],
];

/** Nom lisible du site d'après l'hôte ; sinon « Site <hôte> ». */
export function siteDepuisUrl(url: string): string {
  let hote: string;
  try {
    hote = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'Lien';
  }
  for (const [re, nom] of SITES) if (re.test(hote)) return nom;
  return `Site ${hote}`;
}
