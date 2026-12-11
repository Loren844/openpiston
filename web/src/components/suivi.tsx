// Composants de suivi : statut, dates, relance, motif de clôture, notes, historique, checklist avant envoi.
// Tout est enregistré dans /data/suivi.json. Rien n'est jamais envoyé à un recruteur.
import { BellRing, Check, CheckCircle2, ClipboardCheck, History, Hourglass, Lock, NotebookPen, RotateCcw, Send } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  CHECKLIST,
  LIBELLES_MOTIF_CLOTURE,
  MOTIFS_CLOTURE,
  STATUTS,
  type EvenementSuivi,
  type MotifCloture,
  type Offre,
  type PatchSuivi,
  type PointChecklist,
} from '@shared/types';
import { useModifierSuivi } from '@/lib/api';
import { ajouterJours, aujourdhui, dateFr, dateHeureFr } from '@/lib/format';
import { COULEUR_STATUT, etapeAtteinte, libelleStatut } from '@/lib/statuts';
import { candidatureBloquee, etatRelance, joursSansReponse, lireSeuilDormante, nbCoches } from '@/lib/suivi';
import { cn } from '@/lib/utils';
import { PastilleStatut } from './statut';
import { Badge } from './ui/badge';
import { Bouton } from './ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from './ui/card';
import { Champ, Liste, ZoneTexte } from './ui/input';

/** Message d'erreur ou de confirmation sous un contrôle. */
export function Retour({ erreur, ok }: { erreur?: Error | null; ok?: ReactNode }) {
  if (erreur) return <p role="alert" className="mt-1.5 text-[12px] text-danger-fg">{erreur.message}</p>;
  if (ok) return <p role="status" className="mt-1.5 text-[12px] text-ok-fg">{ok}</p>;
  return null;
}

export function LectureSeule() {
  return (
    <p className="flex items-center gap-1.5 rounded-md bg-warning-bg px-2.5 py-2 text-[12px] text-warning-fg">
      <Lock aria-hidden className="size-3.5 shrink-0" /> Suivi en lecture seule : suivi.json est illisible (détails dans la vue d’ensemble).
    </p>
  );
}

export function Ligne({ libelle, htmlFor, children }: { libelle: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[12.5px] font-medium text-muted">
        {libelle}
      </label>
      {children}
    </div>
  );
}

export function BadgeRelance({ relance, className }: { relance: string | null; className?: string }) {
  const etat = etatRelance(relance);
  if (!etat) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[12px] whitespace-nowrap',
        etat === 'a_venir' ? 'text-muted' : 'font-medium text-warning-fg',
        className,
      )}
    >
      <BellRing aria-hidden className="size-3.5" />
      {etat === 'en_retard' ? `Relance en retard (${dateFr(relance, true)})` : etat === 'aujourdhui' ? 'Relance aujourd’hui' : `Relance le ${dateFr(relance, true)}`}
    </span>
  );
}

/** Signale une candidature en attente ou en entretien sans activité ni relance programmée depuis `seuil` jours. */
export function BadgeDormante({ offre, seuil = lireSeuilDormante(), className }: { offre: Offre; seuil?: number; className?: string }) {
  const j = joursSansReponse(offre);
  if (j === null || j < seuil) return null;
  return (
    <Badge
      ton="attention"
      className={cn('whitespace-nowrap', className)}
      title={`Aucune activité ni relance programmée depuis ${j} jours (seuil : ${seuil} j)`}
    >
      <Hourglass aria-hidden className="size-3" /> Sans réponse · {j} j
    </Badge>
  );
}

/** Motif de clôture affiché pour une offre au statut « refus » quand il a été saisi. */
export function BadgeMotifCloture({ offre, className }: { offre: Offre; className?: string }) {
  if (offre.statut !== 'refus' || !offre.suivi.motifCloture) return null;
  return (
    <Badge ton="neutre" className={className} title={offre.suivi.detailCloture || undefined}>
      {LIBELLES_MOTIF_CLOTURE[offre.suivi.motifCloture]}
    </Badge>
  );
}

/** Statut, date de candidature, motif de clôture et relance d'une offre. */
export function CarteSuivi({ offre, lectureSeule, checklist = CHECKLIST }: { offre: Offre; lectureSeule: boolean; checklist?: PointChecklist[] }) {
  const m = useModifierSuivi(offre.id);
  const id = useId();
  const s = offre.suivi;
  const bloque = candidatureBloquee(offre, checklist);
  const jour = aujourdhui();
  const modifier = (p: PatchSuivi) => m.mutate(p);
  const envoyee = etapeAtteinte(offre.statut) >= 2;
  const seuil = lireSeuilDormante();
  const sansReponseJours = joursSansReponse(offre, jour);
  const dormante = sansReponseJours !== null && sansReponseJours >= seuil;
  const [detail, setDetail] = useState(s.detailCloture ?? '');

  useEffect(() => {
    setDetail(s.detailCloture ?? '');
  }, [offre.id, s.detailCloture]);

  const enregistrerDetail = () => {
    const propre = detail.trim();
    if (propre !== (s.detailCloture ?? '')) modifier({ detailCloture: propre });
  };

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte>Suivi</TitreCarte>
        {s.misAJour && <span className="text-[11.5px] text-subtle">modifié le {dateFr(s.misAJour.slice(0, 10), true)}</span>}
      </EnteteCarte>
      <CorpsCarte className="space-y-4">
        {lectureSeule && <LectureSeule />}
        {dormante && !lectureSeule && (
          <div className="space-y-2 rounded-lg border border-border bg-warning-bg/70 p-2.5 text-[12.5px] text-warning-fg">
            <p className="flex items-center gap-1.5 font-medium">
              <Hourglass aria-hidden className="size-3.5 shrink-0" /> Sans réponse depuis {sansReponseJours} jours
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Bouton variante="secondaire" taille="petit" className="h-7 text-[12px]" onClick={() => modifier({ relance: jour })}>
                <BellRing aria-hidden /> Programmer une relance
              </Bouton>
              <Bouton
                variante="secondaire"
                taille="petit"
                className="h-7 text-[12px]"
                onClick={() => modifier({ statut: 'refus', motifCloture: 'sans_reponse' })}
              >
                Clôturer (sans réponse)
              </Bouton>
            </div>
          </div>
        )}
        <fieldset disabled={lectureSeule} className="space-y-4">
          <Ligne libelle="Statut" htmlFor={`${id}-statut`}>
            <Liste id={`${id}-statut`} value={offre.statut} onChange={(e) => modifier({ statut: e.target.value as Offre['statut'] })}>
              {STATUTS.map((st) => (
                <option key={st} value={st} disabled={st === 'candidature_faite' && bloque && offre.statut !== st}>
                  {libelleStatut(st)}
                  {st === 'candidature_faite' && bloque ? ' — checklist à cocher' : ''}
                </option>
              ))}
            </Liste>
            {bloque && (
              <p className="text-[12px] text-muted">
                « Candidature faite » se valide depuis la{' '}
                <Link className="text-accent hover:underline" to={`/offres/${offre.id}/verification`}>
                  vérification avant envoi
                </Link>{' '}
                ({nbCoches(s, checklist)}/{checklist.length} points cochés).
              </p>
            )}
            {s.statut !== null && s.statut !== offre.statutLu && (
              <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-subtle">
                Dans le dépôt : {libelleStatut(offre.statutLu)}.
                <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline" onClick={() => modifier({ statut: null })}>
                  <RotateCcw aria-hidden className="size-3" /> Revenir au statut du dépôt
                </button>
              </p>
            )}
          </Ligne>

          {offre.statut === 'refus' && (
            <div className="space-y-2.5 rounded-lg border border-border bg-surface-2/40 p-3">
              <Ligne libelle="Motif de clôture (facultatif)" htmlFor={`${id}-cloture`}>
                <Liste
                  id={`${id}-cloture`}
                  value={s.motifCloture ?? ''}
                  onChange={(e) => modifier({ motifCloture: (e.target.value || null) as MotifCloture | null })}
                >
                  <option value="">Non précisé</option>
                  {MOTIFS_CLOTURE.map((mc) => (
                    <option key={mc} value={mc}>
                      {LIBELLES_MOTIF_CLOTURE[mc]}
                    </option>
                  ))}
                </Liste>
              </Ligne>
              <Ligne libelle="Précision (facultative)" htmlFor={`${id}-detail-cloture`}>
                <Champ
                  id={`${id}-detail-cloture`}
                  maxLength={300}
                  value={detail}
                  placeholder="Retour du recruteur, raison de l’abandon…"
                  onChange={(e) => setDetail(e.target.value)}
                  onBlur={enregistrerDetail}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      enregistrerDetail();
                    }
                  }}
                />
              </Ligne>
            </div>
          )}

          {envoyee && (
            <Ligne libelle="Candidature envoyée le" htmlFor={`${id}-date`}>
              <Champ
                id={`${id}-date`}
                type="date"
                max={jour}
                value={s.dateCandidature ?? ''}
                onChange={(e) => modifier({ dateCandidature: e.target.value || null })}
              />
              {!s.dateCandidature && <p className="text-[12px] text-subtle">Date non indiquée (statut venu du dépôt).</p>}
            </Ligne>
          )}

          <Ligne libelle="Relance prévue le" htmlFor={`${id}-relance`}>
            <div className="flex gap-2">
              <Champ id={`${id}-relance`} type="date" value={s.relance ?? ''} onChange={(e) => modifier({ relance: e.target.value || null })} />
              {s.relance && (
                <Bouton taille="normal" title="Relance faite : l’enregistrer dans l’historique et effacer la date" onClick={() => modifier({ relanceFaite: true })}>
                  <Check aria-hidden /> Faite
                </Bouton>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[7, 10, 14].map((n) => (
                <Bouton key={n} variante="fantome" taille="petit" className="h-7 text-[12px]" onClick={() => modifier({ relance: ajouterJours(jour, n) })}>
                  dans {n} jours
                </Bouton>
              ))}
              <BadgeRelance relance={s.relance} className="ml-auto" />
            </div>
          </Ligne>
        </fieldset>
        <Retour erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}

/** Notes libres, enregistrées à la demande (bouton ou Ctrl/⌘ + Entrée). */
export function CarteNotes({ offre, lectureSeule }: { offre: Offre; lectureSeule: boolean }) {
  const m = useModifierSuivi(offre.id);
  const [texte, setTexte] = useState(offre.suivi.notes);
  const [base, setBase] = useState(offre.suivi.notes);
  // Notes modifiées ailleurs (autre onglet, téléphone) : on suit, sauf si une saisie est en cours.
  useEffect(() => {
    if (texte === base) setTexte(offre.suivi.notes);
    setBase(offre.suivi.notes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offre.suivi.notes]);
  const modifie = texte !== offre.suivi.notes;
  const enregistrer = () => modifie && m.mutate({ notes: texte });
  const id = useId();

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <NotebookPen aria-hidden className="size-4" /> Notes
        </TitreCarte>
        {modifie && <span className="text-[11.5px] text-warning-fg">non enregistrées</span>}
      </EnteteCarte>
      <CorpsCarte>
        <label htmlFor={id} className="sr-only">
          Notes sur cette offre
        </label>
        <ZoneTexte
          id={id}
          value={texte}
          disabled={lectureSeule}
          placeholder="Contact, questions à poser, impressions après l’entretien…"
          onChange={(e) => setTexte(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              enregistrer();
            }
          }}
          onBlur={enregistrer}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-subtle">Enregistrées en quittant le champ, ou Ctrl + Entrée</span>
          <Bouton taille="petit" disabled={!modifie || m.isPending || lectureSeule} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </div>
        <Retour erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}

/** « relance prévue le 2026-12-20 » → « relance prévue le 20 déc. 2026 ». */
function datesEnClair(texte?: string): string {
  return (texte ?? '').replace(/\d{4}-\d{2}-\d{2}/g, (d) => dateFr(d) ?? d);
}

function libelleEvenement(e: EvenementSuivi): ReactNode {
  switch (e.type) {
    case 'statut':
      return (
        <span className="inline-flex flex-wrap items-center gap-x-1.5">
          {e.de && <span className="text-muted">{libelleStatut(e.de)} →</span>}
          {e.vers && <PastilleStatut statut={e.vers} className="text-[12.5px]" />}
          {e.texte && <span className="text-subtle">({datesEnClair(e.texte)})</span>}
        </span>
      );
    default:
      return <span className="first-letter:uppercase">{datesEnClair(e.texte)}</span>;
  }
}

/** Historique : vue dans le digest (dépôt), puis les événements saisis dans le dashboard. */
export function Historique({ offre }: { offre: Offre }) {
  const evenements = [...offre.suivi.historique].reverse();
  const vue = offre.dateDigest ?? offre.fiche?.date;
  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <History aria-hidden className="size-4" /> Historique
        </TitreCarte>
      </EnteteCarte>
      <CorpsCarte>
        <ol className="relative space-y-3 border-l border-border pl-4 text-[12.5px]">
          {evenements.map((e, i) => (
            <li key={`${e.date}-${i}`} className="relative">
              <span aria-hidden className={cn('absolute top-1.5 -left-[21px] size-2 rounded-full ring-2 ring-surface', e.vers ? COULEUR_STATUT[e.vers] : 'bg-border-strong')} />
              <p>{libelleEvenement(e)}</p>
              <p className="text-[11.5px] text-subtle">{dateHeureFr(e.date)}</p>
            </li>
          ))}
          <li className="relative">
            <span aria-hidden className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-zinc-400 ring-2 ring-surface" />
            <p>
              {offre.manuelle ? 'Ajoutée à la main dans OpenPiston' : 'Vue dans le digest'}
              {!offre.manuelle && offre.statutLu !== 'nouvelle' && (
                <span className="text-muted">
                  {' '}
                  · statut du dépôt : {libelleStatut(offre.statutLu)}
                </span>
              )}
            </p>
            <p className="text-[11.5px] text-subtle">{(offre.manuelle ? dateHeureFr(offre.manuelle.ajouteeLe) : dateFr(vue)) ?? 'date non indiquée'}</p>
          </li>
        </ol>
      </CorpsCarte>
    </Carte>
  );
}

/** Checklist avant envoi + bouton « candidature faite » (page Vérification). */
export function ChecklistEnvoi({ offre, lectureSeule, checklist = CHECKLIST }: { offre: Offre; lectureSeule: boolean; checklist?: PointChecklist[] }) {
  const m = useModifierSuivi(offre.id);
  const s = offre.suivi;
  // État local : la case change dès le clic, le serveur suit (et fait foi s'il refuse).
  const [coche, setCoche] = useState<Record<string, boolean>>(s.checklist);
  useEffect(() => setCoche(s.checklist), [s.checklist]);
  const coches = checklist.filter((c) => coche[c.id]).length;
  const complet = coches === checklist.length;
  const deja = etapeAtteinte(offre.statut) >= 2;
  const [date, setDate] = useState(aujourdhui());
  const [deplie, setDeplie] = useState(false);

  return (
    <section aria-label="Checklist avant envoi" className="rounded-xl border border-border bg-surface p-3 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
          <ClipboardCheck aria-hidden className="size-4" /> Checklist avant envoi
          <span className={cn('font-normal tabular-nums', complet ? 'text-ok-fg' : 'text-muted')}>
            {coches}/{checklist.length}
          </span>
        </h2>
        {lectureSeule && <LectureSeule />}
        {deja && (
          <button type="button" className="text-[12px] text-accent hover:underline" aria-expanded={deplie} onClick={() => setDeplie((d) => !d)}>
            {deplie ? 'Masquer la checklist' : 'Voir la checklist'}
          </button>
        )}
      </div>
      <fieldset disabled={lectureSeule || deja} hidden={deja && !deplie} className="grid gap-x-4 gap-y-1 sm:grid-cols-2 xl:grid-cols-4">
        {checklist.map((c) => (
          <label key={c.id} title={c.aide} className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-[12.5px] hover:bg-surface-2/70 has-disabled:cursor-default">
            <input
              type="checkbox"
              className="mt-0.5 size-3.5 shrink-0 accent-[var(--accent)]"
              checked={!!coche[c.id]}
              onChange={(e) => {
                const v = e.target.checked;
                setCoche((x) => ({ ...x, [c.id]: v }));
                m.mutate({ checklist: { [c.id]: v } }, { onError: () => setCoche(s.checklist) });
              }}
            />
            <span>
              <span className="font-medium">{c.libelle}</span>
              {c.aide && <span className="block text-[11.5px] text-subtle">{c.aide}</span>}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
        {deja ? (
          <p className="flex items-center gap-1.5 text-[13px] text-ok-fg">
            <CheckCircle2 aria-hidden className="size-4" />
            Candidature enregistrée{s.dateCandidature ? ` le ${dateFr(s.dateCandidature)}` : ''} · statut : {libelleStatut(offre.statut)}
          </p>
        ) : (
          <>
            <label className="flex items-center gap-2 text-[12.5px] text-muted">
              Envoyée le
              <Champ type="date" max={aujourdhui()} value={date} onChange={(e) => setDate(e.target.value)} className="h-8 w-40" disabled={lectureSeule} />
            </label>
            <Bouton
              variante="principal"
              disabled={!complet || lectureSeule || m.isPending || !date}
              onClick={() => m.mutate({ statut: 'candidature_faite', dateCandidature: date })}
              title={complet ? 'Enregistrer que vous avez envoyé la candidature' : 'Cochez d’abord tous les points de la checklist'}
            >
              <Send aria-hidden /> Candidature faite
            </Bouton>
          </>
        )}
        <p className="text-[11.5px] text-subtle sm:ml-auto">Le dashboard n’envoie rien : postulez sur le site de l’offre, puis enregistrez-le ici.</p>
      </div>
      <Retour erreur={m.error} />
    </section>
  );
}
