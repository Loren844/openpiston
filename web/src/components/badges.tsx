import { Building2, Star } from 'lucide-react';
import type { Classification } from '@shared/types';
import { Badge } from './ui/badge';

export function BadgesCible({ classification, compact = false }: { classification: Classification; compact?: boolean }) {
  return (
    <>
      {classification.nintendo && (
        <Badge ton="accent" title="Cible prioritaire : Nintendo NERD">
          <Star aria-hidden className="size-3" />
          Nintendo NERD
        </Badge>
      )}
      {classification.type === 'grand_groupe' && (
        <Badge
          ton="neutre"
          title={classification.origine === 'fiche' ? 'Grand groupe (indiqué dans la fiche)' : 'Grand groupe (liste entreprises.json)'}
        >
          <Building2 aria-hidden className="size-3" />
          {compact ? 'GG' : 'Grand groupe'}
          {compact && <span className="sr-only">Grand groupe</span>}
        </Badge>
      )}
    </>
  );
}
