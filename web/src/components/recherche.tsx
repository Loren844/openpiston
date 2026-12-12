import * as D from '@radix-ui/react-dialog';
import { Bookmark, Briefcase, Building2, FileCode2, FolderArchive, LayoutDashboard, Mail, MessageCircleQuestion, MessageSquareQuote, Search, UserRound, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useContacts, useDonnees, useFichesEntreprises, useMails, useModeles, usePieces, useQuestions, useSourcesVeille } from '@/lib/api';
import { regrouperEntreprises } from '@/lib/entreprises';
import { rechercher, type Resultat, type TypeResultat } from '@/lib/recherche';
import { cn } from '@/lib/utils';
import { Touche } from './ui/kbd';

const GROUPES: Record<TypeResultat, { libelle: string; icone: LucideIcon }> = {
  page: { libelle: 'Pages', icone: LayoutDashboard },
  offre: { libelle: 'Offres', icone: Briefcase },
  mail: { libelle: 'Messages', icone: Mail },
  entreprise: { libelle: 'Entreprises', icone: Building2 },
  contact: { libelle: 'Contacts', icone: UserRound },
  question: { libelle: 'Questions d’entretien', icone: MessageCircleQuestion },
  modele: { libelle: 'Modèles de messages', icone: MessageSquareQuote },
  piece: { libelle: 'Pièces annexes', icone: FolderArchive },
  source: { libelle: 'Sources de veille', icone: Bookmark },
  document: { libelle: 'Documents', icone: FileCode2 },
};

/** Ouvre la recherche globale avec Ctrl+K ou ⌘K, même depuis un champ de saisie. */
export function useOuvrirRecherche(ouvrir: () => void) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ouvrir();
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvrir]);
}

/** Palette de recherche : pages, offres, messages, entreprises, contacts, questions, modèles, pièces, sources et documents, dans les données déjà chargées. */
export function RechercheGlobale({ ouvert, onChange }: { ouvert: boolean; onChange: (o: boolean) => void }) {
  return (
    <D.Root open={ouvert} onOpenChange={onChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <D.Content
          aria-describedby={undefined}
          className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] left-1/2 z-50 flex max-h-[82dvh] w-[calc(100vw-1rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-lg focus:outline-none sm:top-[12vh] sm:max-h-[76vh] sm:w-[calc(100vw-2rem)]"
        >
          <D.Title className="sr-only">Recherche globale</D.Title>
          {ouvert && <Palette fermer={() => onChange(false)} />}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function Palette({ fermer }: { fermer: () => void }) {
  const [q, setQ] = useState('');
  const [actif, setActif] = useState(0);
  const donnees = useDonnees();
  const contacts = useContacts();
  const fiches = useFichesEntreprises();
  const questions = useQuestions();
  const modeles = useModeles();
  const pieces = usePieces();
  const sourcesVeille = useSourcesVeille();
  const mails = useMails();
  const naviguer = useNavigate();
  const id = useId();
  const liste = useRef<HTMLUListElement>(null);

  const entreprises = useMemo(
    () => regrouperEntreprises(donnees.data?.offres ?? [], fiches.data?.fiches ?? [], contacts.data?.contacts ?? []),
    [donnees.data, fiches.data, contacts.data],
  );
  const resultats = useMemo(
    () =>
      rechercher(q, {
        offres: donnees.data?.offres ?? [],
        contacts: contacts.data?.contacts ?? [],
        documents: donnees.data?.documents ?? [],
        entreprises,
        questions: questions.data?.questions ?? [],
        modeles: modeles.data?.modeles ?? [],
        pieces: pieces.data?.pieces ?? [],
        sourcesVeille: sourcesVeille.data?.sources ?? [],
        mails: mails.data?.mails ?? [],
      }),
    [q, donnees.data, contacts.data, entreprises, questions.data, modeles.data, pieces.data, sourcesVeille.data, mails.data],
  );

  useEffect(() => setActif(0), [q]);
  useEffect(() => {
    liste.current?.querySelector(`[data-index="${actif}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [actif]);

  const ouvrir = (r: Resultat) => {
    fermer();
    naviguer(r.lien);
  };

  const surTouche = (e: React.KeyboardEvent) => {
    if (!resultats.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActif((i) => (i + 1) % resultats.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((i) => (i - 1 + resultats.length) % resultats.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = resultats[actif];
      if (r) ouvrir(r);
    }
  };

  const chargement = donnees.isPending || contacts.isPending || fiches.isPending || questions.isPending || modeles.isPending || pieces.isPending || sourcesVeille.isPending || mails.isPending;
  const idListe = `${id}-resultats`;
  const idOption = (i: number) => `${id}-r${i}`;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search aria-hidden className="size-4 shrink-0 text-subtle" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={surTouche}
          placeholder="Rechercher une offre, un message, un contact…"
          aria-label="Rechercher partout"
          role="combobox"
          aria-expanded={resultats.length > 0}
          aria-controls={idListe}
          aria-autocomplete="list"
          aria-activedescendant={resultats.length ? idOption(actif) : undefined}
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle sm:text-[15px]"
          spellCheck={false}
          autoComplete="off"
        />
        <Touche className="hidden sm:inline-flex">Échap</Touche>
        <button
          type="button"
          onClick={fermer}
          aria-label="Fermer la recherche"
          className="-mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-foreground sm:hidden"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <ul ref={liste} id={idListe} role="listbox" aria-label="Résultats" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {resultats.map((r, i) => {
          const premier = i === 0 || resultats[i - 1].type !== r.type;
          const { libelle, icone: Icone } = GROUPES[r.type];
          return (
            <li key={r.cle} role="presentation">
              {premier && (
                <div role="presentation" className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">
                  {libelle}
                </div>
              )}
              <div
                id={idOption(i)}
                role="option"
                aria-selected={i === actif}
                data-index={i}
                onMouseMove={() => i !== actif && setActif(i)}
                onClick={() => ouvrir(r)}
                className={cn('flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2.5 sm:py-2', i === actif && 'bg-surface-2')}
              >
                <Icone aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:flex-nowrap">
                    <span className="truncate text-sm font-medium">{r.titre}</span>
                    <span className="truncate text-xs text-muted">{r.sousTitre}</span>
                  </div>
                  {r.extrait && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{r.extrait}</p>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="border-t border-border px-3 py-2 text-xs text-muted" aria-live="polite">
        {!q.trim()
          ? 'Cherche dans les offres (annonce et notes comprises), les entreprises, les contacts, les questions, les modèles, les sources de veille, les documents et les pages.'
          : chargement
            ? 'Chargement des données…'
            : resultats.length
              ? `${resultats.length} résultat${resultats.length > 1 ? 's' : ''} · ↑ ↓ pour choisir, Entrée pour ouvrir`
              : 'Aucun résultat.'}
      </p>
    </>
  );
}
