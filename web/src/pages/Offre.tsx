import {
  AlertCircle,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileSearch,
  Hand,
  MessageSquareQuote,
  MessageSquareText,
  Pencil,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cleEntreprise } from "@shared/entreprises";
import { LIBELLES_MODE_TRAVAIL } from "@shared/types";
import { BadgesCible } from "@/components/badges";
import { CarteContactsOffre } from "@/components/contacts";
import { CarteEntretiens } from "@/components/entretiens";
import { CarteMailsOffre } from "@/components/mails";
import { DialogueCopierModele } from "@/components/modeles";
import { CartePiecesOffre } from "@/components/pieces";
import { CartePackage } from "@/components/package";
import { CarteTestsTechniques } from "@/components/tests-techniques";
import {
  DialogueOffreManuelle,
  SupprimerOffreManuelle,
} from "@/components/offre-manuelle";
import { Badge } from "@/components/ui/badge";
import { LigneDocument } from "@/components/documents";
import { EtatVide } from "@/components/etat-vide";
import { DetailExperience } from "@/components/experience";
import { Markdown } from "@/components/markdown";
import { LiensSources } from "@/components/sources";
import { PastilleStatut } from "@/components/statut";
import {
  BadgeDormante,
  BadgeMotifCloture,
  BadgeRelance,
  CarteNotes,
  CarteSuivi,
  Historique,
} from "@/components/suivi";
import { Bouton, variantesBouton } from "@/components/ui/button";
import {
  Carte,
  CorpsCarte,
  EnteteCarte,
  TitreCarte,
} from "@/components/ui/card";
import { Squelette } from "@/components/ui/skeleton";
import { Valeur } from "@/components/valeur";
import { useRaccourcis } from "@/hooks/raccourcis";
import { useContacts, useDonnees, useFichesEntreprises } from "@/lib/api";
import { aDesConditions } from "@/lib/comparateur";
import { dateFr, pluriel } from "@/lib/format";
import { valeursDepuisOffre } from "@/lib/modeles";
import { libelleStatut } from "@/lib/statuts";
import { lireNavigationOffres, voisinsOffre } from "@/lib/triage";
import { cn } from "@/lib/utils";

function Info({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2 text-[13px]">
      <dt className="text-muted">{libelle}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Section({
  titre,
  children,
  icone,
}: {
  titre: string;
  children: ReactNode;
  icone?: ReactNode;
}) {
  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          {icone}
          {titre}
        </TitreCarte>
      </EnteteCarte>
      <CorpsCarte>{children}</CorpsCarte>
    </Carte>
  );
}

export function PageOffre() {
  const { id } = useParams();
  const { data, isPending, error } = useDonnees();
  const fiches = useFichesEntreprises();
  const contacts = useContacts();
  const naviguer = useNavigate();
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const [notesEntrepriseOuvertes, setNotesEntrepriseOuvertes] = useState(true);
  const contexteNav = useMemo(() => lireNavigationOffres(), [id]);
  const voisins = useMemo(
    () => (id && contexteNav ? voisinsOffre(contexteNav.ids, id) : null),
    [contexteNav, id],
  );
  const retour = contexteNav?.retour ?? "/offres";
  const libelleRetour =
    retour === "/offres/triage"
      ? "Triage"
      : retour === "/"
        ? "Vue d’ensemble"
        : retour.startsWith("/entreprises")
          ? "Entreprises"
          : "Offres";

  useRaccourcis({
    Escape: () => naviguer(retour),
    ArrowLeft: () => {
      if (voisins?.precedent) naviguer(`/offres/${voisins.precedent}`);
    },
    k: () => {
      if (voisins?.precedent) naviguer(`/offres/${voisins.precedent}`);
    },
    ArrowRight: () => {
      if (voisins?.suivant) naviguer(`/offres/${voisins.suivant}`);
    },
    j: () => {
      if (voisins?.suivant) naviguer(`/offres/${voisins.suivant}`);
    },
  });

  if (isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-5 w-24" />
        <Squelette className="h-8 w-2/3" />
        <Squelette className="h-96" />
      </div>
    );
  if (error)
    return (
      <EtatVide icone={AlertCircle} titre="Impossible de charger l’offre">
        {error.message}
      </EtatVide>
    );

  const o = data.offres.find((x) => x.id === id);
  if (!o)
    return (
      <EtatVide
        icone={FileSearch}
        titre="Offre introuvable"
        action={
          <Link className="text-sm text-accent hover:underline" to={retour}>
            Retour aux offres
          </Link>
        }
      >
        Elle a peut-être été renommée ou retirée du journal.
      </EtatVide>
    );

  const doc = (r: typeof o.cv) =>
    r ? data.documents.find((d) => d.id === r.documentId) : undefined;
  const lectureSeule = data.etatSuivi.lectureSeule;
  const nonRattaches = new Set(data.documentsNonRattaches);
  const edition = (t: "cv" | "lettre") => ({
    offreId: o.id,
    documents: data.documents,
    nonRattaches,
    manuel: o.suivi.rattachements[t] !== undefined,
    lectureSeule,
  });
  const f = o.fiche;
  const texteAnnonce = f?.texteAnnonce ?? o.manuelle?.texteAnnonce ?? null;
  // Entretien prévu ou passé : la carte remonte en haut de la page.
  const entretiensEnTete =
    o.suivi.entretiens.length > 0 || o.statut === "entretien";
  const sectionsEnPlus = f
    ? f.sections.filter(
        (s) =>
          ![f.texteAnnonce, f.adequation, f.angle].includes(
            s.contenu.trim() || null,
          ),
      )
    : [];
  const autresOffres = o.cleEntreprise
    ? data.offres
        .filter((x) => x.id !== o.id && x.cleEntreprise === o.cleEntreprise)
        .sort((a, b) =>
          (b.dateDigest ?? b.publiee ?? b.manuelle?.ajouteeLe.slice(0, 10) ?? "").localeCompare(
            a.dateDigest ?? a.publiee ?? a.manuelle?.ajouteeLe.slice(0, 10) ?? "",
          ),
        )
    : [];
  const resumeAutresOffres = (() => {
    const comptes = new Map<string, number>();
    for (const x of autresOffres) {
      const l = libelleStatut(x.statut).toLowerCase();
      comptes.set(l, (comptes.get(l) ?? 0) + 1);
    }
    return [...comptes.entries()].map(([l, n]) => `${n} ${l}`).join(", ");
  })();
  const ficheEntreprise = o.cleEntreprise
    ? (fiches.data?.fiches.find((fe) => fe.cle === o.cleEntreprise) ?? null)
    : null;
  const contactsSuggeres = (() => {
    const tousContacts = contacts.data?.contacts ?? [];
    const lies = tousContacts.filter((c) => c.offres.includes(o.id));
    const memeEntreprise = o.cleEntreprise
      ? tousContacts.filter(
          (c) =>
            !c.offres.includes(o.id) &&
            c.entreprise &&
            cleEntreprise(c.entreprise) === o.cleEntreprise,
        )
      : [];
    return [...lies, ...memeEntreprise].map((c) => ({
      id: c.id,
      nom: c.nom,
      role: c.role,
    }));
  })();

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to={retour}
          className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-3.5" /> {libelleRetour}
        </Link>
        {voisins && (
          <nav aria-label="Navigation dans la liste d’offres" className="flex items-center gap-1.5">
            {voisins.precedent ? (
              <Link
                to={`/offres/${voisins.precedent}`}
                className={variantesBouton({ variante: "secondaire", taille: "petit" })}
                title="Offre précédente (← ou k)"
              >
                <ChevronLeft aria-hidden /> Précédente
              </Link>
            ) : (
              <Bouton variante="secondaire" taille="petit" disabled>
                <ChevronLeft aria-hidden /> Précédente
              </Bouton>
            )}
            <span className="px-1 text-[12px] text-subtle tabular-nums">
              {voisins.position} / {voisins.total}
            </span>
            {voisins.suivant ? (
              <Link
                to={`/offres/${voisins.suivant}`}
                className={variantesBouton({ variante: "secondaire", taille: "petit" })}
                title="Offre suivante (→ ou j)"
              >
                Suivante <ChevronRight aria-hidden />
              </Link>
            ) : (
              <Bouton variante="secondaire" taille="petit" disabled>
                Suivante <ChevronRight aria-hidden />
              </Bouton>
            )}
          </nav>
        )}
      </div>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <PastilleStatut statut={o.statut} />
            <BadgeMotifCloture offre={o} />
            <BadgeDormante offre={o} />
            <BadgesCible classification={o.classification} />
            <BadgeRelance relance={o.suivi.relance} />
            {o.manuelle && (
              <Badge
                title={`Ajoutée le ${dateFr(o.manuelle.ajouteeLe.slice(0, 10))}, gardée dans OpenPiston seul`}
              >
                <Hand aria-hidden className="size-3" /> ajoutée à la main
              </Badge>
            )}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
            {o.poste ?? "Poste non indiqué"}
          </h1>
          <p className="mt-1 text-muted">
            {o.entreprise && o.cleEntreprise ? (
              <Link to={`/entreprises?e=${encodeURIComponent(o.cleEntreprise)}`} className="hover:text-foreground hover:underline" title="Fiche de l’entreprise">
                {o.entreprise}
              </Link>
            ) : (
              (o.entreprise ?? "Entreprise non indiquée")
            )}
            {o.lieu ? ` · ${o.lieu}` : ""}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {o.manuelle && (
            <>
              <DialogueOffreManuelle
                offre={o}
                declencheur={
                  <Bouton taille="petit" variante="fantome">
                    <Pencil aria-hidden /> Modifier
                  </Bouton>
                }
              />
              <SupprimerOffreManuelle offre={o} />
            </>
          )}
          <DialogueCopierModele
            valeursInitiales={valeursDepuisOffre(o)}
            contactsSuggeres={contactsSuggeres}
            declencheur={
              <Bouton variante="secondaire" className="flex-1 sm:flex-none" title="Copier un modèle de message prérempli avec cette offre">
                <MessageSquareQuote aria-hidden />
                Modèles
              </Bouton>
            }
          />
          <Link
            to={`/offres/${o.id}/verification`}
            className={cn(variantesBouton({ variante: "principal" }), "flex-1 sm:flex-none")}
            title="CV et lettre côte à côte, checklist et bouton « candidature faite »"
          >
            <ClipboardCheck aria-hidden />
            Vérification avant envoi
          </Link>
        </div>
      </header>

      {autresOffres.length > 0 && (
        <div className="mb-6 rounded-xl border border-border bg-surface px-4 py-2.5 text-[13px] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setHistoriqueOuvert((v) => !v)}
              aria-expanded={historiqueOuvert}
              className="inline-flex items-center gap-1.5 text-left font-medium text-foreground hover:text-accent"
            >
              <Building2 aria-hidden className="size-4 shrink-0 text-muted" />
              <span>
                {pluriel(autresOffres.length, "autre offre", "autres offres")} chez {o.entreprise ?? "cette entreprise"}
                {resumeAutresOffres ? ` (${resumeAutresOffres})` : ""}
              </span>
              <ChevronDown aria-hidden className={cn("size-4 text-muted transition-transform", historiqueOuvert && "rotate-180")} />
            </button>
            {o.cleEntreprise && (
              <Link to={`/entreprises?e=${encodeURIComponent(o.cleEntreprise)}`} className="text-[12px] text-accent hover:underline">
                Voir la fiche entreprise
              </Link>
            )}
          </div>
          {historiqueOuvert && (
            <ul className="mt-2.5 divide-y divide-border border-t border-border pt-1.5">
              {autresOffres.map((x) => (
                <li key={x.id} className="flex items-center gap-3 py-1.5">
                  <Link to={`/offres/${x.id}`} className="min-w-0 flex-1 truncate hover:underline">
                    <span className="font-medium">{x.poste ?? "Poste non indiqué"}</span>
                    {x.ville && <span className="text-muted"> — {x.ville}</span>}
                  </Link>
                  <span className="hidden shrink-0 text-[12px] text-subtle sm:inline">
                    {dateFr(x.dateDigest ?? x.publiee ?? x.manuelle?.ajouteeLe.slice(0, 10), true) ?? ""}
                  </span>
                  <PastilleStatut statut={x.statut} className="shrink-0" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Téléphone : le suivi en premier ; grand écran : dans la colonne de droite. */}
          <div className="lg:hidden">
            <CarteSuivi offre={o} lectureSeule={lectureSeule} checklist={data.checklist} />
          </div>
          {o.remarques && (
            <div className="flex gap-2.5 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
              <MessageSquareText
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted"
              />
              <div>
                <p className="font-medium">Remarques de la veille</p>
                <p className="mt-0.5 text-muted">{o.remarques}</p>
              </div>
            </div>
          )}

          {o.statut === "ecartee" && (
            <div className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm">
              <span className="font-medium">Écartée</span> — motif :{" "}
              <Valeur v={o.motifEcart} />
            </div>
          )}

          {entretiensEnTete && (
            <CarteEntretiens offre={o} lectureSeule={lectureSeule} />
          )}
          {(o.suivi.tests?.length ?? 0) > 0 && (
            <CarteTestsTechniques offre={o} lectureSeule={lectureSeule} />
          )}
          {(o.statut === "offre" || aDesConditions(o)) && (
            <CartePackage offre={o} lectureSeule={lectureSeule} />
          )}
          <CarteMailsOffre offre={o} />

          <Section titre="Texte de l’annonce">
            {texteAnnonce ? (
              <Markdown texte={texteAnnonce} sautsDeLigne />
            ) : (
              <p className="text-sm text-muted">
                {o.manuelle
                  ? "Texte non saisi : ajoutez-le avec « Modifier »."
                  : f
                    ? "La fiche ne contient pas le texte de l’annonce."
                    : "Aucune fiche détaillée pour cette offre : le texte n’est pas dans le dépôt."}
                {o.sources[0] && " Consultez l’annonce sur le site d’origine."}
              </p>
            )}
          </Section>

          {!o.manuelle && (
            <Section titre="Adéquation avec mon profil">
              {f?.adequation ? (
                <Markdown texte={f.adequation} sautsDeLigne />
              ) : (
                <Valeur v={null} />
              )}
            </Section>
          )}

          {f?.angle && (
            <Section titre="Angle proposé">
              <Markdown texte={f.angle} sautsDeLigne />
            </Section>
          )}

          {sectionsEnPlus.map((s) => (
            <Section key={s.titre} titre={s.titre}>
              {s.contenu ? (
                <Markdown texte={s.contenu} sautsDeLigne />
              ) : (
                <Valeur v={null} />
              )}
            </Section>
          ))}

          <CarteNotes key={o.id} offre={o} lectureSeule={lectureSeule} />
          {!entretiensEnTete && (
            <CarteEntretiens offre={o} lectureSeule={lectureSeule} />
          )}
          {(o.suivi.tests?.length ?? 0) === 0 && (
            <CarteTestsTechniques offre={o} lectureSeule={lectureSeule} />
          )}
          {o.statut !== "offre" && !aDesConditions(o) && (
            <CartePackage offre={o} lectureSeule={lectureSeule} />
          )}
          <CarteContactsOffre offre={o} />
        </div>

        <aside className="space-y-6">
          <div className="hidden lg:block">
            <CarteSuivi offre={o} lectureSeule={lectureSeule} checklist={data.checklist} />
          </div>

          <Carte>
            <EnteteCarte>
              <TitreCarte>Informations</TitreCarte>
            </EnteteCarte>
            <CorpsCarte>
              <dl className="divide-y divide-border">
                <Info libelle="Entreprise">
                  <Valeur v={o.entreprise} />
                  {o.classification.tags.length > 0 && (
                    <span className="ml-2 text-[12px] text-subtle">{o.classification.tags.map((t) => `#${t}`).join(" ")}</span>
                  )}
                </Info>
                <Info libelle="Lieu">
                  <Valeur v={o.lieu} />
                </Info>
                <Info libelle="Contrat">
                  <Valeur v={o.contrat} />
                </Info>
                <Info libelle="Publiée le">
                  <Valeur v={o.publieeBrut}>
                    {dateFr(o.publiee) ?? o.publieeBrut}
                    {o.publieeBrut && /\(/.test(o.publieeBrut) && (
                      <span className="text-muted">
                        {" "}
                        {o.publieeBrut.slice(o.publieeBrut.indexOf("("))}
                      </span>
                    )}
                  </Valeur>
                </Info>
                {o.manuelle ? (
                  <>
                    <Info libelle="Ajoutée le">
                      {dateFr(o.manuelle.ajouteeLe.slice(0, 10))}
                    </Info>
                    <Info libelle="Origine">
                      <Valeur v={o.manuelle.origine} />
                    </Info>
                  </>
                ) : (
                  <Info libelle="Vue le">
                    <Valeur v={dateFr(o.dateDigest)} />
                  </Info>
                )}
                <Info libelle="Expérience">
                  <DetailExperience e={o.experience} />
                </Info>
                <Info libelle="Salaire">
                  <Valeur v={o.salaire.texte}>
                    {o.salaire.texte}
                    <span className="block text-[11px] text-subtle">
                      Source :{" "}
                      {o.salaire.origine === "fiche"
                        ? "fiche"
                        : "texte de l’annonce"}
                    </span>
                  </Valeur>
                </Info>
                <Info libelle="Télétravail">
                  <Valeur v={o.teletravail.mode === "non_indique" ? null : LIBELLES_MODE_TRAVAIL[o.teletravail.mode]}>
                    {LIBELLES_MODE_TRAVAIL[o.teletravail.mode]}
                    {o.teletravail.extrait && (
                      <span className="block text-[11px] text-subtle" title={o.teletravail.extrait}>
                        « {o.teletravail.extrait.length > 90 ? `${o.teletravail.extrait.slice(0, 90)}…` : o.teletravail.extrait} »
                      </span>
                    )}
                  </Valeur>
                </Info>
                {o.statutDepot && (
                  <Info libelle="Statut écrit">
                    {o.statutDepot}{" "}
                    <span className="text-[11px] text-subtle">
                      (depuis le dépôt)
                    </span>
                  </Info>
                )}
              </dl>
            </CorpsCarte>
          </Carte>

          {ficheEntreprise && (ficheEntreprise.notes || ficheEntreprise.site) && (
            <Carte>
              <EnteteCarte>
                <TitreCarte className="flex items-center gap-1.5">
                  <Building2 aria-hidden className="size-4 text-muted" /> Fiche entreprise
                </TitreCarte>
                {o.cleEntreprise && (
                  <Link to={`/entreprises?e=${encodeURIComponent(o.cleEntreprise)}`} className="text-[12px] text-accent hover:underline">
                    Ouvrir
                  </Link>
                )}
              </EnteteCarte>
              <CorpsCarte className="space-y-2.5 text-[13px]">
                {ficheEntreprise.site && (
                  <a
                    href={ficheEntreprise.site}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 break-all text-accent hover:underline"
                  >
                    {ficheEntreprise.site.replace(/^https?:\/\//, "").replace(/\/$/, "")} <ExternalLink aria-hidden className="size-3 shrink-0" />
                  </a>
                )}
                {ficheEntreprise.notes && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setNotesEntrepriseOuvertes((v) => !v)}
                      aria-expanded={notesEntrepriseOuvertes}
                      className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-foreground"
                    >
                      <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", notesEntrepriseOuvertes && "rotate-180")} />
                      {notesEntrepriseOuvertes ? "Masquer les notes" : "Afficher les notes"}
                    </button>
                    {notesEntrepriseOuvertes && (
                      <div className="mt-2 max-h-60 overflow-y-auto rounded-md bg-surface-2/50 p-2.5">
                        <Markdown texte={ficheEntreprise.notes} />
                      </div>
                    )}
                  </div>
                )}
              </CorpsCarte>
            </Carte>
          )}

          <Carte>
            <EnteteCarte>
              <TitreCarte>Sites où l’offre est répertoriée</TitreCarte>
            </EnteteCarte>
            <CorpsCarte>
              <LiensSources sources={o.sources} />
            </CorpsCarte>
          </Carte>

          <Carte>
            <EnteteCarte>
              <TitreCarte>Dossier de candidature</TitreCarte>
            </EnteteCarte>
            <CorpsCarte>
              <ul className="divide-y divide-border">
                <LigneDocument
                  type="cv"
                  r={o.cv}
                  doc={doc(o.cv)}
                  edition={edition("cv")}
                />
                <LigneDocument
                  type="lettre"
                  r={o.lettre}
                  doc={doc(o.lettre)}
                  edition={edition("lettre")}
                />
              </ul>
              {o.idDepot && (
                <p className="mt-2 text-[11.5px] break-all text-subtle">
                  ID : {o.idDepot}
                </p>
              )}
              {f && (
                <p className="mt-1 text-[11.5px] break-all text-subtle">
                  Fiche : {f.chemin}
                </p>
              )}
            </CorpsCarte>
          </Carte>

          <CartePiecesOffre offre={o} />

          <Historique offre={o} />
        </aside>
      </div>
    </>
  );
}
