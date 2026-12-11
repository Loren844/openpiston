// Authentification par mot de passe unique et cookie de session signé (HMAC-SHA256).
// Sans état côté serveur : le cookie contient sa date d'expiration et sa signature.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const NOM_COOKIE = 'openpiston_session';
/** Cookie de l'ancien nom (« Veille ») : encore accepté, pour ne pas devoir se reconnecter après le renommage. */
export const ANCIEN_COOKIE = 'veille_session';

function egaliteConstante(a: string | Buffer, b: string | Buffer): boolean {
  // On compare des empreintes de même longueur pour ne rien révéler de la longueur.
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function verifierMotDePasse(saisi: unknown, attendu: string): boolean {
  return typeof saisi === 'string' && egaliteConstante(saisi, attendu);
}

function signer(charge: string, secret: Buffer): string {
  return createHmac('sha256', secret).update(charge).digest('base64url');
}

export function creerJeton(secret: Buffer, dureeMs: number, maintenant = Date.now()): string {
  const exp = String(maintenant + dureeMs);
  return `${exp}.${signer(`v1.${exp}`, secret)}`;
}

export function jetonValide(jeton: string | undefined, secret: Buffer, maintenant = Date.now()): boolean {
  if (!jeton) return false;
  const [exp, sig, ...reste] = jeton.split('.');
  if (!exp || !sig || reste.length || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < maintenant) return false;
  return egaliteConstante(sig, signer(`v1.${exp}`, secret));
}

/** Limiteur d'essais : au-delà de `max` échecs dans la fenêtre, l'adresse est bloquée jusqu'à la fin de la fenêtre. */
export class LimiteurEssais {
  private echecs = new Map<string, number[]>();
  constructor(
    private max = 5,
    private fenetreMs = 15 * 60_000,
  ) {}

  bloque(cle: string, maintenant = Date.now()): number {
    const l = (this.echecs.get(cle) ?? []).filter((t) => maintenant - t < this.fenetreMs);
    if (l.length) this.echecs.set(cle, l);
    else this.echecs.delete(cle);
    return l.length >= this.max ? Math.ceil((l[0] + this.fenetreMs - maintenant) / 1000) : 0;
  }

  echec(cle: string, maintenant = Date.now()) {
    const l = this.echecs.get(cle) ?? [];
    l.push(maintenant);
    this.echecs.set(cle, l);
  }

  reussite(cle: string) {
    this.echecs.delete(cle);
  }
}
