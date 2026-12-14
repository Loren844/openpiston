// Banque de questions d'entretien (v6) : questions classées par thème, réponses préparées en Markdown.
// Gardée dans /data/questions.json ; suggérée dans la carte Entretiens de chaque offre.
import { AlertCircle, CheckCheck, ChevronDown, Loader2, MessageCircleQuestion, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATEGORIES_QUESTION, LIBELLES_ENTRETIEN, LIBELLES_QUESTION, TYPES_ENTRETIEN, type CategorieQuestion, type ChampsQuestion, type Question, type TypeEntretien } from '@shared/types';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Markdown } from '@/components/markdown';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useActionQuestion, useDonnees, useQuestions } from '@/lib/api';
import { pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

/** Questions courantes proposées quand la banque est vide : sans réponse, à vous de l'écrire. */
const QUESTIONS_COURANTES: Pick<ChampsQuestion, 'texte' | 'categorie'>[] = [
  { texte: 'Présentez-vous en deux minutes.', categorie: 'presentation' },
  { texte: 'Pourquoi ce poste, et pourquoi chez nous ?', categorie: 'motivation' },
  { texte: 'Quel projet vous rend le plus fier, et quel y était votre rôle ?', categorie: 'projets' },
  { texte: 'Racontez un bug difficile : comment l’avez-vous trouvé et corrigé ?', categorie: 'technique' },
  { texte: 'Racontez un désaccord dans une équipe et comment il s’est réglé.', categorie: 'comportement' },
  { texte: 'Quels sont vos points à améliorer ?', categorie: 'presentation' },
  { texte: 'Où vous voyez-vous dans trois à cinq ans ?', categorie: 'motivation' },
  { texte: 'Quelles sont vos prétentions salariales ?', categorie: 'salaire' },
  { texte: 'À quoi ressemble une journée type dans l’équipe ?', categorie: 'a_poser' },
  { texte: 'Comment se passent l’intégration et la montée en compétence ?', categorie: 'a_poser' },
  { texte: 'Quelles sont les prochaines étapes du recrutement ?', categorie: 'a_poser' },
];

export const texteQuestion = (q: Question) => normaliserRecherche([q.texte, q.reponse, q.entreprise ?? '', LIBELLES_QUESTION[q.categorie]].join(' '));

export function PageQuestions() {
  const questions = useQuestions();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = (params.get('cat') ?? '') as CategorieQuestion | '';
  const filtre = params.get('filtre') ?? '';
  const ouverte = params.get('question');
  const m = useActionQuestion();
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

  const liste = useMemo(() => {
    const mots = motsRecherche(q);
    return (questions.data?.questions ?? [])
      .filter((x) => !cat || x.categorie === cat)
      .filter((x) => (filtre === 'sans-reponse' ? !x.reponse && x.categorie !== 'a_poser' : true))
      .filter((x) => !mots.length || correspond(texteQuestion(x), mots));
  }, [questions.data, q, cat, filtre]);

  if (questions.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-64" />
      </div>
    );
  if (questions.error) return <EtatVide icone={AlertCircle} titre="Questions indisponibles">{questions.error.message}</EtatVide>;

  const toutes = questions.data.questions;
  const sansReponse = toutes.filter((x) => !x.reponse && x.categorie !== 'a_poser').length;
  const ajouter = (
    <DialogueQuestion
      declencheur={
        <Bouton variante="principal" taille="petit">
          <Plus aria-hidden /> Ajouter une question
        </Bouton>
      }
    />
  );
  const remplir = async () => {
    setRemplissage(true);
    try {
      for (const c of QUESTIONS_COURANTES) await m.mutateAsync({ action: 'ajouter', champs: { ...c, reponse: '', entreprise: null, typesEntretien: [] } });
    } finally {
      setRemplissage(false);
    }
  };

  const parCategorie = CATEGORIES_QUESTION.map((c) => ({ c, questions: liste.filter((x) => x.categorie === c) })).filter((g) => g.questions.length);

  return (
    <>
      <EntetePage
        titre="Questions d’entretien"
        description={`${pluriel(toutes.length, 'question')}${sansReponse ? `, ${sansReponse} sans réponse préparée` : ''}. Elles sont proposées dans la carte Entretiens de chaque offre, selon l’entreprise et le type d’entretien.`}
        actions={ajouter}
      />
      {questions.data.erreur && <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{questions.data.erreur}</p>}

      {toutes.length === 0 ? (
        <EtatVide
          icone={MessageCircleQuestion}
          titre="Aucune question"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {ajouter}
              <Bouton taille="petit" onClick={remplir} disabled={remplissage}>
                {remplissage ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />} Ajouter {QUESTIONS_COURANTES.length} questions courantes
              </Bouton>
            </div>
          }
        >
          Notez les questions qu’on vous pose (ou qu’on pourrait vous poser) et préparez vos réponses. Les questions courantes sont ajoutées sans réponse : à vous de l’écrire.
        </EtatVide>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-60 flex-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
              <Champ type="search" aria-label="Rechercher une question ou une réponse" placeholder="Rechercher…" value={q} onChange={(e) => maj('q', e.target.value)} className="pl-8" />
            </div>
            <Liste aria-label="Thème" value={cat} onChange={(e) => maj('cat', e.target.value || null)} className="w-56">
              <option value="">Tous les thèmes</option>
              {CATEGORIES_QUESTION.map((c) => (
                <option key={c} value={c}>
                  {LIBELLES_QUESTION[c]} ({toutes.filter((x) => x.categorie === c).length})
                </option>
              ))}
            </Liste>
            <Bouton
              taille="petit"
              className="h-9"
              aria-pressed={filtre === 'sans-reponse'}
              variante={filtre === 'sans-reponse' ? 'principal' : 'secondaire'}
              onClick={() => maj('filtre', filtre === 'sans-reponse' ? null : 'sans-reponse')}
            >
              Sans réponse ({sansReponse})
            </Bouton>
          </div>
          {parCategorie.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">Aucune question ne correspond.</p>
          ) : (
            parCategorie.map(({ c, questions: qs }) => (
              <Carte key={c}>
                <EnteteCarte>
                  <TitreCarte>
                    {LIBELLES_QUESTION[c]} <span className="font-normal text-subtle">({qs.length})</span>
                  </TitreCarte>
                </EnteteCarte>
                <CorpsCarte>
                  <ul className="divide-y divide-border">
                    {qs.map((x) => (
                      <LigneQuestion key={x.id} question={x} ouverte={ouverte === x.id} basculer={() => maj('question', ouverte === x.id ? null : x.id)} />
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

function LigneQuestion({ question: x, ouverte, basculer }: { question: Question; ouverte: boolean; basculer: () => void }) {
  const m = useActionQuestion();
  const [confirmer, setConfirmer] = useState(false);
  return (
    <li id={x.id} className="py-2.5 first:pt-0 last:pb-0">
      <div className="flex items-start gap-2">
        <button type="button" onClick={basculer} aria-expanded={ouverte} className="flex min-w-0 flex-1 items-start gap-2 text-left">
          <ChevronDown aria-hidden className={cn('mt-0.5 size-4 shrink-0 text-muted transition-transform', ouverte && 'rotate-180')} />
          <span className="min-w-0">
            <span className="block text-[13.5px] font-medium">{x.texte}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1">
              {x.entreprise && <Badge ton="accent">{x.entreprise}</Badge>}
              {x.typesEntretien.map((t) => (
                <Badge key={t}>{LIBELLES_ENTRETIEN[t]}</Badge>
              ))}
              {!x.reponse && x.categorie !== 'a_poser' && <Badge ton="attention">réponse à préparer</Badge>}
              {x.posees.length > 0 && (
                <Badge ton="ok" title="Cochée « posée » dans la carte Entretiens">
                  <CheckCheck aria-hidden className="size-3" /> posée {x.posees.length} fois
                </Badge>
              )}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <DialogueQuestion
            question={x}
            declencheur={
              <Bouton taille="iconePetit" variante="fantome" aria-label="Modifier la question">
                <Pencil aria-hidden />
              </Bouton>
            }
          />
          {confirmer ? (
            <>
              <Bouton taille="petit" variante="fantome" onClick={() => setConfirmer(false)}>
                Garder
              </Bouton>
              <Bouton taille="petit" className="border border-danger-fg/30 bg-danger-bg text-danger-fg" onClick={() => m.mutate({ action: 'supprimer', id: x.id })}>
                Supprimer
              </Bouton>
            </>
          ) : (
            <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer la question" onClick={() => setConfirmer(true)}>
              <Trash2 aria-hidden />
            </Bouton>
          )}
        </div>
      </div>
      {ouverte && (
        <div className="mt-2 ml-6 rounded-md bg-surface-2/60 p-3 text-[13px]">
          {x.reponse ? <Markdown texte={x.reponse} sautsDeLigne /> : <p className="text-subtle italic">{x.categorie === 'a_poser' ? 'Pas de note.' : 'Pas encore de réponse préparée.'}</p>}
        </div>
      )}
    </li>
  );
}

function Etiquette({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
    </label>
  );
}

/** Ajout (sans `question`) ou modification. `prerempli` : entreprise et type, depuis un entretien. */
export function DialogueQuestion({ question, prerempli, declencheur }: { question?: Question; prerempli?: Partial<ChampsQuestion>; declencheur: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const vide: ChampsQuestion = { texte: '', reponse: '', categorie: 'technique', entreprise: null, typesEntretien: [] };
  const [champs, setChamps] = useState<ChampsQuestion>(vide);
  const m = useActionQuestion();
  const donnees = useDonnees();
  const id = useId();
  const entreprises = useMemo(() => [...new Set((donnees.data?.offres ?? []).map((o) => o.entreprise).filter((e): e is string => !!e))].sort((a, b) => a.localeCompare(b, 'fr')), [donnees.data]);

  const ouvrir = (o: boolean) => {
    if (o) {
      setChamps(question ? { texte: question.texte, reponse: question.reponse, categorie: question.categorie, entreprise: question.entreprise, typesEntretien: question.typesEntretien } : { ...vide, ...prerempli });
      m.reset();
    }
    setOuvert(o);
  };
  const basculerType = (t: TypeEntretien) =>
    setChamps((c) => ({ ...c, typesEntretien: c.typesEntretien.includes(t) ? c.typesEntretien.filter((x) => x !== t) : [...c.typesEntretien, t] }));

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={question ? 'Modifier la question' : 'Ajouter une question'}
        description="Gardée dans OpenPiston seul, jamais dans le dépôt."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-xl overflow-y-auto"
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await m.mutateAsync(question ? { action: 'modifier', id: question.id, champs } : { action: 'ajouter', champs });
              setOuvert(false);
            } catch {
              /* erreur affichée sous le formulaire */
            }
          }}
        >
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-texte`}>Question</Etiquette>
            <Champ id={`${id}-texte`} required maxLength={500} value={champs.texte} onChange={(e) => setChamps((c) => ({ ...c, texte: e.target.value }))} autoFocus />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-cat`}>Thème</Etiquette>
            <Liste id={`${id}-cat`} value={champs.categorie} onChange={(e) => setChamps((c) => ({ ...c, categorie: e.target.value as CategorieQuestion }))}>
              {CATEGORIES_QUESTION.map((c) => (
                <option key={c} value={c}>
                  {LIBELLES_QUESTION[c]}
                </option>
              ))}
            </Liste>
          </div>
          <div>
            <Etiquette htmlFor={`${id}-ent`}>Entreprise (vide : toutes)</Etiquette>
            <Champ id={`${id}-ent`} list={`${id}-liste`} maxLength={200} value={champs.entreprise ?? ''} onChange={(e) => setChamps((c) => ({ ...c, entreprise: e.target.value || null }))} />
            <datalist id={`${id}-liste`}>
              {entreprises.map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-[12.5px] font-medium text-muted">Types d’entretien (aucun coché : tous)</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {TYPES_ENTRETIEN.map((t) => (
                <label key={t} className="inline-flex cursor-pointer items-center gap-1.5 text-[13px]">
                  <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={champs.typesEntretien.includes(t)} onChange={() => basculerType(t)} />
                  {LIBELLES_ENTRETIEN[t]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-rep`}>{champs.categorie === 'a_poser' ? 'Notes (Markdown)' : 'Réponse préparée (Markdown)'}</Etiquette>
            <ZoneTexte
              id={`${id}-rep`}
              rows={8}
              maxLength={20000}
              value={champs.reponse}
              onChange={(e) => setChamps((c) => ({ ...c, reponse: e.target.value }))}
              placeholder="Situation, tâche, action, résultat… Des points clés plutôt qu’un texte à réciter."
            />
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
            <Bouton type="submit" variante="principal" disabled={m.isPending}>
              {m.isPending && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}
