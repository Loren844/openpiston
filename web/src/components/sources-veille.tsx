// Répertoire de sources de veille manuelle (/data/sources.json) : recherches enregistrées, pages carrières.
// OpenPiston n'appelle jamais ces liens : un clic ouvre dans un nouvel onglet et note la consultation du jour.
import { Bookmark, Check, ExternalLink, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import type { ChampsSourceVeille, SourceVeille } from '@shared/types';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ } from '@/components/ui/input';
import { useActionSourceVeille, useSourcesVeille } from '@/lib/api';
import { aujourdhui, dateFr, pluriel } from '@/lib/format';

function ageConsultation(vueLe: string | null, jour: string): string {
  if (!vueLe) return 'jamais consultée';
  if (vueLe === jour) return 'consultée aujourd’hui';
  const j = Math.round((Date.parse(`${jour}T00:00:00Z`) - Date.parse(`${vueLe}T00:00:00Z`)) / 86_400_000);
  if (j === 1) return 'hier';
  if (j > 1) return `il y a ${j} jours`;
  return `le ${dateFr(vueLe, true)}`;
}

function FormulaireSource({
  initial,
  enCours,
  erreur,
  surAnnuler,
  surEnregistrer,
}: {
  initial?: SourceVeille;
  enCours: boolean;
  erreur: Error | null;
  surAnnuler: () => void;
  surEnregistrer: (champs: ChampsSourceVeille) => void;
}) {
  const [nom, setNom] = useState(initial?.nom ?? '');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const id = useId();
  return (
    <form
      className="grid gap-2 rounded-lg border border-border bg-surface-2/50 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
      onSubmit={(e) => {
        e.preventDefault();
        surEnregistrer({ nom, url, notes, vueLe: initial?.vueLe ?? null });
      }}
    >
      <div>
        <label htmlFor={`${id}-nom`} className="mb-1 block text-[12px] font-medium text-muted">
          Nom <span className="text-danger-fg">*</span>
        </label>
        <Champ id={`${id}-nom`} required maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="LinkedIn — Rust Paris, Page carrières…" autoFocus />
      </div>
      <div>
        <label htmlFor={`${id}-url`} className="mb-1 block text-[12px] font-medium text-muted">
          Adresse <span className="text-danger-fg">*</span>
        </label>
        <Champ id={`${id}-url`} required inputMode="url" maxLength={500} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-notes`} className="mb-1 block text-[12px] font-medium text-muted">
          Notes <span className="font-normal text-subtle">(facultatif)</span>
        </label>
        <Champ id={`${id}-notes`} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Mots-clés, fréquence, filtres utilisés…" />
      </div>
      {erreur && (
        <p role="alert" className="text-[12.5px] text-danger-fg sm:col-span-2">
          {erreur.message}
        </p>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Bouton taille="petit" variante="fantome" onClick={surAnnuler}>
          Annuler
        </Bouton>
        <Bouton type="submit" taille="petit" variante="principal" disabled={enCours || !nom.trim() || !url.trim()}>
          {enCours && <Loader2 aria-hidden className="animate-spin" />}
          {initial ? 'Enregistrer' : 'Ajouter'}
        </Bouton>
      </div>
    </form>
  );
}

/** Panneau dépliable des sources de veille manuelle sur la page Offres. */
export function PanneauSourcesVeille() {
  const { data, isPending, error } = useSourcesVeille();
  const action = useActionSourceVeille();
  const [edition, setEdition] = useState<'nouveau' | string | null>(null);
  const [confirmer, setConfirmer] = useState<string | null>(null);
  const jour = aujourdhui();

  // Jamais consultées d'abord, puis la plus anciennement consultée en haut.
  const triees = useMemo(
    () =>
      [...(data?.sources ?? [])].sort(
        (a, b) => (a.vueLe ?? '').localeCompare(b.vueLe ?? '') || a.nom.localeCompare(b.nom, 'fr'),
      ),
    [data],
  );

  return (
    <Carte className="mb-4">
      <EnteteCarte>
        <div>
          <TitreCarte className="flex items-center gap-1.5">
            <Bookmark aria-hidden className="size-4 text-muted" /> Sources de veille manuelle
          </TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">
            Vos recherches enregistrées et pages carrières, triées de la moins récemment consultée à la plus récente. OpenPiston n’appelle jamais ces liens.
          </p>
        </div>
        {!data?.erreur && edition !== 'nouveau' && (
          <Bouton taille="petit" onClick={() => (action.reset(), setEdition('nouveau'))}>
            <Plus aria-hidden /> Ajouter une source
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {isPending && <p className="text-[13px] text-muted">Chargement…</p>}
        {error && <p className="text-[13px] text-danger-fg">{error.message}</p>}
        {data?.erreur && <p className="rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{data.erreur}</p>}

        {edition === 'nouveau' && (
          <FormulaireSource
            enCours={action.isPending}
            erreur={action.error}
            surAnnuler={() => setEdition(null)}
            surEnregistrer={(champs) => action.mutate({ action: 'ajouter', champs }, { onSuccess: () => setEdition(null) })}
          />
        )}

        {!isPending && !error && triees.length === 0 && edition !== 'nouveau' ? (
          <p className="text-[13px] text-muted">
            Aucune source enregistrée. Ajoutez vos recherches LinkedIn, WTTJ, APEC ou pages carrières pour les retrouver ici avec leur date de dernière vérification.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {triees.map((s) =>
              edition === s.id ? (
                <li key={s.id} className="py-2 first:pt-0 last:pb-0">
                  <FormulaireSource
                    initial={s}
                    enCours={action.isPending}
                    erreur={action.error}
                    surAnnuler={() => setEdition(null)}
                    surEnregistrer={(champs) => action.mutate({ action: 'modifier', id: s.id, champs }, { onSuccess: () => setEdition(null) })}
                  />
                </li>
              ) : (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 first:pt-0 last:pb-0 text-[13px]">
                  <div className="min-w-0 flex-1 basis-56">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => action.mutate({ action: 'vue', id: s.id })}
                      className="inline-flex max-w-full items-center gap-1.5 font-medium text-foreground hover:text-accent hover:underline"
                    >
                      <span className="truncate">{s.nom}</span>
                      <ExternalLink aria-hidden className="size-3.5 shrink-0 text-subtle" />
                    </a>
                    {s.notes && <p className="truncate text-[12px] text-muted">{s.notes}</p>}
                  </div>
                  <Badge ton={!s.vueLe ? 'attention' : s.vueLe === jour ? 'ok' : 'neutre'} title={s.vueLe ? `Dernière consultation : ${dateFr(s.vueLe)}` : undefined}>
                    {ageConsultation(s.vueLe, jour)}
                  </Badge>
                  <div className="flex shrink-0 items-center gap-1">
                    {s.vueLe !== jour && (
                      <Bouton
                        taille="petit"
                        variante="fantome"
                        className="h-7 text-[12px]"
                        disabled={action.isPending}
                        onClick={() => action.mutate({ action: 'vue', id: s.id })}
                        title="Marquer comme consultée aujourd’hui"
                      >
                        <Check aria-hidden /> Vue
                      </Bouton>
                    )}
                    <Bouton taille="iconePetit" variante="fantome" aria-label={`Modifier ${s.nom}`} onClick={() => (action.reset(), setEdition(s.id))}>
                      <Pencil aria-hidden />
                    </Bouton>
                    {confirmer === s.id ? (
                      <>
                        <Bouton taille="petit" variante="fantome" onClick={() => setConfirmer(null)}>
                          Garder
                        </Bouton>
                        <Bouton
                          taille="petit"
                          className="border border-danger-fg/30 bg-danger-bg text-danger-fg"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ action: 'supprimer', id: s.id }, { onSettled: () => setConfirmer(null) })}
                        >
                          Supprimer
                        </Bouton>
                      </>
                    ) : (
                      <Bouton taille="iconePetit" variante="fantome" aria-label={`Supprimer ${s.nom}`} onClick={() => setConfirmer(s.id)}>
                        <Trash2 aria-hidden />
                      </Bouton>
                    )}
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
        {triees.length > 0 && (
          <p className="text-[11.5px] text-subtle">
            {pluriel(triees.length, 'source')} · ouvrir un lien met automatiquement sa date de consultation à aujourd’hui.
          </p>
        )}
      </CorpsCarte>
    </Carte>
  );
}
