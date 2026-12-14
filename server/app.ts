// Application Fastify : API JSON protégée par mot de passe + fichiers statiques de l'interface.
import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { ANCIEN_COOKIE, NOM_COOKIE, LimiteurEssais, creerJeton, jetonValide, verifierMotDePasse } from './auth.ts';
import type { Config } from './config.ts';
import type { Depot } from './depot.ts';
import { ErreurSuivi } from './suivi.ts';
import { cheminCopie, creerSauvegarde, fichiersSauvegardes, listerCopies, restaurerSauvegarde, TAILLE_MAX_ZIP } from './sauvegarde.ts';
import { InfosPerso, TAILLE_MAX_CV, decrire } from './infos.ts';
import { TAILLE_MAX_PIECE } from './pieces.ts';
import { extraireInfos } from './parse/contacts.ts';
import { estGenerique } from './parse/documents.ts';
import { validerSaisieEntreprises } from './parse/entreprises.ts';
import type { CvProfil, ProfilComplet } from '../shared/types.ts';
import { Editeur, ErreurEditeur } from './editeur.ts';
import { Compilateur, empreinte } from './latex.ts';
import { genererIcs } from './agenda.ts';
import { aujourdhui } from './suivi.ts';
import { controler } from './controles.ts';
import { FICHIER_VILLES, Villes } from './geo.ts';
import type { OptionsImap } from './imap.ts';
import { readFileSync, statSync } from 'node:fs';

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function creerApp(
  config: Config,
  depot: Depot,
  options: { logger?: boolean; compilateur?: Compilateur; imap?: OptionsImap; autoriserImapLocal?: boolean } = {},
): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false, trustProxy: false, bodyLimit: 64 * 1024 });
  const limiteur = new LimiteurEssais();
  // Abonnement calendrier : un téléphone resté sur un ancien lien relit toutes les heures, d'où une marge plus large.
  const limiteurCalendrier = new LimiteurEssais(20);
  const dureeMs = config.dureeSessionJours * 86_400_000;

  app.register(cookie);

  app.addHook('onSend', async (_req, reply) => {
    reply.header('Content-Security-Policy', CSP);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
  });

  // Requêtes qui modifient : on refuse une origine étrangère (en plus du cookie SameSite=Strict).
  app.addHook('onRequest', async (req, reply) => {
    if (req.method === 'GET' || req.method === 'HEAD') return;
    const origine = req.headers.origin;
    if (origine) {
      let hote = '';
      try {
        hote = new URL(origine).host;
      } catch {
        /* origine illisible */
      }
      if (hote !== req.headers.host) return reply.code(403).send({ erreur: 'Origine refusée.' });
    }
  });

  const connecte = (req: FastifyRequest) => jetonValide(req.cookies[NOM_COOKIE] ?? req.cookies[ANCIEN_COOKIE], config.secretSession);
  const exigerSession = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!connecte(req)) return reply.code(401).send({ erreur: 'Connexion requise.' });
  };

  // --- Session -------------------------------------------------------------
  app.get('/api/session', async (req) => ({ connecte: connecte(req) }));

  app.post<{ Body: { motDePasse?: unknown } }>('/api/connexion', async (req, reply) => {
    const ip = req.ip;
    const attente = limiteur.bloque(ip);
    if (attente > 0) {
      reply.header('Retry-After', String(attente));
      return reply.code(429).send({ erreur: `Trop d’essais. Réessayez dans ${Math.ceil(attente / 60)} min.` });
    }
    if (!verifierMotDePasse(req.body?.motDePasse, config.motDePasse)) {
      limiteur.echec(ip);
      await new Promise((r) => setTimeout(r, 400));
      return reply.code(401).send({ erreur: 'Mot de passe incorrect.' });
    }
    limiteur.reussite(ip);
    reply.setCookie(NOM_COOKIE, creerJeton(config.secretSession, dureeMs), {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.protocol === 'https',
      path: '/',
      maxAge: Math.floor(dureeMs / 1000),
    });
    return { connecte: true };
  });

  app.post('/api/deconnexion', async (_req, reply) => {
    reply.clearCookie(NOM_COOKIE, { path: '/' });
    reply.clearCookie(ANCIEN_COOKIE, { path: '/' });
    return { connecte: false };
  });

  // --- Abonnement calendrier (sans session) ---------------------------------
  // Le calendrier du téléphone ne sait pas se connecter : l'adresse porte un jeton secret de 256 bits, régénérable,
  // qui n'ouvre que ce flux en lecture. Mêmes événements que l'export .ics, rien d'autre.
  app.get<{ Params: { fichier: string } }>('/api/abonnement/:fichier', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const attente = limiteurCalendrier.bloque(req.ip);
    if (attente > 0) {
      reply.header('Retry-After', String(attente));
      return reply.code(429).send({ erreur: 'Trop d’essais.' });
    }
    const jeton = req.params.fichier.replace(/\.ics$/, '');
    if (!req.params.fichier.endsWith('.ics') || !depot.calendrier.verifier(jeton)) {
      limiteurCalendrier.echec(req.ip);
      return reply.code(404).send({ erreur: 'Introuvable.' });
    }
    const depuis = new Date();
    depuis.setDate(depuis.getDate() - 30);
    reply.header('Content-Type', 'text/calendar; charset=utf-8');
    reply.header('Content-Disposition', 'inline; filename="openpiston.ics"');
    return reply.send(
      genererIcs(depot.donnees.offres, aujourdhui(depuis), new Date(), depot.contacts.contacts, { abonnement: true, rappels: depot.calendrier.donnees.rappels }),
    );
  });

  // --- Données (protégées) -------------------------------------------------
  app.register(async (prive) => {
    prive.addHook('onRequest', exigerSession);
    prive.addHook('onSend', async (_req, reply) => {
      reply.header('Cache-Control', 'no-store');
    });

    prive.get('/api/meta', async () => depot.meta());
    prive.get('/api/donnees', async () => depot.donnees);

    const infos = new InfosPerso(config.donnees);
    const profil = (): ProfilComplet => {
      const md = depot.lecteur.lire('profil.md');
      const donnees = infos.lireTout();
      const ajouts = donnees.liens.map(decrire);
      // CV de base : le fichier générique le plus récent (cv-fr-AAAA-MM…), PDF de préférence.
      const generiques = depot.donneesDepot.documents
        .filter((d) => d.type === 'cv' && estGenerique(d))
        .sort((a, b) => Number(!!b.pdf) - Number(!!a.pdf) || b.nom.localeCompare(a.nom));
      const cv = generiques[0];
      const cvs: CvProfil[] = [];
      if (cv) cvs.push({ id: `depot:${cv.id}`, origine: 'depot', libelle: 'CV de base (dépôt)', pdf: cv.pdf ? `/api/documents/${encodeURIComponent(cv.id)}/pdf` : null, url: null, detail: cv.nom, principal: false });
      for (const s of donnees.cvs) {
        cvs.push(
          s.type === 'lien'
            ? { id: s.id, origine: 'lien', libelle: s.libelle, pdf: null, url: s.url, detail: s.url, principal: false }
            : { id: s.id, origine: 'fichier', libelle: s.libelle, pdf: `/api/profil/cv/${s.id}/pdf`, url: null, detail: s.nomFichier, principal: false },
        );
      }
      const principal = cvs.find((c) => c.id === donnees.principal) ?? cvs[0];
      if (principal) principal.principal = true;
      return {
        markdown: md,
        infos: [...(md ? extraireInfos(md) : []), ...ajouts],
        cvBase: cv ? { id: cv.id, nom: cv.nom, pdf: !!cv.pdf } : null,
        cvs,
        lectureSeule: infos.erreur !== null,
        empreinte: md !== null ? empreinte(md) : null,
        modifiable: md !== null && depot.git,
        raison: md === null ? 'profil.md est absent du dépôt.' : depot.git ? null : 'Le dossier du dépôt n’est pas un clone Git : profil.md est en lecture seule.',
      };
    };
    const enProfil = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        await fn();
      } catch (e) {
        if (e instanceof ErreurSuivi || e instanceof ErreurEditeur) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
      return profil();
    };

    prive.get('/api/profil', async () => profil());

    // Grands groupes et cibles prioritaires (/data/entreprises.json).
    prive.get('/api/entreprises', async () => depot.listesEntreprises());
    prive.put('/api/entreprises', async (req, reply) => {
      try {
        return { listes: depot.modifierEntreprises(validerSaisieEntreprises(req.body)), erreur: null };
      } catch (e) {
        return reply.code(400).send({ erreur: (e as Error).message });
      }
    });
    prive.put('/api/profil/liens', async (req, reply) => enProfil(reply, () => infos.ecrire(req.body)));

    // Sources de CV : liens (jamais téléchargés par OpenPiston) et PDF importés dans /data/cv.
    prive.post('/api/profil/cv', async (req, reply) => enProfil(reply, () => infos.ajouterCvLien(req.body)));
    prive.addContentTypeParser('application/pdf', { parseAs: 'buffer', bodyLimit: TAILLE_MAX_CV }, (_req, corps, fini) => fini(null, corps));
    prive.post<{ Querystring: { libelle?: string; nom?: string } }>('/api/profil/cv/fichier', { bodyLimit: TAILLE_MAX_CV }, async (req, reply) => {
      if (!req.headers['content-type']?.startsWith('application/pdf')) return reply.code(415).send({ erreur: 'Fichier PDF attendu.' });
      return enProfil(reply, () => infos.ajouterCvFichier(req.query.libelle, req.query.nom, req.body));
    });
    prive.patch<{ Params: { id: string } }>('/api/profil/cv/:id', async (req, reply) => enProfil(reply, () => infos.modifierCv(req.params.id, req.body)));
    prive.delete<{ Params: { id: string } }>('/api/profil/cv/:id', async (req, reply) => enProfil(reply, () => infos.supprimerCv(req.params.id)));
    prive.put<{ Body: { id?: unknown } | undefined }>('/api/profil/cv-principal', async (req, reply) => enProfil(reply, () => infos.choisirPrincipal(req.body?.id ?? null)));
    prive.get<{ Params: { id: string } }>('/api/profil/cv/:id/pdf', async (req, reply) => {
      const f = infos.fichierCv(req.params.id);
      const s = infos.lireTout().cvs.find((c) => c.id === req.params.id);
      if (!f || !s) return reply.code(404).send({ erreur: 'CV introuvable.' });
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `inline; filename="${(s.type === 'fichier' ? s.nomFichier : 'cv.pdf').replace(/[^\w.-]/g, '_')}"`);
      return reply.send(createReadStream(f));
    });

    prive.get<{ Params: { id: string } }>('/api/documents/:id/pdf', async (req, reply) => {
      const doc = depot.donnees.documents.find((d) => d.id === req.params.id);
      if (!doc?.pdf) return reply.code(404).send({ erreur: 'Aucun PDF pour ce document.' });
      const abs = depot.lecteur.resoudre(doc.pdf);
      if (!abs) return reply.code(404).send({ erreur: 'Fichier introuvable.' });
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `inline; filename="${doc.nom.replace(/[^\w.-]/g, '_')}.pdf"`);
      return reply.send(createReadStream(abs));
    });

    prive.post('/api/synchroniser', async () => depot.synchroniser());

    // --- Suivi : uniquement /data/suivi.json, jamais le dépôt --------
    prive.patch<{ Params: { id: string } }>('/api/suivi/:id', async (req, reply) => {
      const jeu = depot.donneesDepot;
      const offre = jeu.offres.find((o) => o.id === req.params.id);
      if (!offre) return reply.code(404).send({ erreur: 'Offre introuvable : le dépôt a peut-être changé. Rechargez la page.' });
      const documents = new Map(jeu.documents.map((d) => [d.id, d.type] as const));
      try {
        depot.suivi.appliquer(offre, req.body, documents, new Date(), depot.checklist.points);
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
      return { offre: depot.donnees.offres.find((o) => o.id === offre.id), versionSuivi: depot.suivi.version };
    });

    // --- Contacts et réseau (/data/contacts.json), jamais dans le dépôt ---------------
    const enContacts = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const contact = fn();
        return { contact: contact ?? null, contacts: depot.contacts.contacts };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/contacts', async () => ({ contacts: depot.contacts.contacts, erreur: depot.contacts.erreur }));
    prive.post('/api/contacts', async (req, reply) => enContacts(reply, () => depot.contacts.ajouter(req.body)));
    prive.put<{ Params: { id: string } }>('/api/contacts/:id', async (req, reply) => enContacts(reply, () => depot.contacts.modifier(req.params.id, req.body)));
    prive.delete<{ Params: { id: string } }>('/api/contacts/:id', async (req, reply) => enContacts(reply, () => depot.contacts.supprimer(req.params.id)));
    prive.put<{ Params: { id: string }; Body: { offre?: unknown; lie?: unknown } | null }>('/api/contacts/:id/offres', async (req, reply) =>
      enContacts(reply, () => depot.contacts.lier(req.params.id, req.body?.offre, req.body?.lie)),
    );
    prive.post<{ Params: { id: string } }>('/api/contacts/:id/echanges', async (req, reply) => enContacts(reply, () => depot.contacts.ajouterEchange(req.params.id, req.body)));
    prive.delete<{ Params: { id: string; echange: string } }>('/api/contacts/:id/echanges/:echange', async (req, reply) =>
      enContacts(reply, () => depot.contacts.supprimerEchange(req.params.id, req.params.echange)),
    );

    // --- Fiches d'entreprise (/data/fiches-entreprises.json), jamais dans le dépôt -----
    const enFiches = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const fiche = fn();
        return { fiche: fiche ?? null, fiches: depot.fichesEntreprises.fiches };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/fiches-entreprises', async () => ({ fiches: depot.fichesEntreprises.fiches, erreur: depot.fichesEntreprises.erreur }));
    prive.put<{ Params: { cle: string } }>('/api/fiches-entreprises/:cle', async (req, reply) =>
      enFiches(reply, () => depot.fichesEntreprises.enregistrer(req.params.cle, req.body)),
    );
    prive.delete<{ Params: { cle: string } }>('/api/fiches-entreprises/:cle', async (req, reply) => enFiches(reply, () => depot.fichesEntreprises.supprimer(req.params.cle)));

    // --- Banque de questions d'entretien (/data/questions.json), jamais dans le dépôt --
    const enQuestions = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const question = fn();
        return { question: question ?? null, questions: depot.questions.questions };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/questions', async () => ({ questions: depot.questions.questions, erreur: depot.questions.erreur }));
    prive.post('/api/questions', async (req, reply) => enQuestions(reply, () => depot.questions.ajouter(req.body)));
    prive.put<{ Params: { id: string } }>('/api/questions/:id', async (req, reply) => enQuestions(reply, () => depot.questions.modifier(req.params.id, req.body)));
    prive.delete<{ Params: { id: string } }>('/api/questions/:id', async (req, reply) => enQuestions(reply, () => depot.questions.supprimer(req.params.id)));
    prive.put<{ Params: { id: string } }>('/api/questions/:id/posee', async (req, reply) => enQuestions(reply, () => depot.questions.marquer(req.params.id, req.body)));

    // --- Carte (/data/carte.json) : villes embarquées, aucun service externe ----------
    // Les villes ne sont lues qu'à la première ouverture de la carte (environ 135 000 lignes).
    let villes: Villes | null = null;
    const lesVilles = () => (villes ??= new Villes(join(config.geoDir, FICHIER_VILLES)));
    const etatCarte = () => depot.carte.etat(depot.donnees.offres, lesVilles());
    const enCarte = async (reply: FastifyReply, fn: () => void) => {
      try {
        fn();
        return etatCarte();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/carte', async () => etatCarte());
    prive.get<{ Querystring: { q?: string } }>('/api/carte/villes', async (req) => ({ villes: lesVilles().chercher(String(req.query.q ?? '').slice(0, 100)) }));
    prive.put('/api/carte/depart', async (req, reply) => enCarte(reply, () => depot.carte.definirDepart(req.body ?? null)));
    prive.put('/api/carte/placement', async (req, reply) => enCarte(reply, () => depot.carte.placer(req.body)));

    // --- Checklist avant envoi (/data/checklist.json), jamais dans le dépôt -----------
    const etatChecklist = () => ({ points: depot.checklist.points, personnalisee: depot.checklist.personnalisee, erreur: depot.checklist.erreur });
    prive.get('/api/checklist', async () => etatChecklist());
    prive.put('/api/checklist', async (req, reply) => {
      try {
        depot.checklist.enregistrer(req.body);
        return etatChecklist();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    });
    prive.delete('/api/checklist', async (_req, reply) => {
      try {
        depot.checklist.reinitialiser();
        return etatChecklist();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    });

    // --- Sources de veille manuelle (/data/sources.json), jamais dans le dépôt --------
    const enSources = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const source = fn();
        return { source: source ?? null, sources: depot.sourcesVeille.sources };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/sources-veille', async () => ({ sources: depot.sourcesVeille.sources, erreur: depot.sourcesVeille.erreur }));
    prive.post('/api/sources-veille', async (req, reply) => enSources(reply, () => depot.sourcesVeille.ajouter(req.body)));
    prive.put<{ Params: { id: string } }>('/api/sources-veille/:id', async (req, reply) => enSources(reply, () => depot.sourcesVeille.modifier(req.params.id, req.body)));
    prive.delete<{ Params: { id: string } }>('/api/sources-veille/:id', async (req, reply) => enSources(reply, () => depot.sourcesVeille.supprimer(req.params.id)));
    prive.post<{ Params: { id: string } }>('/api/sources-veille/:id/vue', async (req, reply) => enSources(reply, () => depot.sourcesVeille.marquerVue(req.params.id)));

    // --- Bibliothèque de modèles (/data/modeles.json), jamais dans le dépôt -----------
    const enModeles = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const modele = fn();
        return { modele: modele ?? null, modeles: depot.modeles.modeles };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.get('/api/modeles', async () => ({ modeles: depot.modeles.modeles, erreur: depot.modeles.erreur }));
    prive.post('/api/modeles', async (req, reply) => enModeles(reply, () => depot.modeles.ajouter(req.body)));
    prive.put<{ Params: { id: string } }>('/api/modeles/:id', async (req, reply) => enModeles(reply, () => depot.modeles.modifier(req.params.id, req.body)));
    prive.delete<{ Params: { id: string } }>('/api/modeles/:id', async (req, reply) => enModeles(reply, () => depot.modeles.supprimer(req.params.id)));

    // --- Coffre à pièces annexes (/data/pieces.json + /data/pieces/), jamais dans le dépôt ---
    const enPieces = async (reply: FastifyReply, fn: () => unknown) => {
      try {
        const piece = fn();
        return { piece: piece ?? null, pieces: depot.pieces.pieces };
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    prive.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: TAILLE_MAX_PIECE }, (_req, corps, fini) => fini(null, corps));
    prive.get('/api/pieces', async () => ({ pieces: depot.pieces.pieces, erreur: depot.pieces.erreur }));
    prive.post<{ Querystring: { titre?: string; categorie?: string; notes?: string; nom?: string; offre?: string } }>(
      '/api/pieces/fichier',
      { bodyLimit: TAILLE_MAX_PIECE },
      async (req, reply) => {
        if (!req.headers['content-type']?.startsWith('application/octet-stream') || !Buffer.isBuffer(req.body)) {
          return reply.code(415).send({ erreur: 'Fichier binaire (application/octet-stream) attendu.' });
        }
        return enPieces(reply, () =>
          depot.pieces.ajouterFichier(
            { titre: req.query.titre, categorie: req.query.categorie, notes: req.query.notes },
            req.query.nom,
            req.body,
            req.query.offre ? [req.query.offre] : [],
          ),
        );
      },
    );
    prive.put<{ Params: { id: string } }>('/api/pieces/:id', async (req, reply) => enPieces(reply, () => depot.pieces.modifierMeta(req.params.id, req.body)));
    prive.put<{ Params: { id: string }; Body: { offre?: unknown; lie?: unknown } | null }>('/api/pieces/:id/offres', async (req, reply) =>
      enPieces(reply, () => depot.pieces.lier(req.params.id, req.body?.offre, req.body?.lie)),
    );
    prive.delete<{ Params: { id: string } }>('/api/pieces/:id', async (req, reply) => enPieces(reply, () => depot.pieces.supprimer(req.params.id)));
    prive.get<{ Params: { id: string }; Querystring: { telecharger?: string } }>('/api/pieces/:id/fichier', async (req, reply) => {
      const f = depot.pieces.fichierPiece(req.params.id);
      if (!f) return reply.code(404).send({ erreur: 'Pièce introuvable.' });
      const { chemin, piece } = f;
      const disposition = req.query.telecharger === '1' || piece.extension === 'zip' ? 'attachment' : 'inline';
      reply.header('Content-Type', piece.mime);
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Content-Disposition', `${disposition}; filename="${piece.nomFichier.replace(/[^\w.-]/g, '_')}"`);
      return reply.send(createReadStream(chemin));
    });

    // --- Boîte de réception IMAP lecture seule (/data/mails.json + /data/imap.json) ----
    const enMail = async <T>(reply: FastifyReply, fn: () => T | Promise<T>) => {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    const etatMails = () =>
      depot.mails.resoudre(depot.donnees.offres, depot.contacts.contacts, depot.fichesEntreprises.fiches);
    prive.get('/api/mails', async () => etatMails());
    prive.put('/api/mails/config', async (req, reply) =>
      enMail(reply, () => ({ config: depot.mails.enregistrerConfig(req.body, options.autoriserImapLocal) })),
    );
    prive.delete('/api/mails/config', async (_req, reply) =>
      enMail(reply, () => ({ config: depot.mails.supprimerConfig() })),
    );
    prive.post('/api/mails/tester', async (req, reply) =>
      enMail(reply, () => depot.mails.tester(req.body, options.imap, options.autoriserImapLocal)),
    );
    prive.post('/api/mails/synchroniser', async (_req, reply) =>
      enMail(reply, async () => {
        const res = await depot.mails.synchroniser(options.imap);
        return { ...res, etat: etatMails() };
      }),
    );
    prive.patch<{ Params: { id: string } }>('/api/mails/:id', async (req, reply) =>
      enMail(reply, () => {
        depot.mails.modifierMail(req.params.id, req.body);
        const etat = etatMails();
        return { mail: etat.mails.find((m) => m.id === req.params.id) ?? null, etat };
      }),
    );
    prive.delete<{ Params: { id: string } }>('/api/mails/:id', async (req, reply) =>
      enMail(reply, () => {
        depot.mails.supprimerMail(req.params.id);
        return { ok: true };
      }),
    );

    // --- Offres ajoutées à la main (/data/offres.json), jamais dans le dépôt -----------
    const enOffre = async (reply: FastifyReply, fn: () => string | null) => {
      let id: string | null;
      try {
        id = fn();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
      depot.relireManuelles();
      return { offre: id ? (depot.donnees.offres.find((o) => o.id === id) ?? null) : null, versionSuivi: depot.suivi.version };
    };
    prive.post('/api/offres', async (req, reply) => enOffre(reply, () => depot.manuelles.ajouter(req.body).id));
    prive.put<{ Params: { id: string } }>('/api/offres/:id', async (req, reply) => enOffre(reply, () => depot.manuelles.modifier(req.params.id, req.body).id));
    prive.delete<{ Params: { id: string } }>('/api/offres/:id', async (req, reply) =>
      enOffre(reply, () => {
        // Son suivi (statut, notes, entretiens) part avec elle : on vérifie d'abord qu'il est modifiable.
        depot.suivi.charger();
        const suivie = depot.suivi.ids().includes(req.params.id);
        if (suivie && depot.suivi.lectureSeule) throw new ErreurSuivi(423, depot.suivi.erreur!);
        depot.manuelles.supprimer(req.params.id);
        if (suivie) depot.suivi.supprimer(req.params.id);
        return null;
      }),
    );

    // Contrôles automatiques avant envoi (lettre d'une autre candidature, PDF pas à jour…).
    prive.get<{ Params: { id: string } }>('/api/offres/:id/controles', async (req, reply) => {
      const jeu = depot.donnees;
      const o = jeu.offres.find((x) => x.id === req.params.id);
      if (!o) return reply.code(404).send({ erreur: 'Offre introuvable.' });
      const autres = [...new Set(jeu.offres.filter((x) => x.id !== o.id && x.entreprise).map((x) => x.entreprise!))];
      const lecteur = depot.lecteur;
      const controles = await controler(o, jeu.documents, autres, lecteur.lire('profil.md'), {
        lireTexte: (c) => lecteur.lire(c),
        lireBinaire: (c) => {
          const abs = lecteur.resoudre(c);
          return abs ? readFileSync(abs) : null;
        },
        dateFichier: async (c) => {
          if (depot.git) {
            const r = await depot.commandeGit(['log', '-1', '--format=%cI', '--', c], 10_000);
            if (r.code === 0 && r.stdout.trim()) return r.stdout.trim();
          }
          const abs = lecteur.resoudre(c);
          return abs ? statSync(abs).mtime.toISOString() : null;
        },
      }, aujourdhui());
      return { controles };
    });

    // Agenda : entretiens, relances et contacts à reprendre au format .ics (depuis 30 jours), à importer dans un calendrier.
    prive.get('/api/agenda.ics', async (_req, reply) => {
      const depuis = new Date();
      depuis.setDate(depuis.getDate() - 30);
      reply.header('Content-Type', 'text/calendar; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="openpiston-agenda-${aujourdhui()}.ics"`);
      return reply.send(genererIcs(depot.donnees.offres, aujourdhui(depuis), new Date(), depot.contacts.contacts));
    });

    // Abonnement calendrier : état, nouveau lien (l'ancien cesse de marcher), désactivation, rappels.
    const etatCalendrier = () => {
      const d = depot.calendrier.donnees;
      return { chemin: d.jeton ? `/api/abonnement/${d.jeton}.ics` : null, rappels: d.rappels, erreur: depot.calendrier.erreur };
    };
    const enCalendrier = async (reply: FastifyReply, fn: () => void) => {
      try {
        fn();
      } catch (e) {
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
      return etatCalendrier();
    };
    prive.get('/api/calendrier', async () => etatCalendrier());
    prive.post('/api/calendrier/jeton', async (_req, reply) => enCalendrier(reply, () => depot.calendrier.regenerer()));
    prive.delete('/api/calendrier/jeton', async (_req, reply) => enCalendrier(reply, () => depot.calendrier.desactiver()));
    prive.put<{ Body: { rappels?: unknown } | undefined }>('/api/calendrier/rappels', async (req, reply) => {
      if (typeof req.body?.rappels !== 'boolean') return reply.code(400).send({ erreur: 'rappels : booléen attendu.' });
      return enCalendrier(reply, () => depot.calendrier.definirRappels(req.body!.rappels as boolean));
    });

    prive.get('/api/suivi/export', async (_req, reply) => {
      reply.header('Content-Type', 'application/json; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="suivi-${aujourdhui()}.json"`);
      return reply.send(depot.suivi.exporter());
    });

    // --- Sauvegarde et restauration de /data (v4) ---------------------------
    prive.get('/api/sauvegarde', async (_req, reply) => {
      const zip = creerSauvegarde(config.donnees);
      reply.header('Content-Type', 'application/zip');
      reply.header('Content-Disposition', `attachment; filename="openpiston-sauvegarde-${aujourdhui()}.zip"`);
      return reply.send(zip);
    });
    prive.get('/api/sauvegarde/etat', async () => {
      const fichiers = fichiersSauvegardes(config.donnees).map((nom) => {
        const st = statSync(join(config.donnees, nom));
        return { nom, taille: st.size, modifieLe: st.mtime.toISOString() };
      });
      return {
        dossier: config.donnees,
        fichiers,
        copies: listerCopies(config.donnees),
        offresSuivies: depot.suivi.nbSuivies,
        offresManuelles: depot.manuelles.offres.length,
        cvImportes: infos.lireTout().cvs.filter((c) => c.type === 'fichier').length,
      };
    });
    prive.get<{ Params: { nom: string } }>('/api/sauvegarde/copies/:nom', async (req, reply) => {
      const chemin = cheminCopie(config.donnees, req.params.nom);
      if (!chemin) return reply.code(404).send({ erreur: 'Copie introuvable.' });
      reply.header('Content-Type', req.params.nom.endsWith('.zip') ? 'application/zip' : 'application/json; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="${req.params.nom}"`);
      return reply.send(createReadStream(chemin));
    });
    prive.addContentTypeParser('application/zip', { parseAs: 'buffer', bodyLimit: TAILLE_MAX_ZIP }, (_req, corps, fini) => fini(null, corps));
    prive.post('/api/restauration', { bodyLimit: TAILLE_MAX_ZIP }, async (req, reply) => {
      if (!req.headers['content-type']?.startsWith('application/zip') || !Buffer.isBuffer(req.body)) return reply.code(415).send({ erreur: 'Fichier .zip attendu.' });
      const zip = req.body;
      // Relit tout ce qui vient de /data, que l'échange ait eu lieu ou non.
      const relire = () => {
        depot.suivi.recharger();
        depot.manuelles.recharger();
        depot.contacts.recharger();
        depot.fichesEntreprises.recharger();
        depot.questions.recharger();
        depot.carte.recharger();
        depot.calendrier.recharger();
        depot.checklist.recharger();
        depot.sourcesVeille.recharger();
        depot.modeles.recharger();
        depot.pieces.recharger();
        depot.mails.recharger();
        depot.relireManuelles();
      };
      try {
        const resultat = await depot.exclusif(async () => restaurerSauvegarde(config.donnees, zip));
        relire();
        return { ...resultat, versionSuivi: depot.suivi.version };
      } catch (e) {
        relire();
        if (e instanceof ErreurSuivi) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    });

    // --- Éditeur : .tex du dépôt, compilation, commit local --------
    const editeur = new Editeur(depot, options.compilateur ?? new Compilateur(), {
      pushManuel: config.pushManuel,
      dossierSauvegardes: join(config.donnees, 'sauvegardes'),
    });
    app.addHook('onClose', async () => editeur.compilateur.vider());
    const gerer = async <T>(reply: FastifyReply, fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ErreurEditeur) return reply.code(e.code).send({ erreur: e.message });
        throw e;
      }
    };
    type Corps = Record<string, unknown> | undefined;
    const GRAND = { bodyLimit: 1024 * 1024 };

    prive.get('/api/editeur/etat', async () => editeur.etat());
    prive.get<{ Querystring: { chemin?: string } }>('/api/editeur/fichier', async (req, reply) => gerer(reply, () => editeur.lire(req.query.chemin)));
    prive.get<{ Querystring: { chemin?: string; commit?: string } }>('/api/editeur/version', async (req, reply) =>
      gerer(reply, async () => ({ contenu: await editeur.versionAuCommit(req.query.chemin, req.query.commit) })),
    );
    prive.post<{ Body: Corps }>('/api/editeur/compiler', GRAND, async (req, reply) => gerer(reply, () => editeur.compiler(req.body?.chemin, req.body?.source)));
    prive.get<{ Params: { id: string } }>('/api/editeur/apercu/:id', async (req, reply) => {
      const a = editeur.compilateur.apercu(req.params.id);
      if (!a) return reply.code(404).send({ erreur: 'Aperçu expiré : recompilez.' });
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', 'inline; filename="apercu.pdf"');
      return reply.send(createReadStream(a.chemin));
    });
    prive.post<{ Body: Corps }>('/api/editeur/enregistrer', GRAND, async (req, reply) => gerer(reply, () => editeur.enregistrer(req.body)));
    prive.get('/api/editeur/patch', async (_req, reply) =>
      gerer(reply, async () => {
        const patch = await editeur.patch();
        reply.header('Content-Type', 'text/x-patch; charset=utf-8');
        reply.header('Content-Disposition', `attachment; filename="commits-locaux-${aujourdhui()}.patch"`);
        return patch;
      }),
    );
    prive.post('/api/editeur/abandonner', async (_req, reply) => gerer(reply, () => editeur.abandonner()));
    prive.post('/api/editeur/pousser', async (_req, reply) => gerer(reply, () => editeur.pousser()));
    // Coordonnée de profil.md modifiée ou ajoutée depuis la page Profil : commit local, comme l'éditeur.
    prive.post('/api/profil/contact', async (req, reply) => enProfil(reply, () => editeur.modifierProfil(req.body)));
  });

  // --- Interface -----------------------------------------------------------
  const index = join(config.webDir, 'index.html');
  if (existsSync(index)) {
    app.register(fastifyStatic, {
      root: config.webDir,
      index: false,
      wildcard: false,
      // Fichiers .gz préparés à la construction (frontières et villes de la carte).
      preCompressed: true,
      setHeaders(reponse, chemin) {
        reponse.header('Cache-Control', chemin.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || !existsSync(index) || req.method !== 'GET') {
      return reply.code(404).send({ erreur: 'Introuvable.' });
    }
    reply.header('Cache-Control', 'no-cache');
    return reply.type('text/html').send(createReadStream(index));
  });

  return app;
}
