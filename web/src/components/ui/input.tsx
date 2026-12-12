import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const base =
  'h-10 w-full rounded-md border border-border bg-surface px-3 text-base text-foreground shadow-xs placeholder:text-subtle transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 sm:h-9 sm:text-sm';

export const Champ = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(base, className)} {...props} />
));
Champ.displayName = 'Champ';

export const Liste = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <select ref={ref} className={cn(base, 'appearance-none bg-[length:16px] bg-[right_0.5rem_center] bg-no-repeat pr-8', 'chevron-select', className)} {...props}>
    {children}
  </select>
));
Liste.displayName = 'Liste';

export const ZoneTexte = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(base, 'h-auto min-h-32 resize-y py-2 leading-relaxed', className)} {...props} />
));
ZoneTexte.displayName = 'ZoneTexte';
