// Abonnement calendrier (v7.4), dans /data/calendrier.json : un jeton secret qui ouvre, sans mot de passe, le flux
// iCalendar de l'agenda à une seule adresse (/cal/<jeton>.ics). Le téléphone relit ce flux tout seul tant qu'il peut
// joindre OpenPiston (réseau local ou VPN). Le jeton se régénère (l'ancienne adresse cesse aussitôt de marcher) ou se
// désactive. Comme imap.json, ce fichier est un secret : il n'entre jamais dans les sauvegardes .zip.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { StockJson, estObjet } from './stockage.ts';

export const FICHIER_CALENDRIER = 'calendrier.json';
const RE_JETON = /^[A-Za-z0-9_-]{43}$/;

interface DonneesCalendrier {
  jeton: string | null;
  /** Rappels (VALARM) : entretiens 1 h avant, autres événements à 9 h le jour même. */
  rappels: boolean;
}

function relire(brut: unknown): DonneesCalendrier {
  if (!estObjet(brut)) throw new Error('objet attendu');
  const { jeton, rappels } = brut;
  if (jeton !== null && (typeof jeton !== 'string' || !RE_JETON.test(jeton))) throw new Error('jeton invalide');
  if (typeof rappels !== 'boolean') throw new Error('rappels invalide');
  return { jeton, rappels };
}

const empreinte = (t: string) => createHash('sha256').update(t).digest();

export class Calendrier extends StockJson<DonneesCalendrier> {
  constructor(dossier: string) {
    super(dossier, FICHIER_CALENDRIER, 'calendrier', () => ({ jeton: null, rappels: true }), relire, 'abonnement calendrier désactivé');
  }

  /** Crée un nouveau jeton (256 bits) ; l'ancien, s'il existait, ne marche plus. */
  regenerer(): string {
    const d = this.modifiables();
    const jeton = randomBytes(32).toString('base64url');
    this.ecrire({ ...d, jeton });
    return jeton;
  }

  desactiver(): void {
    this.ecrire({ ...this.modifiables(), jeton: null });
  }

  definirRappels(rappels: boolean): void {
    this.ecrire({ ...this.modifiables(), rappels });
  }

  /** Vrai si `saisi` est le jeton actif (comparaison en temps constant). */
  verifier(saisi: string): boolean {
    const jeton = this.donnees.jeton;
    if (!jeton || this.erreur || !RE_JETON.test(saisi)) return false;
    return timingSafeEqual(empreinte(saisi), empreinte(jeton));
  }
}
