// Éditeur .tex : source à gauche, PDF compilé à droite. Enregistrer = le .tex et son PDF dans un
// commit local sur le serveur, après relecture des différences. Rien n'est envoyé sur GitHub depuis cette page.
// profil.md s'ouvre ici aussi : Markdown à gauche, rendu à droite, enregistré sans compilation.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleAlert, FileDiff, Hammer, History, Loader2, Save, TriangleAlert } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { FichierTex, MessageLatex, ResultatCompilation } from '@shared/types';
import { EditeurTex, type PoigneeEditeur } from '@/components/codemirror';
import { ResumeDiff, VueDiff } from '@/components/diff';
import { Markdown } from '@/components/markdown';
import { VisionneusePdf } from '@/components/pdf';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte } from '@/components/ui/card';
import { ContenuDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { ErreurApi, urlApercu, urlPdf, useCompiler, useDonnees, useEnregistrerTex, useFichierTex, versionAuCommit } from '@/lib/api';
import { decider, ecrireBrouillon, effacerBrouillon, lireBrouillon, type Brouillon } from '@/lib/brouillon';
import { differences } from '@/lib/diff';
import { dateHeureFr } from '@/lib/format';
import { cn } from '@/lib/utils';

const nomFichier = (chemin: string) => chemin.split('/').pop() ?? chemin;

function Probleme({ m, type, allerA }: { m: MessageLatex; type: 'erreur' | 'avertissement'; allerA: (l: number) => void }) {
  const Icone = type === 'erreur' ? CircleAlert : TriangleAlert;
  const cliquable = m.ligne !== null && m.fichier === null;
  const contenu = (
    <>
      <Icone aria-hidden className={cn('mt-0.5 size-3.5 shrink-0', type === 'erreur' ? 'text-danger-fg' : 'text-warning-fg')} />
      <span className="min-w-0">
        <span className="font-medium">{m.ligne !== null ? `${m.fichier ? `${m.fichier}, l` : 'L'}igne ${m.ligne}` : (m.fichier ?? 'Général')}</span>
        <span className="text-muted"> — {m.message}</span>
        {m.extrait && <code className="mt-0.5 block truncate text-[11.5px] text-subtle">{m.extrait}</code>}
      </span>
    </>
  );
  return (
    <li>
      {cliquable ? (
        <button type="button" onClick={() => allerA(m.ligne!)} className="flex w-full items-start gap-2 rounded px-2 py-1 text-left text-[12.5px] hover:bg-surface-2">
          {contenu}
        </button>
      ) : (
        <div className="flex items-start gap-2 px-2 py-1 text-[12.5px]">{contenu}</div>
      )}
    </li>
  );
}

function PanneauCompilation({ c, perimee, allerA }: { c: ResultatCompilation | null; perimee: boolean; allerA: (l: number) => void }) {
  if (!c) {
    return <p className="px-3 py-2 text-[12.5px] text-subtle">Pas encore compilé. Ctrl + S (⌘ + S sur Mac) pour compiler.</p>;
  }
  return (
    <div className="max-h-48 overflow-auto">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 pt-2 text-[12.5px]" role="status">
        {c.ok ? (
          <span className="inline-flex items-center gap-1 font-medium text-ok-fg">
            <CheckCircle2 aria-hidden className="size-3.5" /> Compilé
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-medium text-danger-fg">
            <CircleAlert aria-hidden className="size-3.5" /> Échec de la compilation
          </span>
        )}
        <span className="text-subtle">
          {(c.dureeMs / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s · {c.passes} passe{c.passes > 1 ? 's' : ''}
          {c.avertissements.length > 0 && ` · ${c.avertissements.length} avertissement${c.avertissements.length > 1 ? 's' : ''}`}
        </span>
        {perimee && <Badge ton="attention">source modifié depuis</Badge>}
      </p>
      {(c.erreurs.length > 0 || c.avertissements.length > 0) && (
        <ul className="px-1 py-1" aria-label="Problèmes de compilation">
          {c.erreurs.map((m, i) => (
            <Probleme key={`e${i}`} m={m} type="erreur" allerA={allerA} />
          ))}
          {c.avertissements.map((m, i) => (
            <Probleme key={`a${i}`} m={m} type="avertissement" allerA={allerA} />
          ))}
        </ul>
      )}
      <details className="px-3 pb-2">
        <summary className="cursor-pointer text-[12px] text-muted hover:text-foreground">Journal de pdflatex</summary>
        <pre className="mt-1 max-h-60 overflow-auto rounded bg-surface-2 p-2 text-[11px] leading-4 whitespace-pre-wrap text-muted">{c.journal || '(vide)'}</pre>
        <p className="mt-1 text-[11px] text-subtle">{c.version}</p>
      </details>
    </div>
  );
}

/** Dialogue « Différences » : la version en cours comparée à la version enregistrée ou à un commit précédent. */
function DialogueDifferences({
  ouvert,
  onChange,
  fichier,
  source,
  nouvelle = false,
}: {
  ouvert: boolean;
  onChange: (o: boolean) => void;
  fichier: FichierTex;
  source: string;
  /** La référence est la nouvelle version arrivée sur le disque pendant l'édition. */
  nouvelle?: boolean;
}) {
  const [reference, setReference] = useState('enregistree');
  useEffect(() => {
    if (ouvert) setReference('enregistree');
  }, [ouvert]);
  const version = useQuery({
    queryKey: ['editeur', 'version', fichier.chemin, reference],
    queryFn: () => versionAuCommit(fichier.chemin, reference),
    enabled: ouvert && reference !== 'enregistree',
    staleTime: Infinity,
  });
  const avant = reference === 'enregistree' ? fichier.contenu : version.data?.contenu;
  const d = useMemo(() => (avant !== undefined ? differences(avant, source) : null), [avant, source]);
  return (
    <Dialogue open={ouvert} onOpenChange={onChange}>
      <ContenuDialogue titre="Différences" description="Votre version (à droite des numéros) comparée à une version enregistrée." className="sm:max-w-4xl">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="ref-diff" className="text-muted">
            Comparer avec
          </label>
          <Liste id="ref-diff" className="h-8 w-auto max-w-full min-w-0 flex-1 text-[13px] sm:flex-none" value={reference} onChange={(e) => setReference(e.target.value)}>
            <option value="enregistree">{nouvelle ? 'la nouvelle version arrivée sur le serveur' : 'la version enregistrée sur le serveur'}</option>
            {fichier.historique.map((c) => (
              <option key={c.hash} value={c.hash}>
                {c.hash.slice(0, 7)} · {dateHeureFr(c.date)} · {c.message.slice(0, 60)}
                {c.local ? ' (local)' : ''}
              </option>
            ))}
          </Liste>
          {d && <ResumeDiff d={d} />}
        </div>
        {version.isError ? (
          <p className="text-sm text-danger-fg">{version.error.message}</p>
        ) : d ? (
          <VueDiff d={d} className="max-h-[65dvh]" />
        ) : (
          <Squelette className="h-40 w-full" />
        )}
      </ContenuDialogue>
    </Dialogue>
  );
}

function DialogueEnregistrer({
  ouvert,
  onChange,
  fichier,
  source,
  apercu,
  surEnregistre,
}: {
  ouvert: boolean;
  onChange: (o: boolean) => void;
  fichier: FichierTex;
  source: string;
  /** Aperçu compilé (fichiers .tex) ; absent pour profil.md. */
  apercu?: string;
  surEnregistre: (f: FichierTex, hash: string) => void;
}) {
  const [message, setMessage] = useState('');
  const enregistrer = useEnregistrerTex();
  const qc = useQueryClient();
  const d = useMemo(() => differences(fichier.contenu, source), [fichier.contenu, source]);
  const parDefaut = `Modifie ${fichier.chemin} depuis l’éditeur OpenPiston`;
  useEffect(() => {
    if (ouvert) enregistrer.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert]);
  const fichierChange = enregistrer.error instanceof ErreurApi && enregistrer.error.statut === 409 && /a changé/.test(enregistrer.error.message);

  return (
    <Dialogue open={ouvert} onOpenChange={onChange}>
      <ContenuDialogue titre="Enregistrer dans le dépôt" description="Relisez les différences avant d’enregistrer." className="sm:max-w-4xl">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            enregistrer.mutate(
              { chemin: fichier.chemin, source, empreinteBase: fichier.empreinte, apercu, message },
              {
                onSuccess: (r) => {
                  setMessage('');
                  surEnregistre(r.fichier, r.commit.hash);
                },
              },
            );
          }}
        >
          <p className="text-sm">
            <ResumeDiff d={d} /> <span className="text-muted">dans {fichier.chemin}</span>
          </p>
          <VueDiff d={d} className="max-h-[45dvh]" />
          <div>
            <label htmlFor="message-commit" className="mb-1 block text-[13px] font-medium">
              Message du commit <span className="font-normal text-subtle">(facultatif)</span>
            </label>
            <Champ id="message-commit" value={message} maxLength={200} placeholder={parDefaut} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <p className="rounded-md bg-surface-2 px-3 py-2 text-[12.5px] text-muted">
            {fichier.format === 'latex' ? (
              <>
                Le <code>.tex</code> et le PDF que vous venez de compiler sont enregistrés ensemble, dans un{' '}
              </>
            ) : (
              <>
                <code>{fichier.chemin}</code> est enregistré dans un{' '}
              </>
            )}
            <strong className="font-medium text-foreground">commit local sur le serveur</strong>. Rien n’est envoyé sur GitHub : vous le ferez depuis la page Documents, si vous le souhaitez.
          </p>
          {enregistrer.error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-[13px] text-danger-fg">
              <span className="flex-1">{enregistrer.error.message}</span>
              {fichierChange && (
                <Bouton
                  taille="petit"
                  onClick={() => {
                    onChange(false);
                    void qc.invalidateQueries({ queryKey: ['editeur', 'fichier', fichier.chemin] });
                  }}
                >
                  Relire le fichier
                </Bouton>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Bouton variante="fantome" onClick={() => onChange(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={enregistrer.isPending || d.identique}>
              {enregistrer.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Save aria-hidden />}
              Enregistrer (commit local)
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

function Bandeau({ ton, children }: { ton: 'info' | 'attention'; children: React.ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        'mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 text-[13px]',
        ton === 'attention' ? 'border-transparent bg-warning-bg text-warning-fg' : 'border-border bg-surface text-muted',
      )}
    >
      {children}
    </div>
  );
}

type EtatBrouillon = { type: 'aucun' } | { type: 'repris'; date: string } | { type: 'conflit'; brouillon: Brouillon };

function Editeur({ initial }: { initial: FichierTex }) {
  const chemin = initial.chemin;
  const qc = useQueryClient();
  const fichierQ = useFichierTex(chemin);
  const donnees = useDonnees();
  const editeur = useRef<PoigneeEditeur>(null);
  const naviguer = useNavigate();

  // Version du fichier sur laquelle on travaille (référence des différences et de l'enregistrement).
  const [base, setBase] = useState<FichierTex>(initial);
  const [decision] = useState(() => decider(lireBrouillon(chemin), initial.contenu, initial.empreinte));
  const [source, setSource] = useState(() => (decision.type === 'reprendre' ? decision.brouillon.source : initial.contenu));
  const [brouillon, setBrouillon] = useState<EtatBrouillon>(() =>
    decision.type === 'reprendre' ? { type: 'repris', date: decision.brouillon.date } : decision.type === 'conflit' ? { type: 'conflit', brouillon: decision.brouillon } : { type: 'aucun' },
  );
  const [compilation, setCompilation] = useState<ResultatCompilation | null>(null);
  const [sourceCompilee, setSourceCompilee] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<'source' | 'apercu'>('source');
  const [diffOuvert, setDiffOuvert] = useState(false);
  /** Référence du dialogue « Différences » : la version de base, ou la nouvelle version du disque. */
  const [diffContre, setDiffContre] = useState<FichierTex | null>(null);
  const [enregistrerOuvert, setEnregistrerOuvert] = useState(false);
  const [succes, setSucces] = useState<string | null>(null);
  const compiler = useCompiler();

  const markdown = base.format === 'markdown';
  const modifie = source !== base.contenu;
  const aJour = markdown || (compilation?.ok === true && sourceCompilee === source);
  const sourceDifferee = useDeferredValue(source);

  // Brouillon : gardé dans le navigateur tant que le source diffère de la version enregistrée.
  // Un brouillon en conflit n'est pas écrasé tant que l'on n'a rien tapé.
  const sourceRef = useRef(source);
  sourceRef.current = source;
  // Écrit à chaque frappe (quelques Ko) : rien ne se perd si l'on quitte la page juste après.
  useEffect(() => {
    if (brouillon.type === 'conflit') return;
    if (source === base.contenu) effacerBrouillon(chemin);
    else ecrireBrouillon(chemin, { source, base: base.empreinte, date: new Date().toISOString() });
  }, [source, base, chemin, brouillon.type]);

  // Fichier modifié sur le disque (synchronisation, agent) pendant l'édition.
  const surDisque = fichierQ.data;
  const changeSurDisque = !!surDisque && surDisque.empreinte !== base.empreinte;
  useEffect(() => {
    if (changeSurDisque && !modifie && surDisque) {
      // Rien de modifié ici : on suit simplement le fichier.
      setBase(surDisque);
      editeur.current?.remplacer(surDisque.contenu);
    }
  }, [changeSurDisque, modifie, surDisque]);

  const lancerCompilation = useCallback(
    (apres?: (r: ResultatCompilation) => void) => {
      const s = sourceRef.current;
      setSucces(null);
      compiler.mutate(
        { chemin, source: s },
        {
          onSuccess: (r) => {
            setCompilation(r);
            setSourceCompilee(s);
            if (r.ok && !apres) setOnglet('apercu');
            apres?.(r);
          },
        },
      );
    },
    [chemin, compiler],
  );

  const demanderEnregistrement = useCallback(() => {
    if (aJour) return setEnregistrerOuvert(true);
    lancerCompilation((r) => {
      if (r.ok) setEnregistrerOuvert(true);
      else setOnglet('source');
    });
  }, [aJour, lancerCompilation]);

  // Ctrl/Cmd + S partout sur la page : compiler un .tex, ou ouvrir l'enregistrement de profil.md
  // (au lieu d'enregistrer la page web).
  const raccourci = useCallback(() => {
    if (document.querySelector('[role="dialog"]')) return;
    if (!markdown) {
      if (!compiler.isPending) lancerCompilation();
    } else if (modifie && base.enregistrable) demanderEnregistrement();
  }, [markdown, compiler.isPending, lancerCompilation, modifie, base.enregistrable, demanderEnregistrement]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        raccourci();
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [raccourci]);

  const offre = useMemo(
    () => (base.documentId ? donnees.data?.offres.find((o) => o.cv?.documentId === base.documentId || o.lettre?.documentId === base.documentId) : undefined),
    [donnees.data, base.documentId],
  );

  const urlAffichee = compilation?.ok && compilation.apercu ? urlApercu(compilation.apercu) : base.pdf && base.documentId ? urlPdf(base.documentId) : null;
  const titreApercu = compilation?.ok ? `Aperçu compilé — ${nomFichier(chemin).replace(/\.tex$/, '.pdf')}` : `PDF du dépôt (version enregistrée)`;
  const erreurs = compilation && sourceCompilee !== null ? compilation.erreurs : [];
  const avertissements = compilation && sourceCompilee !== null ? compilation.avertissements : [];

  return (
    <div className="flex flex-col">
      {/* En-tête */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Bouton
          variante="fantome"
          taille="iconePetit"
          aria-label="Retour"
          className="-ml-2"
          onClick={() => ((window.history.state as { idx?: number } | null)?.idx ? naviguer(-1) : naviguer(markdown ? '/profil' : '/documents'))}
        >
          <ArrowLeft aria-hidden />
        </Bouton>
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold tracking-tight">
            <span className="min-w-0 truncate" title={chemin}>
              {nomFichier(chemin)}
            </span>
            <Badge ton="neutre">{base.type === 'cv' ? 'CV' : base.type === 'lettre' ? 'Lettre' : 'Profil'}</Badge>
            {modifie ? <Badge ton="attention">modifié, non enregistré</Badge> : <Badge ton="ok">enregistré</Badge>}
          </h1>
          <p className="truncate text-[12px] text-muted">
            {offre ? (
              <>
                Offre :{' '}
                <Link className="text-accent hover:underline" to={`/offres/${encodeURIComponent(offre.id)}`}>
                  {offre.poste ?? 'poste non indiqué'} — {offre.entreprise ?? 'entreprise non indiquée'}
                </Link>
              </>
            ) : (
              chemin
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Bouton taille="petit" onClick={() => setDiffOuvert(true)} title="Comparer avec la version enregistrée ou un commit précédent">
            <FileDiff aria-hidden /> Différences
          </Bouton>
          {!markdown && (
            <Bouton taille="petit" onClick={() => lancerCompilation()} disabled={compiler.isPending} title="Compiler (Ctrl + S)">
              {compiler.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Hammer aria-hidden />}
              {compiler.isPending ? 'Compilation…' : 'Compiler'}
            </Bouton>
          )}
          <Bouton
            taille="petit"
            variante="principal"
            onClick={demanderEnregistrement}
            disabled={!modifie || !base.enregistrable || compiler.isPending}
            title={
              !base.enregistrable
                ? (base.raison ?? '')
                : !modifie
                  ? 'Aucune modification'
                  : markdown
                    ? 'Relire les différences, puis enregistrer (Ctrl + S)'
                    : 'Compiler si besoin, relire les différences, puis enregistrer'
            }
          >
            <Save aria-hidden /> Enregistrer…
          </Bouton>
        </div>
      </div>

      {/* Bandeaux */}
      {!base.enregistrable && base.raison && (
        <Bandeau ton="attention">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span>{base.raison}</span>
        </Bandeau>
      )}
      {brouillon.type === 'repris' && modifie && (
        <Bandeau ton="info">
          <History aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">Brouillon non enregistré repris ({dateHeureFr(brouillon.date)}).</span>
          <Bouton
            taille="petit"
            variante="fantome"
            onClick={() => {
              editeur.current?.remplacer(base.contenu);
              setBrouillon({ type: 'aucun' });
            }}
          >
            Revenir à la version enregistrée
          </Bouton>
        </Bandeau>
      )}
      {brouillon.type === 'conflit' && (
        <Bandeau ton="attention">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">
            Un brouillon du {dateHeureFr(brouillon.brouillon.date)} existe, mais le fichier a changé depuis (synchronisation ou agent). Le reprendre remplacerait aussi ces changements : relisez les
            différences avant d’enregistrer.
          </span>
          <Bouton
            taille="petit"
            onClick={() => {
              editeur.current?.remplacer(brouillon.brouillon.source);
              setBrouillon({ type: 'repris', date: brouillon.brouillon.date });
            }}
          >
            Reprendre le brouillon
          </Bouton>
          <Bouton
            taille="petit"
            variante="fantome"
            onClick={() => {
              effacerBrouillon(chemin);
              setBrouillon({ type: 'aucun' });
            }}
          >
            Le jeter
          </Bouton>
        </Bandeau>
      )}
      {changeSurDisque && modifie && surDisque && (
        <Bandeau ton="attention">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">Le fichier a changé sur le serveur pendant que vous l’éditiez (synchronisation ou agent). Vos modifications sont gardées en brouillon.</span>
          <Bouton
            taille="petit"
            onClick={() => {
              setDiffContre(surDisque);
              setDiffOuvert(true);
            }}
          >
            Comparer
          </Bouton>
          <Bouton
            taille="petit"
            onClick={() => setBase(surDisque)}
            title="Votre version remplacera la nouvelle à l’enregistrement : les différences seront affichées avant"
          >
            Garder ma version
          </Bouton>
          <Bouton
            taille="petit"
            variante="fantome"
            onClick={() => {
              setBase(surDisque);
              editeur.current?.remplacer(surDisque.contenu);
              effacerBrouillon(chemin);
            }}
          >
            Prendre la nouvelle version
          </Bouton>
        </Bandeau>
      )}
      {succes && (
        <Bandeau ton="info">
          <CheckCircle2 aria-hidden className="size-4 shrink-0 text-ok-fg" />
          <span className="flex-1 text-foreground">{succes}</span>
          <Link to="/documents" className="text-accent hover:underline">
            Voir les modifications en attente
          </Link>
        </Bandeau>
      )}
      {compiler.error && (
        <Bandeau ton="attention">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          <span>{compiler.error.message}</span>
        </Bandeau>
      )}

      {/* Onglets (mobile) */}
      <div role="tablist" aria-label="Affichage" className="mb-2 grid grid-cols-2 rounded-md border border-border bg-surface p-0.5 lg:hidden">
        {(['source', 'apercu'] as const).map((o) => (
          <button
            key={o}
            role="tab"
            aria-selected={onglet === o}
            onClick={() => setOnglet(o)}
            className={cn('h-8 rounded-[5px] text-[13px] font-medium', onglet === o ? 'bg-surface-2 text-foreground' : 'text-muted')}
          >
            {o === 'source' ? 'Source' : markdown ? 'Aperçu' : 'Aperçu PDF'}
            {o === 'source' && erreurs.length > 0 && <span className="ml-1.5 text-danger-fg">({erreurs.length})</span>}
          </button>
        ))}
      </div>

      <div className="grid h-[calc(100dvh-13rem)] min-h-[420px] grid-cols-[minmax(0,1fr)] gap-4 lg:h-[calc(100dvh-10.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Carte className={cn('flex min-h-0 flex-col overflow-hidden', onglet !== 'source' && 'hidden lg:flex')}>
          <div className="min-h-0 flex-1">
            <EditeurTex
              ref={editeur}
              valeurInitiale={source}
              onChange={(v) => {
                setSource(v);
                if (brouillon.type === 'conflit') setBrouillon({ type: 'aucun' });
              }}
              onCompiler={raccourci}
              erreurs={erreurs}
              avertissements={avertissements}
              libelle={markdown ? `Texte Markdown de ${nomFichier(chemin)}` : `Source LaTeX de ${nomFichier(chemin)}`}
              langage={markdown ? 'markdown' : 'latex'}
            />
          </div>
          <div className={cn('border-t border-border', markdown && 'hidden')}>
            <PanneauCompilation
              c={compilation}
              perimee={!!compilation && sourceCompilee !== source}
              allerA={(l) => {
                setOnglet('source');
                requestAnimationFrame(() => editeur.current?.allerA(l));
              }}
            />
          </div>
        </Carte>
        <Carte className={cn('flex min-h-0 flex-col overflow-hidden', onglet !== 'apercu' && 'hidden lg:flex')}>
          {markdown ? (
            <div className="min-h-0 flex-1 overflow-auto px-5 py-5" aria-label="Aperçu du Markdown">
              <Markdown texte={sourceDifferee} />
            </div>
          ) : urlAffichee ? (
            <VisionneusePdf url={urlAffichee} titre={titreApercu} hauteur="100%" />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
              <Hammer aria-hidden className="size-6 text-subtle" />
              Aucun PDF pour l’instant. Compilez (Ctrl + S) pour voir l’aperçu.
            </div>
          )}
        </Carte>
      </div>

      <DialogueDifferences
        ouvert={diffOuvert}
        onChange={(o) => {
          setDiffOuvert(o);
          if (!o) setDiffContre(null);
        }}
        fichier={diffContre ?? base}
        nouvelle={!!diffContre}
        source={source}
      />
      {(markdown || compilation?.apercu) && (
        <DialogueEnregistrer
          ouvert={enregistrerOuvert}
          onChange={setEnregistrerOuvert}
          fichier={base}
          source={source}
          apercu={markdown ? undefined : (compilation?.apercu ?? undefined)}
          surEnregistre={(f, hash) => {
            setEnregistrerOuvert(false);
            setBase(f);
            effacerBrouillon(chemin);
            setBrouillon({ type: 'aucun' });
            qc.setQueryData(['editeur', 'fichier', chemin], f);
            setSucces(`Enregistré : commit ${hash.slice(0, 7)}, local au serveur (pas encore sur GitHub).`);
          }}
        />
      )}
    </div>
  );
}

export default function PageEditeur() {
  const [params] = useSearchParams();
  const chemin = params.get('fichier');
  const q = useFichierTex(chemin);
  // L'éditeur garde le fichier tel qu'il était à l'ouverture : il ne doit pas être recréé à chaque relecture.
  const [initial, setInitial] = useState<FichierTex | null>(null);
  useEffect(() => {
    if (q.data && (!initial || initial.chemin !== q.data.chemin)) setInitial(q.data);
  }, [q.data, initial]);

  if (!chemin || q.isError) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="text-sm text-muted">{q.error?.message ?? 'Aucun fichier indiqué.'}</p>
        <Link to="/documents" className="mt-3 inline-block text-sm text-accent hover:underline">
          Retour aux documents
        </Link>
      </div>
    );
  }
  if (!initial || initial.chemin !== chemin) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Chargement">
        <Squelette className="h-8 w-72" />
        <Squelette className="h-[60dvh] w-full" />
      </div>
    );
  }
  return <Editeur key={chemin} initial={initial} />;
}
