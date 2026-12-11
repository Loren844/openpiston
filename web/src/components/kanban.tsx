// Vue « tableau » (Kanban) des candidatures : une colonne par statut, de « Retenue » à « Refus ».
// On déplace une carte en la glissant (souris) ou avec ses flèches (clavier, écran tactile).
// « Candidature faite » passe toujours par la vérification avant envoi tant que la checklist n'est pas complète :
// déposer la carte dans cette colonne ouvre alors la vérification, rien n'est marqué comme envoyé.
import { ChevronLeft, ChevronRight, FileText, Mail } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CHECKLIST, type Offre, type PointChecklist, type Statut } from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { BadgeDormante, BadgeMotifCloture, BadgeRelance } from '@/components/suivi';
import { Bouton } from '@/components/ui/button';
import { useModifierSuiviOffre } from '@/lib/api';
import { dateFr } from '@/lib/format';
import { COULEUR_STATUT, libelleStatut } from '@/lib/statuts';
import { COLONNES_KANBAN, effetDeplacement } from '@/lib/kanban';
import { lireSeuilDormante, nbCoches } from '@/lib/suivi';
import { cn } from '@/lib/utils';

const TYPE_GLISSER = 'application/x-openpiston-offre';

function CarteKanban({
  o,
  lectureSeule,
  deplacer,
  enCours,
  checklist,
  seuilDormante,
}: {
  o: Offre;
  lectureSeule: boolean;
  deplacer: (o: Offre, vers: Statut) => void;
  enCours: boolean;
  checklist: PointChecklist[];
  seuilDormante: number;
}) {
  const i = COLONNES_KANBAN.indexOf(o.statut);
  const precedent = i > 0 ? COLONNES_KANBAN[i - 1] : null;
  const suivant = i >= 0 && i < COLONNES_KANBAN.length - 1 ? COLONNES_KANBAN[i + 1] : null;
  const titre = `${o.poste ?? 'Poste non indiqué'} — ${o.entreprise ?? 'entreprise non indiquée'}`;
  return (
    <li
      draggable={!lectureSeule}
      onDragStart={(e) => {
        e.dataTransfer.setData(TYPE_GLISSER, o.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={cn(
        'rounded-lg border border-border bg-surface p-3 shadow-xs transition-opacity',
        !lectureSeule && 'cursor-grab active:cursor-grabbing',
        enCours && 'opacity-60',
      )}
    >
      <Link to={`/offres/${o.id}`} className="block text-[13px] leading-snug font-medium hover:underline">
        {o.poste ?? 'Poste non indiqué'}
      </Link>
      <p className="mt-0.5 truncate text-[12px] text-muted">
        {o.entreprise ?? 'Entreprise non indiquée'}
        {o.ville ? ` · ${o.ville}` : ''}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <BadgesCible classification={o.classification} compact />
        <BadgeDormante offre={o} seuil={seuilDormante} />
        <BadgeMotifCloture offre={o} />
        <span className={cn('inline-flex items-center gap-0.5 text-[11px]', o.cv ? 'text-muted' : 'text-subtle line-through')} title={o.cv ? 'CV rattaché' : 'Pas de CV'}>
          <FileText aria-hidden className="size-3" /> CV
          <span className="sr-only">{o.cv ? ' rattaché' : ' absent'}</span>
        </span>
        <span className={cn('inline-flex items-center gap-0.5 text-[11px]', o.lettre ? 'text-muted' : 'text-subtle line-through')} title={o.lettre ? 'Lettre rattachée' : 'Pas de lettre'}>
          <Mail aria-hidden className="size-3" /> Lettre
          <span className="sr-only">{o.lettre ? ' rattachée' : ' absente'}</span>
        </span>
      </div>
      {o.suivi.dateCandidature && <p className="mt-1.5 text-[11.5px] text-muted">Envoyée le {dateFr(o.suivi.dateCandidature, true)}</p>}
      {(o.statut === 'retenue' || o.statut === 'a_postuler') && (
        <Link to={`/offres/${o.id}/verification`} className="mt-1.5 inline-block text-[11.5px] text-accent hover:underline">
          Vérifier et envoyer ({nbCoches(o.suivi, checklist)}/{checklist.length})
        </Link>
      )}
      <BadgeRelance relance={o.suivi.relance} className="mt-1.5 flex" />
      {!lectureSeule && (
        <div className="mt-2 flex justify-between gap-1 border-t border-border pt-2">
          <Bouton
            variante="fantome"
            taille="iconePetit"
            className="size-7"
            disabled={!precedent || enCours}
            aria-label={precedent ? `Passer « ${titre} » en ${libelleStatut(precedent)}` : 'Première colonne'}
            onClick={() => precedent && deplacer(o, precedent)}
          >
            <ChevronLeft aria-hidden />
          </Bouton>
          <Bouton
            variante="fantome"
            taille="iconePetit"
            className="size-7"
            disabled={!suivant || enCours}
            aria-label={suivant ? `Passer « ${titre} » en ${libelleStatut(suivant)}` : 'Dernière colonne'}
            onClick={() => suivant && deplacer(o, suivant)}
          >
            <ChevronRight aria-hidden />
          </Bouton>
        </div>
      )}
    </li>
  );
}

export function TableauKanban({
  offres,
  lectureSeule,
  checklist = CHECKLIST,
  seuilDormante = lireSeuilDormante(),
}: {
  offres: Offre[];
  lectureSeule: boolean;
  checklist?: PointChecklist[];
  seuilDormante?: number;
}) {
  const m = useModifierSuiviOffre();
  const naviguer = useNavigate();
  const [survol, setSurvol] = useState<Statut | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const deplacer = (o: Offre, vers: Statut) => {
    setMessage(null);
    const effet = effetDeplacement(o, vers, checklist);
    if (effet === 'rien') return;
    if (effet === 'verification') {
      naviguer(`/offres/${o.id}/verification`);
      return;
    }
    m.mutate(
      { id: o.id, patch: { statut: vers } },
      {
        onSuccess: () => setMessage(`« ${o.poste ?? 'Offre'} » : ${libelleStatut(vers)}.`),
        onError: (e) => setMessage(`Déplacement refusé : ${e.message}`),
      },
    );
  };

  const deposer = (vers: Statut) => (e: DragEvent) => {
    e.preventDefault();
    setSurvol(null);
    const id = e.dataTransfer.getData(TYPE_GLISSER);
    const o = offres.find((x) => x.id === id);
    if (o) deplacer(o, vers);
  };

  return (
    <div>
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
      {message?.startsWith('Déplacement refusé') && <p className="mb-3 rounded-md bg-danger-bg px-3 py-2 text-[13px] text-danger-fg">{message}</p>}
      <div className="relative -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[66rem] grid-cols-6 gap-3">
          {COLONNES_KANBAN.map((statut) => {
            const liste = offres.filter((o) => o.statut === statut);
            return (
              <section
                key={statut}
                aria-label={`${libelleStatut(statut)} : ${liste.length}`}
                onDragOver={(e) => {
                  if (lectureSeule || !e.dataTransfer.types.includes(TYPE_GLISSER)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setSurvol(statut);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(null);
                }}
                onDrop={deposer(statut)}
                className={cn(
                  'flex min-h-48 flex-col rounded-xl border border-transparent bg-surface-2/60 p-2 transition-colors',
                  survol === statut && 'border-accent bg-accent-soft',
                )}
              >
                <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[12.5px] font-semibold">
                  <span aria-hidden className={cn('size-2 rounded-full', COULEUR_STATUT[statut])} />
                  {libelleStatut(statut)}
                  <span className="font-normal text-subtle tabular-nums">{liste.length}</span>
                </h2>
                {statut === 'candidature_faite' && survol === statut && (
                  <p className="mb-2 px-1 text-[11.5px] text-muted">Checklist incomplète : la vérification avant envoi s’ouvrira.</p>
                )}
                <ul className="flex flex-1 flex-col gap-2">
                  {liste.map((o) => (
                    <CarteKanban
                      key={o.id}
                      o={o}
                      lectureSeule={lectureSeule}
                      deplacer={deplacer}
                      enCours={m.isPending && m.variables?.id === o.id}
                      checklist={checklist}
                      seuilDormante={seuilDormante}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
