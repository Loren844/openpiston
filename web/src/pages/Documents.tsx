// Documents : tous les CV et lettres du dépôt, avec l'éditeur .tex, et les commits faits sur le serveur
// qui ne sont pas encore sur GitHub (envoi manuel, export en patch, abandon avec copie).
import { AlertTriangle, CloudUpload, Download, FileCode2, FileText, GitCommitHorizontal, Loader2, Mail, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DocumentCandidature, Offre } from '@shared/types';
import { EntetePage } from '@/components/layout';
import { CoffrePieces } from '@/components/pieces';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, Dialogue } from '@/components/ui/dialog';
import { Squelette } from '@/components/ui/skeleton';
import { URL_PATCH, urlEditeur, urlPdf, useActionGit, useDonnees, useEtatEditeur } from '@/lib/api';
import { dateFr, dateHeureFr, pluriel } from '@/lib/format';

function Confirmation({
  ouvert,
  onChange,
  titre,
  description,
  libelle,
  danger,
  enCours,
  surConfirmer,
  children,
}: {
  ouvert: boolean;
  onChange: (o: boolean) => void;
  titre: string;
  description: string;
  libelle: string;
  danger?: boolean;
  enCours: boolean;
  surConfirmer: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Dialogue open={ouvert} onOpenChange={onChange}>
      <ContenuDialogue titre={titre} description={description} className="sm:max-w-lg">
        {children}
        <div className="mt-4 flex justify-end gap-2">
          <Bouton variante="fantome" onClick={() => onChange(false)}>
            Annuler
          </Bouton>
          <Bouton variante={danger ? 'secondaire' : 'principal'} className={danger ? 'text-danger-fg' : undefined} disabled={enCours} onClick={surConfirmer}>
            {enCours && <Loader2 aria-hidden className="animate-spin" />}
            {libelle}
          </Bouton>
        </div>
      </ContenuDialogue>
    </Dialogue>
  );
}

export function ModificationsLocales() {
  const etat = useEtatEditeur();
  const pousser = useActionGit('pousser');
  const abandonner = useActionGit('abandonner');
  const [confirmer, setConfirmer] = useState<null | 'pousser' | 'abandonner'>(null);
  const e = etat.data;
  const resultat = pousser.data ?? abandonner.data;
  const erreur = pousser.error ?? abandonner.error;

  const listeCommits = e && (
    <ul className="divide-y divide-border rounded-md border border-border">
      {e.commitsLocaux.map((c) => (
        <li key={c.hash} className="flex items-start gap-2.5 px-3 py-2 text-[13px]">
          <GitCommitHorizontal aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
          <div className="min-w-0">
            <p className="font-medium">{c.message}</p>
            <p className="text-[12px] text-muted">
              <code>{c.hash.slice(0, 7)}</code> · {dateHeureFr(c.date)} · {c.auteur}
            </p>
            {c.fichiers && c.fichiers.length > 0 && <p className="mt-0.5 break-all text-[12px] text-subtle">{c.fichiers.join(', ')}</p>}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <Carte>
      <EnteteCarte>
        <div>
          <TitreCarte>Modifications enregistrées sur le serveur</TitreCarte>
          <p className="mt-0.5 text-[12.5px] text-muted">Chaque enregistrement de l’éditeur est un commit local. Rien ne part sur GitHub sans votre clic.</p>
        </div>
        {e && e.commitsLocaux.length > 0 && <Badge ton="attention">{pluriel(e.commitsLocaux.length, 'commit local', 'commits locaux')}</Badge>}
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {etat.isPending ? (
          <Squelette className="h-16 w-full" />
        ) : etat.isError ? (
          <p className="text-sm text-danger-fg">{etat.error.message}</p>
        ) : !e!.git ? (
          <p className="text-sm text-muted">Le dossier du dépôt n’est pas un clone Git : l’éditeur peut compiler, mais pas enregistrer.</p>
        ) : (
          <>
            {!e!.compilateur && (
              <p className="flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> pdflatex n’est pas installé dans ce conteneur : compilation impossible.
              </p>
            )}
            {e!.conflit && (
              <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-[13px] text-danger-fg">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong className="font-semibold">Synchronisation bloquée.</strong> {e!.conflit}
                </span>
              </p>
            )}
            {e!.commitsLocaux.length === 0 ? (
              <p className="text-sm text-muted">Aucun commit en attente : le serveur ne contient rien qui ne soit déjà sur GitHub (à la dernière synchronisation).</p>
            ) : (
              <>
                {listeCommits}
                <div className="flex flex-wrap items-center gap-2">
                  {e!.pushManuel ? (
                    <Bouton variante="principal" taille="petit" onClick={() => setConfirmer('pousser')}>
                      <CloudUpload aria-hidden /> Envoyer sur GitHub…
                    </Bouton>
                  ) : null}
                  <a href={URL_PATCH} download className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-[13px] font-medium shadow-xs hover:bg-surface-2">
                    <Download aria-hidden className="size-4" /> Télécharger le patch
                  </a>
                  <Bouton taille="petit" variante="fantome" className="text-danger-fg" onClick={() => setConfirmer('abandonner')}>
                    <Trash2 aria-hidden /> Abandonner…
                  </Bouton>
                </div>
                {!e!.pushManuel && (
                  <p className="text-[12px] text-subtle">
                    L’envoi sur GitHub depuis le dashboard est désactivé. Pour l’activer : <code>OPENPISTON_PUSH_MANUEL: &quot;oui&quot;</code> et un jeton GitHub avec le droit « Contents : Read
                    and write » (voir le README). Sinon, appliquez le patch depuis un ordinateur avec <code>git am</code>.
                  </p>
                )}
              </>
            )}
            {resultat && (
              <p role="status" className={resultat.ok === false ? 'text-[13px] text-danger-fg' : 'text-[13px] text-ok-fg'}>
                {resultat.message}
              </p>
            )}
            {erreur && <p className="text-[13px] text-danger-fg">{erreur.message}</p>}
          </>
        )}
      </CorpsCarte>
      <Confirmation
        ouvert={confirmer === 'pousser'}
        onChange={(o) => !o && setConfirmer(null)}
        titre="Envoyer sur GitHub ?"
        description={`git push de ${e ? pluriel(e.commitsLocaux.length, 'commit', 'commits') : ''} vers la branche ${e?.branche ?? ''} du dépôt. Les agents les verront à leur prochaine synchronisation.`}
        libelle="Envoyer"
        enCours={pousser.isPending}
        surConfirmer={() => pousser.mutate(undefined, { onSettled: () => setConfirmer(null) })}
      >
        {listeCommits}
      </Confirmation>
      <Confirmation
        ouvert={confirmer === 'abandonner'}
        onChange={(o) => !o && setConfirmer(null)}
        titre="Abandonner les commits locaux ?"
        description="Les fichiers reviennent à la version de GitHub. Une copie de vos commits est gardée dans /data/sauvegardes (fichier .patch), au cas où."
        libelle="Abandonner"
        danger
        enCours={abandonner.isPending}
        surConfirmer={() => abandonner.mutate(undefined, { onSettled: () => setConfirmer(null) })}
      >
        {listeCommits}
      </Confirmation>
    </Carte>
  );
}

function LigneDoc({ d, offre }: { d: DocumentCandidature; offre: Offre | undefined }) {
  const Icone = d.type === 'cv' ? FileText : Mail;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <Icone aria-hidden className="size-4 shrink-0 text-muted" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-[13.5px] font-medium break-all">{d.nom}</p>
        <p className="text-[12px] text-muted">
          {offre ? (
            <Link to={`/offres/${encodeURIComponent(offre.id)}`} className="hover:text-foreground hover:underline">
              {offre.poste ?? 'poste non indiqué'} — {offre.entreprise ?? 'entreprise non indiquée'}
            </Link>
          ) : (
            <span className="text-subtle">non rattaché à une offre</span>
          )}
          {d.date && <span className="text-subtle"> · {dateFr(d.date)}</span>}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {d.pdf ? (
          <a href={urlPdf(d.id)} target="_blank" rel="noopener" className="inline-flex h-8 items-center rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-2 hover:text-foreground">
            PDF
          </a>
        ) : (
          <span className="px-2.5 text-[12px] text-subtle">pas de PDF</span>
        )}
        {d.tex ? (
          <Link
            to={urlEditeur(d.tex)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-[13px] font-medium shadow-xs hover:bg-surface-2"
          >
            <FileCode2 aria-hidden className="size-4" /> Modifier
          </Link>
        ) : (
          <span className="px-2.5 text-[12px] text-subtle" title="Seul le PDF est dans le dépôt">
            pas de .tex
          </span>
        )}
      </div>
    </li>
  );
}

export default function PageDocuments() {
  const { data, isPending } = useDonnees();
  const [params] = useSearchParams();
  const offreDe = useMemo(() => {
    const m = new Map<string, Offre>();
    for (const o of data?.offres ?? []) {
      if (o.cv) m.set(o.cv.documentId, o);
      if (o.lettre) m.set(o.lettre.documentId, o);
    }
    return m;
  }, [data]);
  const tries = (type: 'cv' | 'lettre') =>
    (data?.documents ?? []).filter((d) => d.type === type).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.nom.localeCompare(b.nom));

  return (
    <div className="space-y-6">
      <EntetePage
        titre="Documents"
        description="CV et lettres du dépôt (éditeur LaTeX et commits locaux) et coffre à pièces annexes stocké localement dans /data."
      />
      <ModificationsLocales />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
        {(['cv', 'lettre'] as const).map((type) => {
          const docs = tries(type);
          return (
            <Carte key={type}>
              <EnteteCarte>
                <TitreCarte>{type === 'cv' ? 'CV' : 'Lettres'}</TitreCarte>
                <span className="text-[12px] text-muted">{docs.length}</span>
              </EnteteCarte>
              <CorpsCarte>
                {isPending ? (
                  <Squelette className="h-24 w-full" />
                ) : docs.length === 0 ? (
                  <p className="text-sm text-muted">{type === 'cv' ? 'Aucun CV dans le dossier cv/.' : 'Aucune lettre dans le dossier lettres/.'}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {docs.map((d) => (
                      <LigneDoc key={d.id} d={d} offre={offreDe.get(d.id)} />
                    ))}
                  </ul>
                )}
              </CorpsCarte>
            </Carte>
          );
        })}
      </div>
      <CoffrePieces idSurligne={params.get('piece')} />
    </div>
  );
}
