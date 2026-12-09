import { useCallback, useEffect, useState } from 'react';

export type Theme = 'clair' | 'sombre' | 'systeme';

function appliquer(t: Theme) {
  const sombre = t === 'sombre' || (t === 'systeme' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', sombre);
  window.dispatchEvent(new Event('openpiston:theme'));
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => ((localStorage.getItem('openpiston-theme') ?? localStorage.getItem('veille-theme')) as Theme) || 'systeme');
  useEffect(() => {
    appliquer(theme);
    localStorage.setItem('openpiston-theme', theme);
    if (theme !== 'systeme') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const f = () => appliquer('systeme');
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [theme]);
  return { theme, setTheme };
}

/** Couleurs de graphique lues dans les variables CSS, mises à jour au changement de thème. */
export function useCouleursGraphique() {
  const lire = useCallback(() => {
    const s = getComputedStyle(document.documentElement);
    const v = (n: string) => s.getPropertyValue(n).trim();
    return { serie1: v('--chart-1'), serie2: v('--chart-2'), grille: v('--chart-grid'), axe: v('--chart-axis'), encre: v('--chart-ink'), surface: v('--surface'), texte: v('--foreground') };
  }, []);
  const [c, setC] = useState(lire);
  useEffect(() => {
    const f = () => setC(lire());
    window.addEventListener('openpiston:theme', f);
    return () => window.removeEventListener('openpiston:theme', f);
  }, [lire]);
  return c;
}
