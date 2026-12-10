import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Dialogue = D.Root;
export const DeclencheurDialogue = D.Trigger;
export const FermerDialogue = D.Close;

export function ContenuDialogue({ titre, description, children, className }: { titre: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px]" />
      <D.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-surface p-5 shadow-lg focus:outline-none',
          className,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="text-base font-semibold">{titre}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{titre}</D.Description>}
          </div>
          <D.Close className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Fermer">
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
        <D.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <D.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-border bg-surface shadow-lg focus:outline-none">
          <D.Title className="sr-only">Navigation</D.Title>
          <D.Description className="sr-only">Menu principal</D.Description>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
