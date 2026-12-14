import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Dialogue = D.Root;
export const DeclencheurDialogue = D.Trigger;
export const FermerDialogue = D.Close;

/**
 * Sur téléphone : feuille ancrée en bas, pleine largeur. À partir de `sm` : fenêtre centrée de 28rem par défaut.
 * Pour l'élargir, passez `sm:max-w-*` (un `max-w-*` sans préfixe serait écrasé par `sm:max-w-md`).
 */
export function ContenuDialogue({ titre, description, children, className }: { titre: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
      <D.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-border bg-surface px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lg focus:outline-none',
          'sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[88dvh] sm:w-[calc(100vw-2rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:p-5',
          className,
        )}
      >
        <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong sm:hidden" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <D.Title className="text-base font-semibold">{titre}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{titre}</D.Description>}
          </div>
          <D.Close
            className="-mt-1 -mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-foreground sm:size-7"
            aria-label="Fermer"
          >
            <X className="size-4" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}

/** Panneau latéral (navigation mobile). */
export function PanneauLateral({ ouvert, onChange, children }: { ouvert: boolean; onChange: (o: boolean) => void; children: ReactNode }) {
  return (
    <D.Root open={ouvert} onOpenChange={onChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <D.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain border-r border-border bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg focus:outline-none">
          <D.Title className="sr-only">Navigation</D.Title>
          <D.Description className="sr-only">Menu principal</D.Description>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
