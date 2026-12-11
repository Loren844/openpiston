// Vue « Briefing d'entretien » (tout-en-un pendant l'appel) :
// regroupe infos d'entretien, contexte poste/entreprise, CV/lettre intégrés, préparation/questions et prise de notes en direct (autosave).
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  BellRing,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FileSearch,
  FileText,
  FileX2,
  Loader2,
  MapPin,
  MessageCircleQuestion,
  MessageSquareQuote,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  UserRound,
  Users,
  Video,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  LIBELLES_CATEGORIE,
  LIBELLES_ENTRETIEN,
  LIBELLES_MODE_TRAVAIL,
  type Contact,
  type DocumentCandidature,
  type Entretien,
  type Offre,
  type Question,
  type Rattachement,
} from '@shared/types';
import { BadgesCible } from '@/components/badges';
import { sousTitreContact } from '@/components/contacts';
import { quandEntretien } from '@/components/entretiens';
import { EtatVide } from '@/components/etat-vide';
import { DetailExperience } from '@/components/experience';
import { Markdown } from '@/components/markdown';
import { DialogueCopierModele } from '@/components/modeles';
import { VisionneusePdf } from '@/components/pdf';
import { LiensSources } from '@/components/sources';
import { PastilleStatut } from '@/components/statut';
import { BadgeRelance, LectureSeule } from '@/components/suivi';
import { Badge } from '@/components/ui/badge';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ, ZoneTexte } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useRaccourcis } from '@/hooks/raccourcis';
import {
  urlEditeur,
  urlPdf,
  useActionQuestion,
  useContacts,
  useDonnees,
  useFichesEntreprises,
  useModifierSuivi,
  useQuestions,
} from '@/lib/api';
import { contactsPourBriefing, estUrlHttp, grouperQuestionsBriefing, urlBriefing } from '@/lib/briefing';
import { copier } from '@/lib/copier';
import { ajouterJours, aujourdhui, dateFr } from '@/lib/format';
import { valeursDepuisOffre } from '@/lib/modeles';
import { estPosee } from '@/lib/questions';
import { correspond, motsRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';
import { DialogueQuestion, texteQuestion } from './Questions';

type OngletContexte = 'questions' | 'contexte' | 'documents';

function BoutonCopierPetit({ valeur, libelle }: { valeur: string; libelle: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Bouton
      variante="fantome"
      taille="iconePetit"
      aria-label={`Copier ${libelle}`}
      title={`Copier ${libelle}`}
      onClick={async () => {
        if (await copier(valeur)) {
          setOk(true);
          setTimeout(() => setOk(false), 1600);
        }
      }}
    >
      {ok ? <Check aria-hidden className="text-ok-fg" /> : <Copy aria-hidden />}
    </Bouton>
  );
}

function ListeQuestionsBriefing({
  titre,
  questions,
  offre,
  entretien,
  lectureSeule,
}: {
  titre: string;
  questions: Question[];
  offre: Offre;
  entretien: Entretien;
  lectureSeule: boolean;
}) {
  const m = useActionQuestion();
  const [ouvertes, setOuvertes] = useState<Record<string, boolean>>({});
  const basculer = (id: string) => setOuvertes((s) => ({ ...s, [id]: !s[id] }));
  const nbPosees = questions.filter((q) => estPosee(q, offre.id, entretien.id)).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12.5px] font-semibold tracking-wide text-muted uppercase">
          {titre} <span className="font-normal text-subtle">({questions.length})</span>
        </h3>
        {nbPosees > 0 && (
          <span className="text-[11.5px] text-ok-fg">
            {nbPosees} posée{nbPosees > 1 ? 's' : ''}
          </span>
        )}
      </div>
      {questions.length === 0 ? (
        <p className="text-[12.5px] text-subtle">Aucune question correspondante.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {questions.map((q) => {
            const posee = estPosee(q, offre.id, entretien.id);
            const ouverte = !!ouvertes[q.id];
            return (
              <li key={q.id} className="px-3 py-2">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                    aria-label={`Posée : ${q.texte}`}
                    title={q.categorie === 'a_poser' ? 'Cochez quand vous l’avez posée' : 'Cochez si on vous l’a posée'}
                    checked={posee}
                    disabled={lectureSeule || m.isPending}
                    onChange={() => m.mutate({ action: 'posee', id: q.id, offre: offre.id, entretien: entretien.id, posee: !posee })}
                  />
                  <button
                    type="button"
                    aria-expanded={ouverte}
                    onClick={() => basculer(q.id)}
                    className="flex min-w-0 flex-1 items-start justify-between gap-2 text-left"
                  >
                    <span className={cn('text-[13.5px] leading-snug', posee ? 'text-muted line-through decoration-border-strong' : 'font-medium')}>
                      {q.texte}
                      {q.entreprise && <span className="ml-1.5 text-[11.5px] font-normal text-accent">· {q.entreprise}</span>}
                    </span>
                    <ChevronDown aria-hidden className={cn('mt-0.5 size-4 shrink-0 text-subtle transition-transform', ouverte && 'rotate-180')} />
                  </button>
                </div>
                {ouverte && (
                  <div className="mt-2 ml-6 rounded-md bg-surface-2/60 p-2.5 text-[13px]">
                    {q.reponse ? (
                      <Markdown texte={q.reponse} sautsDeLigne />
                    ) : (
                      <p className="text-subtle italic">
                        {q.categorie === 'a_poser' ? 'Pas de note complémentaire.' : 'Pas encore de réponse préparée.'}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {m.error && <p className="text-[12px] text-danger-fg">{m.error.message}</p>}
    </div>
  );
}

function BlocDocumentBriefing({ libelle, r, doc }: { libelle: string; r: Rattachement | null; doc: DocumentCandidature | undefined }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-[12.5px]">
        <div className="min-w-0">
          <span className="font-medium">{libelle}</span>
          {doc && <span className="ml-2 truncate text-muted">{doc.nom}</span>}
          {r?.confiance === 'suggestion' && (
            <Badge ton="attention" className="ml-2">
              à confirmer
            </Badge>
          )}
        </div>
        {doc && (
          <div className="flex items-center gap-3 text-[12px]">
            {doc.pdf && (
              <a href={urlPdf(doc.id)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-accent hover:underline">
                Ouvrir le PDF <ExternalLink aria-hidden className="size-3" />
              </a>
            )}
            {doc.tex && (
              <Link to={urlEditeur(doc.tex)} className="inline-flex items-center gap-1 text-muted hover:text-foreground hover:underline">
                <FileCode2 aria-hidden className="size-3.5" /> .tex
              </Link>
            )}
          </div>
        )}
      </div>
      {doc?.pdf ? (
        <div className="h-[68dvh] min-h-96">
          <VisionneusePdf url={urlPdf(doc.id)} titre={`${libelle} — ${doc.nom}.pdf`} hauteur="100%" />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-10 text-center text-[13px] text-muted">
          <FileX2 aria-hidden className="size-6 text-subtle" />
          {doc
            ? `${libelle} : le source .tex existe (${doc.nom}) mais aucun PDF compilé n’est présent.`
            : libelle === 'CV'
              ? 'Aucun CV rattaché à cette offre.'
              : 'Aucune lettre rattachée à cette offre.'}
        </div>
      )}
    </div>
  );
}

function CarteContactBriefing({ contact }: { contact: Contact }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-[12.5px]">
      <div className="min-w-0">
        <Link to={`/contacts?c=${contact.id}`} className="font-medium hover:text-accent hover:underline">
          {contact.nom}
        </Link>
        {sousTitreContact(contact) && <p className="truncate text-[12px] text-muted">{sousTitreContact(contact)}</p>}
      </div>
      <div className="flex items-center gap-1">
        {contact.email && (
          <BoutonCopierPetit valeur={contact.email} libelle={`l’e-mail de ${contact.nom}`} />
        )}
        {contact.telephone && (
          <BoutonCopierPetit valeur={contact.telephone} libelle={`le téléphone de ${contact.nom}`} />
        )}
        {contact.lien && (
          <a
            href={contact.lien}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-foreground"
            aria-label={`Ouvrir le lien de ${contact.nom}`}
            title={contact.lien}
          >
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        )}
      </div>
    </li>
  );
}

/** Zone Compte rendu en direct avec sauvegarde automatique dans /data/suivi.json. */
function EditeurCompteRendu({
  offre,
  entretien,
  lectureSeule,
}: {
  offre: Offre;
  entretien: Entretien;
  lectureSeule: boolean;
}) {
  const m = useModifierSuivi(offre.id);
  const idZone = useId();
  const [texte, setTexte] = useState(entretien.compteRendu);
  const [apercu, setApercu] = useState(false);
  const [etat, setEtat] = useState<'propre' | 'modifie' | 'enregistrement' | 'enregistre'>('propre');
  const dernierEnregistreRef = useRef(entretien.compteRendu);
  const entretienRef = useRef(entretien);
  entretienRef.current = entretien;
  const texteRef = useRef(texte);
  texteRef.current = texte;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Réinitialise uniquement quand on change d'entretien ou que le serveur a une valeur différente hors édition locale.
  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setTexte(entretien.compteRendu);
    dernierEnregistreRef.current = entretien.compteRendu;
    setEtat('propre');
  }, [entretien.id]);

  useEffect(() => {
    if (entretien.compteRendu !== dernierEnregistreRef.current && texteRef.current === dernierEnregistreRef.current) {
      setTexte(entretien.compteRendu);
      dernierEnregistreRef.current = entretien.compteRendu;
    }
  }, [entretien.compteRendu]);

  const sauvegarderMaintenant = useCallback(
    (valeur?: string) => {
      if (lectureSeule) return;
      const contenu = valeur ?? texteRef.current;
      if (contenu === dernierEnregistreRef.current) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const courant = entretienRef.current;
      setEtat('enregistrement');
      m.mutate(
        {
          entretien: {
            action: 'enregistrer',
            entretien: {
              ...courant,
              compteRendu: contenu,
              heure: courant.heure || null,
              contactIds: courant.contactIds?.length ? courant.contactIds : undefined,
            },
          },
        },
        {
          onSuccess: () => {
            dernierEnregistreRef.current = contenu;
            setEtat((e) => (texteRef.current === contenu ? 'enregistre' : e));
          },
          onError: () => {
            setEtat('modifie');
          },
        },
      );
    },
    [lectureSeule, m],
  );

  // Debounce autosave 900 ms après la dernière frappe.
  useEffect(() => {
    if (lectureSeule || texte === dernierEnregistreRef.current) return;
    setEtat('modifie');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      sauvegarderMaintenant(texte);
    }, 900);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [texte, lectureSeule, sauvegarderMaintenant]);

  const jour = aujourdhui();
  const programmerRelance = (n: number) => m.mutate({ relance: ajouterJours(jour, n) });

  return (
    <Carte className="lg:sticky lg:top-6">
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <NotebookPen aria-hidden className="size-4" /> Compte rendu en direct
        </TitreCarte>
        <div className="flex items-center gap-1.5">
          <span className="text-[11.5px] text-subtle" aria-live="polite">
            {etat === 'enregistrement' && (
              <span className="inline-flex items-center gap-1">
                <Loader2 aria-hidden className="size-3 animate-spin" /> Enregistrement…
              </span>
            )}
            {etat === 'enregistre' && (
              <span className="inline-flex items-center gap-1 text-ok-fg">
                <Check aria-hidden className="size-3" /> Enregistré
              </span>
            )}
            {etat === 'modifie' && 'Sauvegarde auto…'}
          </span>
          <Bouton
            taille="petit"
            variante="fantome"
            onClick={() => setApercu((v) => !v)}
            aria-pressed={apercu}
            title={apercu ? 'Revenir à l’éditeur' : 'Prévisualiser le Markdown'}
          >
            {apercu ? (
              <>
                <Pencil aria-hidden /> Écrire
              </>
            ) : (
              <>
                <Eye aria-hidden /> Aperçu
              </>
            )}
          </Bouton>
        </div>
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {lectureSeule && <LectureSeule />}
        {apercu ? (
          <div className="min-h-80 rounded-lg border border-border bg-surface-2/50 p-3 text-[13px] lg:min-h-[420px]">
            {texte.trim() ? (
              <Markdown texte={texte} sautsDeLigne />
            ) : (
              <p className="text-subtle italic">Aucune note prise pour le moment.</p>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor={idZone} className="sr-only">
              Compte rendu de l’entretien (Markdown)
            </label>
            <ZoneTexte
              id={idZone}
              disabled={lectureSeule}
              maxLength={20_000}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              onBlur={() => sauvegarderMaintenant()}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  sauvegarderMaintenant();
                }
              }}
              className="min-h-80 font-sans text-[13.5px] leading-relaxed lg:min-h-[420px]"
              placeholder={'Prenez vos notes pendant l’appel (Markdown, sauvegarde automatique) :\n- Équipe, missions, contexte technique\n- Questions posées & points d’attention\n- Prochaine étape, délai annoncé, salaire…'}
            />
          </div>
        )}

        {m.error && (
          <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-1.5 text-[12px] text-danger-fg">
            {m.error.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {!lectureSeule ? (
            <DialogueQuestion
              prerempli={{ entreprise: offre.entreprise, typesEntretien: [entretien.type] }}
              declencheur={
                <Bouton taille="petit" variante="secondaire">
                  <Plus aria-hidden /> Noter une question posée
                </Bouton>
              }
            />
          ) : (
            <span />
          )}
          {!lectureSeule && (
            <Bouton
              taille="petit"
              variante={etat === 'modifie' ? 'principal' : 'secondaire'}
              disabled={m.isPending || texte === dernierEnregistreRef.current}
              onClick={() => sauvegarderMaintenant()}
              title="Enregistrer maintenant (Ctrl + S)"
            >
              <Save aria-hidden /> Enregistrer
            </Bouton>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2/60 px-3 py-2 text-[12px]">
          <div className="flex items-center gap-1.5 text-muted">
            <BellRing aria-hidden className="size-3.5 shrink-0" />
            {offre.suivi.relance ? (
              <span>
                Relance prévue : <BadgeRelance relance={offre.suivi.relance} />
              </span>
            ) : (
              <span>Relance après l’entretien :</span>
            )}
          </div>
          {!lectureSeule && (
            <div className="flex items-center gap-1">
              {[3, 7].map((n) => (
                <Bouton key={n} taille="petit" variante="fantome" className="h-6 px-2 text-[11.5px]" onClick={() => programmerRelance(n)}>
                  J+{n}
                </Bouton>
              ))}
            </div>
          )}
        </div>
      </CorpsCarte>
    </Carte>
  );
}

/** Bloc Préparation de l'entretien avec édition inline optionnelle. */
function BlocPreparation({ offre, entretien, lectureSeule }: { offre: Offre; entretien: Entretien; lectureSeule: boolean }) {
  const m = useModifierSuivi(offre.id);
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState(entretien.preparation);

  useEffect(() => {
    setTexte(entretien.preparation);
    setEdition(false);
  }, [entretien.id, entretien.preparation]);

  const enregistrer = () => {
    m.mutate(
      {
        entretien: {
          action: 'enregistrer',
          entretien: {
            ...entretien,
            preparation: texte,
            heure: entretien.heure || null,
            contactIds: entretien.contactIds?.length ? entretien.contactIds : undefined,
          },
        },
      },
      { onSuccess: () => setEdition(false) },
    );
  };

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte>Notes de préparation</TitreCarte>
        {!lectureSeule && !edition && (
          <Bouton taille="petit" variante="fantome" onClick={() => setEdition(true)}>
            <Pencil aria-hidden /> {entretien.preparation ? 'Modifier' : 'Ajouter'}
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte>
        {edition ? (
          <div className="space-y-2">
            <ZoneTexte
              maxLength={20_000}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              className="min-h-28 text-[13px]"
              placeholder="Projets à présenter, points clés de votre parcours, questions prioritaires…"
            />
            <div className="flex justify-end gap-2">
              <Bouton
                taille="petit"
                variante="fantome"
                onClick={() => {
                  setTexte(entretien.preparation);
                  setEdition(false);
                }}
              >
                Annuler
              </Bouton>
              <Bouton taille="petit" variante="principal" disabled={m.isPending} onClick={enregistrer}>
                {m.isPending && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
              </Bouton>
            </div>
          </div>
        ) : entretien.preparation ? (
          <div className="text-[13px]">
            <Markdown texte={entretien.preparation} sautsDeLigne />
          </div>
        ) : (
          <p className="text-[12.5px] text-subtle">Aucune note de préparation saisie pour cet entretien.</p>
        )}
      </CorpsCarte>
    </Carte>
  );
}

export default function PageBriefingEntretien() {
  const { id, entretienId } = useParams();
  const naviguer = useNavigate();
  const { data, isPending, error } = useDonnees();
  const fiches = useFichesEntreprises();
  const contacts = useContacts();
  const questions = useQuestions();
  const [onglet, setOnglet] = useState<OngletContexte>('questions');
  const [docOnglet, setDocOnglet] = useState<'cv' | 'lettre'>('cv');
  const [filtreQ, setFiltreQ] = useState('');
  const [annonceOuverte, setAnnonceOuverte] = useState(false);

  useRaccourcis({
    Escape: () => {
      if (id) naviguer(`/offres/${id}`);
    },
  });

  if (isPending) {
    return (
      <div className="space-y-4">
        <Squelette className="h-6 w-40" />
        <Squelette className="h-24 w-full" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Squelette className="h-96" />
          <Squelette className="h-96" />
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <EtatVide icone={AlertCircle} titre="Impossible de charger le briefing">
        {error.message}
      </EtatVide>
    );
  }

  const offre = data.offres.find((x) => x.id === id);
  if (!offre) {
    return (
      <EtatVide
        icone={FileSearch}
        titre="Offre introuvable"
        action={
          <Link to="/offres" className="text-sm text-accent hover:underline">
            Retour aux offres
          </Link>
        }
      >
        Elle a peut-être été renommée ou retirée du journal.
      </EtatVide>
    );
  }

  const entretien = offre.suivi.entretiens.find((e) => e.id === entretienId);
  if (!entretien) {
    return (
      <EtatVide
        icone={CalendarClock}
        titre="Entretien introuvable"
        action={
          <Link to={`/offres/${offre.id}`} className="text-sm text-accent hover:underline">
            Retour à la fiche de l’offre
          </Link>
        }
      >
        Cet entretien a peut-être été supprimé.
      </EtatVide>
    );
  }

  const lectureSeule = data.etatSuivi.lectureSeule;
  const ficheEntreprise = offre.cleEntreprise ? (fiches.data?.fiches.find((fe) => fe.cle === offre.cleEntreprise) ?? null) : null;
  const { liesEntretien, autresPertinents } = contactsPourBriefing(contacts.data?.contacts ?? [], offre, entretien);
  const contactsPourModele = [...liesEntretien, ...autresPertinents].map((c) => ({ id: c.id, nom: c.nom, role: c.role }));
  const doc = (r: Rattachement | null) => (r ? data.documents.find((d) => d.id === r.documentId) : undefined);
  const docCv = doc(offre.cv);
  const docLettre = doc(offre.lettre);

  const groupesQuestions = grouperQuestionsBriefing(questions.data?.questions ?? [], offre, entretien);
  const mots = motsRecherche(filtreQ);
  const questionsRecruteur = mots.length ? groupesQuestions.recruteur.filter((q) => correspond(texteQuestion(q), mots)) : groupesQuestions.recruteur;
  const questionsAPoser = mots.length ? groupesQuestions.aPoser.filter((q) => correspond(texteQuestion(q), mots)) : groupesQuestions.aPoser;
  const totalQuestions = groupesQuestions.recruteur.length + groupesQuestions.aPoser.length;

  const f = offre.fiche;
  const texteAnnonce = f?.texteAnnonce ?? offre.manuelle?.texteAnnonce ?? null;
  const jour = aujourdhui();
  const estAujourdhui = entretien.date === jour;
  const estPasse = entretien.date < jour;
  const lienVisio = estUrlHttp(entretien.lieu) ? entretien.lieu.trim() : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="flex flex-wrap items-center gap-3">
          <Link to={`/offres/${offre.id}`} className="inline-flex items-center gap-1 text-muted hover:text-foreground">
            <ArrowLeft aria-hidden className="size-3.5" /> Retour à l’offre
          </Link>
          <span className="text-border" aria-hidden>
            ·
          </span>
          <Link to="/agenda" className="inline-flex items-center gap-1 text-muted hover:text-foreground">
            <CalendarDays aria-hidden className="size-3.5" /> Agenda
          </Link>
        </div>

        {offre.suivi.entretiens.length > 1 && (
          <nav aria-label="Autres entretiens de cette offre" className="flex flex-wrap items-center gap-1">
            {offre.suivi.entretiens.map((item, idx) => (
              <Link
                key={item.id}
                to={urlBriefing(offre.id, item.id)}
                className={cn(
                  'rounded-md border px-2 py-1 text-[12px] transition-colors',
                  item.id === entretien.id
                    ? 'border-accent bg-accent-soft font-medium text-accent'
                    : 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-foreground',
                )}
              >
                #{idx + 1} · {LIBELLES_ENTRETIEN[item.type]}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {/* En-tête Briefing */}
      <header className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge ton="accent">Briefing · {LIBELLES_ENTRETIEN[entretien.type]}</Badge>
              <Badge ton={estAujourdhui ? 'ok' : estPasse ? 'neutre' : 'neutre'}>{quandEntretien(entretien)}</Badge>
              {estAujourdhui && <Badge ton="ok">Aujourd’hui</Badge>}
              <PastilleStatut statut={offre.statut} />
              <BadgesCible classification={offre.classification} compact />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-balance">
              {offre.poste ?? 'Poste non indiqué'}
            </h1>
            <p className="text-[13.5px] text-muted">
              {offre.entreprise && offre.cleEntreprise ? (
                <Link to={`/entreprises?e=${encodeURIComponent(offre.cleEntreprise)}`} className="font-medium text-foreground hover:text-accent hover:underline">
                  {offre.entreprise}
                </Link>
              ) : (
                <span className="font-medium text-foreground">{offre.entreprise ?? 'Entreprise non indiquée'}</span>
              )}
              {offre.lieu ? ` · ${offre.lieu}` : ''}
              {offre.teletravail.mode !== 'non_indique' ? ` · ${LIBELLES_MODE_TRAVAIL[offre.teletravail.mode]}` : ''}
              {offre.salaire.texte ? ` · ${offre.salaire.texte}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lienVisio && (
              <>
                <a
                  href={lienVisio}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={variantesBouton({ variante: 'principal', taille: 'petit' })}
                >
                  <Video aria-hidden /> Rejoindre la visio <ExternalLink aria-hidden className="size-3.5" />
                </a>
                <BoutonCopierPetit valeur={lienVisio} libelle="le lien de visio" />
              </>
            )}
            <DialogueCopierModele
              valeursInitiales={valeursDepuisOffre(offre, liesEntretien[0]?.nom)}
              contactsSuggeres={contactsPourModele}
              categorieParDefaut="remerciement"
              declencheur={
                <Bouton taille="petit" variante="secondaire" title="Copier un message (ex. remerciement post-entretien)">
                  <MessageSquareQuote aria-hidden /> Modèles
                </Bouton>
              }
            />
          </div>
        </div>

        {/* Bandeau infos pratiques : lieu non-URL + interlocuteurs toujours sous les yeux */}
        {(entretien.lieu && !lienVisio) || entretien.interlocuteurs || liesEntretien.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-[12.5px]">
            {entretien.lieu && !lienVisio && (
              <span className="inline-flex items-center gap-1.5 text-muted">
                <MapPin aria-hidden className="size-3.5 shrink-0" />
                <span className="text-foreground">{entretien.lieu}</span>
                <BoutonCopierPetit valeur={entretien.lieu} libelle="le lieu" />
              </span>
            )}
            {entretien.interlocuteurs && (
              <span className="inline-flex items-center gap-1.5 text-muted">
                <Users aria-hidden className="size-3.5 shrink-0" />
                <span className="text-foreground">{entretien.interlocuteurs}</span>
              </span>
            )}
            {liesEntretien.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {liesEntretien.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2/60 py-0.5 pr-1 pl-2 text-[12px]">
                    <UserRound aria-hidden className="size-3 text-muted" />
                    <Link to={`/contacts?c=${c.id}`} className="font-medium hover:text-accent hover:underline">
                      {c.nom}
                    </Link>
                    {c.role && <span className="text-muted">· {c.role}</span>}
                    {c.email && (
                      <button
                        type="button"
                        onClick={() => void copier(c.email!)}
                        className="ml-0.5 rounded-full p-1 text-subtle hover:bg-surface hover:text-foreground"
                        title={`Copier l’e-mail (${c.email})`}
                        aria-label={`Copier l’e-mail de ${c.nom}`}
                      >
                        <AtSign aria-hidden className="size-3" />
                      </button>
                    )}
                    {c.telephone && (
                      <button
                        type="button"
                        onClick={() => void copier(c.telephone!)}
                        className="rounded-full p-1 text-subtle hover:bg-surface hover:text-foreground"
                        title={`Copier le téléphone (${c.telephone})`}
                        aria-label={`Copier le téléphone de ${c.nom}`}
                      >
                        <Phone aria-hidden className="size-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </header>

      {/* Corps 2 colonnes : Contexte/Questions/CV à gauche, Compte rendu en direct à droite */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Colonne gauche */}
        <div className="min-w-0 space-y-4">
          <div role="tablist" aria-label="Sections du briefing" className="flex rounded-lg border border-border bg-surface p-1 shadow-xs">
            {(
              [
                { id: 'questions', libelle: `Questions & prépa (${totalQuestions})`, icone: MessageCircleQuestion },
                { id: 'contexte', libelle: 'Poste & entreprise', icone: Briefcase },
                { id: 'documents', libelle: `CV & lettre${docCv || docLettre ? '' : ' (0)'}`, icone: FileText },
              ] as const
            ).map(({ id: tabId, libelle, icone: Icone }) => (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={onglet === tabId}
                onClick={() => setOnglet(tabId)}
                className={cn(
                  'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-colors',
                  onglet === tabId ? 'bg-surface-2 text-foreground shadow-xs' : 'text-muted hover:text-foreground',
                )}
              >
                <Icone aria-hidden className="size-3.5 shrink-0" />
                <span className="truncate">{libelle}</span>
              </button>
            ))}
          </div>

          {onglet === 'questions' && (
            <div className="space-y-4">
              <BlocPreparation offre={offre} entretien={entretien} lectureSeule={lectureSeule} />

              <Carte>
                <EnteteCarte>
                  <TitreCarte className="flex items-center gap-1.5">
                    <MessageCircleQuestion aria-hidden className="size-4" /> Banque de questions pour cet entretien
                  </TitreCarte>
                  <Link to="/questions" className="text-[12.5px] text-accent hover:underline">
                    Toutes les questions
                  </Link>
                </EnteteCarte>
                <CorpsCarte className="space-y-4">
                  {totalQuestions > 0 && (
                    <div className="relative">
                      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
                      <Champ
                        type="search"
                        aria-label="Filtrer les questions"
                        placeholder="Filtrer par mot-clé…"
                        value={filtreQ}
                        onChange={(e) => setFiltreQ(e.target.value)}
                        className="h-8 pl-8 text-[13px]"
                      />
                    </div>
                  )}

                  {totalQuestions === 0 ? (
                    <p className="text-[13px] text-muted">
                      Aucune question préparée pour cet entretien. Ajoutez-en une ici ou depuis la{' '}
                      <Link to="/questions" className="text-accent hover:underline">
                        banque de questions
                      </Link>
                      .
                    </p>
                  ) : (
                    <>
                      <ListeQuestionsBriefing
                        titre="Questions attendues"
                        questions={questionsRecruteur}
                        offre={offre}
                        entretien={entretien}
                        lectureSeule={lectureSeule}
                      />
                      <ListeQuestionsBriefing
                        titre="À poser au recruteur"
                        questions={questionsAPoser}
                        offre={offre}
                        entretien={entretien}
                        lectureSeule={lectureSeule}
                      />
                    </>
                  )}
                </CorpsCarte>
              </Carte>
            </div>
          )}

          {onglet === 'contexte' && (
            <div className="space-y-4">
              <Carte>
                <EnteteCarte>
                  <TitreCarte>Résumé de l’offre</TitreCarte>
                  <Link to={`/offres/${offre.id}`} className="text-[12.5px] text-accent hover:underline">
                    Ouvrir la fiche complète
                  </Link>
                </EnteteCarte>
                <CorpsCarte className="space-y-3 text-[13px]">
                  <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                    <div>
                      <dt className="text-[11.5px] text-muted">Contrat</dt>
                      <dd>{offre.contrat ?? <span className="text-subtle italic">non indiqué</span>}</dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-muted">Mode de travail</dt>
                      <dd>{LIBELLES_MODE_TRAVAIL[offre.teletravail.mode]}</dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-muted">Salaire</dt>
                      <dd>{offre.salaire.texte ?? <span className="text-subtle italic">non indiqué</span>}</dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-muted">Date de candidature</dt>
                      <dd>{dateFr(offre.suivi.dateCandidature) ?? <span className="text-subtle italic">non indiquée</span>}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[11.5px] text-muted">Expérience</dt>
                      <dd>
                        <DetailExperience e={offre.experience} />
                      </dd>
                    </div>
                    {offre.sources.length > 0 && (
                      <div className="sm:col-span-2">
                        <dt className="mb-1 text-[11.5px] text-muted">Liens de l’annonce</dt>
                        <dd>
                          <LiensSources sources={offre.sources} />
                        </dd>
                      </div>
                    )}
                  </dl>

                  {(f?.angle || f?.adequation || f?.missions || f?.stack) && (
                    <div className="space-y-3 border-t border-border pt-3">
                      {f.angle && (
                        <div>
                          <p className="mb-1 text-[12px] font-medium text-muted">Angle</p>
                          <Markdown texte={f.angle} sautsDeLigne />
                        </div>
                      )}
                      {f.adequation && (
                        <div>
                          <p className="mb-1 text-[12px] font-medium text-muted">Adéquation</p>
                          <Markdown texte={f.adequation} sautsDeLigne />
                        </div>
                      )}
                      {f.missions && (
                        <div>
                          <p className="mb-1 text-[12px] font-medium text-muted">Missions</p>
                          <Markdown texte={f.missions} sautsDeLigne />
                        </div>
                      )}
                      {f.stack && (
                        <div>
                          <p className="mb-1 text-[12px] font-medium text-muted">Stack</p>
                          <Markdown texte={f.stack} sautsDeLigne />
                        </div>
                      )}
                    </div>
                  )}

                  {offre.suivi.notes && (
                    <div className="border-t border-border pt-3">
                      <p className="mb-1 text-[12px] font-medium text-muted">Notes de suivi de l’offre</p>
                      <Markdown texte={offre.suivi.notes} sautsDeLigne />
                    </div>
                  )}

                  {texteAnnonce && (
                    <div className="border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={() => setAnnonceOuverte((v) => !v)}
                        aria-expanded={annonceOuverte}
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent hover:underline"
                      >
                        <ChevronDown aria-hidden className={cn('size-4 transition-transform', annonceOuverte && 'rotate-180')} />
                        {annonceOuverte ? 'Masquer le texte de l’annonce' : 'Afficher le texte de l’annonce'}
                      </button>
                      {annonceOuverte && (
                        <div className="mt-2 rounded-lg bg-surface-2/60 p-3">
                          <Markdown texte={texteAnnonce} sautsDeLigne />
                        </div>
                      )}
                    </div>
                  )}
                </CorpsCarte>
              </Carte>

              {/* Fiche entreprise */}
              <Carte>
                <EnteteCarte>
                  <TitreCarte className="flex items-center gap-1.5">
                    <Building2 aria-hidden className="size-4" /> Entreprise
                  </TitreCarte>
                  {offre.cleEntreprise && (
                    <Link to={`/entreprises?e=${encodeURIComponent(offre.cleEntreprise)}`} className="text-[12.5px] text-accent hover:underline">
                      Ouvrir la fiche
                    </Link>
                  )}
                </EnteteCarte>
                <CorpsCarte className="space-y-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{LIBELLES_CATEGORIE[offre.classification.type]}</Badge>
                    {offre.classification.tags.map((t) => (
                      <Badge key={t}>#{t}</Badge>
                    ))}
                  </div>
                  {ficheEntreprise?.site && (
                    <p>
                      <a
                        href={ficheEntreprise.site}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        {ficheEntreprise.site.replace(/^https?:\/\//, '')} <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    </p>
                  )}
                  {ficheEntreprise?.notes ? (
                    <Markdown texte={ficheEntreprise.notes} sautsDeLigne />
                  ) : (
                    <p className="text-[12.5px] text-subtle">Aucune note enregistrée sur la fiche entreprise.</p>
                  )}
                </CorpsCarte>
              </Carte>

              {/* Contacts */}
              {(liesEntretien.length > 0 || autresPertinents.length > 0) && (
                <Carte>
                  <EnteteCarte>
                    <TitreCarte className="flex items-center gap-1.5">
                      <Users aria-hidden className="size-4" /> Contacts liés
                    </TitreCarte>
                  </EnteteCarte>
                  <CorpsCarte className="space-y-3">
                    {liesEntretien.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11.5px] font-medium text-muted">Associés à cet entretien</p>
                        <ul className="space-y-1.5">
                          {liesEntretien.map((c) => (
                            <CarteContactBriefing key={c.id} contact={c} />
                          ))}
                        </ul>
                      </div>
                    )}
                    {autresPertinents.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11.5px] font-medium text-muted">Autres contacts (offre / entreprise)</p>
                        <ul className="space-y-1.5">
                          {autresPertinents.map((c) => (
                            <CarteContactBriefing key={c.id} contact={c} />
                          ))}
                        </ul>
                      </div>
                    )}
                  </CorpsCarte>
                </Carte>
              )}
            </div>
          )}

          {onglet === 'documents' && (
            <div className="space-y-3">
              <div role="tablist" aria-label="Document à afficher" className="flex rounded-lg border border-border bg-surface p-0.5">
                {(
                  [
                    { id: 'cv', libelle: `CV${docCv?.pdf ? '' : ' (absent)'}` },
                    { id: 'lettre', libelle: `Lettre${docLettre?.pdf ? '' : ' (absente)'}` },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="tab"
                    aria-selected={docOnglet === d.id}
                    onClick={() => setDocOnglet(d.id)}
                    className={cn(
                      'h-8 flex-1 rounded-md text-[13px] font-medium transition-colors',
                      docOnglet === d.id ? 'bg-surface-2 text-foreground' : 'text-muted hover:text-foreground',
                    )}
                  >
                    {d.libelle}
                  </button>
                ))}
              </div>

              {docOnglet === 'cv' ? (
                <BlocDocumentBriefing libelle="CV" r={offre.cv} doc={docCv} />
              ) : (
                <BlocDocumentBriefing libelle="Lettre" r={offre.lettre} doc={docLettre} />
              )}
            </div>
          )}
        </div>

        {/* Colonne droite : Compte rendu en direct */}
        <div className="min-w-0">
          <EditeurCompteRendu offre={offre} entretien={entretien} lectureSeule={lectureSeule} />
        </div>
      </div>
    </div>
  );
}
