// Entreprises (v6) : une fiche par entreprise, catégorie et tags, avec ses offres et ses contacts.
// Liste à gauche, fiche à droite (`?e=<clé>`) ; filtres par catégorie (`?cat=`) et par tag (`?tag=`).
import { AlertCircle, ArrowLeft, Building2, Plus, Search, Star } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES_ENTREPRISE, COURTS_CATEGORIE, LIBELLES_CATEGORIE, type TypeEntreprise } from '@shared/types';
import { DetailEntreprise, DialogueFicheEntreprise } from '@/components/fiche-entreprise';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte } from '@/components/ui/card';
import { Champ, Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useContacts, useDonnees, useFichesEntreprises } from '@/lib/api';
import { regrouperEntreprises, tagsUtilises, type GroupeEntreprise } from '@/lib/entreprises';
import { pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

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
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <div className={cn('space-y-3', groupe && 'hidden lg:block')}>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
              <Champ
                type="search"
                aria-label="Rechercher une entreprise (nom, alias, tags, notes)"
                placeholder="Rechercher…"
                value={q}
                onChange={(e) => maj('q', e.target.value)}
                className="pl-8"
              />
            </div>
            <div className="flex gap-2">
              <Liste aria-label="Catégorie" value={cat} onChange={(e) => maj('cat', e.target.value || null)} className="flex-1">
                <option value="">Toutes les catégories</option>
                <option value="cible">Cibles prioritaires</option>
                {[...CATEGORIES_ENTREPRISE, 'non_classee' as const].map((c) => (
                  <option key={c} value={c}>
                    {LIBELLES_CATEGORIE[c]} ({groupes.filter((g) => g.type === c).length})
                  </option>
                ))}
              </Liste>
              {tags.length > 0 && (
                <Liste aria-label="Tag" value={tag} onChange={(e) => maj('tag', e.target.value || null)} className="flex-1">
                  <option value="">Tous les tags</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </Liste>
              )}
            </div>
            <Carte>
              {liste.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-muted">Aucune entreprise ne correspond.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {liste.map((g) => (
                    <li key={g.cle}>
                      <Link
                        to={`/entreprises?${new URLSearchParams({ ...Object.fromEntries(params), e: g.cle })}`}
                        aria-current={g.cle === choisi ? 'true' : undefined}
                        className={cn('flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2', g.cle === choisi && 'bg-accent-soft hover:bg-accent-soft')}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 truncate text-[13.5px] font-medium">
                            {g.nom}
                            {g.cible && <Star aria-label="Cible prioritaire" className="size-3.5 shrink-0 fill-current text-accent" />}
                          </span>
                          <span className="block truncate text-[12px] text-muted">
                            {pluriel(g.offres.length, 'offre')}
                            {g.contacts.length > 0 && ` · ${pluriel(g.contacts.length, 'contact')}`}
                            {g.tags.length > 0 && ` · ${g.tags.map((t) => `#${t}`).join(' ')}`}
                          </span>
                        </span>
                        <BadgeCategorie type={g.type} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
          </div>

          <div className={cn(!groupe && 'hidden lg:block')}>
            {groupe ? (
              <Carte>
                <CorpsCarte className="pt-4">
                  <Bouton variante="fantome" taille="petit" className="mb-2 -ml-2 lg:hidden" onClick={() => maj('e', null)}>
                    <ArrowLeft aria-hidden /> Toutes les entreprises
                  </Bouton>
                  <DetailEntreprise groupe={groupe} onSupprime={() => maj('e', null)} />
                </CorpsCarte>
              </Carte>
            ) : (
              <EtatVide icone={Building2} titre={choisi ? 'Entreprise introuvable' : 'Choisissez une entreprise'}>
                {choisi ? 'Sa fiche a peut-être été supprimée.' : 'Sa fiche s’affiche ici : catégorie, tags, offres, contacts et notes.'}
              </EtatVide>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function BadgeCategorie({ type }: { type: TypeEntreprise }) {
  if (type === 'non_classee') return <span className="text-[11.5px] text-subtle">non classée</span>;
  return (
    <Badge ton="neutre" title={LIBELLES_CATEGORIE[type]}>
      {COURTS_CATEGORIE[type]}
    </Badge>
  );
}
