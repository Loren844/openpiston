// Point d'entrée : lit la configuration, charge le dépôt, surveille les fichiers, écoute.
import { creerApp } from './app.ts';
import { lireConfig } from './config.ts';
import { Depot, definirIdentiteGit } from './depot.ts';

let config;
try {
  config = lireConfig();
} catch (e) {
  console.error(`[openpiston] ${(e as Error).message}`);
  process.exit(1);
}

definirIdentiteGit(config.identiteGit);
const depot = new Depot(
  config.depot,
  config.donnees,
  config.surveillancePolling,
  config.urlGit ? { url: config.urlGit, branche: config.brancheGit } : null,
  config.imap ?? null,
);
await depot.recharger();
if (config.urlGit) {
  const r = await depot.cloner(); // sans effet si le dossier contient déjà le clone
  console.log(`[openpiston] ${r.message}`);
}
depot.surveiller();

let minuterieSynchro: NodeJS.Timeout | null = null;
if (config.synchroMinutes > 0) {
  minuterieSynchro = setInterval(async () => {
    const r = await depot.synchroniser();
    if (!r.ok) console.log(`[openpiston] synchronisation automatique : ${r.message}`);
  }, config.synchroMinutes * 60_000);
  console.log(`[openpiston] synchronisation automatique toutes les ${config.synchroMinutes} min.`);
}

// Vérifie chaque minute si une synchronisation IMAP lecture seule est due (si activée dans la config).
const minuterieMails = setInterval(() => {
  void depot.mails.verifierSynchroAuto();
}, 60_000);

const app = creerApp(config, depot, { logger: (process.env.OPENPISTON_LOG ?? process.env.VEILLE_LOG) === '1' });
const d = depot.donnees;
console.log(
  `[openpiston] dépôt ${config.depot} (${depot.meta().mode}) : ${d.offres.length} offres, ${d.documents.length} documents, ${d.avertissements.length} avertissement(s).`,
);
if (config.anciennesVariables.length) {
  console.log(`[openpiston] variables à renommer (ancien nom « Veille », encore acceptées) : ${config.anciennesVariables.map((v) => `${v} → OPENPISTON_${v.slice(7)}`).join(', ')}.`);
}
if (config.secretEphemere) console.log('[openpiston] OPENPISTON_SESSION_SECRET absent : les sessions expirent à chaque redémarrage.');

await app.listen({ host: config.hote, port: config.port });
console.log(`[openpiston] à l’écoute sur ${config.hote}:${config.port}`);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    if (minuterieSynchro) clearInterval(minuterieSynchro);
    clearInterval(minuterieMails);
    await depot.fermer();
    await app.close();
    process.exit(0);
  });
}
