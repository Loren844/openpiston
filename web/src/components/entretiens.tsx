// Entretiens d'une offre (v4) : date, heure, type, lieu, interlocuteurs, contacts liés, préparation, compte rendu.
// Enregistrés dans /data/suivi.json, comme le reste du suivi.
import { CalendarClock, ChevronDown, ExternalLink, Loader2, MapPin, MessageCircleQuestion, Pencil, Plus, Presentation, Trash2, UserRound, Users, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { cleEntreprise } from '@shared/entreprises';
import { LIBELLES_ENTRETIEN, TYPES_ENTRETIEN, type Contact, type Entretien, type Offre, type TypeEntretien } from '@shared/types';
import { useActionQuestion, useContacts, useModifierSuivi, useQuestions } from '@/lib/api';
import { urlBriefing } from '@/lib/briefing';
import { estPosee, suggestions } from '@/lib/questions';
import { DialogueQuestion } from '@/pages/Questions';
import { aujourdhui } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DialogueContact, sousTitreContact } from './contacts';
import { Markdown } from './markdown';
import { LectureSeule, Retour } from './suivi';
import { Badge } from './ui/badge';
import { Bouton, variantesBouton } from './ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from './ui/card';
import { Champ, Liste, ZoneTexte } from './ui/input';

type Brouillon = Omit<Entretien, 'id'> & { id?: string };

const nouveau = (): Brouillon => ({ date: aujourdhui(), heure: null, type: 'visio', lieu: '', interlocuteurs: '', contactIds: [], preparation: '', compteRendu: '' });

const estUrlHttp = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

/** « mar. 15 déc. 2026 à 14:30 ». */
export function quandEntretien(e: Pick<Entretien, 'date' | 'heure'>): string {
  const d = new Date(`${e.date}T00:00:00Z`);
  const jour = Number.isNaN(d.getTime()) ? e.date : new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
  return e.heure ? `${jour} à ${e.heure}` : jour;
}

function Formulaire({
  offre,
  base,
  enCours,
  surAnnuler,
  surEnregistrer,
}: {
  offre: Offre;
  base: Brouillon;
  enCours: boolean;
  surAnnuler: () => void;
  surEnregistrer: (b: Brouillon) => void;
}) {
  const [b, setB] = useState<Brouillon>({ ...base, contactIds: base.contactIds ?? [] });
  const { data: donneesContacts } = useContacts();
  const id = useId();
  const maj = <K extends keyof Brouillon>(k: K, v: Brouillon[K]) => setB((x) => ({ ...x, [k]: v }));
  const etiquette = 'mb-1 block text-[12px] font-medium text-muted';

  const tousContacts = donneesContacts?.contacts ?? [];
  const selectionIds = b.contactIds ?? [];
  const selectionnes = selectionIds.map((cid) => tousContacts.find((c) => c.id === cid)).filter((c): c is Contact => !!c);
  const cleOffre = offre.cleEntreprise ?? (offre.entreprise ? cleEntreprise(offre.entreprise) : '');
  const pertinent = (c: Contact) => c.offres.includes(offre.id) || (!!cleOffre && !!c.entreprise && cleEntreprise(c.entreprise) === cleOffre);
  const disponibles = tousContacts
    .filter((c) => !selectionIds.includes(c.id))
    .sort((a, b2) => Number(pertinent(b2)) - Number(pertinent(a)) || a.nom.localeCompare(b2.nom, 'fr'));

  const ajouterContactId = (cid: string) => {
    if (!cid || selectionIds.includes(cid)) return;
    maj('contactIds', [...selectionIds, cid]);
  };
  const retirerContactId = (cid: string) => {
    maj(
      'contactIds',
      selectionIds.filter((x) => x !== cid),
    );
  };

  return (
    <form
      className="grid gap-3 rounded-lg border border-border bg-surface-2/50 p-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        surEnregistrer(b);
      }}
    >
      <div>
        <label htmlFor={`${id}-date`} className={etiquette}>
          Date
        </label>
        <Champ id={`${id}-date`} type="date" required value={b.date} onChange={(e) => maj('date', e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-heure`} className={etiquette}>
          Heure <span className="font-normal text-subtle">(facultative)</span>
        </label>
        <Champ id={`${id}-heure`} type="time" value={b.heure ?? ''} onChange={(e) => maj('heure', e.target.value || null)} />
      </div>
      <div>
        <label htmlFor={`${id}-type`} className={etiquette}>
          Type
        </label>
        <Liste id={`${id}-type`} value={b.type} onChange={(e) => maj('type', e.target.value as TypeEntretien)}>
          {TYPES_ENTRETIEN.map((t) => (
            <option key={t} value={t}>
              {LIBELLES_ENTRETIEN[t]}
            </option>
          ))}
        </Liste>
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-lieu`} className={etiquette}>
          Lieu, lien de visio ou numéro
        </label>
        <Champ id={`${id}-lieu`} maxLength={300} value={b.lieu} onChange={(e) => maj('lieu', e.target.value)} />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-qui`} className={etiquette}>
          Interlocuteurs <span className="font-normal text-subtle">(texte libre)</span>
        </label>
        <Champ id={`${id}-qui`} maxLength={300} value={b.interlocuteurs} onChange={(e) => maj('interlocuteurs', e.target.value)} placeholder="Nom, rôle" />
      </div>
      {!donneesContacts?.erreur && (
        <div className="space-y-2 sm:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${id}-contacts`} className={cn(etiquette, 'mb-0')}>
              Contacts liés <span className="font-normal text-subtle">(carnet de contacts)</span>
            </label>
            <DialogueContact
              prerempli={{ entreprise: offre.entreprise, offres: [offre.id] }}
              onEnregistre={(c) => ajouterContactId(c.id)}
              declencheur={
                <button type="button" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                  <Plus aria-hidden className="size-3.5" /> Nouveau contact
                </button>
              }
            />
          </div>
          {selectionnes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectionnes.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[12px]">
                  <UserRound aria-hidden className="size-3 text-muted" />
                  <span className="font-medium">{c.nom}</span>
                  {c.role && <span className="text-muted">({c.role})</span>}
                  <button
                    type="button"
                    aria-label={`Retirer ${c.nom}`}
                    onClick={() => retirerContactId(c.id)}
                    className="ml-0.5 rounded-full p-0.5 text-subtle hover:bg-surface-2 hover:text-foreground"
                  >
                    <X aria-hidden className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {disponibles.length > 0 && (
            <Liste
              id={`${id}-contacts`}
              value=""
              onChange={(e) => ajouterContactId(e.target.value)}
              className="h-8 text-[13px] text-muted"
            >
              <option value="">Associer un contact existant…</option>
              {disponibles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                  {sousTitreContact(c) ? ` — ${sousTitreContact(c)}` : ''}
                  {pertinent(c) ? ' ★' : ''}
                </option>
              ))}
            </Liste>
          )}
        </div>
      )}
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-prep`} className={etiquette}>
          Préparation <span className="font-normal text-subtle">(Markdown)</span>
        </label>
        <ZoneTexte id={`${id}-prep`} className="min-h-24" maxLength={20_000} value={b.preparation} onChange={(e) => maj('preparation', e.target.value)} placeholder="Questions à poser, projets à mettre en avant…" />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-cr`} className={etiquette}>
          Compte rendu <span className="font-normal text-subtle">(Markdown)</span>
        </label>
        <ZoneTexte id={`${id}-cr`} className="min-h-24" maxLength={20_000} value={b.compteRendu} onChange={(e) => maj('compteRendu', e.target.value)} placeholder="Après l’entretien : ce qui a été dit, prochaine étape…" />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-3">
        <Bouton taille="petit" variante="fantome" onClick={surAnnuler}>
          Annuler
        </Bouton>
        <Bouton taille="petit" type="submit" variante="principal" disabled={enCours || !b.date}>
          {enCours && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
        </Bouton>
      </div>
    </form>
  );
}

/** Questions de la banque utiles pour cet entretien, avec la case « posée ». */
function QuestionsEntretien({ offre, e, lectureSeule }: { offre: Offre; e: Entretien; lectureSeule: boolean }) {
  const { data } = useQuestions();
  const m = useActionQuestion();
  const [reponse, setReponse] = useState<string | null>(null);
  const liste = suggestions(data?.questions ?? [], offre, e);
  return (
    <div className="mt-2 space-y-2 rounded-md bg-surface-2/60 p-3 text-[13px]">
      {liste.length === 0 ? (
        <p className="text-subtle">
          Aucune question pour cet entretien dans la <Link to="/questions" className="text-accent hover:underline">banque de questions</Link>.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {liste.map((q) => {
            const posee = estPosee(q, offre.id, e.id);
            return (
              <li key={q.id}>
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
                    aria-label={`Posée : ${q.texte}`}
                    title={q.categorie === 'a_poser' ? 'Cochez quand vous l’avez posée' : 'Cochez si on vous l’a posée'}
                    checked={posee}
                    disabled={lectureSeule || m.isPending}
                    onChange={() => m.mutate({ action: 'posee', id: q.id, offre: offre.id, entretien: e.id, posee: !posee })}
                  />
                  <button type="button" className={cn('min-w-0 flex-1 text-left hover:underline', posee && 'text-muted')} onClick={() => setReponse((r) => (r === q.id ? null : q.id))} aria-expanded={reponse === q.id}>
                    {q.texte}
                    {q.categorie === 'a_poser' && <span className="ml-1 text-[11.5px] text-subtle">(à poser)</span>}
                    {q.entreprise && <span className="ml-1 text-[11.5px] text-accent">· {q.entreprise}</span>}
                  </button>
                </div>
                {reponse === q.id && (
                  <div className="mt-1 ml-6 border-l-2 border-border pl-3">
                    {q.reponse ? <Markdown texte={q.reponse} sautsDeLigne /> : <p className="text-subtle italic">Pas encore de réponse préparée.</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!lectureSeule && (
        <DialogueQuestion
          prerempli={{ entreprise: offre.entreprise, typesEntretien: [e.type] }}
          declencheur={
            <button type="button" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
              <Plus aria-hidden className="size-3.5" /> Noter une question pour cette entreprise
            </button>
          }
        />
      )}
      {m.error && <p className="text-[12px] text-danger-fg">{m.error.message}</p>}
    </div>
  );
}

function LigneEntretien({ offre, e, lectureSeule, modifier, supprimer }: { offre: Offre; e: Entretien; lectureSeule: boolean; modifier: () => void; supprimer: () => void }) {
  const [details, setDetails] = useState(false);
  const [questions, setQuestions] = useState(false);
  const { data } = useQuestions();
  const { data: donneesContacts } = useContacts();
  const nbQuestions = suggestions(data?.questions ?? [], offre, e).length;
  const nbPosees = (data?.questions ?? []).filter((q) => estPosee(q, offre.id, e.id)).length;
  const contactsLies = (e.contactIds ?? [])
    .map((cid) => donneesContacts?.contacts.find((c) => c.id === cid))
    .filter((c): c is Contact => !!c);
  const [confirmer, setConfirmer] = useState(false);
  const passe = e.date < aujourdhui();
  const contenu = !!(e.preparation || e.compteRendu);
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn('text-[13.5px] font-medium', passe && 'text-muted')}>
            {quandEntretien(e)} <Badge className="ml-1 align-middle">{LIBELLES_ENTRETIEN[e.type]}</Badge>
            {passe && !e.compteRendu && (
              <Badge ton="attention" className="ml-1 align-middle">
                compte rendu à écrire
              </Badge>
            )}
          </p>
          {e.lieu && (
            <p className="mt-0.5 flex items-center gap-1 text-[12.5px] break-all text-muted">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              {estUrlHttp(e.lieu) ? (
                <a href={e.lieu.trim()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent hover:underline">
                  {e.lieu.trim()} <ExternalLink aria-hidden className="size-3 shrink-0" />
                </a>
              ) : (
                e.lieu
              )}
            </p>
          )}
          {e.interlocuteurs && (
            <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted">
              <Users aria-hidden className="size-3.5 shrink-0" /> {e.interlocuteurs}
            </p>
          )}
          {contactsLies.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {contactsLies.map((c) => (
                <Link
                  key={c.id}
                  to={`/contacts?c=${c.id}`}
                  title={[sousTitreContact(c), c.email, c.telephone].filter(Boolean).join(' · ') || undefined}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2/60 px-2 py-0.5 text-[12px] text-foreground transition-colors hover:border-border-strong hover:text-accent"
                >
                  <UserRound aria-hidden className="size-3 text-muted" />
                  <span className="font-medium">{c.nom}</span>
                  {c.role && <span className="text-muted">· {c.role}</span>}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Link
            to={urlBriefing(offre.id, e.id)}
            className={variantesBouton({ variante: 'secondaire', taille: 'petit' })}
            title="Ouvrir la vue Briefing tout-en-un pour cet entretien"
          >
            <Presentation aria-hidden /> Briefing
          </Link>
          {!lectureSeule && (
            <>
              <Bouton taille="iconePetit" variante="fantome" aria-label="Modifier l’entretien" onClick={modifier}>
                <Pencil aria-hidden />
              </Bouton>
              {confirmer ? (
                <>
                  <Bouton taille="petit" variante="fantome" onClick={() => setConfirmer(false)}>
                    Garder
                  </Bouton>
                  <Bouton taille="petit" className="border border-danger-fg/30 bg-danger-bg text-danger-fg" onClick={supprimer}>
                    Supprimer
                  </Bouton>
                </>
              ) : (
                <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer l’entretien" onClick={() => setConfirmer(true)}>
                  <Trash2 aria-hidden />
                </Bouton>
              )}
            </>
          )}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4">
        {contenu && (
          <button type="button" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline" aria-expanded={details} onClick={() => setDetails((d) => !d)}>
            <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', details && 'rotate-180')} />
            {details ? 'Masquer' : 'Afficher'} préparation et compte rendu
          </button>
        )}
        <button type="button" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline" aria-expanded={questions} onClick={() => setQuestions((d) => !d)}>
          <MessageCircleQuestion aria-hidden className="size-3.5" />
          Questions ({nbQuestions}){nbPosees > 0 && `, ${nbPosees} posée${nbPosees > 1 ? 's' : ''}`}
        </button>
      </div>
      {questions && <QuestionsEntretien offre={offre} e={e} lectureSeule={lectureSeule} />}
      {details && (
        <div className="mt-2 space-y-3 rounded-md bg-surface-2/60 p-3 text-[13px]">
          <div>
            <p className="mb-1 text-[12px] font-medium text-muted">Préparation</p>
            {e.preparation ? <Markdown texte={e.preparation} sautsDeLigne /> : <p className="text-subtle italic">non indiqué</p>}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-medium text-muted">Compte rendu</p>
            {e.compteRendu ? <Markdown texte={e.compteRendu} sautsDeLigne /> : <p className="text-subtle italic">non indiqué</p>}
          </div>
        </div>
      )}
    </li>
  );
}

export function CarteEntretiens({ offre, lectureSeule }: { offre: Offre; lectureSeule: boolean }) {
  const m = useModifierSuivi(offre.id);
  const [edition, setEdition] = useState<'nouveau' | string | null>(null);
  const entretiens = offre.suivi.entretiens;
  const enregistrer = (b: Brouillon) =>
    m.mutate(
      { entretien: { action: 'enregistrer', entretien: { ...b, heure: b.heure || null, contactIds: b.contactIds?.length ? b.contactIds : undefined } } },
      { onSuccess: () => setEdition(null) },
    );

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <CalendarClock aria-hidden className="size-4" /> Entretiens
        </TitreCarte>
        {!lectureSeule && edition === null && (
          <Bouton taille="petit" onClick={() => setEdition('nouveau')}>
            <Plus aria-hidden /> Ajouter
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {lectureSeule && <LectureSeule />}
        {edition === 'nouveau' && <Formulaire offre={offre} base={nouveau()} enCours={m.isPending} surAnnuler={() => setEdition(null)} surEnregistrer={enregistrer} />}
        {entretiens.length > 0 ? (
          <ul className="divide-y divide-border">
            {entretiens.map((e) =>
              edition === e.id ? (
                <li key={e.id} className="py-3 first:pt-0">
                  <Formulaire offre={offre} base={e} enCours={m.isPending} surAnnuler={() => setEdition(null)} surEnregistrer={enregistrer} />
                </li>
              ) : (
                <LigneEntretien
                  key={e.id}
                  offre={offre}
                  e={e}
                  lectureSeule={lectureSeule}
                  modifier={() => setEdition(e.id)}
                  supprimer={() => m.mutate({ entretien: { action: 'supprimer', id: e.id } })}
                />
              ),
            )}
          </ul>
        ) : (
          edition !== 'nouveau' && <p className="text-[12.5px] text-subtle">Aucun entretien. Ajoutez-le dès qu’il est fixé : il apparaît dans l’agenda et dans l’export calendrier.</p>
        )}
        <Retour erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}
