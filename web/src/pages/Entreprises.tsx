// Entreprises (v6) : une fiche par entreprise, catégorie et tags, avec ses offres et ses contacts.
// Liste déroulante filtrable en haut, fiche en dessous (`?e=<clé>`) ; filtres par catégorie (`?cat=`) et par tag (`?tag=`).
import { AlertCircle, Building2, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATEGORIES_ENTREPRISE, LIBELLES_CATEGORIE } from '@shared/types';
import { DetailEntreprise, DialogueFicheEntreprise } from '@/components/fiche-entreprise';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte } from '@/components/ui/card';
import { Champ, Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useContacts, useDonnees, useFichesEntreprises } from '@/lib/api';
import { regrouperEntreprises, tagsUtilises, type GroupeEntreprise } from '@/lib/entreprises';
import { pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';

/** Texte dans lequel on cherche une entreprise. */
export const texteEntreprise = (g: GroupeEntreprise) =>
  normaliserRecherche([g.nom, ...(g.fiche?.alias ?? []), ...g.tags, g.fiche?.notes ?? '', LIBELLES_CATEGORIE[g.type]].join(' '));

export function PageEntreprises() {
  const donnees = useDonnees();
  const fiches = useFichesEntreprises();
  const contacts = useContacts();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = params.get('cat') ?? '';
  const tag = params.get('tag') ?? '';
  const choisi = params.get('e');

  const maj = (cle: string, valeur: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (valeur) n.set(cle, valeur);
        else n.delete(cle);
        return n;
      },
      { replace: cle !== 'e' },
    );

  const groupes = useMemo(
    () => regrouperEntreprises(donnees.data?.offres ?? [], fiches.data?.fiches ?? [], contacts.data?.contacts ?? []),
    [donnees.data, fiches.data, contacts.data],
  );
  const tags = useMemo(() => tagsUtilises(groupes), [groupes]);
  const liste = useMemo(() => {
    const mots = motsRecherche(q);
    return groupes
      .filter((g) => !cat || (cat === 'cible' ? g.cible : g.type === cat))
      .filter((g) => !tag || g.tags.includes(tag))
      .filter((g) => !mots.length || correspond(texteEntreprise(g), mots));
  }, [groupes, q, cat, tag]);

  if (donnees.isPending || fiches.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-64" />
      </div>
    );
  const erreur = donnees.error ?? fiches.error;
  if (erreur) return <EtatVide icone={AlertCircle} titre="Entreprises indisponibles">{erreur.message}</EtatVide>;

  const groupe = groupes.find((g) => g.cle === choisi);
  /** Passe à l'entreprise précédente ou suivante de la liste filtrée (en boucle). */
  const voisine = (sens: 1 | -1) => {
    if (!liste.length) return;
    const i = groupe ? liste.indexOf(groupe) : -1;
    const j = i < 0 ? (sens > 0 ? 0 : liste.length - 1) : (i + sens + liste.length) % liste.length;
    maj('e', liste[j]!.cle);
  };
  const classees = groupes.filter((g) => g.type !== 'non_classee').length;
  const ajouter = (
    <DialogueFicheEntreprise
      groupe={null}
      onEnregistre={(cle) => maj('e', cle)}
      declencheur={
        <Bouton variante="principal" taille="petit">
          <Plus aria-hidden /> Ajouter une entreprise
        </Bouton>
      }
    />
  );

  return (
    <>
      <EntetePage
        titre="Entreprises"
        description={`${pluriel(groupes.length, 'entreprise')}, dont ${classees} classée${classees > 1 ? 's' : ''}. La catégorie vient de vous, sinon du champ « Type d’entreprise » des fiches, sinon de la liste des grands groupes ; rien n’est deviné.`}
        actions={ajouter}
      />
      {fiches.data?.erreur && <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{fiches.data?.erreur}</p>}

      {groupes.length === 0 ? (
        <EtatVide icone={Building2} titre="Aucune entreprise" action={ajouter}>
          Les entreprises apparaissent avec les offres. Vous pouvez aussi en ajouter une que vous suivez.
        </EtatVide>
      ) : (
        <div className="space-y-4">
          <Carte>
            <CorpsCarte className="space-y-3 pt-4">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
                  <Champ
                    type="search"
                    aria-label="Filtrer les entreprises (nom, alias, tags, notes)"
                    placeholder="Filtrer…"
                    value={q}
                    onChange={(e) => maj('q', e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Liste aria-label="Catégorie" value={cat} onChange={(e) => maj('cat', e.target.value || null)}>
                  <option value="">Toutes les catégories</option>
                  <option value="cible">Cibles prioritaires</option>
                  {[...CATEGORIES_ENTREPRISE, 'non_classee' as const].map((c) => (
                    <option key={c} value={c}>
                      {LIBELLES_CATEGORIE[c]} ({groupes.filter((g) => g.type === c).length})
                    </option>
                  ))}
                </Liste>
                <Liste aria-label="Tag" value={tag} onChange={(e) => maj('tag', e.target.value || null)} disabled={tags.length === 0}>
                  <option value="">{tags.length ? 'Tous les tags' : 'Aucun tag'}</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </Liste>
              </div>
              <div className="flex items-center gap-2">
                <Building2 aria-hidden className="size-4 shrink-0 text-subtle" />
                <Liste aria-label="Entreprise" value={groupe ? groupe.cle : ''} onChange={(e) => maj('e', e.target.value || null)} className="min-w-0 flex-1">
                  <option value="">
                    {liste.length === 0 ? 'Aucune entreprise ne correspond' : `Choisir une entreprise (${liste.length}${liste.length < groupes.length ? ` sur ${groupes.length}` : ''})`}
                  </option>
                  {groupe && !liste.includes(groupe) && <option value={groupe.cle}>{libelleOption(groupe)}</option>}
                  {liste.map((g) => (
                    <option key={g.cle} value={g.cle}>
                      {libelleOption(g)}
                    </option>
                  ))}
                </Liste>
                <Bouton taille="iconePetit" variante="fantome" aria-label="Entreprise précédente" disabled={liste.length === 0} onClick={() => voisine(-1)}>
                  <ChevronLeft aria-hidden />
                </Bouton>
                <Bouton taille="iconePetit" variante="fantome" aria-label="Entreprise suivante" disabled={liste.length === 0} onClick={() => voisine(1)}>
                  <ChevronRight aria-hidden />
                </Bouton>
              </div>
            </CorpsCarte>
          </Carte>

          {groupe ? (
            <Carte>
              <CorpsCarte className="pt-4">
                <DetailEntreprise groupe={groupe} onSupprime={() => maj('e', null)} />
              </CorpsCarte>
            </Carte>
          ) : (
            <EtatVide icone={Building2} titre={choisi ? 'Entreprise introuvable' : 'Choisissez une entreprise'}>
              {choisi
                ? 'Sa fiche a peut-être été supprimée.'
                : 'Dans la liste déroulante ci-dessus, filtrée par texte, catégorie et tag. Sa fiche s’affiche ici : catégorie, tags, offres, contacts et notes.'}
            </EtatVide>
          )}
        </div>
      )}
    </>
  );
}

/** Une ligne de la liste déroulante : nom, cible, nombre d'offres, catégorie, tags. */
function libelleOption(g: GroupeEntreprise): string {
  const morceaux = [pluriel(g.offres.length, 'offre')];
  if (g.contacts.length) morceaux.push(pluriel(g.contacts.length, 'contact'));
  if (g.type !== 'non_classee') morceaux.push(LIBELLES_CATEGORIE[g.type]);
  if (g.tags.length) morceaux.push(g.tags.map((t) => `#${t}`).join(' '));
  return `${g.cible ? '★ ' : ''}${g.nom} · ${morceaux.join(' · ')}`;
}
