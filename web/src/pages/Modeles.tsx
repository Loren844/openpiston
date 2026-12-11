// Bibliothèque de modèles de messages et réponses courtes ATS (/data/modeles.json).
// OpenPiston n'envoie rien : uniquement création, personnalisation à la volée et copie en 1 clic.
import { AlertCircle, Check, ChevronDown, Copy, Loader2, MessageSquareQuote, Pencil, Plus, Search, Sparkles, Tag, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATEGORIES_MODELE, LIBELLES_MODELE, type CategorieModele, type ModeleMessage } from '@shared/types';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { DialogueModele, texteModele } from '@/components/modeles';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ, Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useActionModele, useModeles } from '@/lib/api';
import { copier } from '@/lib/copier';
import { pluriel } from '@/lib/format';
import { extraireVariables, libelleVariable, rendreModele, SQUELETTES_DEPART } from '@/lib/modeles';
import { correspond, motsRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

export function PageModeles() {
  const modeles = useModeles();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = (params.get('cat') ?? '') as CategorieModele | '';
  const tag = params.get('tag') ?? '';
  const ouvert = params.get('m');
  const m = useActionModele();
  const [remplissage, setRemplissage] = useState(false);

  const maj = (cle: string, valeur: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (valeur) n.set(cle, valeur);
        else n.delete(cle);
        return n;
      },
      { replace: true },
    );

  const tous = modeles.data?.modeles ?? [];

  const tousTags = useMemo(() => {
    const comptes = new Map<string, number>();
    for (const x of tous) {
      for (const t of x.tags) comptes.set(t, (comptes.get(t) ?? 0) + 1);
    }
    return [...comptes.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }, [tous]);

  const liste = useMemo(() => {
    const mots = motsRecherche(q);
    return tous
      .filter((x) => !cat || x.categorie === cat)
      .filter((x) => !tag || x.tags.includes(tag))
      .filter((x) => !mots.length || correspond(texteModele(x), mots));
  }, [tous, q, cat, tag]);

  if (modeles.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-48" />
        <Squelette className="h-64" />
      </div>
    );
  if (modeles.error)
    return (
      <EtatVide icone={AlertCircle} titre="Modèles indisponibles">
        {modeles.error.message}
      </EtatVide>
    );

  const ajouter = (
    <DialogueModele
      declencheur={
        <Bouton variante="principal" taille="petit">
          <Plus aria-hidden /> Ajouter un modèle
        </Bouton>
      }
    />
  );

  const ajouterSquelettes = async () => {
    setRemplissage(true);
    try {
      for (const s of SQUELETTES_DEPART) {
        await m.mutateAsync({ action: 'ajouter', champs: s });
      }
    } finally {
      setRemplissage(false);
    }
  };

  const parCategorie = CATEGORIES_MODELE.map((c) => ({ c, modeles: liste.filter((x) => x.categorie === c) })).filter((g) => g.modeles.length);

  return (
    <>
      <EntetePage
        titre="Modèles de messages"
        description={`${pluriel(tous.length, 'modèle')}. Copie en un clic dans le presse-papiers — rien n’est jamais envoyé. Accessibles aussi depuis chaque fiche offre et chaque contact avec variables préremplies.`}
        actions={ajouter}
      />
      {modeles.data.erreur && <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{modeles.data.erreur}</p>}

      {tous.length === 0 ? (
        <EtatVide
          icone={MessageSquareQuote}
          titre="Aucun modèle"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {ajouter}
              <Bouton taille="petit" onClick={ajouterSquelettes} disabled={remplissage}>
                {remplissage ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />} Ajouter {SQUELETTES_DEPART.length} squelettes de départ
              </Bouton>
            </div>
          }
        >
          Centralisez vos relances, remerciements post-entretien, prises de contact et réponses courtes ATS. Utilisez des variables{' '}
          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px]">{'{{entreprise}}'}</code>,{' '}
          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px]">{'{{poste}}'}</code>,{' '}
          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px]">{'{{interlocuteur}}'}</code> ou{' '}
          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px]">{'{{date_candidature}}'}</code>. Les squelettes contiennent des repères « [à compléter] » à adapter vous-même.
        </EtatVide>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-60 flex-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
              <Champ
                type="search"
                aria-label="Rechercher un modèle"
                placeholder="Rechercher par titre, texte ou tag…"
                value={q}
                onChange={(e) => maj('q', e.target.value)}
                className="pl-8"
              />
            </div>
            <Liste aria-label="Catégorie" value={cat} onChange={(e) => maj('cat', e.target.value || null)} className="w-56">
              <option value="">Toutes les catégories</option>
              {CATEGORIES_MODELE.map((c) => (
                <option key={c} value={c}>
                  {LIBELLES_MODELE[c]} ({tous.filter((x) => x.categorie === c).length})
                </option>
              ))}
            </Liste>
            {tousTags.length > 0 && (
              <Liste aria-label="Tag" value={tag} onChange={(e) => maj('tag', e.target.value || null)} className="w-44">
                <option value="">Tous les tags</option>
                {tousTags.map(([t, n]) => (
                  <option key={t} value={t}>
                    #{t} ({n})
                  </option>
                ))}
              </Liste>
            )}
          </div>

          {parCategorie.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">Aucun modèle ne correspond.</p>
          ) : (
            parCategorie.map(({ c, modeles: ms }) => (
              <Carte key={c}>
                <EnteteCarte>
                  <TitreCarte>
                    {LIBELLES_MODELE[c]} <span className="font-normal text-subtle">({ms.length})</span>
                  </TitreCarte>
                </EnteteCarte>
                <CorpsCarte>
                  <ul className="divide-y divide-border">
                    {ms.map((x) => (
                      <LigneModele
                        key={x.id}
                        modele={x}
                        ouvert={ouvert === x.id}
                        basculer={() => maj('m', ouvert === x.id ? null : x.id)}
                        surTag={(t) => maj('tag', tag === t ? null : t)}
                      />
                    ))}
                  </ul>
                </CorpsCarte>
              </Carte>
            ))
          )}
        </div>
      )}
    </>
  );
}

function LigneModele({
  modele: x,
  ouvert,
  basculer,
  surTag,
}: {
  modele: ModeleMessage;
  ouvert: boolean;
  basculer: () => void;
  surTag: (tag: string) => void;
}) {
  const m = useActionModele();
  const [confirmer, setConfirmer] = useState(false);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [etatCopie, setEtatCopie] = useState<'repos' | 'ok' | 'echec'>('repos');
  const id = useId();

  const variables = useMemo(() => extraireVariables(x.contenu), [x.contenu]);
  const rendu = useMemo(() => rendreModele(x.contenu, valeurs), [x.contenu, valeurs]);

  const lancerCopie = async () => {
    setEtatCopie((await copier(rendu)) ? 'ok' : 'echec');
    setTimeout(() => setEtatCopie('repos'), 1800);
  };

  return (
    <li id={x.id} className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-2">
        <button type="button" onClick={basculer} aria-expanded={ouvert} className="flex min-w-0 flex-1 items-start gap-2 text-left">
          <ChevronDown aria-hidden className={cn('mt-0.5 size-4 shrink-0 text-muted transition-transform', ouvert && 'rotate-180')} />
          <span className="min-w-0">
            <span className="block text-[13.5px] font-medium">{x.titre}</span>
            {!ouvert && <span className="mt-0.5 line-clamp-1 block text-[12.5px] text-muted">{x.contenu}</span>}
            <span className="mt-1 flex flex-wrap items-center gap-1">
              {variables.map((v) => (
                <Badge key={v} className="font-mono text-[10.5px]">
                  {`{{${v}}}`}
                </Badge>
              ))}
              {x.tags.map((t) => (
                <span
                  key={t}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    surTag(t);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      surTag(t);
                    }
                  }}
                  className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted hover:text-foreground"
                  title={`Filtrer par le tag ${t}`}
                >
                  <Tag aria-hidden className="size-2.5" /> {t}
                </span>
              ))}
            </span>
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <Bouton
            taille="petit"
            variante={etatCopie === 'ok' ? 'principal' : 'secondaire'}
            onClick={lancerCopie}
            title={etatCopie === 'echec' ? 'Copie impossible : dépliez pour sélectionner' : 'Copier dans le presse-papiers'}
          >
            {etatCopie === 'ok' ? (
              <>
                <Check aria-hidden /> Copié
              </>
            ) : (
              <>
                <Copy aria-hidden /> Copier
              </>
            )}
          </Bouton>
          <DialogueModele
            modele={x}
            declencheur={
              <Bouton taille="iconePetit" variante="fantome" aria-label="Modifier le modèle">
                <Pencil aria-hidden />
              </Bouton>
            }
          />
          {confirmer ? (
            <>
              <Bouton taille="petit" variante="fantome" onClick={() => setConfirmer(false)}>
                Garder
              </Bouton>
              <Bouton
                taille="petit"
                className="border border-danger-fg/30 bg-danger-bg text-danger-fg"
                onClick={() => m.mutate({ action: 'supprimer', id: x.id })}
              >
                Supprimer
              </Bouton>
            </>
          ) : (
            <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer le modèle" onClick={() => setConfirmer(true)}>
              <Trash2 aria-hidden />
            </Bouton>
          )}
        </div>
      </div>

      {ouvert && (
        <div className="mt-2.5 ml-6 space-y-3">
          {variables.length > 0 && (
            <div className="grid gap-2 rounded-lg border border-border bg-surface p-3 sm:grid-cols-2">
              {variables.map((cle) => (
                <div key={cle}>
                  <label htmlFor={`${id}-v-${cle}`} className="mb-0.5 flex items-center justify-between text-[11.5px] font-medium text-muted">
                    <span>{libelleVariable(cle)}</span>
                    <code className="font-mono text-[10.5px] text-subtle">{`{{${cle}}}`}</code>
                  </label>
                  <Champ
                    id={`${id}-v-${cle}`}
                    value={valeurs[cle] ?? ''}
                    onChange={(e) => setValeurs((v) => ({ ...v, [cle]: e.target.value }))}
                    placeholder={`Remplir pour copier (sinon {{${cle}}})`}
                    className="h-8 text-[12.5px]"
                  />
                </div>
              ))}
            </div>
          )}
          <pre className="overflow-auto rounded-lg border border-border bg-surface-2/60 p-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-foreground select-all">
            {rendu}
          </pre>
        </div>
      )}
    </li>
  );
}
