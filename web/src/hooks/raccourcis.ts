import { useEffect, useRef } from 'react';

function cibleSaisie(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

/**
 * Raccourcis clavier globaux. Ignorés pendant la saisie dans un champ et avec Ctrl/Cmd/Alt.
 * `g` puis une lettre : navigation (comme Linear).
 */
export function useRaccourcis(actions: Record<string, (e: KeyboardEvent) => void>) {
  const ref = useRef(actions);
  ref.current = actions;
  useEffect(() => {
    let prefixe: string | null = null;
    let minuterie: number | undefined;
    const surTouche = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || cibleSaisie(e)) return;
      if (document.querySelector('[role="dialog"]') && e.key !== 'Escape') return;
      const cle = prefixe ? `${prefixe} ${e.key}` : e.key;
      if (!prefixe && e.key === 'g' && Object.keys(ref.current).some((k) => k.startsWith('g '))) {
        prefixe = 'g';
        window.clearTimeout(minuterie);
        minuterie = window.setTimeout(() => (prefixe = null), 1200);
        return;
      }
      prefixe = null;
      const action = ref.current[cle];
      if (action) {
        e.preventDefault();
        action(e);
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => {
      window.removeEventListener('keydown', surTouche);
      window.clearTimeout(minuterie);
    };
  }, []);
}
