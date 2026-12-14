// Export de l'agenda au format iCalendar (.ics) : entretiens, tests techniques, relances et contacts à reprendre, à importer dans un calendrier.
// Fichier téléchargé par vous ; aucun service de calendrier n'est appelé.
import { LIBELLES_ENTRETIEN, LIBELLES_STATUT_TEST, LIBELLES_TEST, type Contact, type Offre } from '../shared/types.ts';

/** Échappe un texte iCalendar (RFC 5545 §3.3.11). */
export function echapperIcs(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Coupe une ligne à 75 octets, suite précédée d'une espace (RFC 5545 §3.1), sans couper un caractère UTF-8. */
export function plierIcs(ligne: string): string {
  const morceaux: string[] = [];
  let courant = '';
  let octets = 0;
  for (const c of ligne) {
    const n = Buffer.byteLength(c);
    if (octets + n > (morceaux.length ? 74 : 75)) {
      morceaux.push(courant);
      courant = '';
      octets = 0;
    }
    courant += c;
    octets += n;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

const compact = (date: string) => date.replace(/-/g, '');
function lendemain(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function horodatageUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface OptionsIcs {
  /** Flux relu par un calendrier abonné (ajoute l'intervalle de rafraîchissement). */
  abonnement?: boolean;
  /** Ajoute des rappels : entretien 1 h avant (9 h s'il n'a pas d'heure), test, relance et contact à 9 h le jour même. */
  rappels?: boolean;
}

const titreOffre = (o: Offre) => `${o.poste ?? 'poste non indiqué'} — ${o.entreprise ?? 'entreprise non indiquée'}`;

/**
 * Entretiens (heure locale « flottante » si l'heure est connue, sinon toute la journée), échéances de tests techniques,
 * relances prévues et contacts à reprendre (journée entière), depuis `depuis` (AAAA-MM-JJ).
 * Identifiants stables : réimporter met à jour au lieu de dupliquer.
 */
export function genererIcs(offres: Offre[], depuis: string, maintenant = new Date(), contacts: Contact[] = [], options: OptionsIcs = {}): string {
  const l: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenPiston//Agenda de recherche d’emploi//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:OpenPiston'];
  // Flux d'abonnement : le calendrier le relit tout seul (toutes les heures s'il suit la consigne).
  if (options.abonnement) l.push('REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H');
  const stamp = horodatageUtc(maintenant);
  /** Rappel affiché par le calendrier : `declencheur` relatif au début de l'événement. */
  const rappel = (declencheur: string, texte: string) => {
    if (options.rappels) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${declencheur}`, `DESCRIPTION:${echapperIcs(texte)}`, 'END:VALARM');
  };
  for (const o of offres) {
    for (const e of o.suivi.entretiens) {
      if (e.date < depuis) continue;
      l.push('BEGIN:VEVENT', `UID:${o.id}.${e.id}@openpiston`, `DTSTAMP:${stamp}`);
      if (e.heure) {
        const debut = `${compact(e.date)}T${e.heure.replace(':', '')}00`;
        l.push(`DTSTART:${debut}`, 'DURATION:PT1H');
      } else {
        l.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(lendemain(e.date))}`);
      }
      l.push(`SUMMARY:${echapperIcs(`Entretien ${LIBELLES_ENTRETIEN[e.type].toLowerCase()} — ${titreOffre(o)}`)}`);
      if (e.lieu) l.push(`LOCATION:${echapperIcs(e.lieu)}`);
      const description = [e.interlocuteurs && `Interlocuteurs : ${e.interlocuteurs}`, e.preparation && `Préparation :\n${e.preparation}`].filter(Boolean).join('\n\n');
      if (description) l.push(`DESCRIPTION:${echapperIcs(description)}`);
      rappel(e.heure ? '-PT1H' : 'PT9H', `Entretien — ${titreOffre(o)}`);
      l.push('END:VEVENT');
    }
    if (o.statut !== 'ecartee') {
      for (const t of o.suivi.tests ?? []) {
        if (!t.echeance || t.echeance < depuis) continue;
        l.push(
          'BEGIN:VEVENT',
          `UID:${o.id}.${t.id}@openpiston`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${compact(t.echeance)}`,
          `DTEND;VALUE=DATE:${compact(lendemain(t.echeance))}`,
          `SUMMARY:${echapperIcs(`Test (${LIBELLES_TEST[t.type].toLowerCase()}) — ${t.titre} · ${o.entreprise ?? 'entreprise non indiquée'}`)}`,
        );
        const descTest = [
          `Statut : ${LIBELLES_STATUT_TEST[t.statut]}`,
          t.lien && `Lien : ${t.lien}`,
          t.notes && `Notes :\n${t.notes}`,
        ]
          .filter(Boolean)
          .join('\n\n');
        if (descTest) l.push(`DESCRIPTION:${echapperIcs(descTest)}`);
        if (t.statut !== 'rendu' && t.statut !== 'corrige') rappel('PT9H', `Test à rendre — ${t.titre}`);
        l.push('END:VEVENT');
      }
    }
    const r = o.suivi.relance;
    if (r && r >= depuis && o.statut !== 'ecartee') {
      l.push(
        'BEGIN:VEVENT',
        `UID:${o.id}.relance@openpiston`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compact(r)}`,
        `DTEND;VALUE=DATE:${compact(lendemain(r))}`,
        `SUMMARY:${echapperIcs(`Relancer — ${titreOffre(o)}`)}`,
        'TRANSP:TRANSPARENT',
      );
      rappel('PT9H', `Relancer — ${titreOffre(o)}`);
      l.push('END:VEVENT');
    }
  }
  for (const c of contacts) {
    if (!c.aRecontacter || c.aRecontacter < depuis) continue;
    l.push(
      'BEGIN:VEVENT',
      `UID:${c.id}.recontacter@openpiston`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(c.aRecontacter)}`,
      `DTEND;VALUE=DATE:${compact(lendemain(c.aRecontacter))}`,
      `SUMMARY:${echapperIcs(`Reprendre contact — ${c.nom}${c.entreprise ? ` (${c.entreprise})` : ''}`)}`,
      'TRANSP:TRANSPARENT',
    );
    rappel('PT9H', `Reprendre contact — ${c.nom}`);
    l.push('END:VEVENT');
  }
  l.push('END:VCALENDAR');
  return l.map(plierIcs).join('\r\n') + '\r\n';
}
