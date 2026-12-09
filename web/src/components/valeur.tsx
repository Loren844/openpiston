import type { ReactNode } from 'react';
import { NON_INDIQUE } from '@/lib/format';

/** Affiche la valeur, ou « non indiqué » en gris si elle est absente. Jamais de valeur inventée. */
export function Valeur({ v, children }: { v: string | null | undefined; children?: ReactNode }) {
  if (v == null || v === '') return <span className="text-subtle italic">{NON_INDIQUE}</span>;
  return <>{children ?? v}</>;
}
