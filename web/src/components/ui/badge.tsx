import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Ton = 'neutre' | 'accent' | 'attention' | 'danger' | 'ok';

const TONS: Record<Ton, string> = {
  neutre: 'border-border bg-surface-2 text-muted',
  accent: 'border-transparent bg-accent-soft text-accent',
  attention: 'border-transparent bg-warning-bg text-warning-fg',
  danger: 'border-transparent bg-danger-bg text-danger-fg',
  ok: 'border-transparent bg-ok-bg text-ok-fg',
};

export function Badge({ className, ton = 'neutre', ...props }: HTMLAttributes<HTMLSpanElement> & { ton?: Ton }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap', TONS[ton], className)}
      {...props}
    />
  );
}
