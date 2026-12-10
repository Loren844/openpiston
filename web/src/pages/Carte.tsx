// Carte (v6) : où sont les offres par rapport à un point de départ, à vol d'oiseau.
// Les offres sont placées au centre de leur ville ; un lieu vague ou ambigu n'est jamais deviné : il reste
// « à placer » (ville à choisir ou clic sur la carte). Tout est local : aucune tuile, aucun géocodeur en ligne.
import { AlertCircle, Crosshair, Loader2, MapPin, MapPinned, Navigation, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { LieuCarte, Ville } from '@shared/types';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { CERCLES, Planisphere } from '@/components/planisphere';
import { PastilleStatut } from '@/components/statut';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useActionCarte, useCarte, useDonnees, useVillesCarte } from '@/lib/api';
import { MOTIFS, formatDistance, lieuxAPlacer, pointsCarte, type PointCarte } from '@/lib/carte';
import { pluriel } from '@/lib/format';
import { COULEUR_STATUT, ORDRE_STATUT, libelleStatut } from '@/lib/statuts';
import { cn } from '@/lib/utils';

const nomVille = (v: Ville) => `${v.nom} (${v.pays})`;

/** Champ de recherche d'une ville embarquée, avec ses résultats. */
function ChoixVille({ libelle, onChoisir, autoFocus }: { libelle: string; onChoisir: (v: Ville) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const r = useVillesCarte(q);
  return (
    <div className="space-y-1">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
        <Champ type="search" aria-label={libelle} placeholder={libelle} value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" autoFocus={autoFocus} />
      </div>
      {q.trim().length >= 2 && (
        <ul className="max-h-48 overflow-y-auto rounded-md border border-border text-[13px]">
          {r.isPending ? (
            <li className="px-3 py-2 text-muted">Recherche…</li>
          ) : !r.data?.villes.length ? (
            <li className="px-3 py-2 text-muted">Aucune ville de ce nom dans les données embarquées.</li>
          ) : (
            r.data.villes.map((v) => (
              <li key={`${v.nom}-${v.lat}-${v.lon}`}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-surface-2"
                  onClick={() => {
                    onChoisir(v);
                    setQ('');
                  }}
                >
                  <span>{nomVille(v)}</span>
                  <span className="text-[11.5px] text-subtle">{v.population ? `${new Intl.NumberFormat('fr-FR').format(v.population)} hab.` : ''}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

export default function PageCarte() {
  const carte = useCarte();
  const donnees = useDonnees();
  const m = useActionCarte();
  const [params, setParams] = useSearchParams();
  const choisi = params.get('point');
  const ecartees = params.get('ecartees') === '1';
  const [modeClic, setModeClic] = useState<{ type: 'depart' } | { type: 'lieu'; lieu: string } | null>(null);
  const [placement, setPlacement] = useState<string | null>(null);
  const [recentrage, setRecentrage] = useState<{ cle: string; n: number } | undefined>(undefined);

  const maj = (cle: string, valeur: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (valeur) n.set(cle, valeur);
        else n.delete(cle);
        return n;
      },
      { replace: true },
    );

  const points = useMemo(() => (carte.data ? pointsCarte(carte.data, donnees.data?.offres ?? [], ecartees) : []), [carte.data, donnees.data, ecartees]);
  const aPlacer = useMemo(() => (carte.data ? lieuxAPlacer(carte.data) : []), [carte.data]);
  const manuels = useMemo(() => (carte.data?.lieux ?? []).filter((l) => l.position?.origine === 'manuel'), [carte.data]);

  if (carte.isPending || donnees.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-96" />
      </div>
    );
  const erreur = carte.error ?? donnees.error;
  if (erreur) return <EtatVide icone={AlertCircle} titre="Carte indisponible">{erreur.message}</EtatVide>;

  const etat = carte.data!;
  const depart = etat.depart;
  const sansLieu = etat.lieux.filter((l) => !l.lieu).reduce((n, l) => n + l.offres.length, 0);
  const placees = points.reduce((n, p) => n + p.offres.length, 0);
  const pointChoisi = points.find((p) => p.cle === choisi) ?? null;

  const placer = (lieu: string, v: { nom: string; pays: string | null; lat: number; lon: number }) =>
    m.mutate({ action: 'placer', lieu, position: { nom: v.nom, pays: v.pays, lat: v.lat, lon: v.lon } }, { onSuccess: () => setPlacement(null) });

  return (
    <>
      <EntetePage
        titre="Carte"
        description={
          <>
            {pluriel(placees, 'offre placée', 'offres placées')} au centre de leur ville
            {aPlacer.length > 0 && `, ${pluriel(aPlacer.length, 'lieu', 'lieux')} à placer`}
            {sansLieu > 0 && `, ${pluriel(sansLieu, 'offre')} sans lieu`}. Distances à vol d’oiseau ; aucune adresse exacte, aucun service en ligne.
          </>
        }
      />
      {etat.erreur && <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{etat.erreur}</p>}
      {!etat.villesDisponibles && (
        <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">
          Données de villes absentes de cette installation (dist/geo/villes.tsv.gz) : aucune offre n’est placée automatiquement. Lancez <code>npm run build</code>, ou placez les lieux à la main.
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-3">
          <Planisphere
            points={points}
            depart={depart}
            choisi={choisi}
            onChoisir={(cle) => maj('point', cle)}
            modeClic={modeClic ? (modeClic.type === 'depart' ? 'le point de départ' : `« ${modeClic.lieu} »`) : null}
            onClicCarte={(lat, lon) => {
              if (!modeClic) return;
              const nom = `Point choisi (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
              if (modeClic.type === 'depart') m.mutate({ action: 'depart', depart: { nom, lat, lon } });
              else placer(modeClic.lieu, { nom: modeClic.lieu, pays: null, lat, lon });
              setModeClic(null);
            }}
            recentrage={recentrage}
            bulle={pointChoisi && <Bulle point={pointChoisi} fermer={() => maj('point', null)} />}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
            {ORDRE_STATUT.filter((s) => ecartees || s !== 'ecartee').map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cn('size-2.5 rounded-full', COULEUR_STATUT[s])} /> {libelleStatut(s)}
              </span>
            ))}
            <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={ecartees} onChange={(e) => maj('ecartees', e.target.checked ? '1' : null)} />
              Afficher les écartées
            </label>
          </div>
          <p className="text-[11.5px] text-subtle">
            Frontières : Natural Earth (domaine public). Villes : GeoNames, licence CC BY 4.0. Projection Equal Earth. Molette ou boutons pour zoomer, glisser pour se déplacer.
          </p>
        </div>

        <div className="space-y-4">
          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <Navigation aria-hidden className="size-4" /> Point de départ
              </TitreCarte>
            </EnteteCarte>
            <CorpsCarte className="space-y-3">
              {depart ? (
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{depart.nom}</p>
                    <p className="text-[12px] text-muted">Cercles à {CERCLES.map((k) => `${k}`).join(', ')} km</p>
                  </div>
                  <Bouton taille="iconePetit" variante="fantome" aria-label="Retirer le point de départ" onClick={() => m.mutate({ action: 'depart', depart: null })}>
                    <X aria-hidden />
                  </Bouton>
                </div>
              ) : (
                <p className="text-[12.5px] text-muted">Non choisi. Votre ville, ou celle d’où vous partiriez : les distances sont mesurées depuis ce point.</p>
              )}
              <ChoixVille libelle="Chercher une ville…" onChoisir={(v) => m.mutate({ action: 'depart', depart: { nom: nomVille(v), lat: v.lat, lon: v.lon } })} />
              <Bouton taille="petit" variante={modeClic?.type === 'depart' ? 'principal' : 'secondaire'} onClick={() => setModeClic(modeClic?.type === 'depart' ? null : { type: 'depart' })}>
                <Crosshair aria-hidden /> {modeClic?.type === 'depart' ? 'Annuler' : 'Choisir sur la carte'}
              </Bouton>
            </CorpsCarte>
          </Carte>

          {depart && points.length > 0 && (
            <Carte>
              <EnteteCarte>
                <TitreCarte>Du plus proche au plus loin</TitreCarte>
              </EnteteCarte>
              <CorpsCarte>
                <ul className="space-y-1 text-[13px]">
                  {points.map((p) => (
                    <li key={p.cle}>
                      <button type="button" className="flex w-full items-center gap-2 text-left hover:underline" onClick={() => {
                          maj('point', p.cle);
                          setRecentrage((r) => ({ cle: p.cle, n: (r?.n ?? 0) + 1 }));
                        }}
                      >
                        <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', COULEUR_STATUT[p.statut])} />
                        <span className="min-w-0 flex-1 truncate">
                          {p.position.nom} <span className="text-muted">· {pluriel(p.offres.length, 'offre')}</span>
                        </span>
                        <span className="shrink-0 text-muted tabular-nums">{formatDistance(p.distance ?? 0)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </CorpsCarte>
            </Carte>
          )}

          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <MapPinned aria-hidden className="size-4" /> À placer ({aPlacer.length})
              </TitreCarte>
            </EnteteCarte>
            <CorpsCarte className="space-y-3">
              {aPlacer.length === 0 ? (
                <p className="text-[12.5px] text-subtle">Tous les lieux sont placés.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {aPlacer.map((l) => (
                    <LieuAPlacer
                      key={l.lieu}
                      lieu={l}
                      ouvert={placement === l.lieu}
                      basculer={() => setPlacement(placement === l.lieu ? null : l.lieu)}
                      placer={(v) => placer(l.lieu!, v)}
                      cliquer={() => setModeClic({ type: 'lieu', lieu: l.lieu! })}
                    />
                  ))}
                </ul>
              )}
              {manuels.length > 0 && (
                <div className="space-y-1 border-t border-border pt-3">
                  <p className="text-[12px] font-medium text-muted">Placés à la main</p>
                  <ul className="space-y-1 text-[12.5px]">
                    {manuels.map((l) => (
                      <li key={l.lieu} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">
                          « {l.lieu} » → {l.position!.nom}
                        </span>
                        <Bouton taille="petit" variante="fantome" className="h-6 px-1.5 text-[12px]" onClick={() => m.mutate({ action: 'placer', lieu: l.lieu!, position: null })}>
                          Retirer
                        </Bouton>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {m.error && <p className="text-[12px] text-danger-fg">{m.error.message}</p>}
              {m.isPending && (
                <p className="inline-flex items-center gap-1 text-[12px] text-muted">
                  <Loader2 aria-hidden className="size-3.5 animate-spin" /> Enregistrement…
                </p>
              )}
            </CorpsCarte>
          </Carte>
        </div>
      </div>
    </>
  );
}

function LieuAPlacer({ lieu, ouvert, basculer, placer, cliquer }: { lieu: LieuCarte; ouvert: boolean; basculer: () => void; placer: (v: Ville) => void; cliquer: () => void }) {
  return (
    <li className="py-2 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium">« {lieu.lieu} »</p>
          <p className="text-[12px] text-muted">
            {pluriel(lieu.offres.length, 'offre')} · {lieu.motif ? MOTIFS[lieu.motif] : 'non placé'}
          </p>
        </div>
        <Bouton taille="petit" variante="fantome" className="h-7 shrink-0" aria-expanded={ouvert} onClick={basculer}>
          <MapPin aria-hidden /> Placer
        </Bouton>
      </div>
      {lieu.candidats.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {lieu.candidats.map((c) => (
            <button key={`${c.nom}-${c.lat}`} type="button" onClick={() => placer(c)} className="rounded-md border border-border px-1.5 py-0.5 text-[12px] hover:bg-surface-2" title={`${new Intl.NumberFormat('fr-FR').format(c.population)} hab.`}>
              {nomVille(c)}
            </button>
          ))}
        </div>
      )}
      {ouvert && (
        <div className="mt-2 space-y-2">
          <ChoixVille libelle="Ville où placer ce lieu…" onChoisir={placer} autoFocus />
          <Bouton taille="petit" onClick={cliquer}>
            <Crosshair aria-hidden /> Cliquer sur la carte
          </Bouton>
        </div>
      )}
    </li>
  );
}

function Bulle({ point, fermer }: { point: PointCarte; fermer: () => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{point.position.nom}</p>
          <p className="text-[11.5px] text-muted">
            {point.position.origine === 'manuel' ? 'Placé à la main' : 'Centre de la ville, pas l’adresse exacte'}
            {point.distance !== null && ` · ${formatDistance(point.distance)} du départ`}
          </p>
        </div>
        <button type="button" onClick={fermer} className="rounded p-0.5 text-muted hover:bg-surface-2" aria-label="Fermer">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <ul className="max-h-56 space-y-1.5 overflow-y-auto">
        {point.offres.map((o) => (
          <li key={o.id} className="flex items-center gap-2">
            <Link to={`/offres/${o.id}`} className="min-w-0 flex-1 hover:underline">
              <span className="block truncate font-medium">{o.poste ?? 'Poste non indiqué'}</span>
              <span className="block truncate text-[12px] text-muted">{o.entreprise ?? 'Entreprise non indiquée'}</span>
            </Link>
            <PastilleStatut statut={o.statut} className="shrink-0 text-[12px]" />
          </li>
        ))}
      </ul>
      {point.lieux.length > 0 && <p className="text-[11px] text-subtle">Lieu écrit : {[...new Set(point.lieux)].join(' ; ')}</p>}
    </div>
  );
}
