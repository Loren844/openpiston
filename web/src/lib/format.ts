// Mise en forme française. Toute valeur absente s'affiche « non indiqué ».
export const NON_INDIQUE = 'non indiqué';

const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const FORMAT_DATE_COURT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const FORMAT_DATE_HEURE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

/** AAAA-MM-JJ → « 7 déc. 2026 ». */
export function dateFr(iso: string | null | undefined, court = false): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso);
  if (Number.isNaN(d.getTime())) return null;
  return (court ? FORMAT_DATE_COURT : FORMAT_DATE).format(d);
}

export function dateHeureFr(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : FORMAT_DATE_HEURE.format(d);
}

export function pourcentage(n: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((n / total) * 100)} %`;
}

export function pluriel(n: number, un: string, plusieurs = un + 's'): string {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

/** Lundi (AAAA-MM-JJ) de la semaine ISO d'une date. */
export function lundi(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function ajouterJours(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
