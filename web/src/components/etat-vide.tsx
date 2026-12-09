import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EtatVide({ icone: Icone, titre, children, action }: { icone: LucideIcon; titre: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-surface-2 text-muted">
        <Icone aria-hidden className="size-5" />
      </div>
      <p className="text-sm font-medium">{titre}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
