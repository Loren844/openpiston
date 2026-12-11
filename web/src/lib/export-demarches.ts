// Export client-side des démarches (CSV et Markdown) sur une période choisie.
// Fonctions pures : aucune donnée inventée, protection contre l'injection de formules tableur.
import { LIBELLES_MODE_TRAVAIL, type Offre, type Statut } from '@shared/types';
import { dateFr } from './format';
import { etapeAtteinte, libelleStatut } from './statuts';

const REPONSES: Statut[] = ['entretien', 'offre', 'refus'];
const RE_FORMULE = /^[=+\-@\t\r]/;

export interface OptionsFiltreDemarches {
  du?: string;
  au?: string;
  /** Si true (par défaut), ne garde que les candidatures effectivement envoyées (statut >= candidature_faite). */
  envoyeesSeulement?: boolean;
}

/** Date de référence d'une démarche : date d'envoi en priorité, sinon date de digest/fiche/ajout. */
export function dateReferenceDemarche(o: Offre): string | null {
  return o.suivi.dateCandidature ?? o.dateDigest ?? o.fiche?.date ?? (o.manuelle ? o.manuelle.ajouteeLe.slice(0, 10) : null);
}

/** Filtre et trie les offres à inclure dans un export de démarches (les écartées sont toujours exclues). */
export function filtrerDemarches(offres: Offre[], opts: OptionsFiltreDemarches = {}): Offre[] {
  const minEtape = opts.envoyeesSeulement === false ? 1 : 2;
  const du = opts.du?.trim() || '';
  const au = opts.au?.trim() || '';
  return offres
    .filter((o) => {
      if (o.statut === 'ecartee') return false;
      if (etapeAtteinte(o.statut) < minEtape) return false;
      if (du || au) {
        const d = dateReferenceDemarche(o);
        if (!d) return false;
        if (du && d < du) return false;
        if (au && d > au) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const da = dateReferenceDemarche(a) ?? '';
      const db = dateReferenceDemarche(b) ?? '';
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return db.localeCompare(da);
      }
      const ea = a.entreprise ?? '';
      const eb = b.entreprise ?? '';
      if (ea !== eb) return ea.localeCompare(eb, 'fr');
      return (a.poste ?? '').localeCompare(b.poste ?? '', 'fr');
    });
}

function echapperCelluleCsv(valeur: string): string {
  const propre = RE_FORMULE.test(valeur) ? `'${valeur}` : valeur;
  if (/[;"\r\n]/.test(propre)) return `"${propre.replace(/"/g, '""')}"`;
  return propre;
}

function resumeOrigine(o: Offre): string {
  if (o.sources.length > 0) return o.sources.map((s) => s.site).join(', ');
  if (o.manuelle) return 'Ajoutée manuellement';
  return '';
}

function resumeEntretiens(o: Offre): string {
  return o.suivi.entretiens
    .map((e) => [e.date, e.type].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' · ');
}

function resumeRelance(o: Offre): string {
  return o.suivi.relance ?? '';
}

function nettoyerNotes(notes: string): string {
  return notes.trim().replace(/\r?\n+/g, ' · ');
}

/** Exporte une liste d'offres en CSV UTF-8 avec BOM et séparateur « ; » (Excel / LibreOffice FR). */
export function exporterCsv(offres: Offre[]): string {
  const entetes = ['Date', 'Entreprise', 'Poste', 'Lieu', 'Contrat', 'Mode de travail', 'Statut', 'Sources', 'Entretiens', 'Relance', 'Notes'];
  const lignes = [
    entetes.map(echapperCelluleCsv).join(';'),
    ...offres.map((o) =>
      [
        dateReferenceDemarche(o) ?? '',
        o.entreprise ?? '',
        o.poste ?? '',
        o.lieu ?? o.ville ?? '',
        o.contrat ?? '',
        o.teletravail.mode === 'non_indique' ? '' : LIBELLES_MODE_TRAVAIL[o.teletravail.mode],
        libelleStatut(o.statut),
        resumeOrigine(o),
        resumeEntretiens(o),
        resumeRelance(o),
        nettoyerNotes(o.suivi.notes),
      ]
        .map(echapperCelluleCsv)
        .join(';'),
    ),
  ];
  return `\uFEFF${lignes.join('\r\n')}\r\n`;
}

function echapperCelluleMd(valeur: string): string {
  return valeur.replace(/\|/g, '\\|').replace(/\r?\n+/g, ' · ').trim();
}

/** Exporte un récapitulatif lisible en Markdown (bilan + tableau). */
export function exporterMarkdown(offres: Offre[], opts: { du?: string; au?: string } = {}): string {
  const du = opts.du?.trim();
  const au = opts.au?.trim();
  const lignes: string[] = ['# Bilan des démarches', ''];

  if (du && au) lignes.push(`Période : du ${dateFr(du) ?? du} au ${dateFr(au) ?? au}`, '');
  else if (du) lignes.push(`Période : à partir du ${dateFr(du) ?? du}`, '');
  else if (au) lignes.push(`Période : jusqu’au ${dateFr(au) ?? au}`, '');

  const postulees = offres.filter((o) => etapeAtteinte(o.statut) >= 2);
  const reponses = postulees.filter((o) => REPONSES.includes(o.statut));
  const entretiens = postulees.filter((o) => etapeAtteinte(o.statut) >= 3);
  const propositions = postulees.filter((o) => o.statut === 'offre');

  lignes.push(
    `- **Démarches listées** : ${offres.length}`,
    `- **Candidatures envoyées** : ${postulees.length}`,
    `- **Réponses reçues** : ${reponses.length}`,
    `- **Entretiens** : ${entretiens.length}`,
  );
  if (propositions.length > 0) lignes.push(`- **Offres reçues** : ${propositions.length}`);
  lignes.push('');

  if (offres.length === 0) {
    lignes.push('_Aucune démarche sur cette période._', '');
    return lignes.join('\n');
  }

  lignes.push(
    '| Date | Entreprise | Poste | Lieu | Contrat | Statut | Entretiens | Notes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const o of offres) {
    const d = dateReferenceDemarche(o);
    const cellules = [
      d ? (dateFr(d) ?? d) : 'non indiqué',
      o.entreprise ?? 'non indiqué',
      o.poste ?? 'non indiqué',
      o.lieu ?? o.ville ?? 'non indiqué',
      o.contrat ?? 'non indiqué',
      libelleStatut(o.statut),
      resumeEntretiens(o) || '—',
      nettoyerNotes(o.suivi.notes) || '—',
    ].map(echapperCelluleMd);
    lignes.push(`| ${cellules.join(' | ')} |`);
  }
  lignes.push('');
  return lignes.join('\n');
}
