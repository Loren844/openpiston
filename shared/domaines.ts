// Domaines d'e-mail (v7) : partagés entre le rattachement des messages (serveur) et le filtre Gmail généré
// (interface). Un domaine « générique » (messagerie personnelle, plateforme de recrutement, outil transverse)
// n'identifie pas une entreprise.

export const DOMAINES_GENERIQUES = new Set([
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

/** Extrait la racine du domaine d'une adresse e-mail ou d'un hôte (ex. `jobs.airbus.com` → `airbus`). */
export function extraireDomaineSignificatif(emailOuHote: string): { complet: string; racine: string } | null {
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

export function extraireHoteUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}
