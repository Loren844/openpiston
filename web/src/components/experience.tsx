import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import type { InfoExperience } from '@shared/types';
import { Badge } from './ui/badge';

const ORIGINE: Record<NonNullable<InfoExperience['origine']>, string> = {
  fiche: 'fiche',
  annonce: 'texte de l’annonce',
  remarques: 'remarques du journal',
  motif: 'motif d’écart',
  poste: 'intitulé du poste',
};

export function BadgeExperience({ e }: { e: InfoExperience }) {
  if (e.niveau === 'alerte')
    return (
      <Badge ton="danger" title={e.extrait ?? undefined}>
        <AlertTriangle aria-hidden className="size-3" />
        {e.annees} ans demandés
      </Badge>
    );
  if (e.niveau === 'a_verifier')
    return (
      <Badge ton="attention" title={e.extrait ?? undefined}>
        <HelpCircle aria-hidden className="size-3" />
        Expérience à vérifier
      </Badge>
    );
  return null;
}

export function DetailExperience({ e }: { e: InfoExperience }) {
  if (e.niveau === 'non_indique') return <span className="text-subtle italic">non indiqué</span>;
  const titre =
    e.niveau === 'alerte'
      ? `${e.annees} ans ou plus — au-delà de 2 ans`
      : e.niveau === 'a_verifier'
        ? 'Formulation sans durée — à vérifier'
        : e.annees === 0
          ? 'Aucune expérience minimum — compatible'
          : e.annees !== null
            ? `${e.annees} an${e.annees > 1 ? 's' : ''} minimum — compatible`
          : 'Poste ouvert aux débutants';
  const Icone = e.niveau === 'alerte' ? AlertTriangle : e.niveau === 'a_verifier' ? HelpCircle : CheckCircle2;
  const ton = e.niveau === 'alerte' ? 'text-danger-fg' : e.niveau === 'a_verifier' ? 'text-warning-fg' : 'text-ok-fg';
  return (
    <div>
      <p className={`flex items-center gap-1.5 font-medium ${ton}`}>
        <Icone aria-hidden className="size-4 shrink-0" />
        {titre}
      </p>
      {e.extrait && (
        <blockquote className="mt-1.5 border-l-2 border-border-strong pl-2.5 text-[13px] text-muted">
          « {e.extrait} »<span className="block text-[11px] text-subtle">Source : {e.origine ? ORIGINE[e.origine] : '—'}</span>
        </blockquote>
      )}
    </div>
  );
}
