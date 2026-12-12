// Comparateur d'offres reçues & en cours (2 à 4 offres côte à côte).
// Tout champ non renseigné affiche explicitement « non indiqué » : aucune estimation ni conversion inventée.
import { CalendarClock, Plus, Scale, X } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LIBELLES_CATEGORIE, LIBELLES_MODE_TRAVAIL, type Offre } from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { EtatVide } from '@/components/etat-vide';
import { Markdown } from '@/components/markdown';
import { PastilleStatut } from '@/components/statut';
import { Badge } from '@/components/ui/badge';
import { Carte, CorpsCarte } from '@/components/ui/card';
import { Liste } from '@/components/ui/input';
import { Valeur } from '@/components/valeur';
import { useCarte } from '@/lib/api';
import { distancesParOffre, formatDistance } from '@/lib/carte';
import {
  aDesConditions,
  candidatsComparateur,
  estPrioritaireComparateur,
  formatFixeBrut,
  selectionInitialeComparateur,
} from '@/lib/comparateur';
import { ajouterJours, aujourdhui, dateFr, pluriel } from '@/lib/format';
import { libelleStatut } from '@/lib/statuts';

const MAX_COLONNES = 4;

export function ComparateurOffres({ offres }: { offres: Offre[] }) {
  const [params, setParams] = useSearchParams();
  const carte = useCarte();
  const distances = useMemo(() => distancesParOffre(carte.data), [carte.data]);

  const candidats = useMemo(() => candidatsComparateur(offres), [offres]);
  const parId = useMemo(() => new Map(candidats.map((o) => [o.id, o])), [candidats]);

  const idsParam = params.get('ids');
  const selectionIds = useMemo(() => {
    if (idsParam !== null) {
      const uniques: string[] = [];
      for (const brut of idsParam.split(',')) {
        const id = brut.trim();
        if (id && parId.has(id) && !uniques.includes(id)) uniques.push(id);
        if (uniques.length >= MAX_COLONNES) break;
      }
      return uniques;
    }
    return selectionInitialeComparateur(candidats, MAX_COLONNES);
  }, [idsParam, parId, candidats]);

  const majSelection = (nouveaux: string[]) => {
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('vue', 'comparateur');
        n.set('ids', nouveaux.slice(0, MAX_COLONNES).join(','));
        return n;
      },
      { replace: true },
    );
  };

  const ajouter = (id: string) => {
    if (!id || selectionIds.includes(id) || selectionIds.length >= MAX_COLONNES) return;
    majSelection([...selectionIds, id]);
  };

  const retirer = (id: string) => {
    majSelection(selectionIds.filter((x) => x !== id));
  };

  const selectionnees = selectionIds.map((id) => parId.get(id)).filter((o): o is Offre => !!o);
  const disponibles = candidats.filter((o) => !selectionIds.includes(o.id));
  const jour = aujourdhui();

  if (candidats.length < 2) {
    return (
      <EtatVide icone={Scale} titre="Pas assez d’offres à comparer">
        Il faut au moins deux offres actives pour utiliser le comparateur. Renseignez les conditions et packages depuis chaque fiche offre dès qu’un processus avance.
      </EtatVide>
    );
  }

  const lignes: { cle: string; libelle: string; cellule: (o: Offre) => ReactNode }[] = [
    {
      cle: 'entreprise',
      libelle: 'Entreprise & catégorie',
      cellule: (o) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1">
            {o.entreprise && o.cleEntreprise ? (
              <Link to={`/entreprises?e=${encodeURIComponent(o.cleEntreprise)}`} className="font-medium hover:text-accent hover:underline">
                {o.entreprise}
              </Link>
            ) : (
              <Valeur v={o.entreprise} />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Badge>{LIBELLES_CATEGORIE[o.classification.type]}</Badge>
            <BadgesCible classification={o.classification} compact />
          </div>
        </div>
      ),
    },
    {
      cle: 'lieu',
      libelle: 'Ville & distance',
      cellule: (o) => {
        const km = distances.get(o.id);
        return (
          <div>
            <Valeur v={o.lieu ?? o.ville} />
            {km !== undefined && (
              <span className="mt-0.5 block text-[11.5px] text-muted tabular-nums">
                {formatDistance(km)}
                {carte.data?.depart ? ` de ${carte.data.depart.nom}` : ''}
              </span>
            )}
          </div>
        );
      },
    },
    {
      cle: 'contrat',
      libelle: 'Contrat',
      cellule: (o) => <Valeur v={o.contrat} />,
    },
    {
      cle: 'teletravail',
      libelle: 'Mode de travail',
      cellule: (o) => {
        const confirme = o.suivi.package?.teletravailConfirme?.trim();
        if (confirme) {
          return (
            <div>
              <span className="font-medium">{confirme}</span>
              <span className="block text-[11px] text-subtle">confirmé (package)</span>
            </div>
          );
        }
        return <Valeur v={o.teletravail.mode === 'non_indique' ? null : LIBELLES_MODE_TRAVAIL[o.teletravail.mode]} />;
      },
    },
    {
      cle: 'fixe',
      libelle: 'Salaire fixe brut annuel',
      cellule: (o) => {
        const fixe = formatFixeBrut(o.suivi.package?.fixeBrutAnnuel);
        if (fixe) return <span className="font-semibold tabular-nums">{fixe}</span>;
        if (o.salaire.texte) {
          return (
            <div>
              <span>{o.salaire.texte}</span>
              <span className="block text-[11px] text-subtle">lu dans l’annonce</span>
            </div>
          );
        }
        return <Valeur v={null} />;
      },
    },
    {
      cle: 'variable',
      libelle: 'Variable / bonus',
      cellule: (o) => <Valeur v={o.suivi.package?.variable || null} />,
    },
    {
      cle: 'interessement',
      libelle: 'Intéressement / participation',
      cellule: (o) => <Valeur v={o.suivi.package?.interessement || null} />,
    },
    {
      cle: 'avantages',
      libelle: 'Avantages',
      cellule: (o) =>
        o.suivi.package?.avantages ? (
          <p className="whitespace-pre-wrap">{o.suivi.package.avantages}</p>
        ) : (
          <Valeur v={null} />
        ),
    },
    {
      cle: 'debut',
      libelle: 'Date de début envisagée',
      cellule: (o) => <Valeur v={dateFr(o.suivi.package?.dateDebut)} />,
    },
    {
      cle: 'limite',
      libelle: 'Date limite de réponse',
      cellule: (o) => {
        const d = o.suivi.package?.dateLimiteReponse ?? null;
        if (!d) return <Valeur v={null} />;
        const urgent = d <= ajouterJours(jour, 3);
        return (
          <Badge ton={urgent ? 'attention' : 'neutre'}>
            <CalendarClock aria-hidden className="size-3" /> {dateFr(d)}
            {d < jour ? ' (dépassée)' : d === jour ? ' (aujourd’hui)' : ''}
          </Badge>
        );
      },
    },
    {
      cle: 'avancement',
      libelle: 'Entretiens & tests',
      cellule: (o) => {
        const nbE = o.suivi.entretiens.length;
        const nbT = o.suivi.tests?.length ?? 0;
        if (!nbE && !nbT) return <Valeur v={null} />;
        return (
          <span>
            {[nbE > 0 && pluriel(nbE, 'entretien'), nbT > 0 && pluriel(nbT, 'test')].filter(Boolean).join(' · ')}
          </span>
        );
      },
    },
    {
      cle: 'negociation',
      libelle: 'Notes de négociation',
      cellule: (o) =>
        o.suivi.package?.notesNegociation ? (
          <div className="max-h-44 overflow-y-auto">
            <Markdown texte={o.suivi.package.notesNegociation} sautsDeLigne />
          </div>
        ) : (
          <Valeur v={null} />
        ),
    },
    {
      cle: 'notes',
      libelle: 'Notes de suivi',
      cellule: (o) =>
        o.suivi.notes.trim() ? (
          <div className="max-h-40 overflow-y-auto">
            <Markdown texte={o.suivi.notes} sautsDeLigne />
          </div>
        ) : (
          <Valeur v={null} />
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Barre de sélection (2 à 4 offres) */}
      <Carte>
        <CorpsCarte className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-muted">
              Comparez <strong className="font-medium text-foreground">2 à {MAX_COLONNES} offres</strong> côte à côte. Les champs non renseignés affichent{' '}
              <span className="italic">non indiqué</span> (aucune estimation de salaire net ni conversion automatique).
            </p>
            <span className="text-[12px] text-subtle tabular-nums">
              {selectionnees.length} / {MAX_COLONNES} sélectionnée{selectionnees.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectionnees.map((o) => (
              <span
                key={o.id}
                className="inline-flex max-w-xs items-center gap-1.5 rounded-full border border-border bg-surface-2/70 py-1 pr-1.5 pl-3 text-[12.5px]"
              >
                <span className="truncate font-medium">{o.entreprise ?? 'Entreprise'}</span>
                <span className="truncate text-muted">— {o.poste ?? 'Poste'}</span>
                <button
                  type="button"
                  aria-label={`Retirer ${o.entreprise ?? o.id} du comparateur`}
                  onClick={() => retirer(o.id)}
                  className="rounded-full p-0.5 text-subtle hover:bg-surface hover:text-foreground"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </span>
            ))}

            {selectionnees.length < MAX_COLONNES && disponibles.length > 0 && (
              <div className="relative min-w-60 flex-1 sm:max-w-sm">
                <Plus aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle" />
                <Liste
                  aria-label="Ajouter une offre au comparateur"
                  value=""
                  onChange={(e) => ajouter(e.target.value)}
                  className="h-8 pl-8 text-[12.5px] text-muted"
                >
                  <option value="">Ajouter une offre à comparer…</option>
                  {disponibles.map((o) => (
                    <option key={o.id} value={o.id}>
                      {estPrioritaireComparateur(o) ? '★ ' : ''}
                      {o.entreprise ?? 'Entreprise'} — {o.poste ?? 'Poste'} ({libelleStatut(o.statut)}
                      {aDesConditions(o) ? ', package saisi' : ''})
                    </option>
                  ))}
                </Liste>
              </div>
            )}
          </div>
        </CorpsCarte>
      </Carte>

      {selectionnees.length < 2 ? (
        <EtatVide icone={Scale} titre="Sélectionnez au moins deux offres">
          Choisissez une seconde offre dans la liste ci-dessus pour afficher le tableau comparatif.
        </EtatVide>
      ) : (
        <Carte className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-border bg-surface-2/60">
                  <th
                    scope="col"
                    className="sticky left-0 z-10 w-32 bg-surface-2 px-3 py-3 text-[12px] font-medium text-muted align-top shadow-[1px_0_0_var(--border)] sm:w-44 sm:px-4"
                  >
                    Critère
                  </th>
                  {selectionnees.map((o) => (
                    <th key={o.id} scope="col" className="min-w-48 border-l border-border px-3.5 py-3 align-top font-normal sm:min-w-52 sm:px-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <PastilleStatut statut={o.statut} />
                          <Link to={`/offres/${o.id}`} className="block text-[14px] font-semibold text-foreground hover:text-accent hover:underline">
                            {o.poste ?? 'Poste non indiqué'}
                          </Link>
                          <p className="text-[12.5px] text-muted">{o.entreprise ?? 'Entreprise non indiquée'}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => retirer(o.id)}
                          aria-label={`Retirer ${o.poste ?? o.id}`}
                          className="rounded p-1 text-subtle hover:bg-surface hover:text-foreground"
                        >
                          <X aria-hidden className="size-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lignes.map((ligne) => (
                  <tr key={ligne.cle} className="align-top">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-surface px-3 py-3 text-[12px] font-medium text-muted shadow-[1px_0_0_var(--border)] sm:px-4"
                    >
                      {ligne.libelle}
                    </th>
                    {selectionnees.map((o) => (
                      <td key={o.id} className="border-l border-border px-3.5 py-3 sm:px-4">
                        {ligne.cellule(o)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Carte>
      )}
    </div>
  );
}
