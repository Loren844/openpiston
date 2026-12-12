// Tests complets de la réception d'e-mails IMAP lecture seule :
// - Parseur MIME (RFC 2047, QP, base64, multipart, fallback HTML anti-tracking, visio, PJ)
// - UTF-7 IMAP & validation SSRF de l'hôte
// - Moteur conservateur de rattachement aux offres et contacts
// - Serveur IMAP-TLS local simulé (vérifie EXAMINE + BODY.PEEK[] uniquement, jamais SELECT/STORE)
// - API /api/mails*, sécurité mot de passe & exclusion de imap.json des sauvegardes .zip, 423 si mails.json corrompu
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Contact, MailCandidature, Offre } from '../../shared/types.ts';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { decoderUtf7Imap, encoderUtf7Imap, validerHoteImap } from '../imap.ts';
import { FICHIER_IMAP, FICHIER_MAILS, Mails, rattacherMail, validerConfigImap } from '../mails.ts';
import { extraireLiensVisio, htmlVersTexte, parserMailBrut } from '../mime.ts';
import { lireZip } from '../sauvegarde.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

// --- Serveur IMAP-TLS simulé pour tester le protocole bout-en-bout ----------

interface FauxMessageImap {
  uid: number;
  internalDate: string;
  brut: Buffer;
}

class FauxServeurImapTls {
  readonly commandes: string[] = [];
  private serveur: tls.Server;
  port = 0;
  dossiers: Record<string, { uidValidity: number; messages: FauxMessageImap[] }> = {
    INBOX: { uidValidity: 100, messages: [] },
    OpenPiston: { uidValidity: 42, messages: [] },
    'Candidatures & Été': { uidValidity: 43, messages: [] },
  };
  utilisateurAttendu = 'candidat@gmail.com';
  motDePasseAttendu = 'abcd1234efgh5678';

  constructor(key: Buffer, cert: Buffer) {
    this.serveur = tls.createServer({ key, cert }, (socket) => {
      socket.write('* OK [CAPABILITY IMAP4rev1] Faux serveur IMAP OpenPiston\r\n');
      let dossierCourant: string | null = null;
      let tampon = '';
      socket.on('data', (chunk) => {
        tampon += chunk.toString('latin1');
        let idx: number;
        while ((idx = tampon.indexOf('\r\n')) >= 0) {
          const ligne = tampon.slice(0, idx);
          tampon = tampon.slice(idx + 2);
          if (!ligne.trim()) continue;
          const sp = ligne.indexOf(' ');
          if (sp < 0) continue;
          const tag = ligne.slice(0, sp);
          const cmd = ligne.slice(sp + 1);
          this.commandes.push(cmd);

          const upper = cmd.toUpperCase();
          if (upper.startsWith('LOGIN ')) {
            const m = cmd.match(/^LOGIN "([^"]*)" "([^"]*)"$/i);
            if (m && m[1] === this.utilisateurAttendu && m[2] === this.motDePasseAttendu) {
              socket.write(`${tag} OK LOGIN completed\r\n`);
            } else {
              socket.write(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
            }
          } else if (upper.startsWith('LIST ')) {
            for (const nom of Object.keys(this.dossiers)) {
              socket.write(`* LIST (\\HasNoChildren) "/" "${encoderUtf7Imap(nom)}"\r\n`);
            }
            socket.write(`${tag} OK LIST completed\r\n`);
          } else if (upper.startsWith('EXAMINE ')) {
            const m = cmd.match(/^EXAMINE "([^"]*)"$/i);
            const nom = m ? decoderUtf7Imap(m[1]) : '';
            const boite = this.dossiers[nom];
            if (!boite) {
              socket.write(`${tag} NO [NONEXISTENT] Unknown Mailbox\r\n`);
            } else {
              dossierCourant = nom;
              socket.write(`* ${boite.messages.length} EXISTS\r\n`);
              socket.write(`* OK [UIDVALIDITY ${boite.uidValidity}] UIDs valid\r\n`);
              socket.write(`${tag} OK [READ-ONLY] EXAMINE completed\r\n`);
            }
          } else if (upper.startsWith('UID SEARCH ')) {
            const boite = dossierCourant ? this.dossiers[dossierCourant] : null;
            if (!boite) {
              socket.write(`${tag} BAD No mailbox examined\r\n`);
              continue;
            }
            const mPlage = cmd.match(/UID (\d+):\*$/i);
            const minUid = mPlage ? Number(mPlage[1]) : 1;
            const uids = boite.messages.filter((x) => x.uid >= minUid).map((x) => x.uid);
            socket.write(`* SEARCH${uids.length ? ' ' + uids.join(' ') : ''}\r\n`);
            socket.write(`${tag} OK SEARCH completed\r\n`);
          } else if (upper.startsWith('UID FETCH ')) {
            const boite = dossierCourant ? this.dossiers[dossierCourant] : null;
            const m = cmd.match(/^UID FETCH (\d+) /i);
            const uid = m ? Number(m[1]) : 0;
            const msg = boite?.messages.find((x) => x.uid === uid);
            if (!msg) {
              socket.write(`${tag} NO Message not found\r\n`);
            } else {
              socket.write(`* 1 FETCH (UID ${msg.uid} INTERNALDATE "${msg.internalDate}" BODY[] {${msg.brut.length}}\r\n`);
              socket.write(msg.brut);
              socket.write(')\r\n');
              socket.write(`${tag} OK FETCH completed\r\n`);
            }
          } else if (upper === 'LOGOUT') {
            socket.write('* BYE Logging out\r\n');
            socket.write(`${tag} OK LOGOUT completed\r\n`);
            socket.end();
          } else {
            socket.write(`${tag} BAD Unsupported command\r\n`);
          }
        }
      });
    });
  }

  demarrer(): Promise<number> {
    return new Promise((resolve) => {
      this.serveur.listen(0, '127.0.0.1', () => {
        const addr = this.serveur.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve(this.port);
      });
    });
  }

  fermer(): Promise<void> {
    return new Promise((resolve) => this.serveur.close(() => resolve()));
  }
}

// --- Tests unitaires MIME, UTF-7, SSRF & rattachement -----------------------

describe('parseur MIME et utilitaires IMAP', () => {
  it('décode les en-têtes RFC 2047 français, multipart/alternative, pièces jointes et liens visio', () => {
    const brut = [
      'From: =?UTF-8?Q?Camille_Durand_=E2=80=94_RH?= <camille.durand@orbitane.fr>',
      'Subject: =?UTF-8?B?Q29udm9jYXRpb24gw6AgdW4gZW50cmV0aWVuIHRlY2huaXF1ZQ==?=',
      'Date: Thu, 10 Dec 2026 09:30:00 +0100',
      'Message-ID: <ent-123@orbitane.fr>',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="MIX"',
      '',
      '--MIX',
      'Content-Type: multipart/alternative; boundary="ALT"',
      '',
      '--ALT',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Bonjour,=0D=0A=0D=0ANous serions ravis d=E2=80=99=C3=A9changer en visio :=0D=0Ahttps://meet.google.com/abc-defg-hij=0D=0A=0D=0A=C3=80 bient=C3=B4t !',
      '--ALT',
      'Content-Type: text/html; charset="UTF-8"',
      '',
      '<p>Version HTML <img src="https://tracker.evil/pixel.gif" /></p>',
      '--ALT--',
      '--MIX',
      'Content-Type: application/pdf; name="Etude_de_cas.pdf"',
      'Content-Disposition: attachment; filename="Etude_de_cas.pdf"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from('%PDF-1.4 contenu test').toString('base64'),
      '--MIX--',
      '',
    ].join('\r\n');

    const parse = parserMailBrut(Buffer.from(brut));
    expect(parse.expediteurNom).toBe('Camille Durand — RH');
    expect(parse.expediteurEmail).toBe('camille.durand@orbitane.fr');
    expect(parse.objet).toBe('Convocation à un entretien technique');
    expect(parse.messageId).toBe('<ent-123@orbitane.fr>');
    expect(parse.texte).toContain('Nous serions ravis d’échanger en visio');
    expect(parse.texte).not.toContain('tracker.evil');
    expect(parse.liensVisio).toEqual(['https://meet.google.com/abc-defg-hij']);
    expect(parse.piecesJointes).toHaveLength(1);
    expect(parse.piecesJointes[0].nom).toBe('Etude_de_cas.pdf');
    expect(parse.piecesJointes[0].type).toBe('application/pdf');
    expect(parse.piecesJointes[0].taille).toBeGreaterThan(0);
  });

  it('convertit un e-mail HTML seul en texte brut sans scripts ni pixels de suivi', () => {
    const html =
      '<html><head><style>body{color:red}</style><script>alert(1)</script></head>' +
      '<body><p>Bonjour&nbsp;!</p><p>Rendez-vous sur <a href="https://teams.microsoft.com/l/meetup-join/xyz">Teams</a>.</p>' +
      '<img src="https://track.example/open.png" width="1" height="1"></body></html>';
    const texte = htmlVersTexte(html);
    expect(texte).toContain('Bonjour !');
    expect(texte).not.toContain('alert(1)');
    expect(texte).not.toContain('color:red');
    expect(texte).not.toContain('track.example');
    expect(extraireLiensVisio('Lien : https://zoom.us/j/123456789?pwd=abc.')).toEqual(['https://zoom.us/j/123456789?pwd=abc']);
  });

  it('encode/décode UTF-7 IMAP pour les libellés français et bloque les hôtes locaux (SSRF)', () => {
    const label = 'Candidatures & Été / Suivi';
    const enc = encoderUtf7Imap(label);
    expect(enc).not.toContain('É');
    expect(decoderUtf7Imap(enc)).toBe(label);

    expect(validerHoteImap('IMAP.GMAIL.COM')).toBe('imap.gmail.com');
    expect(() => validerHoteImap('127.0.0.1')).toThrow(/domaine/i);
    expect(() => validerHoteImap('192.168.1.10')).toThrow(/domaine/i);
    expect(() => validerHoteImap('localhost')).toThrow(/local/i);
    expect(() => validerHoteImap('mail.internal')).toThrow(/local/i);
  });

  it('rattache les e-mails de façon conservatrice (contact, domaine pro, nom entreprise, suggestion si ambigu)', () => {
    const offre = (id: string, entreprise: string, poste: string, statut: Offre['statut'] = 'candidature_faite'): Offre =>
      ({
        id,
        entreprise,
        poste,
        statut,
        dateDigest: '2026-12-01',
      }) as unknown as Offre;

    const offres = [
      offre('o-orb', 'Orbitane', 'Ingénieur embarqué'),
      offre('o-cel-1', 'Celestia', 'Développeur Rust'),
      offre('o-cel-2', 'Celestia', 'Architecte Cloud'),
      offre('o-nov', 'NovaLab', 'Data Scientist'),
    ];
    const contacts: Contact[] = [
      {
        id: 'c-1',
        nom: 'Alice Martin',
        entreprise: 'NovaLab',
        role: 'Recruteuse',
        email: 'alice.martin@gmail.com',
        telephone: null,
        lien: null,
        origine: null,
        notes: '',
        offres: ['o-nov'],
        aRecontacter: null,
        echanges: [],
        ajouteLe: '2026-12-01',
        modifieLe: '2026-12-01',
      },
    ];
    const mailBase = (over: Partial<MailCandidature>): MailCandidature => ({
      id: 'mail-000000000001',
      uid: 1,
      uidValidity: 1,
      messageId: null,
      date: '2026-12-10T10:00:00Z',
      expediteurNom: null,
      expediteurEmail: 'inconnu@example.org',
      objet: 'Bonjour',
      extrait: '',
      texte: '',
      liensVisio: [],
      piecesJointes: [],
      lu: false,
      ignore: false,
      importeLe: '2026-12-10T10:00:00Z',
      ...over,
    });

    // 1. Contact connu (même depuis Gmail) → auto + contactId
    const rContact = rattacherMail(mailBase({ expediteurEmail: 'ALICE.MARTIN@gmail.com' }), offres, contacts);
    expect(rContact.contactId).toBe('c-1');
    expect(rContact.rattachement?.offreId).toBe('o-nov');
    expect(rContact.rattachement?.confiance).toBe('auto');

    // 2. Domaine pro unique → auto
    const rDom = rattacherMail(mailBase({ expediteurEmail: 'rh@orbitane.fr', objet: 'Suite à votre candidature' }), offres, contacts);
    expect(rDom.rattachement?.offreId).toBe('o-orb');
    expect(rDom.rattachement?.confiance).toBe('auto');

    // 3. Domaine pro avec 2 offres actives sans mot de poste distinctif → suggestion (ne devine pas)
    const rAmbigu = rattacherMail(mailBase({ expediteurEmail: 'jobs@celestia.io', objet: 'Votre candidature' }), offres, contacts);
    expect(rAmbigu.rattachement?.confiance).toBe('suggestion');

    // 4. Même domaine mais l'objet cite « Rust » → départage auto sur l'offre Rust
    const rPoste = rattacherMail(mailBase({ expediteurEmail: 'jobs@celestia.io', objet: 'Entretien Développeur Rust' }), offres, contacts);
    expect(rPoste.rattachement?.offreId).toBe('o-cel-1');
    expect(rPoste.rattachement?.confiance).toBe('auto');

    // 5. ATS générique (greenhouse.io) sans nom d'entreprise → null (non rattaché)
    const rAts = rattacherMail(mailBase({ expediteurEmail: 'no-reply@greenhouse.io', objet: 'Merci pour votre candidature' }), offres, contacts);
    expect(rAts.rattachement).toBeNull();

    // 6. ATS générique avec nom d'entreprise dans l'objet → auto
    const rAtsNom = rattacherMail(mailBase({ expediteurEmail: 'no-reply@greenhouse.io', objet: 'Votre candidature chez Orbitane' }), offres, contacts);
    expect(rAtsNom.rattachement?.offreId).toBe('o-orb');
    expect(rAtsNom.rattachement?.confiance).toBe('auto');

    // 7. Choix manuel null (détaché) toujours prioritaire
    const rDetache = rattacherMail(mailBase({ expediteurEmail: 'rh@orbitane.fr', offreManuelle: null }), offres, contacts);
    expect(rDetache.rattachement).toBeNull();
  });
});

// --- Tests bout-en-bout avec serveur IMAP-TLS simulé & API Fastify ----------

describe('API /api/mails avec serveur IMAP-TLS simulé et sécurité sauvegarde', () => {
  let tmp: string;
  let depot: Depot;
  let app: FastifyInstance;
  let cookie: string;
  let fauxImap: FauxServeurImapTls;

  const api = async <T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) => {
    const r = await app.inject({ method, url, payload: payload as object, headers: { cookie } });
    return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as T, r };
  };

  beforeAll(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'openpiston-mails-'));
    cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });

    // Génère un certificat auto-signé temporaire pour le serveur IMAP-TLS local de test.
    const keyPath = join(tmp, 'key.pem');
    const certPath = join(tmp, 'cert.pem');
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
      '-keyout', keyPath, '-out', certPath,
      '-days', '1', '-subj', '/CN=127.0.0.1',
    ], { stdio: 'ignore' });
    fauxImap = new FauxServeurImapTls(readFileSync(keyPath), readFileSync(certPath));
    await fauxImap.demarrer();

    depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
    await depot.recharger();
    app = creerApp(
      lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') }),
      depot,
      { imap: { tlsOptions: { rejectUnauthorized: false } }, autoriserImapLocal: true },
    );
    await app.ready();
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
    cookie = `openpiston_session=${r.cookies[0].value}`;
  });

  afterAll(async () => {
    await app.close();
    await depot.fermer();
    await fauxImap.fermer();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('nettoie les espaces des mots de passe d’application Gmail dans validerConfigImap', () => {
    const cfg = validerConfigImap({
      hote: 'imap.gmail.com',
      port: 993,
      utilisateur: 'moi@gmail.com',
      motDePasse: 'abcd efgh ijkl mnop',
      dossier: 'OpenPiston',
      synchroMinutes: 15,
    });
    expect(cfg.motDePasse).toBe('abcdefghijklmnop');
  });

  it('teste, enregistre la config sans jamais exposer le mot de passe, synchronise en lecture seule et exclut imap.json du zip', async () => {
    // 1. État initial non configuré
    const init = await api('GET', '/api/mails');
    expect(init.code).toBe(200);
    expect(init.corps.config.configure).toBe(false);
    expect(init.corps.config.motDePasse).toBeUndefined();

    // 2. Test sur un libellé inexistant → renvoie la liste des libellés détectés
    const testAbsent = await api('POST', '/api/mails/tester', {
      hote: '127.0.0.1',
      port: fauxImap.port,
      utilisateur: 'candidat@gmail.com',
      motDePasse: 'abcd1234efgh5678',
      dossier: 'LibelleInexistant',
      synchroMinutes: 15,
    });
    expect(testAbsent.code).toBe(200);
    expect(testAbsent.corps.ok).toBe(false);
    expect(testAbsent.corps.dossiers).toContain('OpenPiston');
    expect(testAbsent.corps.dossiers).toContain('Candidatures & Été');

    // 3. Ajoute un e-mail dans le libellé OpenPiston du faux serveur IMAP
    const premiereOffre = depot.donnees.offres[0];
    const nomEntreprise = premiereOffre.entreprise ?? 'Orbitane';
    fauxImap.dossiers.OpenPiston.messages.push({
      uid: 10,
      internalDate: '10-Dec-2026 10:15:00 +0100',
      brut: Buffer.from(
        [
          `From: Recrutement ${nomEntreprise} <rh@recrutement.test>`,
          `Subject: Entretien ${nomEntreprise}`,
          'Date: Thu, 10 Dec 2026 10:15:00 +0100',
          'Message-ID: <msg-10@recrutement.test>',
          'Content-Type: text/plain; charset="utf-8"',
          '',
          `Bonjour, suite à votre candidature chez ${nomEntreprise}, voici le lien : https://meet.google.com/xyz-abcd-efg`,
        ].join('\r\n'),
      ),
    });

    // 4. Test réussi sur le bon libellé
    const testOk = await api('POST', '/api/mails/tester', {
      hote: '127.0.0.1',
      port: fauxImap.port,
      utilisateur: 'candidat@gmail.com',
      motDePasse: 'abcd1234efgh5678',
      dossier: 'OpenPiston',
      synchroMinutes: 15,
    });
    expect(testOk.code).toBe(200);
    expect(testOk.corps.ok).toBe(true);
    expect(testOk.corps.nbMessages).toBe(1);

    // 5. Enregistrement : stocké dans /data/imap.json (mode 0600), mot de passe jamais renvoyé
    const save = await api('PUT', '/api/mails/config', {
      hote: '127.0.0.1',
      port: fauxImap.port,
      utilisateur: 'candidat@gmail.com',
      motDePasse: 'abcd1234efgh5678',
      dossier: 'OpenPiston',
      synchroMinutes: 15,
    });
    expect(save.code).toBe(200);
    expect(save.corps.config.configure).toBe(true);
    expect(save.corps.config.motDePasseConfigure).toBe(true);
    expect(save.corps.config.motDePasse).toBeUndefined();
    expect(statSync(join(tmp, 'data', FICHIER_IMAP)).mode & 0o777).toBe(0o600);

    // 6. Synchronisation : importe le message et vérifie qu'aucune commande d'écriture IMAP n'a été envoyée
    fauxImap.commandes.length = 0;
    const sync1 = await api('POST', '/api/mails/synchroniser');
    expect(sync1.code).toBe(200);
    expect(sync1.corps.ajoutes).toBe(1);
    expect(sync1.corps.etat.mails).toHaveLength(1);
    const mail1 = sync1.corps.etat.mails[0];
    expect(mail1.objet).toBe(`Entretien ${nomEntreprise}`);
    expect(mail1.liensVisio).toEqual(['https://meet.google.com/xyz-abcd-efg']);
    expect(mail1.lu).toBe(false);

    // GARANTIE LECTURE SEULE : aucune commande SELECT, STORE, EXPUNGE, DELETE, APPEND
    expect(fauxImap.commandes.some((c) => /^EXAMINE /i.test(c))).toBe(true);
    expect(fauxImap.commandes.some((c) => /BODY\.PEEK\[\]/i.test(c))).toBe(true);
    expect(fauxImap.commandes.some((c) => /^(SELECT|STORE|UID STORE|EXPUNGE|DELETE|APPEND|COPY|MOVE)\b/i.test(c))).toBe(false);

    // 7. Re-synchronisation sans nouveau mail : 0 doublon
    const sync2 = await api('POST', '/api/mails/synchroniser');
    expect(sync2.code).toBe(200);
    expect(sync2.corps.ajoutes).toBe(0);
    expect(sync2.corps.etat.mails).toHaveLength(1);

    // 8. PATCH (lu + rattachement manuel)
    const patch = await api('PATCH', `/api/mails/${mail1.id}`, { lu: true, offreId: premiereOffre.id });
    expect(patch.code).toBe(200);
    expect(patch.corps.mail.lu).toBe(true);
    expect(patch.corps.mail.rattachement).toEqual({
      offreId: premiereOffre.id,
      confiance: 'manuel',
      raison: 'Rattaché manuellement',
    });

    // 9. SÉCURITÉ SAUVEGARDE : mails.json EST dans le .zip, imap.json N'EST JAMAIS dans le .zip !
    const zipRes = await app.inject({ method: 'GET', url: '/api/sauvegarde', headers: { cookie } });
    expect(zipRes.statusCode).toBe(200);
    const entreesZip = lireZip(zipRes.rawPayload);
    expect(entreesZip.has(FICHIER_MAILS)).toBe(true);
    expect(entreesZip.has(FICHIER_IMAP)).toBe(false);

    // 10. Suppression locale + restauration du .zip : le mail revient, imap.json reste intact
    const del = await api('DELETE', `/api/mails/${mail1.id}`);
    expect(del.code).toBe(200);
    expect((await api('GET', '/api/mails')).corps.mails).toHaveLength(0);

    const rest = await app.inject({
      method: 'POST',
      url: '/api/restauration',
      payload: zipRes.rawPayload,
      headers: { cookie, 'content-type': 'application/zip' },
    });
    expect(rest.statusCode).toBe(200);
    expect((await api('GET', '/api/mails')).corps.mails).toHaveLength(1);

    // 11. Déconnexion supprime imap.json sans effacer mails.json
    const deconn = await api('DELETE', '/api/mails/config');
    expect(deconn.code).toBe(200);
    expect(deconn.corps.config.configure).toBe(false);
    expect((await api('GET', '/api/mails')).corps.mails).toHaveLength(1);
  });

  it('passe en lecture seule (423) si mails.json est corrompu sans l’écraser', () => {
    const tmp2 = mkdtempSync(join(tmpdir(), 'openpiston-mails-corrupt-'));
    try {
      const dataDir = join(tmp2, 'data');
      mkdirSync(dataDir, { recursive: true });
      const m = new Mails(dataDir);
      expect(m.erreur).toBeNull();
      writeFileSync(join(dataDir, FICHIER_MAILS), '{json cassé');
      m.recharger();
      expect(m.erreur).toMatch(/mails\.json illisible/i);
      expect(() => m.modifierMail('mail-000000000001', { lu: true })).toThrow(/mails\.json illisible/i);
      expect(readFileSync(join(dataDir, FICHIER_MAILS), 'utf8')).toBe('{json cassé');
    } finally {
      rmSync(tmp2, { recursive: true, force: true });
    }
  });
});
