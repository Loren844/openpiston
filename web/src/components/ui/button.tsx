import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const variantesBouton = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variante: {
        principal: 'bg-accent text-accent-foreground hover:bg-accent-hover shadow-sm',
        secondaire: 'border border-border bg-surface text-foreground hover:bg-surface-2 shadow-xs',
        fantome: 'text-muted hover:bg-surface-2 hover:text-foreground',
        lien: 'text-accent underline-offset-4 hover:underline px-0',
      },
      taille: {
        normal: 'h-9 px-3.5',
        petit: 'h-8 px-2.5 text-[13px]',
        icone: 'size-9',
        iconePetit: 'size-8',
      },
    },
    defaultVariants: { variante: 'secondaire', taille: 'normal' },
  },
);

export interface BoutonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variantesBouton> {}

export const Bouton = forwardRef<HTMLButtonElement, BoutonProps>(({ className, variante, taille, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} className={cn(variantesBouton({ variante, taille }), className)} {...props} />
));
Bouton.displayName = 'Bouton';
