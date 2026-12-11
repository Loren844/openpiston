import { AlertCircle, ArrowLeft, FileCode2, FileSearch, FileX2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { DocumentCandidature, Rattachement } from '@shared/types';
import { CarteControles } from '@/components/controles';
import { EtatVide } from '@/components/etat-vide';
import { VisionneusePdf } from '@/components/pdf';
import { PastilleStatut } from '@/components/statut';
import { ChecklistEnvoi } from '@/components/suivi';
import { useRaccourcis } from '@/hooks/raccourcis';
import { urlEditeur, urlPdf, useDonnees } from '@/lib/api';
import { cn } from '@/lib/utils';

function Colonne({ libelle, r, doc }: { libelle: string; r: Rattachement | null; doc: DocumentCandidature | undefined }) {
  return (
    <section aria-label={libelle} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      {r?.confiance === 'suggestion' && (
        <p className="flex items-center gap-1.5 border-b border-border bg-warning-bg px-3 py-1.5 text-[12px] text-warning-fg">
          Rattachement probable, à confirmer : vérifiez que c’est bien le bon fichier.
        </p>
      )}
      {doc?.tex && (
        <p className="flex justify-end border-b border-border px-3 py-1">
          <Link to={urlEditeur(doc.tex)} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-foreground">
            <FileCode2 aria-hidden className="size-3.5" /> Corriger dans l’éditeur
          </Link>
        </p>
      )}
      {doc?.pdf ? (
        <VisionneusePdf url={urlPdf(doc.id)} titre={`${libelle} — ${doc.nom}.pdf`} hauteur="100%" />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center text-sm text-muted">
          <FileX2 aria-hidden className="size-6" />
          {doc ? `${libelle} : le .tex existe mais pas de PDF compilé (${doc.nom}).` : libelle === 'CV' ? 'Aucun CV rattaché à cette offre.' : 'Aucune lettre rattachée à cette offre.'}
        </div>
      )}
    </section>
  );
}

export default function PageVerification() {
  const { id } = useParams();
  const { data, isPending, error } = useDonnees();
  const naviguer = useNavigate();
  const [onglet, setOnglet] = useState<'cv' | 'lettre'>('cv');
  useRaccourcis({ Escape: () => naviguer(`/offres/${id}`) });

  if (isPending) return null;
  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger les données">{error.message}</EtatVide>;
  const o = data.offres.find((x) => x.id === id);
  if (!o) return <EtatVide icone={FileSearch} titre="Offre introuvable" />;
  const doc = (r: Rattachement | null) => (r ? data.documents.find((d) => d.id === r.documentId) : undefined);

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-4rem)]">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/offres/${o.id}`} className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground">
            <ArrowLeft aria-hidden className="size-3.5" /> Retour à l’offre
          </Link>
          <h1 className="text-lg font-semibold tracking-tight">Vérification avant envoi</h1>
          <p className="truncate text-sm text-muted">
            {o.poste} — {o.entreprise}
          </p>
        </div>
        <PastilleStatut statut={o.statut} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <ChecklistEnvoi offre={o} lectureSeule={data.etatSuivi.lectureSeule} checklist={data.checklist} />
        {/* Grand écran : hauteur bornée pour laisser la place aux PDF. */}
        <div className="min-w-0 lg:max-h-64 lg:overflow-y-auto lg:rounded-xl">
          <CarteControles offreId={o.id} />
        </div>
      </div>

      <div role="tablist" aria-label="Document affiché" className="mb-3 flex rounded-lg border border-border bg-surface p-0.5 lg:hidden">
        {(['cv', 'lettre'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={onglet === t}
            onClick={() => setOnglet(t)}
            className={cn('h-8 flex-1 rounded-md text-sm font-medium', onglet === t ? 'bg-surface-2 text-foreground' : 'text-muted')}
          >
            {t === 'cv' ? 'CV' : 'Lettre'}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={cn('min-h-[70dvh] min-w-0 lg:flex lg:min-h-0', onglet === 'cv' ? 'flex' : 'hidden')}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Colonne libelle="CV" r={o.cv} doc={doc(o.cv)} />
          </div>
        </div>
        <div className={cn('min-h-[70dvh] min-w-0 lg:flex lg:min-h-0', onglet === 'lettre' ? 'flex' : 'hidden')}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Colonne libelle="Lettre" r={o.lettre} doc={doc(o.lettre)} />
          </div>
        </div>
      </div>
    </div>
  );
}
