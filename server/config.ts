// Configuration lue dans l'environnement. Aucun secret n'a de valeur par défaut.
import { randomBytes } from 'node:crypto';
import { validerConfigImap, type ConfigImapStockee } from './mails.ts';

export interface Config {
  motDePasse: string;
  secretSession: Buffer;
  /** true si le secret de session est éphémère (déconnexion à chaque redémarrage). */
  secretEphemere: boolean;
  depot: string;
  donnees: string;
  hote: string;
  port: number;
  webDir: string;
  /** Données géographiques préparées à la construction (villes de GeoNames). */
  geoDir: string;
  surveillancePolling: boolean;
  dureeSessionJours: number;
  /** Adresse HTTPS du dépôt à cloner si le dossier est vide (aucun identifiant dans l'URL). */
  urlGit: string | null;
  brancheGit: string;
  /** Synchronisation automatique toutes les N minutes (0 = désactivée). */
  synchroMinutes: number;
  /** Bouton « Envoyer sur GitHub » de l'éditeur (OPENPISTON_PUSH_MANUEL=oui). Jamais de push automatique. */
  pushManuel: boolean;
  /** Auteur des commits de l'éditeur. */
  identiteGit: { nom: string; email: string };
  /** Configuration IMAP lecture seule optionnelle via variables d'environnement. */
  imap?: ConfigImapStockee | null;
  /** Variables encore nommées VEILLE_… (ancien nom de l'application), acceptées mais à renommer. */
  anciennesVariables: string[];
}

/**
 * L'application s'appelait « Veille » : les variables VEILLE_… restent acceptées quand la variable
 * OPENPISTON_… correspondante est absente, pour qu'une installation existante continue de démarrer.
 */
export function avecAnciensNoms(env: NodeJS.ProcessEnv): { env: NodeJS.ProcessEnv; anciennes: string[] } {
  const res: NodeJS.ProcessEnv = { ...env };
  const anciennes: string[] = [];
  for (const [cle, valeur] of Object.entries(env)) {
    if (!cle.startsWith('VEILLE_')) continue;
    const nouvelle = `OPENPISTON_${cle.slice('VEILLE_'.length)}`;
    if (res[nouvelle] === undefined) {
      res[nouvelle] = valeur;
      anciennes.push(cle);
    }
  }
  return { env: res, anciennes: anciennes.sort() };
}

export function lireConfig(brut: NodeJS.ProcessEnv = process.env): Config {
  const { env, anciennes } = avecAnciensNoms(brut);
  const motDePasse = env.OPENPISTON_PASSWORD ?? '';
  if (motDePasse.length < 8) {
    throw new Error(
      'OPENPISTON_PASSWORD est absent ou fait moins de 8 caractères. Définissez-le dans le fichier .env (voir README).',
    );
  }
  const urlGit = (env.OPENPISTON_GIT_URL ?? '').trim() || null;
  if (urlGit) {
    let u: URL;
    try {
      u = new URL(urlGit);
    } catch {
      throw new Error(`OPENPISTON_GIT_URL n'est pas une adresse valide : ${urlGit}`);
    }
    if (u.protocol !== 'https:') throw new Error('OPENPISTON_GIT_URL doit commencer par https://');
    // Un jeton dans l'URL finirait écrit en clair dans .git/config : il passe par GIT_TOKEN.
    if (u.username || u.password) throw new Error('OPENPISTON_GIT_URL ne doit contenir aucun identifiant : mettez le jeton dans GIT_TOKEN.');
  }
  const branche = (env.OPENPISTON_GIT_BRANCHE ?? 'main').trim() || 'main';
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,100}$/.test(branche)) throw new Error(`OPENPISTON_GIT_BRANCHE invalide : ${branche}`);
  const synchroMinutes = Number(env.OPENPISTON_SYNCHRO_MINUTES ?? 0);
  if (!Number.isFinite(synchroMinutes) || synchroMinutes < 0) throw new Error('OPENPISTON_SYNCHRO_MINUTES doit être un nombre de minutes (0 pour désactiver).');
  const nomGit = (env.OPENPISTON_GIT_NOM ?? '').trim() || 'OpenPiston (éditeur du dashboard)';
  const emailGit = (env.OPENPISTON_GIT_EMAIL ?? '').trim() || 'openpiston@localhost';
  if (nomGit.length > 100 || /[<>\n\r]/.test(nomGit)) throw new Error('OPENPISTON_GIT_NOM invalide.');
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(emailGit)) throw new Error('OPENPISTON_GIT_EMAIL invalide.');

  let imap: ConfigImapStockee | null = null;
  const imapUser = (env.OPENPISTON_IMAP_USER ?? '').trim();
  const imapPass = (env.OPENPISTON_IMAP_PASSWORD ?? '').trim();
  if (imapUser || imapPass) {
    if (!imapUser || !imapPass) {
      throw new Error('OPENPISTON_IMAP_USER et OPENPISTON_IMAP_PASSWORD doivent être définis ensemble.');
    }
    imap = validerConfigImap(
      {
        hote: (env.OPENPISTON_IMAP_HOST ?? 'imap.gmail.com').trim(),
        port: Number(env.OPENPISTON_IMAP_PORT ?? 993),
        utilisateur: imapUser,
        motDePasse: imapPass,
        dossier: (env.OPENPISTON_IMAP_FOLDER ?? 'OpenPiston').trim() || 'OpenPiston',
        synchroMinutes: env.OPENPISTON_IMAP_SYNCHRO_MINUTES !== undefined ? Number(env.OPENPISTON_IMAP_SYNCHRO_MINUTES) : 15,
      },
      null,
      true,
    );
  }

  const secret = env.OPENPISTON_SESSION_SECRET;
  return {
    motDePasse,
    secretSession: secret && secret.length >= 32 ? Buffer.from(secret) : randomBytes(32),
    secretEphemere: !(secret && secret.length >= 32),
    depot: env.OPENPISTON_REPO ?? '/repo',
    donnees: env.OPENPISTON_DATA ?? '/data',
    hote: env.OPENPISTON_HOST ?? '0.0.0.0',
    port: Number(env.OPENPISTON_PORT ?? 8080),
    webDir: env.OPENPISTON_WEB_DIR ?? new URL('./web', import.meta.url).pathname,
    // dist/geo à côté de dist/server.mjs ; depuis les sources (server/config.ts), le même dossier.
    geoDir: env.OPENPISTON_GEO_DIR ?? new URL('../dist/geo', import.meta.url).pathname,
    surveillancePolling: env.OPENPISTON_WATCH_POLLING === '1',
    dureeSessionJours: Number(env.OPENPISTON_SESSION_DAYS ?? 30),
    urlGit,
    brancheGit: branche,
    // Au moins 5 minutes entre deux synchronisations automatiques.
    synchroMinutes: synchroMinutes === 0 ? 0 : Math.max(5, synchroMinutes),
    pushManuel: /^(oui|1|true|yes)$/i.test((env.OPENPISTON_PUSH_MANUEL ?? '').trim()),
    identiteGit: { nom: nomGit, email: emailGit },
    imap,
    anciennesVariables: anciennes,
  };
}
