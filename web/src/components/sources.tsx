import { ExternalLink } from 'lucide-react';
import type { SourceLien } from '@shared/types';
import { cn } from '@/lib/utils';

/** Un lien par site où l'offre est répertoriée. */
export function LiensSources({ sources, compact = false }: { sources: SourceLien[]; compact?: boolean }) {
  if (sources.length === 0) return <span className="text-subtle italic">non indiqué</span>;
  return (
    <ul className={cn('flex flex-wrap gap-1.5', compact && 'gap-1')}>
      {sources.map((s) => (
        <li key={s.canonique}>
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={`Ouvrir sur ${s.site} (${s.origine === 'fiche' ? 'lien de la fiche' : s.origine === 'saisie' ? 'lien saisi à la main' : 'lien du journal'})`}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[12px] text-muted transition-colors hover:border-border-strong hover:text-foreground',
              compact && 'max-w-40',
            )}
          >
            <span className="truncate">{s.site}</span>
            <ExternalLink aria-hidden className="size-3 shrink-0 opacity-60" />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
