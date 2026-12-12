import { AlertCircle, ArrowDown, ArrowUp, Bookmark, ChevronsUpDown, FileText, Hand, Inbox, ListChecks, Mail, Plus, Search, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CATEGORIES_ENTREPRISE, LIBELLES_CATEGORIE, LIBELLES_MODE_TRAVAIL, MODES_TRAVAIL, type Offre, type Statut } from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { EtatVide } from '@/components/etat-vide';
import { BadgeExperience } from '@/components/experience';
import { EntetePage } from '@/components/layout';
import { DialogueOffreManuelle } from '@/components/offre-manuelle';
import { LiensSources } from '@/components/sources';
import { PanneauSourcesVeille } from '@/components/sources-veille';
import { PastilleStatut } from '@/components/statut';
import { BadgeRelance } from '@/components/suivi';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Champ, Liste } from '@/components/ui/input';
import { Touche } from '@/components/ui/kbd';
import { Squelette } from '@/components/ui/skeleton';
import { useRaccourcis } from '@/hooks/raccourcis';
import { useCarte, useDonnees, useSourcesVeille } from '@/lib/api';
import { distancesParOffre, formatDistance } from '@/lib/carte';
import { dateFr } from '@/lib/format';
import { libelleStatut, ORDRE_STATUT } from '@/lib/statuts';
import { enregistrerNavigationOffres } from '@/lib/triage';
import { cn } from '@/lib/utils';

type CleTri = 'poste' | 'entreprise' | 'ville' | 'distance' | 'contrat' | 'publiee' | 'digest' | 'statut';

/** Rayons proposés pour le filtre par distance, en km. */
const DISTANCES = [10, 25, 50, 100, 200, 500, 1000];

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function valeurTri(o: Offre, cle: CleTri, distances: Map<string, number>): string | number {
  switch (cle) {
    case 'poste':
      return sansAccents(o.poste ?? '');
    case 'entreprise':
      return sansAccents(o.entreprise ?? '');
    case 'ville':
      return sansAccents(o.ville ?? '');
    case 'distance':
      return distances.get(o.id) ?? '';
    case 'contrat':
      return sansAccents(o.contrat ?? '');
    case 'publiee':
      return o.publiee ?? '';
    case 'digest':
      return o.dateDigest ?? o.fiche?.date ?? o.manuelle?.ajouteeLe.slice(0, 10) ?? '';
    case 'statut':
      return ORDRE_STATUT.indexOf(o.statut);
  }
}

function uniques(valeurs: (string | null)[]): string[] {
  return [...new Set(valeurs.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'fr'));
}

function EnTeteTri({ cle, libelle, tri, ordre, surTri, className }: { cle: CleTri; libelle: string; tri: CleTri; ordre: 'asc' | 'desc'; surTri: (c: CleTri) => void; className?: string }) {
  const actif = tri === cle;
  const Icone = !actif ? ChevronsUpDown : ordre === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={actif ? (ordre === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2 font-medium whitespace-nowrap', className)}>
      <button onClick={() => surTri(cle)} className={cn('-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground', actif && 'text-foreground')}>
        {libelle}
        <Icone aria-hidden className={cn('size-3.5', !actif && 'opacity-40')} />
      </button>
    </th>
  );
}

function Documents({ o }: { o: Offre }) {
  if (!o.cv && !o.lettre) return null;
  return (
    <span className="inline-flex items-center gap-1 text-subtle" title={[o.cv && 'CV', o.lettre && 'lettre'].filter(Boolean).join(' et ') + ' rattaché(s)'}>
      {o.cv && <FileText aria-label="CV rattaché" className="size-3.5" />}
      {o.lettre && <Mail aria-label="Lettre rattachée" className="size-3.5" />}
    </span>
  );
}

export function PageOffres() {
  const { data, isPending, error } = useDonnees();
  const carte = useCarte();
  const distances = useMemo(() => distancesParOffre(carte.data), [carte.data]);
  const depart = carte.data?.depart ?? null;
  const [params, setParams] = useSearchParams();
  const naviguer = useNavigate();
  const recherche = useRef<HTMLInputElement>(null);
  const corps = useRef<HTMLTableSectionElement>(null);
  const [selection, setSelection] = useState(-1);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [sourcesOuvertes, setSourcesOuvertes] = useState(false);
  const sourcesVeille = useSourcesVeille();

  const q = params.get('q') ?? '';
  const statut = (params.get('statut') ?? '') as Statut | '';
  const entreprise = params.get('entreprise') ?? '';
  const ville = params.get('ville') ?? '';
  const contrat = params.get('contrat') ?? '';
  const source = params.get('source') ?? '';
  const du = params.get('du') ?? '';
  const au = params.get('au') ?? '';
  const ecartees = params.get('ecartees') === '1' || statut === 'ecartee';
  const prioritaires = params.get('prioritaires') === '1';
  const categorie = params.get('categorie') ?? '';
  const tag = params.get('tag') ?? '';
  const teletravail = params.get('teletravail') ?? '';
  const distanceMax = Number(params.get('distance')) || 0;
  const tri = (params.get('tri') ?? 'digest') as CleTri;
  const ordre = (params.get('ordre') ?? (tri === 'digest' || tri === 'publiee' ? 'desc' : 'asc')) as 'asc' | 'desc';

  const maj = (cle: string, valeur: string) => {
    const p = new URLSearchParams(params);
    if (valeur) p.set(cle, valeur);
    else p.delete(cle);
    p.delete('recherche');
    setParams(p, { replace: true });
    setSelection(-1);
  };
  const surTri = (cle: CleTri) => {
    const p = new URLSearchParams(params);
    if (tri === cle) p.set('ordre', ordre === 'asc' ? 'desc' : 'asc');
    else {
      p.set('tri', cle);
      p.delete('ordre');
    }
    setParams(p, { replace: true });
  };

  // `/` depuis une autre page arrive avec ?recherche=1 ; Ctrl+K sur une source arrive avec ?sources=1.
  useEffect(() => {
    if (params.get('recherche') === '1') recherche.current?.focus();
    if (params.get('sources') === '1') setSourcesOuvertes(true);
    const f = () => recherche.current?.focus();
    window.addEventListener('openpiston:recherche', f);
    return () => window.removeEventListener('openpiston:recherche', f);
  }, [params]);

  const options = useMemo(() => {
    const o = data?.offres ?? [];
    return {
      entreprises: uniques(o.map((x) => x.entreprise)),
      villes: uniques(o.map((x) => x.ville)),
      contrats: uniques(o.map((x) => x.contrat)),
      sources: uniques(o.flatMap((x) => x.sources.map((s) => s.site))),
      tags: uniques(o.flatMap((x) => x.classification.tags)),
    };
  }, [data]);

  const filtrees = useMemo(() => {
    if (!data) return [];
    const termes = sansAccents(q).split(/\s+/).filter(Boolean);
    const res = data.offres.filter((o) => {
      if (!ecartees && o.statut === 'ecartee') return false;
      if (statut && o.statut !== statut) return false;
      if (entreprise && o.entreprise !== entreprise) return false;
      if (ville && o.ville !== ville) return false;
      if (contrat && o.contrat !== contrat) return false;
      if (source && !o.sources.some((s) => s.site === source)) return false;
      const d = o.dateDigest ?? o.fiche?.date ?? o.manuelle?.ajouteeLe.slice(0, 10) ?? '';
      if (du && (!d || d < du)) return false;
      if (au && (!d || d > au)) return false;
      if (prioritaires && !o.classification.cible && o.classification.type !== 'grand_groupe') return false;
      if (categorie && o.classification.type !== categorie) return false;
      if (tag && !o.classification.tags.includes(tag)) return false;
      if (teletravail && o.teletravail.mode !== teletravail) return false;
      // Une offre non placée sur la carte n'a pas de distance : exclue du filtre, jamais supposée proche.
      if (distanceMax && depart && !((distances.get(o.id) ?? Infinity) <= distanceMax)) return false;
      if (termes.length) {
        const texte = sansAccents([o.poste, o.entreprise, o.lieu, o.contrat, o.motifEcart, o.remarques, ...o.sources.map((s) => s.site)].filter(Boolean).join(' '));
        if (!termes.every((t) => texte.includes(t))) return false;
      }
      return true;
    });
    const sens = ordre === 'asc' ? 1 : -1;
    return res.sort((a, b) => {
      const va = valeurTri(a, tri, distances);
      const vb = valeurTri(b, tri, distances);
      // Les valeurs absentes vont toujours en dernier.
      if (va === '' && vb !== '') return 1;
      if (vb === '' && va !== '') return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sens;
    });
  }, [data, q, statut, entreprise, ville, contrat, source, du, au, ecartees, prioritaires, categorie, tag, teletravail, distanceMax, depart, distances, tri, ordre]);

  useEffect(() => {
    if (selection < 0) return;
    corps.current?.querySelector<HTMLElement>(`[data-index="${selection}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selection]);

  const memoriserListe = () => {
    const qs = params.toString();
    enregistrerNavigationOffres({
      ids: filtrees.map((o) => o.id),
      retour: qs ? `/offres?${qs}` : '/offres',
    });
  };

  useRaccourcis({
    j: () => setSelection((s) => Math.min(filtrees.length - 1, s + 1)),
    k: () => setSelection((s) => Math.max(0, s - 1)),
    Enter: () => {
      const o = filtrees[selection];
      if (o) {
        memoriserListe();
        naviguer(`/offres/${o.id}`);
      }
    },
    Escape: () => setSelection(-1),
  });

  const filtresActifs = [statut, entreprise, ville, contrat, source, du, au, q, categorie, tag, teletravail, distanceMax, prioritaires ? '1' : ''].some(Boolean);
  const nbFiltres = [statut, entreprise, ville, contrat, source, du, au, categorie, tag, teletravail, distanceMax].filter(Boolean).length;

  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger les offres">{error.message}</EtatVide>;

  const boutonAjouter = (
    <Bouton taille="petit">
      <Plus aria-hidden /> Ajouter une offre
    </Bouton>
  );
  const nbSources = sourcesVeille.data?.sources.length ?? 0;
  const nbNouvelles = data?.offres.filter((o) => o.statut === 'nouvelle').length ?? 0;
  const total = data?.offres.filter((o) => ecartees || o.statut !== 'ecartee').length ?? 0;

  return (
    <>
      <EntetePage
        titre="Offres"
        description={data ? `${filtrees.length} affichée${filtrees.length > 1 ? 's' : ''} sur ${total}${ecartees ? ' (écartées comprises)' : ''}` : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {nbNouvelles > 0 && (
              <Link to="/offres/triage" className={variantesBouton({ variante: 'principal', taille: 'petit' })}>
                <ListChecks aria-hidden />
                Trier les nouvelles ({nbNouvelles})
              </Link>
            )}
            <Bouton
              variante={sourcesOuvertes ? 'principal' : 'secondaire'}
              taille="petit"
              aria-expanded={sourcesOuvertes}
              aria-controls="panneau-sources-veille"
              onClick={() => setSourcesOuvertes((o) => !o)}
            >
              <Bookmark aria-hidden />
              Sources de veille{nbSources > 0 ? ` (${nbSources})` : ''}
            </Bouton>
            <DialogueOffreManuelle declencheur={boutonAjouter} />
          </div>
        }
      />

      {sourcesOuvertes && (
        <div id="panneau-sources-veille">
          <PanneauSourcesVeille />
        </div>
      )}

      <div className="mb-4 space-y-2.5">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
          <Champ
            ref={recherche}
            type="search"
            aria-label="Rechercher une offre (poste, entreprise, lieu, site)"
            placeholder="Rechercher un poste, une entreprise, un lieu…"
            value={q}
            onChange={(e) => maj('q', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.currentTarget.blur();
                if (q) maj('q', '');
              }
              if (e.key === 'Enter' || e.key === 'ArrowDown') {
                e.preventDefault();
                e.currentTarget.blur();
                setSelection(0);
              }
            }}
            className="pr-10 pl-9"
          />
          <Touche className="absolute top-1/2 right-2.5 hidden -translate-y-1/2 sm:inline-flex">/</Touche>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:hidden">
          <Bouton
            taille="petit"
            variante={filtresOuverts || nbFiltres > 0 ? 'principal' : 'secondaire'}
            aria-expanded={filtresOuverts}
            aria-controls="filtres-offres"
            onClick={() => setFiltresOuverts((o) => !o)}
          >
            <SlidersHorizontal aria-hidden />
            Filtres{nbFiltres > 0 ? ` (${nbFiltres})` : ''}
          </Bouton>
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5">
            <Liste
              aria-label="Trier les offres par"
              value={tri}
              onChange={(e) => surTri(e.target.value as CleTri)}
              className="h-9 max-w-[11rem] text-[13px]"
            >
              <option value="digest">Tri : Vue le</option>
              <option value="publiee">Tri : Publiée</option>
              <option value="statut">Tri : Statut</option>
              <option value="entreprise">Tri : Entreprise</option>
              <option value="poste">Tri : Poste</option>
              <option value="ville">Tri : Ville</option>
              {depart && <option value="distance">Tri : Distance</option>}
              <option value="contrat">Tri : Contrat</option>
            </Liste>
            <Bouton
              taille="iconePetit"
              variante="secondaire"
              aria-label={ordre === 'asc' ? 'Ordre croissant (inverser)' : 'Ordre décroissant (inverser)'}
              title={ordre === 'asc' ? 'Croissant' : 'Décroissant'}
              onClick={() => maj('ordre', ordre === 'asc' ? 'desc' : 'asc')}
            >
              {ordre === 'asc' ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
            </Bouton>
          </div>
        </div>
        <div id="filtres-offres" className={cn('grid-cols-1 gap-2 sm:grid-cols-3 md:grid lg:grid-cols-5', filtresOuverts ? 'grid' : 'hidden')}>
          <Liste aria-label="Filtrer par statut" value={statut} onChange={(e) => maj('statut', e.target.value)}>
            <option value="">Tous les statuts</option>
            {ORDRE_STATUT.map((s) => (
              <option key={s} value={s}>
                {libelleStatut(s)}
              </option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par entreprise" value={entreprise} onChange={(e) => maj('entreprise', e.target.value)}>
            <option value="">Toutes les entreprises</option>
            {options.entreprises.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par ville" value={ville} onChange={(e) => maj('ville', e.target.value)}>
            <option value="">Toutes les villes</option>
            {options.villes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par contrat" value={contrat} onChange={(e) => maj('contrat', e.target.value)}>
            <option value="">Tous les contrats</option>
            {options.contrats.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par site" value={source} onChange={(e) => maj('source', e.target.value)}>
            <option value="">Tous les sites</option>
            {options.sources.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par catégorie d’entreprise" value={categorie} onChange={(e) => maj('categorie', e.target.value)}>
            <option value="">Toutes les catégories</option>
            {[...CATEGORIES_ENTREPRISE, 'non_classee' as const].map((c) => (
              <option key={c} value={c}>
                {LIBELLES_CATEGORIE[c]}
              </option>
            ))}
          </Liste>
          <Liste aria-label="Filtrer par tag d’entreprise" value={tag} onChange={(e) => maj('tag', e.target.value)} disabled={!options.tags.length} title={options.tags.length ? undefined : 'Aucun tag : ajoutez-en dans la page Entreprises'}>
            <option value="">{options.tags.length ? 'Tous les tags' : 'Aucun tag'}</option>
            {options.tags.map((v) => (
              <option key={v} value={v}>
                #{v}
              </option>
            ))}
          </Liste>
          <Liste
            aria-label="Filtrer par mode de travail"
            value={teletravail}
            onChange={(e) => maj('teletravail', e.target.value)}
          >
            <option value="">Tous modes de travail</option>
            {[...MODES_TRAVAIL, 'non_indique' as const].map((m) => (
              <option key={m} value={m}>
                {LIBELLES_MODE_TRAVAIL[m]}
              </option>
            ))}
          </Liste>
          <Liste
            aria-label="Filtrer par distance au point de départ"
            value={depart ? String(distanceMax || '') : ''}
            onChange={(e) => maj('distance', e.target.value)}
            disabled={!depart}
            title={depart ? `Distance à vol d’oiseau depuis ${depart.nom} ; les offres non placées sont exclues` : 'Choisissez un point de départ dans la page Carte'}
          >
            <option value="">{depart ? 'Toutes distances' : 'Distance : départ à choisir'}</option>
            {DISTANCES.map((d) => (
              <option key={d} value={d}>
                À {d} km au plus
              </option>
            ))}
          </Liste>
          <div className="space-y-1 md:space-y-0">
            <span className="block text-[11.5px] text-muted md:hidden">Vue à partir du</span>
            <Champ type="date" aria-label="Vue à partir du" title="Vue à partir du" value={du} max={au || undefined} onChange={(e) => maj('du', e.target.value)} />
          </div>
          <div className="space-y-1 md:space-y-0">
            <span className="block text-[11.5px] text-muted md:hidden">Vue jusqu’au</span>
            <Champ type="date" aria-label="Vue jusqu’au" title="Vue jusqu’au" value={au} min={du || undefined} onChange={(e) => maj('au', e.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
          <label className="inline-flex cursor-pointer items-center gap-2 text-muted">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={ecartees} disabled={statut === 'ecartee'} onChange={(e) => maj('ecartees', e.target.checked ? '1' : '')} />
            Afficher les écartées
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-muted">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={prioritaires} onChange={(e) => maj('prioritaires', e.target.checked ? '1' : '')} />
            Cibles prioritaires et grands groupes
          </label>
          {filtresActifs && (
            <Bouton variante="fantome" taille="petit" className="h-8 sm:h-7" onClick={() => setParams(ecartees && statut !== 'ecartee' ? { ecartees: '1' } : {}, { replace: true })}>
              <X aria-hidden /> Réinitialiser les filtres
            </Bouton>
          )}
          <span className="ml-auto hidden items-center gap-1 text-[12px] text-subtle md:inline-flex">
            <Touche>j</Touche>
            <Touche>k</Touche> pour naviguer, <Touche>Entrée</Touche> pour ouvrir
          </span>
        </div>
      </div>

      {isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Squelette key={i} className="h-11" />
          ))}
        </div>
      ) : data.offres.length === 0 ? (
        <EtatVide icone={Inbox} titre="Aucune offre dans le dépôt">
          Le journal <code>offres/envoyees.md</code> est vide ou absent. Vous pouvez aussi ajouter une offre à la main.
        </EtatVide>
      ) : filtrees.length === 0 ? (
        <EtatVide
          icone={SearchX}
          titre="Aucune offre ne correspond"
          action={
            <Bouton taille="petit" onClick={() => setParams({}, { replace: true })}>
              Réinitialiser les filtres
            </Bouton>
          }
        >
          Essayez d’élargir la recherche ou de retirer un filtre.
        </EtatVide>
      ) : (
        <>
          {/* Tableau (écran large) */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Liste des offres, triée par {tri}</caption>
                <thead className="border-b border-border bg-surface-2/50 text-left text-[12.5px] text-muted">
                  <tr>
                    <EnTeteTri cle="poste" libelle="Poste" {...{ tri, ordre, surTri }} className="min-w-60" />
                    <EnTeteTri cle="entreprise" libelle="Entreprise" {...{ tri, ordre, surTri }} />
                    <EnTeteTri cle={depart ? 'distance' : 'ville'} libelle={depart ? 'Ville et distance' : 'Ville'} {...{ tri, ordre, surTri }} className="hidden lg:table-cell" />
                    <EnTeteTri cle="contrat" libelle="Contrat" {...{ tri, ordre, surTri }} className="hidden xl:table-cell" />
                    <th scope="col" className="px-3 py-2 font-medium">
                      Sites
                    </th>
                    <EnTeteTri cle="publiee" libelle="Publiée" {...{ tri, ordre, surTri }} className="hidden 2xl:table-cell" />
                    <EnTeteTri cle="digest" libelle="Vue le" {...{ tri, ordre, surTri }} />
                    <EnTeteTri cle="statut" libelle="Statut" {...{ tri, ordre, surTri }} />
                  </tr>
                </thead>
                <tbody ref={corps} className="divide-y divide-border">
                  {filtrees.map((o, i) => (
                    <tr
                      key={o.id}
                      data-index={i}
                      aria-selected={selection === i}
                      onClick={() => {
                        memoriserListe();
                        naviguer(`/offres/${o.id}`);
                      }}
                      className={cn('cursor-pointer transition-colors hover:bg-surface-2/60', selection === i && 'bg-accent-soft/60 hover:bg-accent-soft/60', o.statut === 'ecartee' && 'text-muted')}
                    >
                      <td className="relative px-3 py-2.5">
                        {selection === i && <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent" />}
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <Link
                            to={`/offres/${o.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              memoriserListe();
                            }}
                            className="font-medium text-foreground hover:underline"
                          >
                            {o.poste ?? <span className="text-subtle italic">poste non indiqué</span>}
                          </Link>
                          <BadgesCible classification={o.classification} compact />
                          <BadgeExperience e={o.experience} />
                          <Documents o={o} />
                          {o.manuelle && <span title="Ajoutée à la main" className="inline-flex text-subtle"><Hand aria-hidden className="size-3.5" /><span className="sr-only">ajoutée à la main</span></span>}
                        </div>
                        {o.statut === 'ecartee' && o.motifEcart && <p className="mt-0.5 text-[12px] text-subtle">Motif : {o.motifEcart}</p>}
                      </td>
                      <td className="max-w-48 px-3 py-2.5">{o.entreprise ?? <span className="text-subtle italic">non indiqué</span>}</td>
                      <td className="hidden px-3 py-2.5 whitespace-nowrap lg:table-cell">
                        {o.ville ?? <span className="text-subtle italic">non indiqué</span>}
                        {depart && distances.has(o.id) && <span className="block text-[11.5px] text-subtle tabular-nums">{formatDistance(distances.get(o.id)!)}</span>}
                      </td>
                      <td className="hidden px-3 py-2.5 whitespace-nowrap xl:table-cell">{o.contrat ?? <span className="text-subtle italic">non indiqué</span>}</td>
                      <td className="px-3 py-2.5">
                        <LiensSources sources={o.sources} compact />
                      </td>
                      <td className="hidden px-3 py-2.5 whitespace-nowrap text-muted tabular-nums 2xl:table-cell" title={o.publieeBrut ?? undefined}>
                        {dateFr(o.publiee, true) ?? <span className="text-subtle italic">non indiqué</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted tabular-nums">{dateFr(o.dateDigest ?? o.fiche?.date ?? o.manuelle?.ajouteeLe.slice(0, 10), true) ?? '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <PastilleStatut statut={o.statut} />
                        <BadgeRelance relance={o.suivi.relance} className="mt-0.5 flex" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cartes (téléphone) */}
          <ul className="space-y-2.5 md:hidden">
            {filtrees.map((o, i) => (
              <li key={o.id} data-index={i}>
                <Link
                  to={`/offres/${o.id}`}
                  onClick={memoriserListe}
                  className={cn(
                    'block rounded-xl border border-border bg-surface p-3.5 shadow-xs transition-colors active:bg-surface-2/60',
                    selection === i && 'ring-2 ring-ring',
                    o.statut === 'ecartee' && 'opacity-75',
                  )}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <p className="min-w-0 flex-1 text-[14.5px] font-medium leading-snug">{o.poste ?? 'Poste non indiqué'}</p>
                    <PastilleStatut statut={o.statut} className="shrink-0 text-[12px]" />
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    {o.entreprise ?? 'Entreprise non indiquée'}
                    {o.ville ? ` · ${o.ville}` : ''}
                    {depart && distances.has(o.id) ? ` (${formatDistance(distances.get(o.id)!)})` : ''}
                    {o.contrat ? ` · ${o.contrat}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <BadgesCible classification={o.classification} compact />
                    <BadgeExperience e={o.experience} />
                    <Documents o={o} />
                    {o.manuelle && <span title="Ajoutée à la main" className="inline-flex text-subtle"><Hand aria-hidden className="size-3.5" /><span className="sr-only">ajoutée à la main</span></span>}
                    <span className="ml-auto text-[11.5px] text-subtle tabular-nums">Vue le {dateFr(o.dateDigest ?? o.fiche?.date ?? o.manuelle?.ajouteeLe.slice(0, 10), true) ?? '—'}</span>
                  </div>
                  <BadgeRelance relance={o.suivi.relance} className="mt-1.5 flex" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
