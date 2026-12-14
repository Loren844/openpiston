// Dialogues de création/édition et de copie contextuelle des modèles de messages (/data/modeles.json).
// OpenPiston n'envoie rien : uniquement copie dans le presse-papiers.
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, MessageSquareQuote, Plus, Search, UserRound } from 'lucide-react';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  CATEGORIES_MODELE,
  LIBELLES_MODELE,
  type CategorieModele,
  type ChampsModeleMessage,
  type ModeleMessage,
} from '@shared/types';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { useActionModele, useModeles } from '@/lib/api';
import { copier } from '@/lib/copier';
import {
  extraireVariables,
  libelleVariable,
  rendreModele,
  VARIABLES_CONNUES,
  variablesManquantes,
} from '@/lib/modeles';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

function Etiquette({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
    </label>
  );
}

function parserTags(brut: string): string[] {
  const vus = new Set<string>();
  const out: string[] = [];
  for (const part of brut.split(',')) {
    const t = part.trim();
    const cle = t.toLowerCase();
    if (!t || vus.has(cle)) continue;
    vus.add(cle);
    out.push(t);
    if (out.length >= 10) break;
  }
  return out;
}

export const texteModele = (m: ModeleMessage) =>
  normaliserRecherche([m.titre, m.contenu, LIBELLES_MODELE[m.categorie], ...m.tags].join(' '));

/** Dialogue d'ajout (sans `modele`) ou de modification d'un modèle de message. */
export function DialogueModele({
  modele,
  declencheur,
  onEnregistre,
}: {
  modele?: ModeleMessage;
  declencheur: ReactNode;
  onEnregistre?: (m: ModeleMessage) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [titre, setTitre] = useState('');
  const [categorie, setCategorie] = useState<CategorieModele>('relance');
  const [tagsTexte, setTagsTexte] = useState('');
  const [contenu, setContenu] = useState('');
  const zoneRef = useRef<HTMLTextAreaElement>(null);
  const m = useActionModele();
  const id = useId();

  const ouvrir = (o: boolean) => {
    if (o) {
      setTitre(modele?.titre ?? '');
      setCategorie(modele?.categorie ?? 'relance');
      setTagsTexte(modele ? modele.tags.join(', ') : '');
      setContenu(modele?.contenu ?? '');
      m.reset();
    }
    setOuvert(o);
  };

  const insererVariable = (cle: string) => {
    const jeton = `{{${cle}}}`;
    const el = zoneRef.current;
    if (!el) {
      setContenu((c) => (c ? `${c}${c.endsWith(' ') || c.endsWith('\n') ? '' : ' '}${jeton}` : jeton));
      return;
    }
    const debut = el.selectionStart ?? contenu.length;
    const fin = el.selectionEnd ?? contenu.length;
    const suivant = contenu.slice(0, debut) + jeton + contenu.slice(fin);
    setContenu(suivant);
    requestAnimationFrame(() => {
      el.focus();
      const pos = debut + jeton.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const variables = useMemo(() => extraireVariables(contenu), [contenu]);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    const champs: ChampsModeleMessage = {
      titre: titre.trim(),
      categorie,
      contenu,
      tags: parserTags(tagsTexte),
    };
    try {
      const r = modele
        ? await m.mutateAsync({ action: 'modifier', id: modele.id, champs })
        : await m.mutateAsync({ action: 'ajouter', champs });
      if (r.modele) onEnregistre?.(r.modele);
      setOuvert(false);
    } catch {
      /* erreur affichée sous le formulaire */
    }
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={modele ? 'Modifier le modèle' : 'Nouveau modèle de message'}
        description="Utilisez des variables comme {{entreprise}}, {{poste}}, {{interlocuteur}} ou {{date_candidature}} : elles seront préremplies depuis vos fiches."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-2xl overflow-y-auto"
      >
        <form onSubmit={soumettre} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Etiquette htmlFor={`${id}-titre`}>Titre</Etiquette>
              <Champ
                id={`${id}-titre`}
                required
                maxLength={120}
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                placeholder="Ex. Relance J+7, Réponse ATS disponibilité…"
              />
            </div>
            <div>
              <Etiquette htmlFor={`${id}-cat`}>Catégorie</Etiquette>
              <Liste id={`${id}-cat`} value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieModele)}>
                {CATEGORIES_MODELE.map((c) => (
                  <option key={c} value={c}>
                    {LIBELLES_MODELE[c]}
                  </option>
                ))}
              </Liste>
            </div>
          </div>

          <div>
            <Etiquette htmlFor={`${id}-tags`}>Tags (séparés par des virgules, facultatif)</Etiquette>
            <Champ
              id={`${id}-tags`}
              maxLength={200}
              value={tagsTexte}
              onChange={(e) => setTagsTexte(e.target.value)}
              placeholder="email, linkedin, court, anglais…"
            />
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`${id}-contenu`} className="text-[12.5px] font-medium text-muted">
                Texte du modèle
              </label>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-subtle">Insérer :</span>
                {VARIABLES_CONNUES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insererVariable(v)}
                    className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-foreground"
                    title={`Insérer {{${v}}}`}
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </div>
            <ZoneTexte
              ref={zoneRef}
              id={`${id}-contenu`}
              required
              maxLength={10_000}
              value={contenu}
              onChange={(e) => setContenu(e.target.value)}
              className="min-h-48 font-mono text-[12.5px] leading-5"
              placeholder={'Bonjour {{interlocuteur}},\n\nJe reviens vers vous concernant le poste de {{poste}} chez {{entreprise}}…'}
            />
            {variables.length > 0 && (
              <p className="mt-1.5 flex flex-wrap items-center gap-1 text-[11.5px] text-subtle">
                <span>Variables détectées :</span>
                {variables.map((v) => (
                  <code key={v} className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-foreground">
                    {`{{${v}}}`}
                  </code>
                ))}
              </p>
            )}
          </div>

          {m.error && (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg">
              {m.error.message}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Bouton variante="fantome" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={m.isPending}>
              {m.isPending && <Loader2 aria-hidden className="animate-spin" />}
              {modele ? 'Enregistrer' : 'Ajouter'}
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

/**
 * Sélecteur contextuel ouvert depuis une fiche offre ou un contact.
 * Préremplit les variables connues, laisse ajuster à la volée, et copie en 1 clic (jamais d'envoi).
 */
export function DialogueCopierModele({
  valeursInitiales,
  contactsSuggeres = [],
  categorieParDefaut = '',
  declencheur,
}: {
  valeursInitiales: Record<string, string>;
  contactsSuggeres?: { id: string; nom: string; role?: string | null }[];
  categorieParDefaut?: CategorieModele | '';
  declencheur: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategorieModele | ''>(categorieParDefaut);
  const [selectionId, setSelectionId] = useState<string | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>(valeursInitiales);
  const [etatCopie, setEtatCopie] = useState<'repos' | 'ok' | 'echec'>('repos');
  const modeles = useModeles();
  const id = useId();

  const ouvrir = (o: boolean) => {
    if (o) {
      setQ('');
      setCat(categorieParDefaut);
      const init = { ...valeursInitiales };
      if (!init.interlocuteur && contactsSuggeres.length === 1) {
        init.interlocuteur = contactsSuggeres[0].nom;
      }
      setValeurs(init);
      setSelectionId(null);
      setEtatCopie('repos');
    }
    setOuvert(o);
  };

  const tous = modeles.data?.modeles ?? [];
  const filtres = useMemo(() => {
    const mots = motsRecherche(q);
    return tous
      .filter((x) => !cat || x.categorie === cat)
      .filter((x) => !mots.length || correspond(texteModele(x), mots));
  }, [tous, q, cat]);

  const selection = filtres.find((x) => x.id === selectionId) ?? filtres[0] ?? null;
  const varsSelection = useMemo(() => (selection ? extraireVariables(selection.contenu) : []), [selection]);
  const manquantes = useMemo(() => (selection ? variablesManquantes(selection.contenu, valeurs) : []), [selection, valeurs]);
  const rendu = useMemo(() => (selection ? rendreModele(selection.contenu, valeurs) : ''), [selection, valeurs]);

  const copierRendu = async () => {
    if (!rendu) return;
    setEtatCopie((await copier(rendu)) ? 'ok' : 'echec');
    setTimeout(() => setEtatCopie('repos'), 1800);
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre="Copier un modèle de message"
        description="Les variables connues sont préremplies depuis cette fiche. Rien n’est envoyé : le texte est seulement copié dans votre presse-papiers."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-4xl overflow-y-auto"
      >
        {modeles.isPending ? (
          <p className="py-8 text-center text-[13px] text-muted">Chargement des modèles…</p>
        ) : modeles.error ? (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[13px] text-danger-fg">
            {modeles.error.message}
          </p>
        ) : tous.length === 0 ? (
          <div className="space-y-3 py-6 text-center">
            <MessageSquareQuote aria-hidden className="mx-auto size-8 text-subtle" />
            <p className="text-[13.5px] font-medium">Aucun modèle enregistré</p>
            <p className="mx-auto max-w-md text-[13px] text-muted">
              Ajoutez vos modèles de relance, remerciements ou réponses courtes ATS pour les copier en un clic depuis vos fiches.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <DialogueModele
                onEnregistre={(nouveau) => setSelectionId(nouveau.id)}
                declencheur={
                  <Bouton variante="principal" taille="petit">
                    <Plus aria-hidden /> Créer un modèle
                  </Bouton>
                }
              />
              <Link to="/modeles" onClick={() => setOuvert(false)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-[13px] font-medium hover:bg-surface-2">
                Ouvrir la page Modèles <ExternalLink aria-hidden className="size-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {modeles.data?.erreur && (
              <p className="rounded-md bg-warning-bg px-3 py-2 text-[12.5px] text-warning-fg">{modeles.data.erreur}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-52 flex-1">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
                <Champ
                  type="search"
                  aria-label="Filtrer les modèles"
                  placeholder="Rechercher un modèle…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-8"
                />
              </div>
              <Liste aria-label="Catégorie" value={cat} onChange={(e) => setCat(e.target.value as CategorieModele | '')} className="w-56">
                <option value="">Toutes les catégories ({tous.length})</option>
                {CATEGORIES_MODELE.map((c) => {
                  const n = tous.filter((x) => x.categorie === c).length;
                  if (!n) return null;
                  return (
                    <option key={c} value={c}>
                      {LIBELLES_MODELE[c]} ({n})
                    </option>
                  );
                })}
              </Liste>
            </div>

            {filtres.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">Aucun modèle ne correspond à ce filtre.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
                <ul role="listbox" aria-label="Modèles disponibles" className="max-h-96 space-y-1 overflow-y-auto pr-1">
                  {filtres.map((x) => {
                    const actif = selection?.id === x.id;
                    return (
                      <li key={x.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={actif}
                          onClick={() => {
                            setSelectionId(x.id);
                            setEtatCopie('repos');
                          }}
                          className={cn(
                            'w-full rounded-lg border px-2.5 py-2 text-left transition-colors',
                            actif ? 'border-accent bg-accent-soft/60 text-foreground' : 'border-border bg-surface hover:bg-surface-2/60',
                          )}
                        >
                          <span className="block truncate text-[13px] font-medium">{x.titre}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1">
                            <span className="text-[11px] text-muted">{LIBELLES_MODELE[x.categorie]}</span>
                            {x.tags.slice(0, 2).map((t) => (
                              <Badge key={t} className="text-[10px]">
                                {t}
                              </Badge>
                            ))}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {selection && (
                  <div className="min-w-0 space-y-3">
                    {contactsSuggeres.length > 0 && varsSelection.includes('interlocuteur') && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                        <span className="text-muted">Interlocuteur lié :</span>
                        {contactsSuggeres.map((c) => {
                          const choisi = valeurs.interlocuteur?.trim() === c.nom;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setValeurs((v) => ({ ...v, interlocuteur: c.nom }))}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] transition-colors',
                                choisi ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-surface hover:bg-surface-2',
                              )}
                            >
                              <UserRound aria-hidden className="size-3" />
                              {c.nom}
                              {c.role ? <span className="text-subtle">({c.role})</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {varsSelection.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {varsSelection.map((cle) => {
                          const vide = !valeurs[cle]?.trim();
                          return (
                            <div key={cle}>
                              <label htmlFor={`${id}-var-${cle}`} className="mb-0.5 flex items-center justify-between gap-2 text-[11.5px] font-medium text-muted">
                                <span className="min-w-0 truncate">{libelleVariable(cle)}</span>
                                <code className={cn('shrink-0 font-mono text-[10.5px]', vide ? 'text-warning-fg' : 'text-subtle')}>{`{{${cle}}}`}</code>
                              </label>
                              <Champ
                                id={`${id}-var-${cle}`}
                                value={valeurs[cle] ?? ''}
                                onChange={(e) => setValeurs((v) => ({ ...v, [cle]: e.target.value }))}
                                placeholder={`Laisser vide pour garder {{${cle}}}`}
                                className={cn('h-8 text-[12.5px]', vide && 'border-warning-fg/50')}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[12px] font-medium text-muted">Aperçu à copier</span>
                        {manquantes.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-warning-fg">
                            <AlertTriangle aria-hidden className="size-3.5" />
                            {manquantes.length} variable{manquantes.length > 1 ? 's' : ''} non renseignée{manquantes.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-surface-2/60 p-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-foreground select-all">
                        {rendu}
                      </pre>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Link
                        to={`/modeles?m=${encodeURIComponent(selection.id)}`}
                        onClick={() => setOuvert(false)}
                        className="inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-foreground hover:underline"
                      >
                        Gérer les modèles <ExternalLink aria-hidden className="size-3.5" />
                      </Link>
                      <div className="flex items-center gap-2">
                        {etatCopie === 'echec' && (
                          <span className="text-[12px] text-danger-fg">Copie impossible : sélectionnez l’aperçu.</span>
                        )}
                        <Bouton variante="principal" taille="petit" onClick={copierRendu}>
                          {etatCopie === 'ok' ? (
                            <>
                              <Check aria-hidden /> Copié
                            </>
                          ) : (
                            <>
                              <Copy aria-hidden /> Copier le texte
                            </>
                          )}
                        </Bouton>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ContenuDialogue>
    </Dialogue>
  );
}
