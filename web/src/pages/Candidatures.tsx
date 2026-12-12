import { AlertCircle, BellRing, ChevronRight, Columns3, FileCheck2, Hourglass, List, Scale } from 'lucide-react';
import { useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CHECKLIST, STATUTS, type Offre, type PointChecklist, type Statut } from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { ComparateurOffres } from '@/components/comparateur';
import { EtatVide } from '@/components/etat-vide';
import { TableauKanban } from '@/components/kanban';
import { EntetePage } from '@/components/layout';
import { BadgeDormante, BadgeMotifCloture, BadgeRelance } from '@/components/suivi';
import { Bouton } from '@/components/ui/button';
import { Carte } from '@/components/ui/card';
import { Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useDonnees, useModifierSuivi } from '@/lib/api';
import { estPrioritaireComparateur } from '@/lib/comparateur';
import { aujourdhui, dateFr } from '@/lib/format';
import { etapeAtteinte, libelleStatut } from '@/lib/statuts';
import {
  candidatureBloquee,
  candidaturesDormantes,
  enregistrerSeuilDormante,
  etatRelance,
  lireSeuilDormante,
  nbCoches,
  relances,
  SEUILS_DORMANTE,
  type CandidatureDormante,
} from '@/lib/suivi';
import { cn } from '@/lib/utils';

function joursDepuis(iso: string): number {
  return Math.round((Date.parse(`${aujourdhui()}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000);
}

function depuis(j: number): string {
  if (j <= 0) return 'aujourd’hui';
  if (j === 1) return 'hier';
  return `il y a ${j} jours`;
}

function ChoixStatut({ o, lectureSeule, checklist }: { o: Offre; lectureSeule: boolean; checklist: PointChecklist[] }) {
  const m = useModifierSuivi(o.id);
  const id = useId();
  const bloque = candidatureBloquee(o, checklist);
  return (
    <div className="w-full shrink-0 sm:w-44">
      <label htmlFor={id} className="sr-only">
        Statut de {o.poste}
      </label>
      <Liste
        id={id}
        className="sm:h-8 sm:text-[12.5px]"
        value={o.statut}
        disabled={lectureSeule || m.isPending}
        onChange={(e) => m.mutate({ statut: e.target.value as Statut })}
      >
        {STATUTS.map((s) => (
          <option key={s} value={s} disabled={s === 'candidature_faite' && bloque && o.statut !== s}>
            {libelleStatut(s)}
            {s === 'candidature_faite' && bloque ? ' (checklist)' : ''}
          </option>
        ))}
      </Liste>
      {m.error && <p className="mt-1 text-[11.5px] text-danger-fg">{m.error.message}</p>}
    </div>
  );
}

function LigneCandidature({
  o,
  noms,
  lectureSeule,
  checklist,
  seuilDormante,
}: {
  o: Offre;
  noms: (id?: string) => string | undefined;
  lectureSeule: boolean;
  checklist: PointChecklist[];
  seuilDormante: number;
}) {
  const envoyee = etapeAtteinte(o.statut) >= 2;
  const d = o.suivi.dateCandidature;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3.5 sm:px-4 sm:py-3">
      <div className="min-w-0 flex-1 basis-full sm:basis-64">
        <Link to={`/offres/${o.id}`} className="group flex flex-wrap items-center gap-1.5 text-sm font-medium hover:underline">
          {o.poste ?? 'Poste non indiqué'} <BadgesCible classification={o.classification} compact />
          <BadgeDormante offre={o} seuil={seuilDormante} />
          <BadgeMotifCloture offre={o} />
        </Link>
        <p className="text-[12.5px] text-muted">
          {o.entreprise ?? 'Entreprise non indiquée'}
          {o.ville ? ` · ${o.ville}` : ''}
        </p>
      </div>
      <div className="w-full text-[12px] text-muted sm:w-56">
        <p className="truncate">
          CV : {o.cv ? <span className="text-foreground">{noms(o.cv.documentId)}</span> : <span className="text-subtle italic">aucun</span>}
        </p>
        <p className="truncate">
          Lettre : {o.lettre ? <span className="text-foreground">{noms(o.lettre.documentId)}</span> : <span className="text-subtle italic">aucune</span>}
        </p>
      </div>
      <div className="w-full text-[12px] sm:w-44">
        {envoyee ? (
          d ? (
            <p className="text-muted">
              Envoyée le {dateFr(d, true)} <span className="text-subtle">· {depuis(joursDepuis(d))}</span>
            </p>
          ) : (
            <p className="text-subtle italic">date d’envoi non indiquée</p>
          )
        ) : (
          <Link to={`/offres/${o.id}/verification`} className="inline-flex items-center gap-0.5 text-accent hover:underline">
            Vérifier et envoyer ({nbCoches(o.suivi, checklist)}/{checklist.length}) <ChevronRight aria-hidden className="size-3.5" />
          </Link>
        )}
        <BadgeRelance relance={o.suivi.relance} className="mt-0.5 flex" />
      </div>
      <ChoixStatut o={o} lectureSeule={lectureSeule} checklist={checklist} />
    </li>
  );
}

function Groupe({ titre, description, offres, children }: { titre: string; description: string; offres: Offre[]; children: (o: Offre) => React.ReactNode }) {
  if (offres.length === 0) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{titre}</h2>
        <span className="text-[13px] text-subtle tabular-nums">{offres.length}</span>
      </div>
      <p className="text-[12.5px] text-muted">{description}</p>
      <Carte>
        <ul className="divide-y divide-border">{offres.map(children)}</ul>
      </Carte>
    </section>
  );
}

function CarteRelances({ offres, lectureSeule }: { offres: Offre[]; lectureSeule: boolean }) {
  const liste = relances(offres);
  if (liste.length === 0) return null;
  return (
    <section aria-label="Relances" className="rounded-xl border border-border bg-surface p-4 shadow-xs">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        <BellRing aria-hidden className="size-4" /> Relances prévues
      </h2>
      <ul className="divide-y divide-border">
        {liste.map((o) => (
          <LigneRelance key={o.id} o={o} lectureSeule={lectureSeule} />
        ))}
      </ul>
    </section>
  );
}

function LigneRelance({ o, lectureSeule }: { o: Offre; lectureSeule: boolean }) {
  const m = useModifierSuivi(o.id);
  const etat = etatRelance(o.suivi.relance);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px]">
      <span className={cn('w-28 tabular-nums', etat === 'a_venir' ? 'text-muted' : 'font-medium text-warning-fg')}>
        {etat === 'aujourdhui' ? 'Aujourd’hui' : dateFr(o.suivi.relance, true)}
        {etat === 'en_retard' && ' · en retard'}
      </span>
      <Link to={`/offres/${o.id}`} className="min-w-0 flex-1 truncate hover:underline">
        <span className="font-medium">{o.entreprise ?? 'Entreprise non indiquée'}</span> <span className="text-muted">— {o.poste}</span>
      </Link>
      <Bouton taille="petit" className="h-7" disabled={lectureSeule || m.isPending} onClick={() => m.mutate({ relanceFaite: true })}>
        Relance faite
      </Bouton>
    </li>
  );
}

function LigneDormante({ d, lectureSeule }: { d: CandidatureDormante; lectureSeule: boolean }) {
  const m = useModifierSuivi(d.offre.id);
  const jour = aujourdhui();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 text-[13px]">
      <span className="w-24 shrink-0 font-medium text-warning-fg tabular-nums">{d.jours} j sans rép.</span>
      <Link to={`/offres/${d.offre.id}`} className="min-w-0 flex-1 truncate hover:underline">
        <span className="font-medium">{d.offre.entreprise ?? 'Entreprise non indiquée'}</span> <span className="text-muted">— {d.offre.poste}</span>
      </Link>
      <div className="flex flex-wrap items-center gap-1.5">
        <Bouton taille="petit" variante="secondaire" className="h-7 text-[12px]" disabled={lectureSeule || m.isPending} onClick={() => m.mutate({ relance: jour })}>
          <BellRing aria-hidden /> Programmer relance
        </Bouton>
        <Bouton
          taille="petit"
          variante="fantome"
          className="h-7 text-[12px]"
          disabled={lectureSeule || m.isPending}
          onClick={() => m.mutate({ statut: 'refus', motifCloture: 'sans_reponse' })}
        >
          Clôturer (sans réponse)
        </Bouton>
      </div>
    </li>
  );
}

function CarteDormantes({
  offres,
  seuil,
  surSeuil,
  lectureSeule,
}: {
  offres: Offre[];
  seuil: number;
  surSeuil: (s: number) => void;
  lectureSeule: boolean;
}) {
  const liste = candidaturesDormantes(offres, seuil);
  const idSeuil = useId();
  const aDesEnCours = offres.some((o) => o.statut === 'candidature_faite' || o.statut === 'entretien');
  if (!aDesEnCours) return null;
  if (liste.length === 0) return null;
  return (
    <section aria-label="Candidatures sans réponse" className="rounded-xl border border-border bg-surface p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Hourglass aria-hidden className="size-4 text-warning-fg" /> Sans réponse depuis {seuil} jours ou plus
          <span className="font-normal text-subtle tabular-nums">· {liste.length}</span>
        </h2>
        <div className="flex items-center gap-1.5 text-[12px] text-muted">
          <label htmlFor={idSeuil}>Seuil :</label>
          <Liste
            id={idSeuil}
            value={String(seuil)}
            onChange={(e) => surSeuil(Number(e.target.value))}
            className="h-7 w-24 text-[12px]"
          >
            {SEUILS_DORMANTE.map((n) => (
              <option key={n} value={n}>
                {n} jours
              </option>
            ))}
          </Liste>
        </div>
      </div>
      <p className="mb-2 text-[12px] text-muted">
        Candidatures envoyées ou entretiens passés sans relance programmée (les offres sans date d’envoi ne sont jamais supposées dormantes).
      </p>
      <ul className="divide-y divide-border">
        {liste.map((d) => (
          <LigneDormante key={d.offre.id} d={d} lectureSeule={lectureSeule} />
        ))}
      </ul>
    </section>
  );
}

const CLE_VUE = 'openpiston-vue-candidatures';
type VueCandidatures = 'liste' | 'tableau' | 'comparateur';

/** Liste, tableau ou comparateur : dans l'adresse (`?vue=…`), sinon le dernier choix (liste/tableau). */
function useVue(): [VueCandidatures, (v: VueCandidatures) => void] {
  const [params, setParams] = useSearchParams();
  const brut = params.get('vue') ?? localStorage.getItem(CLE_VUE);
  const vue: VueCandidatures = brut === 'comparateur' ? 'comparateur' : brut === 'tableau' ? 'tableau' : 'liste';
  return [
    vue,
    (v) => {
      if (v !== 'comparateur') localStorage.setItem(CLE_VUE, v);
      setParams((p) => {
        const n = new URLSearchParams(p);
        n.set('vue', v);
        if (v !== 'comparateur') n.delete('ids');
        return n;
      }, { replace: true });
    },
  ];
}

function ChoixVue({
  vue,
  choisir,
  nbComparables,
}: {
  vue: VueCandidatures;
  choisir: (v: VueCandidatures) => void;
  nbComparables: number;
}) {
  const options = [
    { v: 'liste' as const, libelle: 'Liste', icone: List },
    { v: 'tableau' as const, libelle: 'Tableau', icone: Columns3 },
    { v: 'comparateur' as const, libelle: 'Comparateur', icone: Scale, badge: nbComparables >= 2 ? nbComparables : null },
  ];
  return (
    <div role="group" aria-label="Affichage" className="inline-flex w-full rounded-md border border-border bg-surface p-0.5 shadow-xs sm:w-auto">
      {options.map(({ v, libelle, icone: Icone, badge }) => (
        <button
          key={v}
          type="button"
          aria-pressed={vue === v}
          onClick={() => choisir(v)}
          className={cn(
            'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-2.5 text-[13px] text-muted hover:text-foreground sm:h-7 sm:flex-none',
            vue === v && 'bg-surface-2 font-medium text-foreground',
          )}
        >
          <Icone aria-hidden className="size-4 shrink-0" /> <span className="truncate">{libelle}</span>
          {badge != null && (
            <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent tabular-nums">
              {badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function PageCandidatures() {
  const { data, isPending, error } = useDonnees();
  const [vue, choisirVue] = useVue();
  const [seuilDormante, setSeuilDormante] = useState(() => lireSeuilDormante());

  const majSeuil = (s: number) => {
    setSeuilDormante(s);
    enregistrerSeuilDormante(s);
  };

  if (isPending) return <Squelette className="h-96" />;
  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger les données">{error.message}</EtatVide>;
  const noms = (id?: string) => data.documents.find((d) => d.id === id)?.nom;
  const lectureSeule = data.etatSuivi.lectureSeule;
  const checklist = data.checklist ?? CHECKLIST;
  const actives = data.offres.filter((o) => o.statut !== 'ecartee');
  const nbComparables = actives.filter(estPrioritaireComparateur).length;
  const aPreparer = actives.filter((o) => etapeAtteinte(o.statut) === 1 || (o.statut === 'nouvelle' && (o.cv || o.lettre)));
  const enAttente = actives.filter((o) => o.statut === 'candidature_faite');
  const entretiens = actives.filter((o) => o.statut === 'entretien');
  const terminees = actives.filter((o) => o.statut === 'offre' || o.statut === 'refus');
  const parDateEnvoi = (a: Offre, b: Offre) => (a.suivi.dateCandidature ?? '9999').localeCompare(b.suivi.dateCandidature ?? '9999');
  const ligne = (o: Offre) => <LigneCandidature key={o.id} o={o} noms={noms} lectureSeule={lectureSeule} checklist={checklist} seuilDormante={seuilDormante} />;

  if (vue !== 'comparateur' && aPreparer.length + enAttente.length + entretiens.length + terminees.length === 0)
    return (
      <>
        <EntetePage titre="Candidatures" actions={actives.length >= 2 ? <ChoixVue vue={vue} choisir={choisirVue} nbComparables={nbComparables} /> : undefined} />
        <EtatVide icone={FileCheck2} titre="Aucune candidature en cours">
          Passez une offre en « Retenue » ou « À postuler » depuis sa page : elle apparaîtra ici, jusqu’à la réponse.
        </EtatVide>
      </>
    );

  return (
    <>
      <EntetePage
        titre="Candidatures"
        description={
          vue === 'comparateur'
            ? 'Comparez 2 à 4 offres côte à côte : salaire fixe brut, variable, avantages, télétravail, distance et notes de négociation.'
            : vue === 'tableau'
              ? 'Glissez une carte, ou utilisez ses flèches, pour changer son statut. « Candidature faite » passe par la vérification avant envoi. Rien n’est envoyé aux recruteurs.'
              : 'De la préparation à la réponse. Le statut se change ici ou sur la page de l’offre ; rien n’est envoyé aux recruteurs.'
        }
        actions={<ChoixVue vue={vue} choisir={choisirVue} nbComparables={nbComparables} />}
      />
      {vue === 'comparateur' ? (
        <ComparateurOffres offres={actives} />
      ) : vue === 'tableau' ? (
        <div className="space-y-6">
          <CarteRelances offres={actives} lectureSeule={lectureSeule} />
          <CarteDormantes offres={actives} seuil={seuilDormante} surSeuil={majSeuil} lectureSeule={lectureSeule} />
          <TableauKanban offres={actives} lectureSeule={lectureSeule} checklist={checklist} seuilDormante={seuilDormante} />
        </div>
      ) : (
        <div className="space-y-8">
          <CarteRelances offres={actives} lectureSeule={lectureSeule} />
          <CarteDormantes offres={actives} seuil={seuilDormante} surSeuil={majSeuil} lectureSeule={lectureSeule} />
          <Groupe titre="À préparer" description="Retenues ou à postuler, et nouvelles offres qui ont déjà un CV ou une lettre." offres={aPreparer}>
            {ligne}
          </Groupe>
          <Groupe titre="Envoyées, en attente de réponse" description="Les plus anciennes d’abord : ce sont les premières à relancer." offres={[...enAttente].sort(parDateEnvoi)}>
            {ligne}
          </Groupe>
          <Groupe titre="Entretiens" description="Pensez à noter les questions et impressions dans les notes de l’offre." offres={entretiens}>
            {ligne}
          </Groupe>
          <Groupe titre="Réponses" description="Offres et refus." offres={terminees}>
            {ligne}
          </Groupe>
        </div>
      )}
    </>
  );
}
