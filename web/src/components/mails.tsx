// Composants de la boîte de réception IMAP lecture seule :
// - PanneauConfigImap : explication sécurité + tutoriel Gmail pas-à-pas + formulaire IMAP + test/choix du libellé.
// - LigneMail : affichage d'un e-mail en texte brut (aucun HTML/image distante) + rattachement + actions 1 clic.
// - CarteMailsOffre : carte dédiée sur la fiche d'une offre.
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FolderOpen,
  Link2,
  Loader2,
  Lock,
  Mail,
  MailOpen,
  MessageSquareQuote,
  Paperclip,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  UserPlus,
  UserRound,
  Video,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ConfigImapPublique, Contact, MailResolu, Offre } from '@shared/types';
import { DialogueContact } from '@/components/contacts';
import { DialogueFiltreGmail } from '@/components/filtre-gmail';
import { DialogueCopierModele } from '@/components/modeles';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, DeclencheurDialogue, Dialogue, FermerDialogue } from '@/components/ui/dialog';
import { Champ, Liste } from '@/components/ui/input';
import {
  useActionMail,
  useConfigImap,
  useContacts,
  useDonnees,
  useMails,
  useSynchroniserMails,
  useTesterImap,
  type ResultatTestImap,
} from '@/lib/api';
import { copier } from '@/lib/copier';
import { dateHeureFr, pluriel } from '@/lib/format';
import { valeursDepuisOffre } from '@/lib/modeles';
import { cn } from '@/lib/utils';

function formatTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(0)} ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

function aliasGmailCandidatures(email: string): string | null {
  const propre = email.trim();
  const m = propre.match(/^([^@\s+]+)(?:\+[^@\s]*)?@(gmail\.com|googlemail\.com)$/i);
  if (!m) return null;
  return `${m[1]}+candidatures@${m[2].toLowerCase()}`;
}

function libelleVisio(url: string): string {
  try {
    const h = new URL(url).hostname.toLowerCase();
    if (h.includes('meet.google')) return 'Google Meet';
    if (h.includes('teams.')) return 'Microsoft Teams';
    if (h.includes('zoom.')) return 'Zoom';
    if (h.includes('whereby')) return 'Whereby';
    if (h.includes('webex')) return 'Webex';
    return h;
  } catch {
    return 'Lien visio';
  }
}

function nomParDefautDepuisEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

// --- Panneau de configuration IMAP + Tutoriel Gmail + Garanties sécurité -----

export function PanneauConfigImap({
  config,
  onConnecte,
}: {
  config: ConfigImapPublique;
  onConnecte?: () => void;
}) {
  const estGmailInit = config.hote === 'imap.gmail.com' || !config.configure;
  const [fournisseur, setFournisseur] = useState<'gmail' | 'autre'>(estGmailInit ? 'gmail' : 'autre');
  const [hote, setHote] = useState(config.hote || 'imap.gmail.com');
  const [port, setPort] = useState(String(config.port || 993));
  const [utilisateur, setUtilisateur] = useState(config.utilisateur || '');
  const [motDePasse, setMotDePasse] = useState('');
  const [dossier, setDossier] = useState(config.dossier || 'OpenPiston');
  const [synchroMinutes, setSynchroMinutes] = useState(String(config.synchroMinutes ?? 15));
  const [tutoOuvert, setTutoOuvert] = useState(!config.configure);
  const [resultatTest, setResultatTest] = useState<ResultatTestImap | null>(null);
  const [messageSucces, setMessageSucces] = useState<string | null>(null);
  const [copieAlias, setCopieAlias] = useState(false);

  const id = useId();
  const sauver = useConfigImap();
  const tester = useTesterImap();
  const synchro = useSynchroniserMails();

  useEffect(() => {
    setHote(config.hote || 'imap.gmail.com');
    setPort(String(config.port || 993));
    setUtilisateur(config.utilisateur || '');
    setDossier(config.dossier || 'OpenPiston');
    setSynchroMinutes(String(config.synchroMinutes ?? 15));
    setFournisseur(config.hote === 'imap.gmail.com' || !config.configure ? 'gmail' : 'autre');
  }, [config.configure, config.dossier, config.hote, config.port, config.synchroMinutes, config.utilisateur]);

  const choisirFournisseur = (f: 'gmail' | 'autre') => {
    setFournisseur(f);
    if (f === 'gmail') {
      setHote('imap.gmail.com');
      setPort('993');
    } else if (hote === 'imap.gmail.com') {
      setHote('');
    }
  };

  const payload = () => ({
    hote: (fournisseur === 'gmail' ? 'imap.gmail.com' : hote).trim(),
    port: Number(port) || 993,
    utilisateur: utilisateur.trim(),
    ...(motDePasse.trim() ? { motDePasse: motDePasse.trim() } : {}),
    dossier: dossier.trim() || 'OpenPiston',
    synchroMinutes: Number(synchroMinutes) || 0,
  });

  const lancerTest = () => {
    setMessageSucces(null);
    setResultatTest(null);
    tester.mutate(config.modifiable ? payload() : undefined, {
      onSuccess: (r) => setResultatTest(r),
    });
  };

  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault();
    setMessageSucces(null);
    sauver.mutate(
      { action: 'enregistrer', config: payload() },
      {
        onSuccess: () => {
          setMotDePasse('');
          setMessageSucces('Configuration enregistrée dans /data/imap.json.');
          onConnecte?.();
        },
      },
    );
  };

  // Alias calculé depuis l'adresse saisie ; sans adresse Gmail, un modèle générique (rien à copier).
  const aliasReel = aliasGmailCandidatures(utilisateur);
  const aliasExemple = aliasReel ?? 'votreadresse+candidatures@gmail.com';
  const copierAlias = async () => {
    if (aliasReel && (await copier(aliasReel))) {
      setCopieAlias(true);
      setTimeout(() => setCopieAlias(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      {/* Encart sécurité */}
      <Carte className="border-ok-fg/20 bg-ok-bg/35">
        <EnteteCarte className="pb-2">
          <TitreCarte className="flex items-center gap-2 text-ok-fg">
            <ShieldCheck aria-hidden className="size-4 shrink-0" />
            Pourquoi cette connexion est sûre
          </TitreCarte>
        </EnteteCarte>
        <CorpsCarte className="grid gap-2.5 text-[13px] text-foreground sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ok-fg" />
            <p>
              <strong className="font-medium">Lecture seule stricte (IMAP EXAMINE + BODY.PEEK)</strong> : OpenPiston ne possède aucun client SMTP et ne peut ni envoyer de mail, ni supprimer, ni déplacer, ni même marquer vos mails comme lus dans Gmail.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <FolderOpen aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ok-fg" />
            <p>
              <strong className="font-medium">Un seul libellé consulté</strong> : seuls les e-mails rangés dans le libellé choisi (ex. <code className="rounded bg-surface px-1 py-0.5 text-[12px]">{dossier.trim() || 'OpenPiston'}</code>) sont lus. Le reste de votre boîte reste intact.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <EyeOff aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ok-fg" />
            <p>
              <strong className="font-medium">Texte brut anti-tracking</strong> : aucun HTML ni image distante n’est chargé, ce qui bloque les pixels de suivi des recruteurs et tout script externe.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ok-fg" />
            <p>
              <strong className="font-medium">Mot de passe d’application isolé &amp; révocable</strong> : jamais votre vrai mot de passe Google. Stocké dans <code className="rounded bg-surface px-1 py-0.5 text-[12px]">/data/imap.json</code> (droits <code className="text-[12px]">0600</code>), <strong>exclu des sauvegardes .zip</strong>, jamais renvoyé au navigateur et révocable en 1 clic.
            </p>
          </div>
        </CorpsCarte>
      </Carte>

      {/* Tutoriel pas-à-pas Gmail */}
      <Carte>
        <EnteteCarte className={cn(tutoOuvert ? 'pb-2' : 'pb-4')}>
          <button
            type="button"
            onClick={() => setTutoOuvert((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={tutoOuvert}
          >
            <div>
              <TitreCarte className="flex items-center gap-2">
                {tutoOuvert ? <ChevronDown aria-hidden className="size-4 text-muted" /> : <ChevronRight aria-hidden className="size-4 text-muted" />}
                Guide rapide : connecter Gmail avec un libellé dédié (3 minutes)
              </TitreCarte>
              <p className="mt-0.5 pl-6 text-[12.5px] text-muted">
                Comment créer votre libellé, choisir son nom, classer vos candidatures automatiquement et générer un mot de passe d’application.
              </p>
            </div>
            <Badge ton="neutre">{tutoOuvert ? 'Masquer' : 'Afficher le guide'}</Badge>
          </button>
        </EnteteCarte>
        {tutoOuvert && (
          <CorpsCarte className="space-y-3 border-t border-border pt-4 text-[13px]">
            <ol className="space-y-3">
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                  1
                </span>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Créer le libellé dans Gmail (et choisir son nom)</p>
                  <p className="text-muted">
                    Dans Gmail, dans le menu de gauche, cliquez sur <strong>+</strong> à côté de <em>Libellés</em> et créez un libellé nommé par exemple{' '}
                    <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12px] text-foreground">{dossier.trim() || 'OpenPiston'}</code>{' '}
                    (ou tout autre nom : <em>Candidatures</em>, <em>Recherche emploi</em>…). Reportez simplement ce nom exact dans le champ <strong>Nom du libellé</strong> du formulaire ci-dessous.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                  2
                </span>
                <div className="space-y-1.5">
                  <p className="font-medium text-foreground">Alimenter ce libellé automatiquement (ou au glisser-déposer)</p>
                  <p className="text-muted">
                    <strong>Option automatique recommandée :</strong> utilisez votre alias Gmail{' '}
                    <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12px] text-foreground">{aliasExemple}</code>{' '}
                    quand vous postulez (Gmail le reçoit sur votre compte habituel). Dans Gmail → <em>Paramètres → Voir tous les paramètres → Filtres et adresses bloquées → Créer un filtre</em> : mettez{' '}
                    <strong>À : {aliasExemple}</strong> → <em>Créer un filtre</em> → cochez <strong>Appliquer le libellé : {dossier.trim() || 'OpenPiston'}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Bouton type="button" taille="petit" variante="secondaire" onClick={copierAlias} disabled={!aliasReel} title={aliasReel ? undefined : 'Saisissez votre adresse Gmail dans le formulaire ci-dessous'}>
                      {copieAlias ? <Check aria-hidden className="text-ok-fg" /> : <Copy aria-hidden />}
                      {copieAlias ? 'Alias copié' : aliasReel ? `Copier ${aliasReel}` : 'Copier l’alias (adresse à saisir plus bas)'}
                    </Bouton>
                    <DialogueFiltreGmail alias={aliasReel} libelle={dossier.trim() || 'OpenPiston'} />
                    <span className="text-[12px] text-subtle">
                      Le filtre généré range aussi les e-mails des entreprises suivies, même envoyés à votre adresse habituelle. Vous pouvez aussi glisser manuellement n’importe quel e-mail existant dans ce libellé : il apparaîtra à la prochaine synchro.
                    </span>
                  </div>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                  3
                </span>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Vérifier que l’accès IMAP est activé</p>
                  <p className="text-muted">
                    Dans Gmail → icône <em>Paramètres</em> (roue crantée) → <em>Voir tous les paramètres</em> → onglet <strong>Transfert et POP/IMAP</strong> → vérifiez que le statut IMAP est <strong>Activé</strong> (c’est déjà le cas par défaut sur la plupart des comptes Gmail).
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
                  4
                </span>
                <div className="space-y-1.5">
                  <p className="font-medium text-foreground">Générer un mot de passe d’application Google (16 caractères)</p>
                  <p className="text-muted">
                    Votre compte Google doit avoir la <strong>validation en 2 étapes</strong> activée. Ouvrez la page Google des mots de passe d’application, saisissez le nom <strong>OpenPiston</strong>, cliquez sur <em>Créer</em> et collez les 16 lettres dans le formulaire ci-dessous (les espaces sont nettoyés automatiquement).
                  </p>
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent hover:underline"
                  >
                    Ouvrir myaccount.google.com/apppasswords
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                </div>
              </li>
            </ol>
          </CorpsCarte>
        )}
      </Carte>

      {/* Formulaire de connexion IMAP */}
      <Carte>
        <EnteteCarte>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <TitreCarte>Connexion au libellé / dossier IMAP</TitreCarte>
              <p className="mt-0.5 text-[12.5px] text-muted">
                {config.configure
                  ? `Connecté à ${config.utilisateur} (${config.hote}) · libellé « ${config.dossier} ».`
                  : 'Renseignez votre compte ci-dessous puis testez la connexion avant d’enregistrer.'}
              </p>
            </div>
            {config.configure && <Badge ton="ok">Connecté</Badge>}
          </div>
        </EnteteCarte>
        <CorpsCarte>
          {!config.modifiable && (
            <div role="status" className="mb-4 rounded-md bg-surface-2 px-3 py-2 text-[12.5px] text-muted">
              La configuration IMAP est définie par les variables d’environnement <code className="text-foreground">OPENPISTON_IMAP_*</code>. Modifiez votre fichier <code className="text-foreground">.env</code> pour la changer.
            </div>
          )}

          <form onSubmit={enregistrer} className="space-y-4">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fournisseur de messagerie">
              <Bouton
                type="button"
                taille="petit"
                variante={fournisseur === 'gmail' ? 'principal' : 'secondaire'}
                disabled={!config.modifiable}
                onClick={() => choisirFournisseur('gmail')}
              >
                Gmail (imap.gmail.com)
              </Bouton>
              <Bouton
                type="button"
                taille="petit"
                variante={fournisseur === 'autre' ? 'principal' : 'secondaire'}
                disabled={!config.modifiable}
                onClick={() => choisirFournisseur('autre')}
              >
                Autre serveur IMAP
              </Bouton>
            </div>

            {fournisseur === 'autre' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor={`${id}-hote`} className="mb-1 block text-[12.5px] font-medium text-muted">
                    Serveur IMAP (TLS) <span className="text-danger-fg">*</span>
                  </label>
                  <Champ
                    id={`${id}-hote`}
                    value={hote}
                    onChange={(e) => setHote(e.target.value)}
                    placeholder="ex. imap.fastmail.com, outlook.office365.com"
                    disabled={!config.modifiable}
                    required
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-port`} className="mb-1 block text-[12.5px] font-medium text-muted">
                    Port TLS
                  </label>
                  <Champ
                    id={`${id}-port`}
                    type="number"
                    min={1}
                    max={65535}
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    disabled={!config.modifiable}
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-user`} className="mb-1 block text-[12.5px] font-medium text-muted">
                  Adresse e-mail <span className="text-danger-fg">*</span>
                </label>
                <Champ
                  id={`${id}-user`}
                  type="email"
                  autoComplete="username"
                  value={utilisateur}
                  onChange={(e) => setUtilisateur(e.target.value)}
                  placeholder="votreadresse@gmail.com"
                  disabled={!config.modifiable}
                  required
                />
              </div>
              <div>
                <label htmlFor={`${id}-pass`} className="mb-1 block text-[12.5px] font-medium text-muted">
                  Mot de passe d’application {config.motDePasseConfigure ? <span className="text-ok-fg">(enregistré)</span> : <span className="text-danger-fg">*</span>}
                </label>
                <Champ
                  id={`${id}-pass`}
                  type="password"
                  autoComplete="new-password"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  placeholder={config.motDePasseConfigure ? 'Laisser vide pour conserver l’actuel' : 'xxxx xxxx xxxx xxxx'}
                  disabled={!config.modifiable}
                  required={!config.motDePasseConfigure}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-dossier`} className="mb-1 block text-[12.5px] font-medium text-muted">
                  Nom du libellé / dossier à lire <span className="text-danger-fg">*</span>
                </label>
                <Champ
                  id={`${id}-dossier`}
                  value={dossier}
                  onChange={(e) => setDossier(e.target.value)}
                  placeholder="OpenPiston"
                  disabled={!config.modifiable}
                  required
                />
                <p className="mt-1 text-[11.5px] text-subtle">
                  Vous pouvez choisir le nom que vous voulez (ex. <code className="text-muted">OpenPiston</code>, <code className="text-muted">Candidatures</code>). Sous-libellé Gmail : <code className="text-muted">Emploi/Candidatures</code>.
                </p>
              </div>
              <div>
                <label htmlFor={`${id}-synchro`} className="mb-1 block text-[12.5px] font-medium text-muted">
                  Synchronisation automatique
                </label>
                <Liste
                  id={`${id}-synchro`}
                  value={synchroMinutes}
                  onChange={(e) => setSynchroMinutes(e.target.value)}
                  disabled={!config.modifiable}
                >
                  <option value="0">Manuelle uniquement (bouton Synchroniser)</option>
                  <option value="5">Toutes les 5 minutes</option>
                  <option value="15">Toutes les 15 minutes (recommandé)</option>
                  <option value="30">Toutes les 30 minutes</option>
                  <option value="60">Toutes les heures</option>
                </Liste>
              </div>
            </div>

            {tester.error && (
              <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg">
                {tester.error.message}
              </p>
            )}
            {sauver.error && (
              <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg">
                {sauver.error.message}
              </p>
            )}
            {resultatTest && (
              <div
                role="status"
                className={cn(
                  'space-y-2 rounded-md px-3 py-2.5 text-[12.5px]',
                  resultatTest.ok ? 'bg-ok-bg text-ok-fg' : 'bg-warning-bg text-warning-fg',
                )}
              >
                <p className="flex items-center gap-1.5 font-medium">
                  {resultatTest.ok ? <CheckCircle2 aria-hidden className="size-4 shrink-0" /> : <AlertCircle aria-hidden className="size-4 shrink-0" />}
                  {resultatTest.ok
                    ? `Connexion réussie en lecture seule ! Libellé « ${resultatTest.dossier} » trouvé (${pluriel(resultatTest.nbMessages ?? 0, 'message')}).`
                    : resultatTest.erreur}
                </p>
                {resultatTest.dossiers.length > 0 && config.modifiable && (
                  <div className="space-y-1">
                    <p className="text-[11.5px] opacity-90">Libellés / dossiers détectés sur ce compte (cliquez pour sélectionner) :</p>
                    <div className="flex flex-wrap gap-1.5">
                      {resultatTest.dossiers
                        .filter((d) => !d.startsWith('[Gmail]'))
                        .slice(0, 30)
                        .map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDossier(d)}
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-[11.5px] transition-colors',
                              d.toLowerCase() === dossier.trim().toLowerCase()
                                ? 'border-current bg-surface font-semibold text-foreground'
                                : 'border-current/30 bg-surface/60 text-foreground hover:bg-surface',
                            )}
                          >
                            {d}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {messageSucces && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ok-bg px-3 py-2 text-[12.5px] text-ok-fg">
                <span>{messageSucces}</span>
                <Bouton
                  type="button"
                  taille="petit"
                  variante="secondaire"
                  disabled={synchro.isPending}
                  onClick={() => synchro.mutate()}
                >
                  <RefreshCw aria-hidden className={cn(synchro.isPending && 'animate-spin')} />
                  Synchroniser maintenant
                </Bouton>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Bouton type="button" variante="secondaire" disabled={tester.isPending} onClick={lancerTest}>
                  {tester.isPending && <Loader2 aria-hidden className="animate-spin" />}
                  Tester la connexion
                </Bouton>
                {config.modifiable && (
                  <Bouton type="submit" variante="principal" disabled={sauver.isPending}>
                    {sauver.isPending && <Loader2 aria-hidden className="animate-spin" />}
                    {config.configure ? 'Mettre à jour' : 'Enregistrer la connexion'}
                  </Bouton>
                )}
              </div>

              {config.configure && config.modifiable && (
                <Dialogue>
                  <DeclencheurDialogue asChild>
                    <Bouton type="button" variante="fantome" taille="petit" className="text-danger-fg hover:text-danger-fg">
                      Déconnecter
                    </Bouton>
                  </DeclencheurDialogue>
                  <ContenuDialogue
                    titre="Déconnecter la boîte mail ?"
                    description="Les identifiants enregistrés dans /data/imap.json seront supprimés. Les messages déjà importés restent consultables dans OpenPiston, et rien n’est modifié dans Gmail."
                    className="sm:max-w-md"
                  >
                    <div className="flex justify-end gap-2">
                      <FermerDialogue asChild>
                        <Bouton variante="fantome">Annuler</Bouton>
                      </FermerDialogue>
                      <FermerDialogue asChild>
                        <Bouton
                          variante="principal"
                          disabled={sauver.isPending}
                          onClick={() => sauver.mutate({ action: 'supprimer' })}
                        >
                          Supprimer la connexion
                        </Bouton>
                      </FermerDialogue>
                    </div>
                  </ContenuDialogue>
                </Dialogue>
              )}
            </div>
          </form>
        </CorpsCarte>
      </Carte>
    </div>
  );
}

// --- Ligne d'un e-mail (dépliable, texte brut, actions 1 clic) ---------------

export function LigneMail({
  mail,
  offres,
  contacts,
  ouvertParDefaut = false,
  masquerLienOffre = false,
}: {
  mail: MailResolu;
  offres: Offre[];
  contacts: Contact[];
  ouvertParDefaut?: boolean;
  masquerLienOffre?: boolean;
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  const action = useActionMail();

  useEffect(() => {
    if (ouvertParDefaut) setOuvert(true);
  }, [ouvertParDefaut]);

  const offre = useMemo(
    () => (mail.rattachement ? offres.find((o) => o.id === mail.rattachement!.offreId) ?? null : null),
    [mail.rattachement, offres],
  );
  const contact = useMemo(
    () => (mail.contactId ? contacts.find((c) => c.id === mail.contactId) ?? null : null),
    [mail.contactId, contacts],
  );

  const basculer = () => {
    const prochain = !ouvert;
    setOuvert(prochain);
    if (prochain && !mail.lu) {
      action.mutate({ action: 'modifier', id: mail.id, patch: { lu: true } });
    }
  };

  const offresTriees = useMemo(
    () =>
      [...offres].sort((a, b) => {
        const actifA = a.statut === 'refus' || a.statut === 'ecartee' ? 1 : 0;
        const actifB = b.statut === 'refus' || b.statut === 'ecartee' ? 1 : 0;
        if (actifA !== actifB) return actifA - actifB;
        return (a.entreprise ?? a.poste ?? '').localeCompare(b.entreprise ?? b.poste ?? '', 'fr');
      }),
    [offres],
  );

  const valeurSelect =
    mail.offreManuelle === null
      ? '__detache__'
      : typeof mail.offreManuelle === 'string'
        ? mail.offreManuelle
        : mail.rattachement?.offreId ?? '__auto__';

  const surChoixOffre = (v: string) => {
    if (v === '__auto__') action.mutate({ action: 'modifier', id: mail.id, patch: { offreId: 'auto' } });
    else if (v === '__detache__') action.mutate({ action: 'modifier', id: mail.id, patch: { offreId: null } });
    else action.mutate({ action: 'modifier', id: mail.id, patch: { offreId: v } });
  };

  const nomAffiche = contact?.nom ?? mail.expediteurNom ?? mail.expediteurEmail;
  const valeursModele = useMemo(() => {
    if (offre) return valeursDepuisOffre(offre, contact?.nom ?? mail.expediteurNom);
    const v: Record<string, string> = {};
    if (contact?.nom || mail.expediteurNom) v.interlocuteur = (contact?.nom ?? mail.expediteurNom)!;
    if (contact?.entreprise) v.entreprise = contact.entreprise;
    return v;
  }, [offre, contact, mail.expediteurNom]);

  return (
    <article
      id={mail.id}
      className={cn(
        'rounded-lg border transition-colors',
        ouvert ? 'border-accent/40 bg-surface' : 'border-border bg-surface hover:border-border-strong',
        mail.ignore && 'opacity-65',
      )}
    >
      <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:gap-2.5">
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
        >
          <span
            aria-label={mail.lu ? 'Lu' : 'Non lu'}
            className={cn('mt-1.5 size-2 shrink-0 rounded-full', mail.lu ? 'bg-transparent ring-1 ring-border-strong' : 'bg-accent')}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className={cn('min-w-0 break-words text-[14px] sm:truncate sm:text-[13.5px]', mail.lu ? 'font-medium text-foreground' : 'font-semibold text-foreground')}>
                {mail.objet}
              </span>
              <time dateTime={mail.date} className="shrink-0 text-[11.5px] text-subtle tabular-nums">
                {dateHeureFr(mail.date)}
              </time>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
              <span className="truncate font-medium text-foreground/85">{nomAffiche}</span>
              {mail.expediteurNom && <span className="hidden truncate text-subtle sm:inline">&lt;{mail.expediteurEmail}&gt;</span>}
              {mail.piecesJointes.length > 0 && (
                <span className="inline-flex items-center gap-1 text-subtle" title="Pièce(s) jointe(s)">
                  <Paperclip aria-hidden className="size-3" />
                  {mail.piecesJointes.length}
                </span>
              )}
              {mail.liensVisio.length > 0 && (
                <span className="inline-flex items-center gap-1 text-accent" title="Lien visio détecté">
                  <Video aria-hidden className="size-3" />
                  Visio
                </span>
              )}
            </div>
            {!ouvert && mail.extrait && <p className="line-clamp-2 text-[12.5px] text-muted sm:line-clamp-1">{mail.extrait}</p>}
          </div>
        </button>

        {!masquerLienOffre && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-4.5 sm:justify-end sm:pl-0">
            {offre ? (
              <>
                <Link
                  to={`/offres/${offre.id}`}
                  className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-foreground hover:border-accent hover:text-accent sm:max-w-[200px] sm:px-2 sm:py-0.5 sm:text-[11.5px]"
                  title={`${offre.entreprise ? `${offre.entreprise} — ` : ''}${offre.poste} (${mail.rattachement?.raison ?? ''})`}
                >
                  <Link2 aria-hidden className="size-3 shrink-0 text-muted" />
                  <span className="truncate">{offre.entreprise ?? offre.poste}</span>
                </Link>
                {mail.rattachement?.confiance === 'suggestion' && (
                  <Bouton
                    type="button"
                    taille="petit"
                    variante="secondaire"
                    className="h-7 px-2 text-[11.5px] sm:h-6 sm:text-[11px]"
                    title={`Suggestion : ${mail.rattachement.raison}`}
                    disabled={action.isPending}
                    onClick={() => action.mutate({ action: 'modifier', id: mail.id, patch: { offreId: offre.id } })}
                  >
                    <Check aria-hidden className="size-3 text-ok-fg" />
                    Confirmer
                  </Bouton>
                )}
              </>
            ) : (
              <Badge ton="attention">À rattacher</Badge>
            )}
          </div>
        )}
      </div>

      {ouvert && (
        <div className="space-y-3 border-t border-border bg-background/40 px-3.5 py-3">
          {/* Détail du rattachement + contact */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-2">
              {contact ? (
                <Link
                  to={`/contacts#${contact.id}`}
                  className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 font-medium text-foreground hover:text-accent"
                >
                  <UserRound aria-hidden className="size-3.5 text-muted" />
                  Contact : {contact.nom}
                  {contact.role ? ` (${contact.role})` : ''}
                </Link>
              ) : (
                <DialogueContact
                  prerempli={{
                    nom: mail.expediteurNom || nomParDefautDepuisEmail(mail.expediteurEmail),
                    email: mail.expediteurEmail,
                    entreprise: offre?.entreprise ?? null,
                    origine: 'E-mail de candidature',
                    offres: offre ? [offre.id] : [],
                  }}
                  declencheur={
                    <Bouton type="button" taille="petit" variante="secondaire">
                      <UserPlus aria-hidden />
                      Ajouter aux Contacts
                    </Bouton>
                  }
                />
              )}

              <DialogueCopierModele
                valeursInitiales={valeursModele}
                contactsSuggeres={contact ? [{ id: contact.id, nom: contact.nom, role: contact.role }] : []}
                declencheur={
                  <Bouton type="button" taille="petit" variante="secondaire">
                    <MessageSquareQuote aria-hidden />
                    Modèles de réponse
                  </Bouton>
                }
              />
            </div>

            {mail.rattachement && (
              <span className="text-[11.5px] text-subtle">
                {mail.rattachement.confiance === 'manuel'
                  ? 'Rattaché manuellement'
                  : mail.rattachement.confiance === 'auto'
                    ? `Rattachement auto : ${mail.rattachement.raison}`
                    : `Suggestion : ${mail.rattachement.raison}`}
              </span>
            )}
          </div>

          {/* Liens visio détectés */}
          {mail.liensVisio.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-accent/25 bg-accent-soft/40 px-3 py-2 text-[12.5px]">
              <Video aria-hidden className="size-4 shrink-0 text-accent" />
              <span className="font-medium">Lien(s) visio détecté(s) :</span>
              {mail.liensVisio.map((u) => (
                <a
                  key={u}
                  href={u}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-surface px-2 py-0.5 font-medium text-accent underline-offset-2 hover:underline"
                >
                  {libelleVisio(u)}
                  <ExternalLink aria-hidden className="size-3" />
                </a>
              ))}
            </div>
          )}

          {/* Pièces jointes (métadonnées seulement) */}
          {mail.piecesJointes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
              <Paperclip aria-hidden className="size-3.5 shrink-0" />
              <span>Pièces jointes (à ouvrir dans votre messagerie) :</span>
              {mail.piecesJointes.map((p, i) => (
                <Badge key={`${p.nom}-${i}`} ton="neutre">
                  {p.nom} ({formatTaille(p.taille)})
                </Badge>
              ))}
            </div>
          )}

          {/* Corps en texte brut */}
          <div className="rounded-md border border-border bg-surface p-3">
            <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-foreground">
              {mail.texte || '(Message sans contenu texte)'}
            </pre>
            <p className="mt-2 border-t border-border pt-1.5 text-[11px] text-subtle">
              Affichage en texte brut uniquement : HTML, scripts et images de suivi distantes sont bloqués.
            </p>
          </div>

          {/* Barre d'actions : rattachement + lu/ignorer/supprimer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <label htmlFor={`offre-${mail.id}`} className="text-[12px] font-medium text-muted">
                Offre :
              </label>
              <Liste
                id={`offre-${mail.id}`}
                value={valeurSelect}
                onChange={(e) => surChoixOffre(e.target.value)}
                disabled={action.isPending}
                className="h-8 max-w-xs text-[12.5px]"
              >
                <option value="__auto__">Rattachement automatique</option>
                <option value="__detache__">— Non rattaché (détacher) —</option>
                {offresTriees.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.entreprise ? `${o.entreprise} — ` : ''}
                    {o.poste}
                  </option>
                ))}
              </Liste>
              {mail.rattachement && (
                <Bouton
                  type="button"
                  taille="petit"
                  variante="fantome"
                  title="Détacher de cette offre"
                  disabled={action.isPending}
                  onClick={() => action.mutate({ action: 'modifier', id: mail.id, patch: { offreId: null } })}
                >
                  <Unlink aria-hidden />
                  Détacher
                </Bouton>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Bouton
                type="button"
                taille="petit"
                variante="fantome"
                disabled={action.isPending}
                onClick={() => action.mutate({ action: 'modifier', id: mail.id, patch: { lu: !mail.lu } })}
              >
                {mail.lu ? <Mail aria-hidden /> : <MailOpen aria-hidden />}
                {mail.lu ? 'Marquer non lu' : 'Marquer lu'}
              </Bouton>
              <Bouton
                type="button"
                taille="petit"
                variante="fantome"
                disabled={action.isPending}
                onClick={() => action.mutate({ action: 'modifier', id: mail.id, patch: { ignore: !mail.ignore } })}
              >
                {mail.ignore ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                {mail.ignore ? 'Restaurer' : 'Ignorer'}
              </Bouton>
              <Bouton
                type="button"
                taille="petit"
                variante="fantome"
                className="text-danger-fg hover:text-danger-fg"
                title="Supprimer d’OpenPiston uniquement (jamais sur Gmail)"
                disabled={action.isPending}
                onClick={() => action.mutate({ action: 'supprimer', id: mail.id })}
              >
                <Trash2 aria-hidden />
                Retirer
              </Bouton>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

// --- Carte intégrée à la fiche d'une offre (/offres/:id) ---------------------

export function CarteMailsOffre({ offre }: { offre: Offre }) {
  const mails = useMails();
  const donnees = useDonnees();
  const contacts = useContacts();

  const lies = useMemo(
    () => (mails.data?.mails ?? []).filter((m) => !m.ignore && m.rattachement?.offreId === offre.id),
    [mails.data?.mails, offre.id],
  );

  if (!lies.length) return null;
  const nonLus = lies.filter((m) => !m.lu).length;

  return (
    <Carte>
      <EnteteCarte>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TitreCarte className="flex items-center gap-2">
            <Mail aria-hidden className="size-4 text-muted" />
            E-mails reçus ({lies.length})
            {nonLus > 0 && <Badge ton="accent">{pluriel(nonLus, 'non lu')}</Badge>}
          </TitreCarte>
          <Link to="/messages" className="text-[12.5px] font-medium text-accent hover:underline">
            Tous les messages
          </Link>
        </div>
      </EnteteCarte>
      <CorpsCarte className="space-y-2">
        {lies.map((m) => (
          <LigneMail
            key={m.id}
            mail={m}
            offres={donnees.data?.offres ?? [offre]}
            contacts={contacts.data?.contacts ?? []}
            masquerLienOffre
          />
        ))}
      </CorpsCarte>
    </Carte>
  );
}
