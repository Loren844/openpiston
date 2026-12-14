import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  DatabaseBackup,
  FileCheck2,
  FileCode2,
  FlaskConical,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Mail,
  Map as IconeCarte,
  MessageCircleQuestion,
  MessageSquareQuote,
  Menu,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Sun,
  UserRound,
  Users,
} from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDeconnexion, useDonnees, useEtatEditeur, useMails, useMeta, useSynchroniser } from '@/lib/api';
import { nbRelancesDues } from '@/lib/suivi';
import { dateHeureFr } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useRaccourcis } from '@/hooks/raccourcis';
import { useTheme, type Theme } from '@/hooks/theme';
import { Bouton } from './ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue, FermerDialogue, PanneauLateral } from './ui/dialog';
import { Touche } from './ui/kbd';
import { RechercheGlobale, useOuvrirRecherche } from './recherche';

const NAVIGATION = [
  { to: '/', libelle: 'Vue d’ensemble', icone: LayoutDashboard, raccourci: 'v' },
  { to: '/offres', libelle: 'Offres', icone: Briefcase, raccourci: 'o' },
  { to: '/candidatures', libelle: 'Candidatures', icone: FileCheck2, raccourci: 'c' },
  { to: '/messages', libelle: 'Messages', icone: Mail, raccourci: 'i' },
  { to: '/agenda', libelle: 'Agenda', icone: CalendarDays, raccourci: 'a' },
  { to: '/questions', libelle: 'Questions', icone: MessageCircleQuestion, raccourci: 'q' },
  { to: '/modeles', libelle: 'Modèles', icone: MessageSquareQuote, raccourci: 'l' },
  { to: '/entreprises', libelle: 'Entreprises', icone: Building2, raccourci: 'e' },
  { to: '/carte', libelle: 'Carte', icone: IconeCarte, raccourci: 'm' },
  { to: '/contacts', libelle: 'Contacts', icone: Users, raccourci: 'r' },
  { to: '/documents', libelle: 'Documents', icone: FileCode2, raccourci: 'd' },
  { to: '/statistiques', libelle: 'Statistiques', icone: BarChart3, raccourci: 's' },
  { to: '/profil', libelle: 'Profil', icone: UserRound, raccourci: 'p' },
  { to: '/donnees', libelle: 'Données', icone: DatabaseBackup, raccourci: 'b' },
] as const;

function Navigation({ surClic }: { surClic?: () => void }) {
  const { data } = useDonnees();
  const dues = data ? nbRelancesDues(data.offres.filter((o) => o.statut !== 'ecartee')) : 0;
  const mails = useMails();
  const mailsNonLus = (mails.data?.mails ?? []).filter((m) => !m.ignore && !m.lu).length;
  const editeur = useEtatEditeur();
  const locaux = editeur.data?.commitsLocaux.length ?? 0;
  const conflit = !!editeur.data?.conflit;
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-0.5">
      {NAVIGATION.map(({ to, libelle, icone: Icone, raccourci }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={surClic}
          className={({ isActive }) =>
            cn(
              'group flex h-10 items-center gap-2.5 rounded-md px-2.5 text-[14px] font-medium transition-colors lg:h-8 lg:text-[13.5px]',
              isActive ? 'bg-surface-2 text-foreground' : 'text-muted hover:bg-surface-2/70 hover:text-foreground',
            )
          }
        >
          <Icone aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">{libelle}</span>
          {to === '/candidatures' && dues > 0 && (
            <span className="rounded-full bg-warning-bg px-1.5 text-[11px] font-semibold text-warning-fg tabular-nums" title={`${dues} relance(s) à faire`}>
              {dues}
              <span className="sr-only"> relance{dues > 1 ? 's' : ''} à faire</span>
            </span>
          )}
          {to === '/messages' && mailsNonLus > 0 && (
            <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent tabular-nums" title={`${mailsNonLus} message(s) non lu(s)`}>
              {mailsNonLus}
              <span className="sr-only"> message{mailsNonLus > 1 ? 's' : ''} non lu{mailsNonLus > 1 ? 's' : ''}</span>
            </span>
          )}
          {to === '/documents' && (conflit || locaux > 0) && (
            <span
              className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', conflit ? 'bg-danger-bg text-danger-fg' : 'bg-accent-soft text-accent')}
              title={conflit ? 'Synchronisation bloquée par un conflit' : `${locaux} commit(s) local(aux) pas encore sur GitHub`}
            >
              {conflit ? '!' : locaux}
              <span className="sr-only">{conflit ? ' conflit de synchronisation' : ` commit${locaux > 1 ? 's' : ''} local${locaux > 1 ? 'aux' : ''}`}</span>
            </span>
          )}
          <span className="hidden text-[11px] text-subtle opacity-0 transition-opacity group-hover:opacity-100 lg:inline" aria-hidden>
            g {raccourci}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}

function ChoixTheme() {
  const { theme, setTheme } = useTheme();
  const options: { v: Theme; libelle: string; icone: typeof Sun }[] = [
    { v: 'clair', libelle: 'Thème clair', icone: Sun },
    { v: 'sombre', libelle: 'Thème sombre', icone: Moon },
    { v: 'systeme', libelle: 'Thème du système', icone: Monitor },
  ];
  return (
    <div role="radiogroup" aria-label="Thème" className="flex rounded-md border border-border bg-surface p-0.5">
      {options.map(({ v, libelle, icone: Icone }) => (
        <button
          key={v}
          role="radio"
          aria-checked={theme === v}
          aria-label={libelle}
          title={libelle}
          onClick={() => setTheme(v)}
          className={cn('flex h-6 flex-1 items-center justify-center rounded-[5px] text-muted transition-colors', theme === v ? 'bg-surface-2 text-foreground' : 'hover:text-foreground')}
        >
          <Icone aria-hidden className="size-3.5" />
        </button>
      ))}
    </div>
  );
}

function Synchronisation() {
  const meta = useMeta();
  const synchro = useSynchroniser();
  const possible = meta.data?.synchronisationPossible ?? false;
  return (
    <div className="space-y-1.5">
      <Bouton
        taille="petit"
        className="w-full"
        onClick={() => synchro.mutate()}
        disabled={!possible || synchro.isPending}
        title={possible ? 'git pull du dépôt' : 'Le dossier n’est pas un dépôt Git'}
      >
        <RefreshCw aria-hidden className={cn(synchro.isPending && 'animate-spin')} />
        {synchro.isPending ? 'Synchronisation…' : 'Synchroniser'}
      </Bouton>
      <p className="px-0.5 text-[11px] leading-4 text-subtle" aria-live="polite">
        {synchro.data ? (
          <span className={synchro.data.ok ? 'text-ok-fg' : 'text-danger-fg'}>{synchro.data.ok ? 'À jour. ' : 'Échec : '}</span>
        ) : null}
        {synchro.error ? <span className="text-danger-fg">{synchro.error.message} </span> : null}
        {meta.data?.dernierCommit ? (
          <span title={meta.data.dernierCommit.message}>Dernier commit : {dateHeureFr(meta.data.dernierCommit.date)}</span>
        ) : meta.data ? (
          <span>Lu le {dateHeureFr(meta.data.luLe)}</span>
        ) : null}
      </p>
      {synchro.data && !synchro.data.ok && <pre className="max-h-24 overflow-auto rounded bg-surface-2 p-1.5 text-[10.5px] whitespace-pre-wrap text-muted">{synchro.data.message}</pre>}
    </div>
  );
}

function AideRaccourcis({ ouvert, onChange }: { ouvert: boolean; onChange: (o: boolean) => void }) {
  const lignes: [ReactNode, string][] = [
    [<><Touche>Ctrl</Touche> <Touche>K</Touche></>, 'Rechercher partout'],
    [<Touche key="s">/</Touche>, 'Rechercher une offre'],
    [<><Touche>j</Touche> <Touche>k</Touche></>, 'Offre suivante / précédente (liste, fiche, triage)'],
    [<Touche key="e">Entrée</Touche>, 'Ouvrir l’offre sélectionnée'],
    [<><Touche>r</Touche> <Touche>p</Touche> <Touche>e</Touche> <Touche>u</Touche></>, 'Triage : retenir, à postuler, écarter, annuler'],
    [<Touche key="x">Échap</Touche>, 'Quitter la recherche / revenir'],
    [<><Touche>g</Touche> <Touche>v</Touche></>, 'Vue d’ensemble'],
    [<><Touche>g</Touche> <Touche>o</Touche></>, 'Offres'],
    [<><Touche>g</Touche> <Touche>t</Touche></>, 'Triage des nouvelles offres'],
    [<><Touche>g</Touche> <Touche>c</Touche></>, 'Candidatures'],
    [<><Touche>g</Touche> <Touche>i</Touche></>, 'Messages (e-mails reçus)'],
    [<><Touche>g</Touche> <Touche>a</Touche></>, 'Agenda'],
    [<><Touche>g</Touche> <Touche>q</Touche></>, 'Questions d’entretien'],
    [<><Touche>g</Touche> <Touche>l</Touche></>, 'Modèles de messages'],
    [<><Touche>g</Touche> <Touche>e</Touche></>, 'Entreprises'],
    [<><Touche>g</Touche> <Touche>m</Touche></>, 'Carte (map)'],
    [<><Touche>g</Touche> <Touche>r</Touche></>, 'Contacts (réseau)'],
    [<><Touche>g</Touche> <Touche>d</Touche></>, 'Documents'],
    [<><Touche>g</Touche> <Touche>s</Touche></>, 'Statistiques'],
    [<><Touche>g</Touche> <Touche>p</Touche></>, 'Profil'],
    [<><Touche>g</Touche> <Touche>b</Touche></>, 'Données et sauvegarde'],
    [<><Touche>Ctrl</Touche> <Touche>S</Touche></>, 'Compiler (éditeur)'],
    [<><Touche>Ctrl</Touche> <Touche>F</Touche></>, 'Rechercher dans le source (éditeur)'],
    [<Touche key="q">?</Touche>, 'Afficher cette aide'],
  ];
  return (
    <Dialogue open={ouvert} onOpenChange={onChange}>
      <ContenuDialogue titre="Raccourcis clavier" className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <dl className="divide-y divide-border text-sm">
          {lignes.map(([touches, libelle]) => (
            <div key={libelle} className="flex items-center justify-between py-2">
              <dt className="text-muted">{libelle}</dt>
              <dd className="flex gap-1">{touches}</dd>
            </div>
          ))}
        </dl>
      </ContenuDialogue>
    </Dialogue>
  );
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function Barre({ surRaccourcis, surRecherche, surNavigation }: { surRaccourcis: () => void; surRecherche: () => void; surNavigation?: () => void }) {
  const deconnexion = useDeconnexion();
  return (
    <div className="flex min-h-full flex-col gap-5 p-3">
      <div className="flex items-center gap-2 px-1.5 pt-1">
        <img src="/favicon.svg" alt="" className="size-6" />
        <span className="text-[15px] font-semibold tracking-tight">OpenPiston</span>
      </div>
      <button
        type="button"
        onClick={surRecherche}
        className="-mt-2 flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-[13.5px] text-muted transition-colors hover:text-foreground lg:h-8 lg:text-[13px]"
      >
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="flex-1 text-left">Rechercher…</span>
        <span className="hidden text-[11px] text-subtle lg:inline" aria-hidden>
          {MAC ? '⌘K' : 'Ctrl K'}
        </span>
      </button>
      <Navigation surClic={surNavigation} />
      <div className="mt-auto space-y-3 pt-2">
        <Synchronisation />
        <ChoixTheme />
        <div className="flex gap-1">
          <Bouton variante="fantome" taille="petit" className="flex-1 justify-start" onClick={surRaccourcis}>
            <Keyboard aria-hidden />
            Raccourcis
          </Bouton>
          <Dialogue>
            <DeclencheurDialogue asChild>
              <Bouton variante="fantome" taille="iconePetit" aria-label="Se déconnecter" title="Se déconnecter">
                <LogOut aria-hidden />
              </Bouton>
            </DeclencheurDialogue>
            <ContenuDialogue titre="Se déconnecter ?" description="Le mot de passe sera redemandé pour revenir. Vos données restent enregistrées." className="sm:max-w-sm">
              {deconnexion.error && (
                <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-2 text-[12.5px] text-danger-fg">
                  {deconnexion.error.message}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <FermerDialogue asChild>
                  <Bouton variante="fantome">Annuler</Bouton>
                </FermerDialogue>
                <Bouton variante="principal" autoFocus disabled={deconnexion.isPending} onClick={() => deconnexion.mutate()}>
                  <LogOut aria-hidden /> Se déconnecter
                </Bouton>
              </div>
            </ContenuDialogue>
          </Dialogue>
        </div>
      </div>
    </div>
  );
}

const RACCOURCIS_MOBILES = [
  { to: '/', libelle: 'Accueil', icone: LayoutDashboard },
  { to: '/offres', libelle: 'Offres', icone: Briefcase },
  { to: '/candidatures', libelle: 'Suivi', icone: FileCheck2 },
  { to: '/messages', libelle: 'Messages', icone: Mail },
] as const;

function BarreMobileBasse({ surPlus, menuOuvert }: { surPlus: () => void; menuOuvert: boolean }) {
  const lieu = useLocation();
  const { data } = useDonnees();
  const dues = data ? nbRelancesDues(data.offres.filter((o) => o.statut !== 'ecartee')) : 0;
  const mails = useMails();
  const mailsNonLus = (mails.data?.mails ?? []).filter((m) => !m.ignore && !m.lu).length;
  const dansOnglets = RACCOURCIS_MOBILES.some((r) => (r.to === '/' ? lieu.pathname === '/' : lieu.pathname.startsWith(r.to)));
  const plusActif = menuOuvert || !dansOnglets;

  return (
    <nav
      aria-label="Navigation rapide mobile"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="grid h-14 grid-cols-5">
        {RACCOURCIS_MOBILES.map(({ to, libelle, icone: Icone }) => {
          const badge = to === '/candidatures' ? dues : to === '/messages' ? mailsNonLus : 0;
          const tonBadge = to === '/candidatures' ? 'bg-warning-bg text-warning-fg' : 'bg-accent text-accent-foreground';
          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors',
                  isActive ? 'text-accent' : 'text-muted',
                )
              }
            >
              <span className="relative">
                <Icone aria-hidden className="size-5" />
                {badge > 0 && (
                  <span
                    className={cn(
                      'absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums',
                      tonBadge,
                    )}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              <span className="truncate">{libelle}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={surPlus}
          aria-expanded={menuOuvert}
          aria-label="Plus de pages et réglages"
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors',
            plusActif ? 'text-accent' : 'text-muted',
          )}
        >
          <Menu aria-hidden className="size-5" />
          <span>Plus</span>
        </button>
      </div>
    </nav>
  );
}

export function Mise() {
  const [aide, setAide] = useState(false);
  const [menu, setMenu] = useState(false);
  const [recherche, setRecherche] = useState(false);
  const ouvrirRecherche = useCallback(() => {
    setMenu(false);
    setRecherche(true);
  }, []);
  useOuvrirRecherche(ouvrirRecherche);
  const naviguer = useNavigate();
  const lieu = useLocation();
  const meta = useMeta();

  useRaccourcis({
    '?': () => setAide(true),
    '/': () => {
      if (lieu.pathname !== '/offres') naviguer('/offres?recherche=1');
      else window.dispatchEvent(new Event('openpiston:recherche'));
    },
    'g v': () => naviguer('/'),
    'g o': () => naviguer('/offres'),
    'g t': () => naviguer('/offres/triage'),
    'g c': () => naviguer('/candidatures'),
    'g i': () => naviguer('/messages'),
    'g d': () => naviguer('/documents'),
    'g s': () => naviguer('/statistiques'),
    'g p': () => naviguer('/profil'),
    'g a': () => naviguer('/agenda'),
    'g e': () => naviguer('/entreprises'),
    'g q': () => naviguer('/questions'),
    'g l': () => naviguer('/modeles'),
    'g m': () => naviguer('/carte'),
    'g r': () => naviguer('/contacts'),
    'g b': () => naviguer('/donnees'),
  });

  const page = NAVIGATION.find((n) => (n.to === '/' ? lieu.pathname === '/' : lieu.pathname.startsWith(n.to)));

  return (
    <div className="min-h-dvh">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow">
        Aller au contenu
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 overflow-y-auto border-r border-border bg-background lg:block">
        <Barre surRaccourcis={() => setAide(true)} surRecherche={ouvrirRecherche} />
      </aside>
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <div className="flex h-12 items-center gap-2 px-2.5">
          <Bouton variante="fantome" taille="iconePetit" aria-label="Ouvrir le menu" onClick={() => setMenu(true)}>
            <Menu aria-hidden />
          </Bouton>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-5 shrink-0" />
            <span className="truncate text-[14.5px] font-semibold tracking-tight">{page?.libelle ?? 'OpenPiston'}</span>
          </div>
          <Bouton variante="fantome" taille="iconePetit" aria-label="Rechercher partout" onClick={ouvrirRecherche}>
            <Search aria-hidden />
          </Bouton>
        </div>
      </header>
      <PanneauLateral ouvert={menu} onChange={setMenu}>
        <Barre surRaccourcis={() => { setMenu(false); setAide(true); }} surRecherche={ouvrirRecherche} surNavigation={() => setMenu(false)} />
      </PanneauLateral>
      <main id="contenu" className="lg:pl-60">
        {meta.data?.mode === 'exemple' && (
          <div role="status" className="flex items-center gap-2 border-b border-border bg-warning-bg px-3.5 py-2 text-[12.5px] text-warning-fg sm:px-4 sm:text-[13px] lg:px-8">
            <FlaskConical aria-hidden className="size-4 shrink-0" />
            <span>
              <strong className="font-semibold">Données d’exemple</strong> : offres, CV et lettres fictifs, pour tester sans le vrai dépôt.
            </span>
          </div>
        )}
        <div className="mx-auto w-full max-w-[1400px] px-3.5 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>
      <BarreMobileBasse surPlus={() => setMenu(true)} menuOuvert={menu} />
      <AideRaccourcis ouvert={aide} onChange={setAide} />
      <RechercheGlobale ouvert={recherche} onChange={setRecherche} />
    </div>
  );
}

export function EntetePage({ titre, description, actions }: { titre: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight">{titre}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
