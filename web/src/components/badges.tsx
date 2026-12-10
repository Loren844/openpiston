import { Building2, Star } from 'lucide-react';
import { COURTS_CATEGORIE, LIBELLES_CATEGORIE, type Classification } from '@shared/types';
import { Badge } from './ui/badge';

const ORIGINES: Record<NonNullable<Classification['origine']>, string> = {
  saisie: 'choisie dans la page Entreprises',
  fiche: 'indiquée dans une fiche du dépôt',
  liste: 'liste des grands groupes',
};

/** Étoile de cible prioritaire et catégorie d'entreprise (rien pour une entreprise non classée). */
export function BadgesCible({ classification, compact = false }: { classification: Classification; compact?: boolean }) {
  const { type, origine } = classification;
  return (
    <>
      {classification.cible && (
        <Badge ton="accent" title={`Cible prioritaire : ${classification.cible}`}>
          <Star aria-hidden className="size-3" />
          {classification.cible}
          <span className="sr-only"> (cible prioritaire)</span>
        </Badge>
      )}
      {type !== 'non_classee' && (
        <Badge ton="neutre" title={`${LIBELLES_CATEGORIE[type]}${origine ? ` (${ORIGINES[origine]})` : ''}`}>
          <Building2 aria-hidden className="size-3" />
          {compact ? COURTS_CATEGORIE[type] : LIBELLES_CATEGORIE[type]}
          {compact && COURTS_CATEGORIE[type] !== LIBELLES_CATEGORIE[type] && <span className="sr-only"> ({LIBELLES_CATEGORIE[type]})</span>}
        </Badge>
      )}
    </>
  );
}
