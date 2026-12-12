import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Hand,
  Inbox,
  Send,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LIBELLES_MODE_TRAVAIL, type Statut } from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { EtatVide } from '@/components/etat-vide';
import { BadgeExperience, DetailExperience } from '@/components/experience';
import { EntetePage } from '@/components/layout';
import { Markdown } from '@/components/markdown';
import { LiensSources } from '@/components/sources';
import { PastilleStatut } from '@/components/statut';
import { Badge } from '@/components/ui/badge';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ } from '@/components/ui/input';
import { Touche } from '@/components/ui/kbd';
import { Squelette } from '@/components/ui/skeleton';
import { Valeur } from '@/components/valeur';
import { useRaccourcis } from '@/hooks/raccourcis';
import { useCarte, useDonnees, useModifierSuiviOffre } from '@/lib/api';
import { distancesParOffre, formatDistance } from '@/lib/carte';
import { dateFr, pluriel } from '@/lib/format';
import { libelleStatut } from '@/lib/statuts';
import {
  composerNoteEcart,
  enregistrerNavigationOffres,
  fileTriage,
  MOTIFS_ECART_RAPIDES,
  type ActionTriage,
} from '@/lib/triage';

export function PageTriage() {
  const { data, isPending, error } = useDonnees();
  const carte = useCarte();
  const modifier = useModifierSuiviOffre();
  const naviguer = useNavigate();

  const distances = useMemo(() => distancesParOffre(carte.data), [carte.data]);
  const depart = carte.data?.depart ?? null;
  const restantes = useMemo(() => (data ? fileTriage(data.offres) : []), [data]);

  const [index, setIndex] = useState(0);
  const [cibleId, setCibleId] = useState<string | null>(null);
  const [historique, setHistorique] = useState<ActionTriage[]>([]);
  const [motifEcart, setMotifEcart] = useState('');
  const [annonceDepliee, setAnnonceDepliee] = useState(false);

  // Après un Annuler, on revient directement sur l'offre qui vient de réapparaître dans la file.
  useEffect(() => {
    if (!cibleId) return;
    const pos = restantes.findIndex((o) => o.id === cibleId);
    if (pos !== -1) {
      setIndex(pos);
      setCibleId(null);
    }
  }, [cibleId, restantes]);

  const indexValide = restantes.length === 0 ? 0 : Math.min(index, restantes.length - 1);
  const courante = restantes[indexValide] ?? null;
  const lectureSeule = data?.etatSuivi.lectureSeule ?? false;

  useEffect(() => {
    setMotifEcart('');
    setAnnonceDepliee(false);
  }, [courante?.id]);

  const passer = () => {
    if (restantes.length <= 1) return;
    setIndex((i) => (i + 1) % restantes.length);
  };

  const revenir = () => {
    if (restantes.length <= 1) return;
    setIndex((i) => (i - 1 + restantes.length) % restantes.length);
  };

  const decider = (nouveauStatut: Extract<Statut, 'retenue' | 'a_postuler' | 'ecartee'>, motifForce?: string) => {
    if (!courante || lectureSeule || modifier.isPending) return;
    const action: ActionTriage = {
      offreId: courante.id,
      poste: courante.poste ?? 'Poste non indiqué',
      entreprise: courante.entreprise ?? 'Entreprise non indiquée',
      nouveauStatut,
      statutAvant: courante.suivi.statut,
      notesAvant: courante.suivi.notes,
    };
    const motif = nouveauStatut === 'ecartee' ? (motifForce ?? motifEcart).trim() : '';
    const nouvellesNotes = motif ? composerNoteEcart(courante.suivi.notes, motif) : undefined;

    modifier.mutate(
      {
        id: courante.id,
        patch: nouvellesNotes !== undefined ? { statut: nouveauStatut, notes: nouvellesNotes } : { statut: nouveauStatut },
      },
      {
        onSuccess: () => {
          setHistorique((h) => [...h, action]);
          setMotifEcart('');
        },
      },
    );
  };

  const annulerDerniere = () => {
    if (historique.length === 0 || lectureSeule || modifier.isPending) return;
    const derniere = historique[historique.length - 1];
    modifier.mutate(
      {
        id: derniere.offreId,
        patch: { statut: derniere.statutAvant, notes: derniere.notesAvant },
      },
      {
        onSuccess: () => {
          setHistorique((h) => h.slice(0, -1));
          setCibleId(derniere.offreId);
        },
      },
    );
  };

  useRaccourcis({
    r: () => decider('retenue'),
    p: () => decider('a_postuler'),
    e: () => decider('ecartee'),
    j: passer,
    ArrowRight: passer,
    k: revenir,
    ArrowLeft: revenir,
    u: annulerDerniere,
    Escape: () => naviguer('/offres'),
  });

  if (isPending) {
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-56" />
        <Squelette className="h-80" />
      </div>
    );
  }
  if (error) {
    return (
      <EtatVide icone={AlertCircle} titre="Impossible de charger les offres">
        {error.message}
      </EtatVide>
    );
  }

  const totalSession = restantes.length + historique.length;
  const avancement = totalSession > 0 ? Math.round((historique.length / totalSession) * 100) : 100;
  const derniere = historique[historique.length - 1] ?? null;

  const ouvrirFiche = () => {
    enregistrerNavigationOffres({
      ids: restantes.map((o) => o.id),
      retour: '/offres/triage',
    });
  };

  const compteParStatut = (s: Statut) => historique.filter((h) => h.nouveauStatut === s).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/offres" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground">
          <ArrowLeft aria-hidden className="size-3.5" /> Offres
        </Link>
        {restantes.length > 0 && (
          <div className="flex items-center gap-2 text-[13px] text-muted">
            <span className="tabular-nums">
              {indexValide + 1} / {restantes.length} à trier
              {historique.length > 0 && ` · ${pluriel(historique.length, 'triée')}`}
            </span>
            {restantes.length > 1 && (
              <div className="flex items-center gap-1">
                <Bouton variante="secondaire" taille="iconePetit" aria-label="Offre précédente (k ou ←)" title="Précédente (← ou k)" onClick={revenir}>
                  <ChevronLeft aria-hidden />
                </Bouton>
                <Bouton variante="secondaire" taille="iconePetit" aria-label="Passer à la suivante (j ou →)" title="Passer (→ ou j)" onClick={passer}>
                  <ChevronRight aria-hidden />
                </Bouton>
              </div>
            )}
          </div>
        )}
      </div>

      <EntetePage
        titre="Triage des nouvelles offres"
        description="Passez en revue les offres au statut « nouvelle » une par une. Aucune pré-sélection automatique : chaque décision est la vôtre."
      />

      {totalSession > 0 && (
        <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={avancement} aria-valuemin={0} aria-valuemax={100} aria-label="Progression du triage">
          <div className="h-full rounded-full bg-accent transition-all duration-200" style={{ width: `${avancement}%` }} />
        </div>
      )}

      {lectureSeule && (
        <div role="status" className="mb-4 rounded-xl border border-border bg-warning-bg px-4 py-2.5 text-[13px] text-warning-fg">
          Le suivi est en lecture seule : les décisions de triage sont désactivées tant que l’erreur sur <code>/data/suivi.json</code> n’est pas résolue.
        </div>
      )}

      {modifier.error && (
        <div role="alert" className="mb-4 rounded-xl border border-border bg-danger-bg px-4 py-2.5 text-[13px] text-danger-fg">
          {modifier.error.message}
        </div>
      )}

      {derniere && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-[13px] shadow-xs">
          <span className="min-w-0 truncate text-muted">
            Dernière décision : <strong className="font-medium text-foreground">{derniere.entreprise}</strong> — {derniere.poste} →{' '}
            <strong className="font-medium text-foreground">{libelleStatut(derniere.nouveauStatut)}</strong>
          </span>
          <Bouton variante="secondaire" taille="petit" className="h-7 shrink-0" disabled={lectureSeule || modifier.isPending} onClick={annulerDerniere}>
            <Undo2 aria-hidden /> Annuler <Touche className="ml-0.5 hidden sm:inline-flex">u</Touche>
          </Bouton>
        </div>
      )}

      {!courante ? (
        <EtatVide
          icone={historique.length > 0 ? CheckCircle2 : Inbox}
          titre={historique.length > 0 ? 'Toutes les nouvelles offres sont triées' : 'Aucune nouvelle offre à trier'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/offres" className={variantesBouton({ variante: 'principal', taille: 'petit' })}>
                Voir les offres
              </Link>
              <Link to="/candidatures" className={variantesBouton({ variante: 'secondaire', taille: 'petit' })}>
                Candidatures <ArrowRight aria-hidden />
              </Link>
            </div>
          }
        >
          {historique.length > 0 ? (
            <>
              Bilan de cette session : {pluriel(compteParStatut('retenue'), 'retenue')}, {pluriel(compteParStatut('a_postuler'), 'à postuler')},{' '}
              {pluriel(compteParStatut('ecartee'), 'écartée')}.
            </>
          ) : (
            <>Toutes les offres actuelles ont déjà un statut. Les prochaines arrivées du digest ou vos ajouts manuels apparaîtront ici.</>
          )}
        </EtatVide>
      ) : (
        <div className="space-y-4">
          <Carte>
            <EnteteCarte className="flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <PastilleStatut statut={courante.statut} />
                  <BadgesCible classification={courante.classification} />
                  <BadgeExperience e={courante.experience} />
                  {courante.manuelle && (
                    <Badge>
                      <Hand aria-hidden className="size-3" /> ajoutée à la main
                    </Badge>
                  )}
                </div>
                <TitreCarte className="text-lg sm:text-xl">{courante.poste ?? 'Poste non indiqué'}</TitreCarte>
                <p className="mt-1 text-sm text-muted">
                  {courante.entreprise && courante.cleEntreprise ? (
                    <Link to={`/entreprises?e=${encodeURIComponent(courante.cleEntreprise)}`} className="font-medium hover:text-foreground hover:underline">
                      {courante.entreprise}
                    </Link>
                  ) : (
                    (courante.entreprise ?? 'Entreprise non indiquée')
                  )}
                  {courante.lieu ? ` · ${courante.lieu}` : ''}
                  {depart && distances.has(courante.id) ? ` (${formatDistance(distances.get(courante.id)!)})` : ''}
                </p>
              </div>
              <Link
                to={`/offres/${courante.id}`}
                onClick={ouvrirFiche}
                className={variantesBouton({ variante: 'secondaire', taille: 'petit' })}
              >
                <ExternalLink aria-hidden /> Ouvrir la fiche
              </Link>
            </EnteteCarte>

            <CorpsCarte className="space-y-5">
              <dl className="grid gap-3 rounded-lg border border-border bg-surface-2/40 p-3.5 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-muted">Contrat</dt>
                  <dd className="mt-0.5 font-medium">
                    <Valeur v={courante.contrat} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Mode de travail</dt>
                  <dd className="mt-0.5">
                    {courante.teletravail.mode === 'non_indique' ? (
                      <Valeur v={null} />
                    ) : (
                      <span className="font-medium">
                        {LIBELLES_MODE_TRAVAIL[courante.teletravail.mode]}
                        {courante.teletravail.extrait && <span className="block text-[12px] font-normal text-muted">« {courante.teletravail.extrait} »</span>}
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Salaire</dt>
                  <dd className="mt-0.5 font-medium">
                    <Valeur v={courante.salaire.texte} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Publiée / Vue le</dt>
                  <dd className="mt-0.5">
                    <Valeur v={dateFr(courante.publiee) ?? courante.publieeBrut} />
                    <span className="block text-[12px] text-subtle">
                      Vue le {dateFr(courante.dateDigest ?? courante.fiche?.date ?? courante.manuelle?.ajouteeLe.slice(0, 10)) ?? '—'}
                    </span>
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted">Sources</dt>
                  <dd className="mt-1">
                    {courante.sources.length > 0 ? <LiensSources sources={courante.sources} /> : <Valeur v={null} />}
                  </dd>
                </div>
              </dl>

              {courante.experience.niveau !== 'non_indique' && (
                <div>
                  <p className="mb-1 text-[12px] font-medium text-muted">Expérience demandée</p>
                  <DetailExperience e={courante.experience} />
                </div>
              )}

              {courante.remarques && (
                <div>
                  <p className="mb-1 text-[12px] font-medium text-muted">Remarques</p>
                  <p className="text-sm text-foreground">{courante.remarques}</p>
                </div>
              )}

              {courante.fiche?.adequation && (
                <div>
                  <p className="mb-1 text-[12px] font-medium text-muted">Adéquation</p>
                  <Markdown texte={courante.fiche.adequation} />
                </div>
              )}

              {(courante.fiche?.texteAnnonce ?? courante.manuelle?.texteAnnonce) && (() => {
                const texte = (courante.fiche?.texteAnnonce ?? courante.manuelle?.texteAnnonce)!;
                const long = texte.length > 900 || texte.split('\n').length > 14;
                return (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-muted">Annonce</p>
                      {long && (
                        <Bouton variante="fantome" taille="petit" className="h-7 text-[12px]" onClick={() => setAnnonceDepliee((d) => !d)}>
                          {annonceDepliee ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
                          {annonceDepliee ? 'Réduire' : 'Afficher toute l’annonce'}
                        </Bouton>
                      )}
                    </div>
                    <div className={long && !annonceDepliee ? 'max-h-72 overflow-y-auto rounded-lg border border-border bg-surface-2/30 p-3.5' : 'rounded-lg border border-border bg-surface-2/30 p-3.5'}>
                      <Markdown texte={texte} />
                    </div>
                  </div>
                );
              })()}
            </CorpsCarte>
          </Carte>

          <Carte className="mb-20 lg:mb-0">
            <CorpsCarte className="space-y-3 pt-4">
              <div className="hidden flex-wrap items-center gap-2 lg:flex">
                <Bouton variante="principal" disabled={lectureSeule || modifier.isPending} onClick={() => decider('retenue')}>
                  <BookmarkCheck aria-hidden /> Retenir{' '}
                  <Touche className="ml-1 hidden border-accent-foreground/25 bg-accent-foreground/15 text-accent-foreground sm:inline-flex">r</Touche>
                </Bouton>
                <Bouton variante="secondaire" disabled={lectureSeule || modifier.isPending} onClick={() => decider('a_postuler')}>
                  <Send aria-hidden /> À postuler <Touche className="ml-1 hidden sm:inline-flex">p</Touche>
                </Bouton>
                <Bouton
                  variante="secondaire"
                  className="text-danger-fg hover:border-danger-fg/40 hover:bg-danger-bg"
                  disabled={lectureSeule || modifier.isPending}
                  onClick={() => decider('ecartee')}
                >
                  <XCircle aria-hidden /> Écarter <Touche className="ml-1 hidden sm:inline-flex">e</Touche>
                </Bouton>
                {restantes.length > 1 && (
                  <Bouton variante="fantome" className="ml-auto" onClick={passer}>
                    Passer <ChevronRight aria-hidden /> <Touche className="ml-1 hidden sm:inline-flex">→</Touche>
                  </Bouton>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:border-t lg:border-border lg:pt-3">
                <span className="text-[12px] text-muted">Écarter avec motif rapide :</span>
                {MOTIFS_ECART_RAPIDES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={lectureSeule || modifier.isPending}
                    onClick={() => decider('ecartee', m)}
                    className="rounded-md border border-border bg-surface-2/60 px-2.5 py-1.5 text-[12.5px] text-muted transition-colors hover:border-border-strong hover:text-foreground disabled:opacity-50 sm:px-2 sm:py-1 sm:text-[12px]"
                  >
                    {m}
                  </button>
                ))}
                <form
                  className="flex w-full items-center gap-1.5 sm:min-w-52 sm:flex-1"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    decider('ecartee');
                  }}
                >
                  <Champ
                    type="text"
                    aria-label="Motif d’écart personnalisé (facultatif)"
                    placeholder="Autre motif (facultatif)…"
                    value={motifEcart}
                    disabled={lectureSeule || modifier.isPending}
                    onChange={(ev) => setMotifEcart(ev.target.value)}
                    className="sm:h-8 sm:text-[12.5px]"
                  />
                  {motifEcart.trim() && (
                    <Bouton type="submit" taille="petit" variante="secondaire" className="shrink-0 text-danger-fg" disabled={lectureSeule || modifier.isPending}>
                      Écarter
                    </Bouton>
                  )}
                </form>
              </div>
            </CorpsCarte>
          </Carte>

          {/* Barre de décision fixe au pouce sur téléphone (au-dessus de la barre de navigation basse). */}
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-border bg-surface/95 px-2.5 py-2 shadow-sm backdrop-blur lg:hidden">
            <div className={restantes.length > 1 ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
              <Bouton
                variante="secondaire"
                className="h-11 flex-col gap-0.5 px-1 text-[11.5px] text-danger-fg hover:bg-danger-bg"
                disabled={lectureSeule || modifier.isPending}
                onClick={() => decider('ecartee')}
              >
                <XCircle aria-hidden className="size-4" />
                <span>Écarter</span>
              </Bouton>
              <Bouton
                variante="principal"
                className="h-11 flex-col gap-0.5 px-1 text-[11.5px]"
                disabled={lectureSeule || modifier.isPending}
                onClick={() => decider('retenue')}
              >
                <BookmarkCheck aria-hidden className="size-4" />
                <span>Retenir</span>
              </Bouton>
              <Bouton
                variante="secondaire"
                className="h-11 flex-col gap-0.5 px-1 text-[11.5px]"
                disabled={lectureSeule || modifier.isPending}
                onClick={() => decider('a_postuler')}
              >
                <Send aria-hidden className="size-4" />
                <span>Postuler</span>
              </Bouton>
              {restantes.length > 1 && (
                <Bouton
                  variante="fantome"
                  className="h-11 flex-col gap-0.5 px-1 text-[11.5px]"
                  onClick={passer}
                >
                  <ChevronRight aria-hidden className="size-4" />
                  <span>Passer</span>
                </Bouton>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
