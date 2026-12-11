// Graphiques simples (Recharts) : traits fins, extrémités arrondies, grille discrète,
// infobulle au survol, et vue tableau équivalente pour l'accessibilité.
import { Table2, BarChart3 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCouleursGraphique } from '@/hooks/theme';
import { Bouton } from './ui/button';

function Infobulle({ active, payload, label, format }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (l: string, v: number) => ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] shadow-md">{format(String(label), payload[0].value)}</div>;
}

/** Bascule graphique / tableau. */
export function AvecTableau({ graphique, tableau, titre }: { graphique: ReactNode; tableau: ReactNode; titre: string }) {
  const [enTableau, setEnTableau] = useState(false);
  return (
    <div>
      <div className="mb-1 flex justify-end">
        <Bouton
          variante="fantome"
          taille="petit"
          className="h-7 text-[12px]"
          onClick={() => setEnTableau((t) => !t)}
          aria-pressed={enTableau}
          aria-label={enTableau ? `Afficher le graphique : ${titre}` : `Afficher en tableau : ${titre}`}
        >
          {enTableau ? <BarChart3 aria-hidden /> : <Table2 aria-hidden />}
          {enTableau ? 'Graphique' : 'Tableau'}
        </Bouton>
      </div>
      {enTableau ? tableau : graphique}
    </div>
  );
}

export function TableauSimple({ colonnes, lignes }: { colonnes: string[]; lignes: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-left text-muted">
            {colonnes.map((c, i) => (
              <th key={c} scope="col" className={`py-1.5 font-medium whitespace-nowrap ${i > 0 ? 'pl-3 text-right' : ''}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i} className="border-b border-border/60 last:border-0">
              {l.map((v, j) => (
                <td key={j} className={`py-1.5 ${j > 0 ? 'pl-3 text-right whitespace-nowrap tabular-nums' : ''}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Barres horizontales (une série) : valeur au bout de la barre. */
export function BarresHorizontales({
  donnees,
  cle,
  valeur,
  cleEtiquette,
  infobulle,
  largeurAxe = 84,
  margeDroite = 88,
}: {
  donnees: Record<string, string | number>[];
  cle: string;
  valeur: string;
  /** Champ des données qui contient le texte affiché au bout de la barre. */
  cleEtiquette: string;
  infobulle: (l: string, v: number) => ReactNode;
  largeurAxe?: number;
  margeDroite?: number;
}) {
  const c = useCouleursGraphique();
  const hauteur = donnees.length * 40 + 8;
  return (
    <div style={{ height: hauteur }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={donnees} layout="vertical" margin={{ top: 0, right: margeDroite, bottom: 0, left: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide domain={[0, (max: number) => Math.max(1, max)]} />
          <YAxis type="category" dataKey={cle} width={largeurAxe} tickLine={false} axisLine={{ stroke: c.axe }} tick={{ fill: c.encre, fontSize: 12 }} />
          <Tooltip cursor={{ fill: c.grille, opacity: 0.5 }} content={<Infobulle format={infobulle} />} isAnimationActive={false} />
          <Bar dataKey={valeur} fill={c.serie1} maxBarSize={24} radius={[0, 4, 4, 0]} isAnimationActive={false} minPointSize={2}>
            <LabelList dataKey={cleEtiquette} position="right" offset={8} fill={c.texte} fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Colonnes verticales (une série) au fil du temps. */
export function Colonnes({
  donnees,
  cle,
  valeur,
  formatAxe,
  infobulle,
}: {
  donnees: Record<string, string | number>[];
  cle: string;
  valeur: string;
  formatAxe: (v: string) => string;
  infobulle: (l: string, v: number) => ReactNode;
}) {
  const c = useCouleursGraphique();
  return (
    <div className="h-52" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={donnees} margin={{ top: 8, right: 4, bottom: 0, left: -20 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={c.grille} />
          <XAxis dataKey={cle} tickFormatter={formatAxe} tickLine={false} axisLine={{ stroke: c.axe }} tick={{ fill: c.encre, fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: c.encre, fontSize: 11 }} width={44} />
          <Tooltip cursor={{ fill: c.grille, opacity: 0.5 }} content={<Infobulle format={infobulle} />} isAnimationActive={false} />
          <Bar dataKey={valeur} fill={c.serie1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
