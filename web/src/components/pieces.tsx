// Coffre à pièces annexes (/data/pieces.json + /data/pieces/) : diplômes, relevés de notes, recommandations, attestations, portfolio.
// Stockées localement, jamais dans le dépôt Git, incluses dans la sauvegarde .zip.
import {
  Archive,
  Download,
  Eye,
  FileImage,
  FileText,
  FolderArchive,
  Link2,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { lazy, Suspense, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  CATEGORIES_PIECE,
  LIBELLES_PIECE,
  type CategoriePiece,
  type Offre,
  type PieceAnnexe,
} from '@shared/types';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { urlFichierPiece, useActionPiece, useDonnees, usePieces } from '@/lib/api';
import { dateFr, pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { taille } from '@/pages/Donnees';

const VisionneusePdf = lazy(() => import('@/components/pdf').then((m) => ({ default: m.VisionneusePdf })));

const TAILLE_MAX = 15 * 1024 * 1024;
const ACCEPTE = '.pdf,.png,.jpg,.jpeg,.webp,.zip,application/pdf,image/png,image/jpeg,image/webp,application/zip';

export const textePiece = (p: PieceAnnexe) =>
  normaliserRecherche([p.titre, p.nomFichier, LIBELLES_PIECE[p.categorie], p.notes, p.extension].join(' '));

function IconePiece({ ext, className = 'size-4 shrink-0 text-muted' }: { ext: PieceAnnexe['extension']; className?: string }) {
  if (ext === 'pdf') return <FileText aria-hidden className={className} />;
  if (ext === 'zip') return <Archive aria-hidden className={className} />;
  return <FileImage aria-hidden className={className} />;
}

const apercuPossible = (p: PieceAnnexe) => p.extension === 'pdf' || p.extension === 'png' || p.extension === 'jpg' || p.extension === 'webp';

function Etiquette({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
    </label>
  );
}

/** Dialogue d'aperçu intégré (PDF via pdf.js local, images directement) sans quitter la page. */
export function DialogueApercuPiece({ piece, declencheur }: { piece: PieceAnnexe; declencheur: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <Dialogue open={ouvert} onOpenChange={setOuvert}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={piece.titre}
        description={`${LIBELLES_PIECE[piece.categorie]} · ${piece.nomFichier} (${taille(piece.taille)})`}
        className="max-h-[calc(100dvh-2rem)] sm:max-w-4xl overflow-y-auto"
      >
        {ouvert && (
          <div className="space-y-3">
            {piece.extension === 'pdf' ? (
              <div className="h-[72dvh] min-h-96 overflow-hidden rounded-lg border border-border">
                <Suspense fallback={<Squelette className="h-full w-full" />}>
                  <VisionneusePdf url={urlFichierPiece(piece.id)} titre={piece.nomFichier} hauteur="100%" />
                </Suspense>
              </div>
            ) : (
              <div className="flex max-h-[72dvh] items-center justify-center overflow-auto rounded-lg border border-border bg-surface-2/50 p-3">
                <img src={urlFichierPiece(piece.id)} alt={piece.titre} className="max-h-[68dvh] max-w-full rounded object-contain" />
              </div>
            )}
            {piece.notes && <p className="rounded-md bg-surface-2/60 p-2.5 text-[12.5px] whitespace-pre-wrap text-muted">{piece.notes}</p>}
            <div className="flex justify-end gap-2">
              <a
                href={urlFichierPiece(piece.id, true)}
                download={piece.nomFichier}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2"
              >
                <Download aria-hidden className="size-4" /> Télécharger
              </a>
            </div>
          </div>
        )}
      </ContenuDialogue>
    </Dialogue>
  );
}

/** Import d'un nouveau fichier dans /data/pieces/. `offreId` facultatif pour le rattacher immédiatement. */
export function DialogueAjoutPiece({ offreId, declencheur }: { offreId?: string; declencheur: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const [fichier, setFichier] = useState<File | null>(null);
  const [titre, setTitre] = useState('');
  const [categorie, setCategorie] = useState<CategoriePiece>('diplome');
  const [notes, setNotes] = useState('');
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const m = useActionPiece();
  const id = useId();

  const ouvrir = (o: boolean) => {
    if (o) {
      setFichier(null);
      setTitre('');
      setCategorie('diplome');
      setNotes('');
      setErreurLocale(null);
      m.reset();
    }
    setOuvert(o);
  };

  const choisirFichier = (f: File | null) => {
    setErreurLocale(null);
    if (!f) {
      setFichier(null);
      return;
    }
    if (f.size > TAILLE_MAX) {
      setErreurLocale('Fichier trop volumineux (15 Mo au plus).');
      setFichier(null);
      return;
    }
    setFichier(f);
    if (!titre.trim()) setTitre(f.name.replace(/\.[a-z0-9]{1,5}$/i, ''));
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fichier) {
      setErreurLocale('Choisissez un fichier.');
      return;
    }
    try {
      await m.mutateAsync({
        action: 'ajouter',
        fichier,
        titre: titre.trim(),
        categorie,
        notes,
        offreId,
      });
      setOuvert(false);
    } catch {
      /* erreur affichée */
    }
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre="Ajouter une pièce annexe"
        description="Stockée localement dans /data/pieces/ (jamais dans le dépôt Git). Formats acceptés : PDF, PNG, JPEG, WebP et ZIP (15 Mo max)."
        className="sm:max-w-lg"
      >
        <form onSubmit={soumettre} className="space-y-3">
          <div>
            <Etiquette htmlFor={`${id}-file`}>Fichier</Etiquette>
            <input
              ref={inputRef}
              id={`${id}-file`}
              type="file"
              accept={ACCEPTE}
              onChange={(e) => choisirFichier(e.target.files?.[0] ?? null)}
              className="block w-full text-[13px] text-muted file:mr-3 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-3 file:py-1.5 file:text-[12.5px] file:font-medium file:text-foreground hover:file:bg-surface"
            />
            {fichier && (
              <p className="mt-1 text-[12px] text-subtle">
                {fichier.name} ({taille(fichier.size)})
              </p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Etiquette htmlFor={`${id}-titre`}>Titre</Etiquette>
              <Champ
                id={`${id}-titre`}
                required
                maxLength={120}
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                placeholder="Ex. Diplôme d’ingénieur, Relevé M2…"
              />
            </div>
            <div>
              <Etiquette htmlFor={`${id}-cat`}>Catégorie</Etiquette>
              <Liste id={`${id}-cat`} value={categorie} onChange={(e) => setCategorie(e.target.value as CategoriePiece)}>
                {CATEGORIES_PIECE.map((c) => (
                  <option key={c} value={c}>
                    {LIBELLES_PIECE[c]}
                  </option>
                ))}
              </Liste>
            </div>
          </div>
          <div>
            <Etiquette htmlFor={`${id}-notes`}>Notes (facultatif)</Etiquette>
            <ZoneTexte
              id={`${id}-notes`}
              maxLength={5000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-20"
              placeholder="Version, langue, contexte d’utilisation…"
            />
          </div>
          {(erreurLocale || m.error) && (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg">
              {erreurLocale ?? m.error?.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Bouton variante="fantome" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={m.isPending || !fichier}>
              {m.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Upload aria-hidden />}
              Importer
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

function DialogueModifierPiece({ piece, declencheur }: { piece: PieceAnnexe; declencheur: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const [titre, setTitre] = useState(piece.titre);
  const [categorie, setCategorie] = useState<CategoriePiece>(piece.categorie);
  const [notes, setNotes] = useState(piece.notes);
  const m = useActionPiece();
  const id = useId();

  const ouvrir = (o: boolean) => {
    if (o) {
      setTitre(piece.titre);
      setCategorie(piece.categorie);
      setNotes(piece.notes);
      m.reset();
    }
    setOuvert(o);
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue titre="Modifier la pièce" description={piece.nomFichier} className="sm:max-w-lg">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await m.mutateAsync({ action: 'modifier', id: piece.id, champs: { titre: titre.trim(), categorie, notes } });
              setOuvert(false);
            } catch {
              /* erreur affichée */
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Etiquette htmlFor={`${id}-titre`}>Titre</Etiquette>
              <Champ id={`${id}-titre`} required maxLength={120} value={titre} onChange={(e) => setTitre(e.target.value)} />
            </div>
            <div>
              <Etiquette htmlFor={`${id}-cat`}>Catégorie</Etiquette>
              <Liste id={`${id}-cat`} value={categorie} onChange={(e) => setCategorie(e.target.value as CategoriePiece)}>
                {CATEGORIES_PIECE.map((c) => (
                  <option key={c} value={c}>
                    {LIBELLES_PIECE[c]}
                  </option>
                ))}
              </Liste>
            </div>
          </div>
          <div>
            <Etiquette htmlFor={`${id}-notes`}>Notes</Etiquette>
            <ZoneTexte id={`${id}-notes`} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
          </div>
          {m.error && (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg">
              {m.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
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

/** Section complète du coffre à pièces annexes, affichée sur la page Documents. */
export function CoffrePieces({ idSurligne }: { idSurligne?: string | null }) {
  const pieces = usePieces();
  const donnees = useDonnees();
  const m = useActionPiece();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoriePiece | ''>('');
  const [confirmer, setConfirmer] = useState<string | null>(null);

  const toutes = pieces.data?.pieces ?? [];
  const offresParId = useMemo(() => new Map((donnees.data?.offres ?? []).map((o) => [o.id, o])), [donnees.data]);
  const filtrees = useMemo(() => {
    const mots = motsRecherche(q);
    return toutes
      .filter((p) => !cat || p.categorie === cat)
      .filter((p) => !mots.length || correspond(textePiece(p), mots));
  }, [toutes, q, cat]);

  return (
    <Carte id="coffre-pieces">
      <EnteteCarte>
        <div>
          <TitreCarte className="flex items-center gap-1.5">
            <FolderArchive aria-hidden className="size-4" /> Coffre à pièces annexes{' '}
            <span className="font-normal text-subtle">({toutes.length})</span>
          </TitreCarte>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Diplômes, relevés de notes, lettres de recommandation, attestations ou portfolio. Gardés dans <code>/data/pieces/</code>, jamais dans le dépôt Git, et compris dans la sauvegarde.
          </p>
        </div>
        <DialogueAjoutPiece
          declencheur={
            <Bouton variante="principal" taille="petit">
              <Plus aria-hidden /> Ajouter une pièce
            </Bouton>
          }
        />
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {pieces.data?.erreur && <p className="rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{pieces.data.erreur}</p>}

        {pieces.isPending ? (
          <Squelette className="h-20 w-full" />
        ) : pieces.error ? (
          <p className="text-[13px] text-danger-fg">{pieces.error.message}</p>
        ) : toutes.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted">
            Aucune pièce annexe enregistrée. Importez ici vos PDF, images ou archives ZIP réutilisés dans vos candidatures.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-52 flex-1">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
                <Champ
                  type="search"
                  aria-label="Rechercher une pièce annexe"
                  placeholder="Rechercher une pièce…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="h-8 pl-8 text-[13px]"
                />
              </div>
              <Liste aria-label="Catégorie de pièce" value={cat} onChange={(e) => setCat(e.target.value as CategoriePiece | '')} className="h-8 w-52 text-[13px]">
                <option value="">Toutes les catégories</option>
                {CATEGORIES_PIECE.map((c) => {
                  const n = toutes.filter((p) => p.categorie === c).length;
                  if (!n) return null;
                  return (
                    <option key={c} value={c}>
                      {LIBELLES_PIECE[c]} ({n})
                    </option>
                  );
                })}
              </Liste>
            </div>

            {filtrees.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-muted">Aucune pièce ne correspond.</p>
            ) : (
              <ul className="divide-y divide-border">
                {filtrees.map((p) => {
                  const offresLiees = p.offres.map((oid) => ({ id: oid, offre: offresParId.get(oid) }));
                  return (
                    <li
                      key={p.id}
                      id={p.id}
                      className={`flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0 ${idSurligne === p.id ? 'rounded-md bg-accent-soft/40 px-2 -mx-2' : ''}`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <IconePiece ext={p.extension} className="mt-0.5 size-4 shrink-0 text-muted" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13.5px] font-medium">{p.titre}</span>
                            <Badge>{LIBELLES_PIECE[p.categorie]}</Badge>
                            <Badge className="font-mono text-[10.5px] uppercase">{p.extension}</Badge>
                          </div>
                          <p className="mt-0.5 text-[12px] text-muted">
                            {p.nomFichier} · {taille(p.taille)} · ajoutée le {dateFr(p.ajouteeLe.slice(0, 10))}
                          </p>
                          {p.notes && <p className="mt-1 text-[12.5px] whitespace-pre-wrap text-muted">{p.notes}</p>}
                          {offresLiees.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                              <span className="text-subtle">Liée à :</span>
                              {offresLiees.map(({ id: oid, offre }) =>
                                offre ? (
                                  <Link
                                    key={oid}
                                    to={`/offres/${oid}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2/60 px-2 py-0.5 hover:border-border-strong hover:text-accent"
                                  >
                                    <Link2 aria-hidden className="size-3" />
                                    {offre.entreprise ?? 'Offre'}
                                  </Link>
                                ) : (
                                  <span key={oid} className="text-subtle">
                                    {oid}
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {apercuPossible(p) && (
                          <DialogueApercuPiece
                            piece={p}
                            declencheur={
                              <Bouton taille="petit" variante="secondaire">
                                <Eye aria-hidden /> Aperçu
                              </Bouton>
                            }
                          />
                        )}
                        <a
                          href={urlFichierPiece(p.id, true)}
                          download={p.nomFichier}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-[12.5px] font-medium hover:bg-surface-2"
                          title={`Télécharger ${p.nomFichier}`}
                        >
                          <Download aria-hidden className="size-3.5" />
                        </a>
                        <DialogueModifierPiece
                          piece={p}
                          declencheur={
                            <Bouton taille="iconePetit" variante="fantome" aria-label="Modifier la pièce">
                              <Pencil aria-hidden />
                            </Bouton>
                          }
                        />
                        {confirmer === p.id ? (
                          <>
                            <Bouton taille="petit" variante="fantome" onClick={() => setConfirmer(null)}>
                              Garder
                            </Bouton>
                            <Bouton
                              taille="petit"
                              className="border border-danger-fg/30 bg-danger-bg text-danger-fg"
                              onClick={() => m.mutate({ action: 'supprimer', id: p.id }, { onSuccess: () => setConfirmer(null) })}
                            >
                              Supprimer
                            </Bouton>
                          </>
                        ) : (
                          <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer la pièce" onClick={() => setConfirmer(p.id)}>
                            <Trash2 aria-hidden />
                          </Bouton>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </CorpsCarte>
    </Carte>
  );
}

/** Carte compacte sur la fiche d'une offre : pièces annexes rattachées + liaison rapide au coffre. */
export function CartePiecesOffre({ offre }: { offre: Offre }) {
  const pieces = usePieces();
  const m = useActionPiece();
  const toutes = pieces.data?.pieces ?? [];
  const liees = toutes.filter((p) => p.offres.includes(offre.id));
  const disponibles = toutes.filter((p) => !p.offres.includes(offre.id));

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <Paperclip aria-hidden className="size-4" /> Pièces annexes
          {liees.length > 0 && <span className="font-normal text-subtle">({liees.length})</span>}
        </TitreCarte>
        <DialogueAjoutPiece
          offreId={offre.id}
          declencheur={
            <Bouton taille="petit" variante="fantome" title="Importer une nouvelle pièce et la lier à cette offre">
              <Plus aria-hidden /> Importer
            </Bouton>
          }
        />
      </EnteteCarte>
      <CorpsCarte className="space-y-2.5">
        {pieces.data?.erreur && <p className="text-[12px] text-warning-fg">{pieces.data.erreur}</p>}

        {liees.length > 0 ? (
          <ul className="divide-y divide-border">
            {liees.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-[12.5px]">
                <div className="flex min-w-0 items-center gap-2">
                  <IconePiece ext={p.extension} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.titre}</p>
                    <p className="truncate text-[11.5px] text-muted">
                      {LIBELLES_PIECE[p.categorie]} · {taille(p.taille)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {apercuPossible(p) && (
                    <DialogueApercuPiece
                      piece={p}
                      declencheur={
                        <Bouton taille="iconePetit" variante="fantome" aria-label={`Aperçu de ${p.titre}`} title="Aperçu">
                          <Eye aria-hidden />
                        </Bouton>
                      }
                    />
                  )}
                  <a
                    href={urlFichierPiece(p.id, true)}
                    download={p.nomFichier}
                    className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-foreground"
                    aria-label={`Télécharger ${p.titre}`}
                    title="Télécharger"
                  >
                    <Download aria-hidden className="size-3.5" />
                  </a>
                  <Bouton
                    taille="iconePetit"
                    variante="fantome"
                    aria-label={`Détacher ${p.titre}`}
                    title="Détacher de cette offre"
                    onClick={() => m.mutate({ action: 'lier', id: p.id, offre: offre.id, lie: false })}
                  >
                    <X aria-hidden />
                  </Bouton>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-subtle">
            Aucune pièce annexe rattachée.{toutes.length === 0 ? ' Ajoutez vos diplômes, relevés ou attestations dans le coffre.' : ''}
          </p>
        )}

        {disponibles.length > 0 && !pieces.data?.erreur && (
          <Liste
            aria-label="Rattacher une pièce du coffre"
            value=""
            onChange={(e) => {
              if (e.target.value) m.mutate({ action: 'lier', id: e.target.value, offre: offre.id, lie: true });
            }}
            className="h-8 text-[12.5px] text-muted"
          >
            <option value="">Rattacher une pièce du coffre ({pluriel(disponibles.length, 'disponible')})…</option>
            {disponibles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titre} — {LIBELLES_PIECE[p.categorie]} (.{p.extension})
              </option>
            ))}
          </Liste>
        )}

        <p className="text-[11.5px] text-subtle">
          <Link to="/documents#coffre-pieces" className="text-accent hover:underline">
            Ouvrir le coffre complet
          </Link>
        </p>
      </CorpsCarte>
    </Carte>
  );
}
