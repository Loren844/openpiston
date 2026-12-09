import type { Statut } from '@shared/types';
import { COULEUR_STATUT, libelleStatut } from '@/lib/statuts';
import { cn } from '@/lib/utils';

export function PastilleStatut({ statut, className }: { statut: Statut; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-foreground', statut === 'ecartee' && 'text-muted', className)}>
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', COULEUR_STATUT[statut])} />
      {libelleStatut(statut)}
    </span>
  );
}
