// Agenda : entretiens, tests techniques avec échéance, relances et contacts à reprendre, rangés par jour.
import type { Contact, Entretien, Offre, TestTechnique } from '@shared/types';
import { ajouterJours, aujourdhui } from './format';

export interface EvenementAgenda {
  cle: string;
  date: string;
  heure: string | null;
  type: 'entretien' | 'test' | 'relance' | 'contact';
  /** Offre de l'entretien, du test ou de la relance (absente pour un contact). */
  offre?: Offre;
  entretien?: Entretien;
  test?: TestTechnique;
  contact?: Contact;
}

/** Entretiens, échéances de tests techniques, relances et prises de contact prévues, par date puis heure (sans heure : en tête de journée). */
export function evenementsAgenda(offres: Offre[], contacts: Contact[] = []): EvenementAgenda[] {
  const res: EvenementAgenda[] = [];
  for (const o of offres) {
    for (const e of o.suivi.entretiens) res.push({ cle: `${o.id}.${e.id}`, date: e.date, heure: e.heure, type: 'entretien', offre: o, entretien: e });
    if (o.statut !== 'ecartee') {
      for (const t of o.suivi.tests ?? []) {
        if (t.echeance) res.push({ cle: `${o.id}.${t.id}`, date: t.echeance, heure: null, type: 'test', offre: o, test: t });
      }
    }
    if (o.suivi.relance && o.statut !== 'ecartee') res.push({ cle: `${o.id}.relance`, date: o.suivi.relance, heure: null, type: 'relance', offre: o });
  }
  for (const c of contacts) if (c.aRecontacter) res.push({ cle: `${c.id}.contact`, date: c.aRecontacter, heure: null, type: 'contact', contact: c });
  return res.sort((a, b) => a.date.localeCompare(b.date) || (a.heure ?? '').localeCompare(b.heure ?? '') || a.cle.localeCompare(b.cle));
}

export interface SectionsAgenda {
  /** Relances, prises de contact et tests non rendus dont la date est passée, et entretiens passés sans compte rendu (30 derniers jours). */
  enRetard: EvenementAgenda[];
  aujourdhui: EvenementAgenda[];
  /** Les 7 jours qui suivent aujourd'hui. */
  semaine: EvenementAgenda[];
  plusTard: EvenementAgenda[];
  /** Entretiens des 30 derniers jours avec un compte rendu, et tests rendus/corrigés des 30 derniers jours. */
  passes: EvenementAgenda[];
}

export function sectionsAgenda(evenements: EvenementAgenda[], jour = aujourdhui()): SectionsAgenda {
  const dans7 = ajouterJours(jour, 7);
  const ilYa30 = ajouterJours(jour, -30);
  const s: SectionsAgenda = { enRetard: [], aujourdhui: [], semaine: [], plusTard: [], passes: [] };
  for (const e of evenements) {
    if (e.date === jour) s.aujourdhui.push(e);
    else if (e.date > jour) (e.date <= dans7 ? s.semaine : s.plusTard).push(e);
    else if (e.type === 'entretien') {
      if (e.date >= ilYa30) (e.entretien!.compteRendu ? s.passes : s.enRetard).push(e);
    } else if (e.type === 'test') {
      const fini = e.test!.statut === 'rendu' || e.test!.statut === 'corrige';
      if (!fini) s.enRetard.push(e);
      else if (e.date >= ilYa30) s.passes.push(e);
    } else {
      s.enRetard.push(e);
    }
  }
  s.passes.reverse();
  return s;
}

/** Regroupe des événements par jour, dans l'ordre reçu. */
export function parJour(evenements: EvenementAgenda[]): [string, EvenementAgenda[]][] {
  const m = new Map<string, EvenementAgenda[]>();
  for (const e of evenements) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  return [...m];
}
