// Fiche d'une entreprise (v6) : catégorie, tags, alias, site, notes, et ce qui s'y rattache (offres, contacts).
// Gardée dans /data/fiches-entreprises.json ; le dépôt n'est jamais modifié.
import { Building2, ExternalLink, Loader2, Pencil, Star, Trash2, UserRound } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cleEntreprise } from '@shared/entreprises';
import { CATEGORIES_ENTREPRISE, LIBELLES_CATEGORIE, type CategorieEntreprise, type ChampsFicheEntreprise } from '@shared/types';
import { Markdown } from '@/components/markdown';
import { PastilleStatut } from '@/components/statut';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { useActionFiche } from '@/lib/api';
import type { GroupeEntreprise } from '@/lib/entreprises';
import { dateFr } from '@/lib/format';

const ORIGINE: Record<string, string> = {
  saisie: 'choisie ici',
  fiche: 'lue dans une fiche d’offre du dépôt (« Type d’entreprise »)',
  liste: 'liste des grands groupes (page Profil)',
};

/** « a, b, c » → liste nettoyée. */
const versListe = (t: string) =>
  t
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function Etiquette({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
    </label>
  );
}

export function DialogueFicheEntreprise({ groupe, declencheur, onEnregistre }: { groupe: GroupeEntreprise | null; declencheur: ReactNode; onEnregistre?: (cle: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState('');
  const [categorie, setCategorie] = useState<CategorieEntreprise | ''>('');
  const [tags, setTags] = useState('');
  const [alias, setAlias] = useState('');
  const [site, setSite] = useState('');
  const [notes, setNotes] = useState('');
  const m = useActionFiche();
  const id = useId();
  const fiche = groupe?.fiche ?? null;
  // Une fiche existante ou une entreprise des offres garde sa clé : son nom ne peut changer que de casse ou d'accents.
  const cleFixe = groupe?.cle ?? null;
  const cle = cleFixe ?? cleEntreprise(nom);
  const nomIncompatible = cleFixe !== null && nom.trim() !== '' && cleEntreprise(nom) !== cleFixe;

  const ouvrir = (o: boolean) => {
    if (o) {
      setNom(fiche?.nom ?? groupe?.nom ?? '');
      setCategorie(fiche?.categorie ?? '');
      setTags((fiche?.tags ?? []).join(', '));
      setAlias((fiche?.alias ?? []).join(', '));
      setSite(fiche?.site ?? '');
      setNotes(fiche?.notes ?? '');
      m.reset();
    }
    setOuvert(o);
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={groupe ? `Fiche : ${groupe.nom}` : 'Ajouter une entreprise'}
        description="Catégorie, tags et notes valent pour toutes les offres de l’entreprise. Gardé dans OpenPiston seul, jamais dans le dépôt."
        className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto"
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const champs: ChampsFicheEntreprise = { nom, categorie: categorie || null, tags: versListe(tags), alias: versListe(alias), site: site.trim() || null, notes };
            try {
              await m.mutateAsync({ action: 'enregistrer', cle, champs });
              setOuvert(false);
              onEnregistre?.(cle);
            } catch {
              /* erreur affichée sous le formulaire */
            }
          }}
        >
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-nom`}>Nom</Etiquette>
            <Champ id={`${id}-nom`} required maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} autoFocus={!groupe} />
            {nomIncompatible && (
              <p className="mt-1 text-[12px] text-warning-fg">
                Seules la casse, les accents et la forme juridique peuvent changer ici. Pour regrouper deux noms, ajoutez l’autre en alias.
              </p>
            )}
          </div>
          <div>
            <Etiquette htmlFor={`${id}-cat`}>Catégorie</Etiquette>
            <Liste id={`${id}-cat`} value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieEntreprise | '')}>
              <option value="">Automatique (fiche du dépôt ou liste)</option>
              {CATEGORIES_ENTREPRISE.map((c) => (
                <option key={c} value={c}>
                  {LIBELLES_CATEGORIE[c]}
                </option>
              ))}
            </Liste>
          </div>
          <div>
            <Etiquette htmlFor={`${id}-site`}>Site</Etiquette>
            <Champ id={`${id}-site`} maxLength={500} value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://…" />
          </div>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-tags`}>Tags, séparés par des virgules</Etiquette>
            <Champ id={`${id}-tags`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="drones, défense, Rust" />
          </div>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-alias`}>Autres noms dans les offres (alias), séparés par des virgules</Etiquette>
            <Champ id={`${id}-alias`} value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Filiale, ancien nom…" />
          </div>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-notes`}>Notes (Markdown)</Etiquette>
            <ZoneTexte id={`${id}-notes`} rows={5} maxLength={20000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ce que vous savez : produits, ambiance, process de recrutement…" />
          </div>
          {m.error && (
            <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-2 text-[12.5px] text-danger-fg sm:col-span-2">
              {m.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Bouton variante="fantome" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={m.isPending || !cle || nomIncompatible}>
              {m.isPending && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

/** Détail d'une entreprise. */
export function DetailEntreprise({ groupe, onSupprime }: { groupe: GroupeEntreprise; onSupprime?: () => void }) {
  const m = useActionFiche();
  const [confirmer, setConfirmer] = useState(false);
  const { fiche } = groupe;
  const offres = [...groupe.offres].sort((a, b) => (b.dateDigest ?? b.publiee ?? '').localeCompare(a.dateDigest ?? a.publiee ?? ''));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {groupe.nom}
            {groupe.cible && (
              <Badge ton="accent" title={`Cible prioritaire : ${groupe.cible}`}>
                <Star aria-hidden className="size-3" /> Cible prioritaire
              </Badge>
            )}
          </h2>
          <p className="text-[13px] text-muted">
            <Building2 aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
            {LIBELLES_CATEGORIE[groupe.type]}
            {groupe.origine && <span className="text-subtle"> — {ORIGINE[groupe.origine]}</span>}
          </p>
          {fiche?.site && (
            <a href={fiche.site} target="_blank" rel="noreferrer noopener" className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
              {fiche.site.replace(/^https?:\/\//, '').replace(/\/$/, '')} <ExternalLink aria-hidden className="size-3" />
            </a>
          )}
        </div>
        <div className="flex gap-1">
          <DialogueFicheEntreprise
            groupe={groupe}
            declencheur={
              <Bouton taille="petit">
                <Pencil aria-hidden /> {fiche ? 'Modifier' : 'Compléter la fiche'}
              </Bouton>
            }
          />
          {fiche &&
            (confirmer ? (
              <Bouton
                taille="petit"
                className="border border-danger-fg/30 bg-danger-bg text-danger-fg"
                onClick={() => m.mutate({ action: 'supprimer', cle: groupe.cle }, { onSuccess: () => (groupe.offres.length ? setConfirmer(false) : onSupprime?.()) })}
              >
                Supprimer la fiche ?
              </Bouton>
            ) : (
              <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer la fiche" title="Supprimer la fiche (les offres restent)" onClick={() => setConfirmer(true)}>
                <Trash2 aria-hidden />
              </Bouton>
            ))}
        </div>
      </div>

      {(groupe.tags.length > 0 || (fiche?.alias.length ?? 0) > 0) && (
        <div className="space-y-1.5">
          {groupe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {groupe.tags.map((t) => (
                <Link key={t} to={`/entreprises?tag=${encodeURIComponent(t)}`}>
                  <Badge ton="neutre">#{t}</Badge>
                </Link>
              ))}
            </div>
          )}
          {fiche && fiche.alias.length > 0 && <p className="text-[12px] text-subtle">Aussi écrite : {fiche.alias.join(', ')}</p>}
        </div>
      )}

      <section className="space-y-2">
        <h3 className="text-[13px] font-medium">Offres ({offres.length})</h3>
        {offres.length === 0 ? (
          <p className="text-[12.5px] text-subtle">Aucune offre de cette entreprise pour l’instant.</p>
        ) : (
          <ul className="space-y-1 text-[13px]">
            {offres.map((o) => (
              <li key={o.id} className="flex items-center gap-3">
                <Link to={`/offres/${o.id}`} className="min-w-0 flex-1 truncate hover:underline">
                  <span className="font-medium">{o.poste ?? 'Poste non indiqué'}</span>
                  <span className="text-muted"> — {o.ville ?? o.lieu ?? 'lieu non indiqué'}</span>
                </Link>
                <span className="shrink-0 text-[12px] text-subtle">{dateFr(o.dateDigest ?? o.publiee, true) ?? ''}</span>
                <PastilleStatut statut={o.statut} className="shrink-0" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-medium">Contacts ({groupe.contacts.length})</h3>
        {groupe.contacts.length === 0 ? (
          <p className="text-[12.5px] text-subtle">Aucun contact noté chez cette entreprise.</p>
        ) : (
          <ul className="space-y-1 text-[13px]">
            {groupe.contacts.map((c) => (
              <li key={c.id}>
                <Link to={`/contacts?c=${c.id}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <UserRound aria-hidden className="size-3.5 text-muted" />
                  <span className="font-medium">{c.nom}</span>
                  {c.role && <span className="text-muted">— {c.role}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-medium">Notes</h3>
        {fiche?.notes ? <Markdown texte={fiche.notes} /> : <p className="text-[12.5px] text-subtle">Aucune note.</p>}
      </section>
      {fiche && <p className="text-[11.5px] text-subtle">Fiche modifiée le {dateFr(fiche.modifieLe.slice(0, 10))}</p>}
    </div>
  );
}
