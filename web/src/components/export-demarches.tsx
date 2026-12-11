import { Check, Copy, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Offre } from '@shared/types';
import { Bouton } from '@/components/ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ } from '@/components/ui/input';
import { copier } from '@/lib/copier';
import { exporterCsv, exporterMarkdown, filtrerDemarches } from '@/lib/export-demarches';
import { ajouterJours, aujourdhui, pluriel } from '@/lib/format';

function telecharger(contenu: string, nom: string, type: string) {
  const blob = new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function suffixePeriode(du: string, au: string): string {
  if (du && au) return `${du}_${au}`;
  if (du) return `depuis-${du}`;
  if (au) return `jusquau-${au}`;
  return aujourdhui();
}

export function DialogueExportDemarches({ offres }: { offres: Offre[] }) {
  const jour = aujourdhui();
  const [ouvert, setOuvert] = useState(false);
  const [du, setDu] = useState(() => ajouterJours(jour, -30));
  const [au, setAu] = useState(jour);
  const [envoyeesSeulement, setEnvoyeesSeulement] = useState(true);
  const [copieOk, setCopieOk] = useState(false);

  const selection = useMemo(() => filtrerDemarches(offres, { du, au, envoyeesSeulement }), [offres, du, au, envoyeesSeulement]);

  const sur30Jours = () => {
    setDu(ajouterJours(jour, -30));
    setAu(jour);
  };
  const surMoisEnCours = () => {
    setDu(`${jour.slice(0, 7)}-01`);
    setAu(jour);
  };
  const surTout = () => {
    setDu('');
    setAu('');
  };

  const copierMd = async () => {
    const ok = await copier(exporterMarkdown(selection, { du, au }));
    if (ok) {
      setCopieOk(true);
      setTimeout(() => setCopieOk(false), 1800);
    }
  };

  return (
    <Dialogue open={ouvert} onOpenChange={setOuvert}>
      <DeclencheurDialogue asChild>
        <Bouton variante="secondaire" taille="petit">
          <FileSpreadsheet aria-hidden /> Exporter les démarches…
        </Bouton>
      </DeclencheurDialogue>
      <ContenuDialogue
        titre="Exporter les démarches"
        description="Génère un fichier CSV (tableur) ou un récapitulatif Markdown localement dans votre navigateur, sans rien envoyer."
        className="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <Bouton variante="secondaire" taille="petit" className="h-7 text-[12px]" onClick={sur30Jours}>
              30 derniers jours
            </Bouton>
            <Bouton variante="secondaire" taille="petit" className="h-7 text-[12px]" onClick={surMoisEnCours}>
              Mois en cours
            </Bouton>
            <Bouton variante="secondaire" taille="petit" className="h-7 text-[12px]" onClick={surTout}>
              Toute la période
            </Bouton>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="export-du" className="mb-1 block text-[12px] text-muted">
                Du
              </label>
              <Champ id="export-du" type="date" value={du} onChange={(e) => setDu(e.target.value)} />
            </div>
            <div>
              <label htmlFor="export-au" className="mb-1 block text-[12px] text-muted">
                Au
              </label>
              <Champ id="export-au" type="date" value={au} onChange={(e) => setAu(e.target.value)} />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={envoyeesSeulement}
              onChange={(e) => setEnvoyeesSeulement(e.target.checked)}
              className="size-4 rounded border-border accent-accent"
            />
            Uniquement les candidatures envoyées (sinon inclut retenues et à postuler)
          </label>

          <p className="rounded-lg border border-border bg-surface-2/50 px-3 py-2 text-[13px] text-muted">
            <strong className="font-medium text-foreground">{pluriel(selection.length, 'démarche')}</strong> sélectionnée{selection.length > 1 ? 's' : ''}
            {du || au ? ' (les offres sans date sont exclues quand une période est filtrée)' : ''}.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Bouton
              variante="secondaire"
              taille="petit"
              disabled={selection.length === 0}
              onClick={copierMd}
            >
              {copieOk ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copieOk ? 'Copié' : 'Copier en Markdown'}
            </Bouton>
            <Bouton
              variante="secondaire"
              taille="petit"
              disabled={selection.length === 0}
              onClick={() => telecharger(exporterMarkdown(selection, { du, au }), `demarches-${suffixePeriode(du, au)}.md`, 'text/markdown;charset=utf-8')}
            >
              <FileText aria-hidden /> Télécharger .md
            </Bouton>
            <Bouton
              variante="principal"
              taille="petit"
              disabled={selection.length === 0}
              onClick={() => telecharger(exporterCsv(selection), `demarches-${suffixePeriode(du, au)}.csv`, 'text/csv;charset=utf-8')}
            >
              <Download aria-hidden /> Télécharger .csv
            </Bouton>
          </div>
        </div>
      </ContenuDialogue>
    </Dialogue>
  );
}
