// Carte « Checklist avant envoi » de la page Profil (/data/checklist.json, jamais dans le dépôt).
import { ArrowDown, ArrowUp, Check, ClipboardCheck, Loader2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { PointChecklist } from '@shared/types';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useActionChecklist, useChecklist } from '@/lib/api';

type BrouillonPoint = { id: string; libelle: string; aide: string };

export function ChecklistConfigurable() {
  const { data, isPending, error } = useChecklist();
  const action = useActionChecklist();
  const [brouillon, setBrouillon] = useState<BrouillonPoint[] | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const commencer = (points: PointChecklist[]) => {
    action.reset();
    setSucces(null);
    setBrouillon(points.map((p) => ({ ...p })));
  };

  const deplacer = (i: number, delta: -1 | 1) => {
    setBrouillon((b) => {
      if (!b) return b;
      const j = i + delta;
      if (j < 0 || j >= b.length) return b;
      const copie = [...b];
      [copie[i], copie[j]] = [copie[j]!, copie[i]!];
      return copie;
    });
  };

  const enregistrer = async () => {
    if (!brouillon) return;
    const propres = brouillon.map((p) => ({
      id: p.id,
      libelle: p.libelle.trim(),
      aide: p.aide.trim(),
    }));
    await action.mutateAsync({ action: 'enregistrer', points: propres });
    setBrouillon(null);
    setSucces('Checklist enregistrée.');
  };

  const reinitialiser = async () => {
    await action.mutateAsync({ action: 'reinitialiser' });
    setBrouillon(null);
    setSucces('Checklist par défaut rétablie.');
  };

  return (
    <Carte className="mt-6">
      <EnteteCarte>
        <div>
          <TitreCarte className="flex items-center gap-1.5">
            <ClipboardCheck aria-hidden className="size-4 text-muted" /> Checklist avant envoi
            {data?.personnalisee && <Badge ton="accent">personnalisée</Badge>}
          </TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">
            Points à cocher avant de passer une offre en « Candidature faite ». Gardée dans OpenPiston (/data/checklist.json), pas dans le dépôt.
          </p>
        </div>
        {data && !brouillon && !data.erreur && (
          <Bouton variante="fantome" taille="petit" onClick={() => commencer(data.points)}>
            <Pencil aria-hidden /> Modifier
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte className="space-y-4">
        {isPending && <Squelette className="h-24" />}
        {error && <p className="text-sm text-danger-fg">{error.message}</p>}
        {data?.erreur && <p className="rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{data.erreur}</p>}

        {data && !brouillon && (
          <>
            <ol className="divide-y divide-border rounded-lg border border-border">
              {data.points.map((p, i) => (
                <li key={p.id} className="flex items-start gap-3 px-3 py-2 text-[13px]">
                  <span className="mt-0.5 w-5 shrink-0 text-right text-[12px] text-subtle tabular-nums">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.libelle}</p>
                    {p.aide && <p className="text-[12px] text-muted">{p.aide}</p>}
                  </div>
                </li>
              ))}
            </ol>
            {succes && (
              <p role="status" className="flex items-center gap-1.5 text-[13px] text-ok-fg">
                <Check aria-hidden className="size-4" /> {succes}
              </p>
            )}
          </>
        )}

        {brouillon && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void enregistrer().catch(() => undefined);
            }}
          >
            <ul className="space-y-2">
              {brouillon.map((p, i) => (
                <li key={p.id || `nouveau-${i}`} className="grid gap-2 rounded-lg border border-border bg-surface-2/40 p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                  <Champ
                    aria-label={`Libellé du point ${i + 1}`}
                    placeholder="Point à vérifier…"
                    required
                    maxLength={80}
                    value={p.libelle}
                    onChange={(e) => setBrouillon((b) => b?.map((x, k) => (k === i ? { ...x, libelle: e.target.value } : x)) ?? null)}
                  />
                  <Champ
                    aria-label={`Aide du point ${i + 1}`}
                    placeholder="Précision (facultative)"
                    maxLength={240}
                    value={p.aide}
                    onChange={(e) => setBrouillon((b) => b?.map((x, k) => (k === i ? { ...x, aide: e.target.value } : x)) ?? null)}
                  />
                  <div className="flex items-center justify-end gap-0.5">
                    <Bouton taille="iconePetit" variante="fantome" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)}>
                      <ArrowUp aria-hidden />
                    </Bouton>
                    <Bouton taille="iconePetit" variante="fantome" aria-label="Descendre" disabled={i === brouillon.length - 1} onClick={() => deplacer(i, 1)}>
                      <ArrowDown aria-hidden />
                    </Bouton>
                    <Bouton
                      taille="iconePetit"
                      variante="fantome"
                      aria-label="Retirer ce point"
                      disabled={brouillon.length <= 1}
                      onClick={() => setBrouillon((b) => b?.filter((_, k) => k !== i) ?? null)}
                    >
                      <Trash2 aria-hidden />
                    </Bouton>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-2">
              <Bouton
                taille="petit"
                variante="secondaire"
                disabled={brouillon.length >= 20}
                onClick={() => setBrouillon((b) => [...(b ?? []), { id: '', libelle: '', aide: '' }])}
              >
                <Plus aria-hidden /> Ajouter un point
              </Bouton>
              {data?.personnalisee && (
                <Bouton
                  taille="petit"
                  variante="fantome"
                  disabled={action.isPending}
                  onClick={() => void reinitialiser().catch(() => undefined)}
                >
                  <RotateCcw aria-hidden /> Rétablir par défaut
                </Bouton>
              )}
              <span className="flex-1" />
              <Bouton variante="fantome" taille="petit" onClick={() => setBrouillon(null)}>
                Annuler
              </Bouton>
              <Bouton
                type="submit"
                variante="principal"
                taille="petit"
                disabled={action.isPending || brouillon.length === 0 || brouillon.some((p) => !p.libelle.trim())}
              >
                {action.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />} Enregistrer
              </Bouton>
            </div>
            {action.error && <p role="alert" className="text-sm text-danger-fg">{action.error.message}</p>}
          </form>
        )}
      </CorpsCarte>
    </Carte>
  );
}
