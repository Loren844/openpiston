// Affichage des différences ligne à ligne (style « unifié » : ancienne et nouvelle version dans une colonne).
import type { LigneDiff, ResultatDiff } from '@/lib/diff';
import { cn } from '@/lib/utils';

function Texte({ l }: { l: LigneDiff }) {
  if (!l.surligne || l.surligne[0] >= l.surligne[1]) return <>{l.texte || ' '}</>;
  const [d, f] = l.surligne;
  return (
    <>
      {l.texte.slice(0, d)}
      <mark className={cn('rounded-[2px] text-inherit', l.type === 'ajout' ? 'bg-ok-fg/25' : 'bg-danger-fg/25')}>{l.texte.slice(d, f)}</mark>
      {l.texte.slice(f)}
    </>
  );
}

function Masquees({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <div className="border-y border-border bg-surface-2 px-3 py-1 text-[11.5px] text-subtle">
      {n} ligne{n > 1 ? 's' : ''} inchangée{n > 1 ? 's' : ''}
    </div>
  );
}

export function ResumeDiff({ d }: { d: ResultatDiff }) {
  if (d.identique) return <span className="text-muted">aucune différence</span>;
  return (
    <span className="tabular-nums">
      <span className="font-medium text-ok-fg">+{d.ajouts}</span> <span className="font-medium text-danger-fg">−{d.suppressions}</span>{' '}
      <span className="text-muted">ligne{d.ajouts + d.suppressions > 1 ? 's' : ''}</span>
    </span>
  );
}

export function VueDiff({ d, className }: { d: ResultatDiff; className?: string }) {
  if (d.identique) return <p className="rounded-md border border-border p-4 text-center text-sm text-muted">Aucune différence avec cette version.</p>;
  return (
    <div className={cn('overflow-auto rounded-md border border-border bg-surface font-mono text-[12px] leading-5', className)} role="table" aria-label="Différences">
      {d.blocs.map((b, i) => (
        <div key={i} role="rowgroup">
          <Masquees n={b.masqueesAvant} />
          {b.lignes.map((l, j) => (
            <div
              key={j}
              role="row"
              className={cn('flex', l.type === 'ajout' && 'bg-ok-bg', l.type === 'suppression' && 'bg-danger-bg')}
            >
              <span role="cell" className="w-10 shrink-0 pr-2 text-right text-subtle select-none" aria-label={l.avant ? `ancienne ligne ${l.avant}` : undefined}>
                {l.avant ?? ''}
              </span>
              <span role="cell" className="w-10 shrink-0 pr-2 text-right text-subtle select-none" aria-label={l.apres ? `nouvelle ligne ${l.apres}` : undefined}>
                {l.apres ?? ''}
              </span>
              <span
                role="cell"
                aria-label={l.type === 'ajout' ? 'ajoutée' : l.type === 'suppression' ? 'supprimée' : undefined}
                className={cn('w-5 shrink-0 text-center select-none', l.type === 'ajout' ? 'text-ok-fg' : l.type === 'suppression' ? 'text-danger-fg' : 'text-subtle')}
              >
                {l.type === 'ajout' ? '+' : l.type === 'suppression' ? '−' : ''}
              </span>
              <span role="cell" className="min-w-0 flex-1 pr-3 whitespace-pre-wrap [overflow-wrap:anywhere]">
                <Texte l={l} />
              </span>
            </div>
          ))}
        </div>
      ))}
      <Masquees n={d.masqueesApres} />
    </div>
  );
}
