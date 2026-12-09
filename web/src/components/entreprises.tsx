// Carte « Entreprises suivies » de la page Profil : cibles prioritaires et grands groupes (/data/entreprises.json).
// Saisie en texte : une entreprise par ligne, ses autres noms après « : », séparés par des virgules.
import { Building2, Check, Loader2, Pencil, Star } from 'lucide-react';
import { useState } from 'react';
import type { EntrepriseListee, ListesEntreprises } from '@shared/types';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ZoneTexte } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useEntreprises, useModifierEntreprises } from '@/lib/api';
import { depuisTexte, versTexte } from '@/lib/entreprises';

function ListeLue({ liste, vide }: { liste: EntrepriseListee[]; vide: string }) {
  if (liste.length === 0) return <p className="text-[13px] text-muted">{vide}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {liste.map((e) => (
        <li
          key={e.nom}
          className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[12.5px]"
          title={e.alias?.length ? `Aussi : ${e.alias.join(', ')}` : undefined}
        >
          {e.nom}
          {!!e.alias?.length && <span className="text-subtle"> +{e.alias.length}</span>}
        </li>
      ))}
    </ul>
  );
}

export function EntreprisesSuivies() {
  const { data, isPending, error } = useEntreprises();
  const modifier = useModifierEntreprises();
  const [brouillon, setBrouillon] = useState<{ cibles: string; groupes: string } | null>(null);
  const [succes, setSucces] = useState(false);

  const commencer = (l: ListesEntreprises) => {
    modifier.reset();
    setSucces(false);
    setBrouillon({ cibles: versTexte(l.ciblesPrioritaires), groupes: versTexte(l.grandsGroupes) });
  };
  const enregistrer = async () => {
    if (!brouillon) return;
    await modifier.mutateAsync({ ciblesPrioritaires: depuisTexte(brouillon.cibles), grandsGroupes: depuisTexte(brouillon.groupes) });
    setBrouillon(null);
    setSucces(true);
  };

  return (
    <Carte className="mt-6">
      <EnteteCarte>
        <div>
          <TitreCarte>Entreprises suivies</TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">
            Donnent les badges des offres et le filtre « Cibles prioritaires ». Gardé dans OpenPiston (/data/entreprises.json), pas dans le dépôt.
          </p>
        </div>
        {data && !brouillon && (
          <Bouton variante="fantome" taille="petit" onClick={() => commencer(data.listes)}>
            <Pencil aria-hidden /> Modifier
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte className="space-y-5">
        {isPending && <Squelette className="h-24" />}
        {error && <p className="text-sm text-danger-fg">{error.message}</p>}
        {data?.erreur && <p className="text-[13px] text-warning-fg">{data.erreur}</p>}
        {data && !brouillon && (
          <>
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
                <Star aria-hidden className="size-3.5 text-accent" /> Cibles prioritaires
              </h3>
              <ListeLue liste={data.listes.ciblesPrioritaires} vide="Aucune. Ajoutez les entreprises où vous rêvez de travailler : leurs offres seront mises en avant." />
            </section>
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
                <Building2 aria-hidden className="size-3.5 text-muted" /> Grands groupes
              </h3>
              <ListeLue liste={data.listes.grandsGroupes} vide="Aucun." />
            </section>
            {succes && (
              <p role="status" className="flex items-center gap-1.5 text-[13px] text-ok-fg">
                <Check aria-hidden className="size-4" /> Enregistré. Les offres sont reclassées.
              </p>
            )}
          </>
        )}
        {brouillon && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void enregistrer().catch(() => undefined);
            }}
          >
            <p className="text-[12.5px] text-muted">
              Une entreprise par ligne. Pour d’autres façons de l’écrire, ajoutez-les après deux-points, séparées par des virgules :{' '}
              <code className="text-[12px]">Nintendo NERD : Nintendo, Nintendo European Research &amp; Development</code>. Un nom est
              reconnu comme mot entier, sans tenir compte des accents ni des majuscules.
            </p>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium">Cibles prioritaires</span>
              <ZoneTexte value={brouillon.cibles} onChange={(e) => setBrouillon({ ...brouillon, cibles: e.target.value })} className="min-h-24 font-mono text-[12.5px]" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium">Grands groupes</span>
              <ZoneTexte value={brouillon.groupes} onChange={(e) => setBrouillon({ ...brouillon, groupes: e.target.value })} className="min-h-40 font-mono text-[12.5px]" />
            </label>
            {modifier.error && <p role="alert" className="text-sm text-danger-fg">{modifier.error.message}</p>}
            <div className="flex justify-end gap-2">
              <Bouton type="button" variante="fantome" taille="petit" onClick={() => setBrouillon(null)}>
                Annuler
              </Bouton>
              <Bouton type="submit" taille="petit" disabled={modifier.isPending}>
                {modifier.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />} Enregistrer
              </Bouton>
            </div>
          </form>
        )}
      </CorpsCarte>
    </Carte>
  );
}
