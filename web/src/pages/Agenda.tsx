import { AlertCircle, BellRing, Building2, CalendarDays, CalendarPlus, Code2, ExternalLink, Link2, MapPin, Presentation, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LIBELLES_ENTRETIEN, LIBELLES_STATUT_TEST, LIBELLES_TEST, type Contact } from '@shared/types';
import { DialogueAbonnementCalendrier } from '@/components/abonnement-calendrier';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Squelette } from '@/components/ui/skeleton';
import { evenementsAgenda, parJour, sectionsAgenda, type EvenementAgenda } from '@/lib/agenda';
import { URL_AGENDA_ICS, useContacts, useDonnees } from '@/lib/api';
import { urlBriefing } from '@/lib/briefing';
import { aujourdhui, pluriel } from '@/lib/format';
import { cn } from '@/lib/utils';

const FORMAT_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jourFr = (iso: string) => FORMAT_JOUR.format(new Date(`${iso}T00:00:00Z`));
const estUrlHttp = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

/** Une ligne d'agenda : entretien, test technique, relance (lien vers l'offre) ou contact à reprendre (lien vers le contact). */
export function LigneAgenda({ e, jour = aujourdhui(), avecDate = false }: { e: EvenementAgenda; jour?: string; avecDate?: boolean }) {
  const retard = e.date < jour;
  const entretien = e.entretien;
  const test = e.test;
  const testFini = test ? test.statut === 'rendu' || test.statut === 'corrige' : false;
  const { data: donneesContacts } = useContacts();
  const contactsEntretien = (entretien?.contactIds ?? [])
    .map((cid) => donneesContacts?.contacts.find((c) => c.id === cid))
    .filter((c): c is Contact => !!c);
  return (
    <li className="flex items-start gap-2.5 py-2.5 text-[13px] sm:gap-3 sm:py-2">
      <span className={cn('w-12 shrink-0 pt-px text-right text-[12px] tabular-nums', retard && !testFini ? 'font-medium text-warning-fg' : 'text-muted')}>
        {avecDate ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${e.date}T00:00:00Z`)) : (e.heure ?? 'journée')}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          {entretien ? (
            <Badge ton="accent">Entretien · {LIBELLES_ENTRETIEN[entretien.type]}</Badge>
          ) : test ? (
            <>
              <Badge ton={retard && !testFini ? 'attention' : testFini ? 'ok' : 'accent'}>
                <Code2 aria-hidden className="size-3" /> Test · {LIBELLES_TEST[test.type]}
              </Badge>
              <Badge ton={testFini ? 'ok' : retard ? 'attention' : 'neutre'}>
                {LIBELLES_STATUT_TEST[test.statut]}
                {retard && !testFini ? ' (en retard)' : ''}
              </Badge>
            </>
          ) : e.contact ? (
            <Badge ton={retard ? 'attention' : 'neutre'}>
              <UserRound aria-hidden className="size-3" /> Reprendre contact{retard ? ' (en retard)' : ''}
            </Badge>
          ) : (
            <Badge ton={retard ? 'attention' : 'neutre'}>
              <BellRing aria-hidden className="size-3" /> Relance{retard ? ' en retard' : ''}
            </Badge>
          )}
          {entretien && retard && !entretien.compteRendu && <Badge ton="attention">compte rendu à écrire</Badge>}
          {avecDate && e.heure && <span className="text-[12px] text-muted">{e.heure}</span>}
        </span>
        {e.offre && (
          <Link to={`/offres/${e.offre.id}`} className="mt-0.5 block truncate hover:underline">
            <span className="font-medium">{e.offre.entreprise ?? 'Entreprise non indiquée'}</span>{' '}
            <span className="text-muted">— {test ? test.titre : (e.offre.poste ?? 'poste non indiqué')}</span>
          </Link>
        )}
        {e.contact && (
          <Link to={`/contacts?c=${e.contact.id}`} className="mt-0.5 block truncate hover:underline">
            <span className="font-medium">{e.contact.nom}</span>
            {(e.contact.entreprise || e.contact.role) && <span className="text-muted"> — {[e.contact.role, e.contact.entreprise].filter(Boolean).join(', ')}</span>}
          </Link>
        )}
        {test?.lien && (
          <span className="mt-0.5 flex items-center gap-1 text-[12px] break-all text-muted">
            <Link2 aria-hidden className="size-3 shrink-0" />
            {estUrlHttp(test.lien) ? (
              <a href={test.lien.trim()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent hover:underline">
                {test.lien.trim()} <ExternalLink aria-hidden className="size-3 shrink-0" />
              </a>
            ) : (
              test.lien
            )}
          </span>
        )}
        {entretien?.lieu && (
          <span className="mt-0.5 flex items-center gap-1 text-[12px] break-all text-muted">
            <MapPin aria-hidden className="size-3 shrink-0" />
            {estUrlHttp(entretien.lieu) ? (
              <a href={entretien.lieu.trim()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent hover:underline">
                {entretien.lieu.trim()} <ExternalLink aria-hidden className="size-3 shrink-0" />
              </a>
            ) : (
              entretien.lieu
            )}
          </span>
        )}
        {(entretien || contactsEntretien.length > 0 || e.offre?.cleEntreprise) && (
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-subtle">
            {entretien && e.offre && (
              <Link
                to={urlBriefing(e.offre.id, entretien.id)}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                title="Ouvrir la vue Briefing d’entretien tout-en-un"
              >
                <Presentation aria-hidden className="size-3" /> Briefing
              </Link>
            )}
            {e.offre?.cleEntreprise && (
              <Link to={`/entreprises?e=${encodeURIComponent(e.offre.cleEntreprise)}`} className="inline-flex items-center gap-1 hover:text-accent hover:underline">
                <Building2 aria-hidden className="size-3" /> Fiche entreprise
              </Link>
            )}
            {contactsEntretien.map((c) => (
              <Link key={c.id} to={`/contacts?c=${c.id}`} className="inline-flex items-center gap-1 hover:text-accent hover:underline">
                <UserRound aria-hidden className="size-3" /> {c.nom}
              </Link>
            ))}
          </span>
        )}
      </span>
    </li>
  );
}

function Section({ titre, evenements, vide, tonAttention = false }: { titre: string; evenements: EvenementAgenda[]; vide?: string; tonAttention?: boolean }) {
  if (evenements.length === 0 && !vide) return null;
  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className={cn(tonAttention && 'text-warning-fg')}>
          {titre} <span className="font-normal text-muted tabular-nums">· {evenements.length}</span>
        </TitreCarte>
      </EnteteCarte>
      <CorpsCarte>
        {evenements.length === 0 ? (
          <p className="text-[12.5px] text-subtle">{vide}</p>
        ) : (
          <div className="space-y-3">
            {parJour(evenements).map(([jour, liste]) => (
              <section key={jour} aria-label={jourFr(jour)}>
                <h3 className="text-[12px] font-medium text-muted first-letter:uppercase">{jourFr(jour)}</h3>
                <ul className="divide-y divide-border">
                  {liste.map((e) => (
                    <LigneAgenda key={e.cle} e={e} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </CorpsCarte>
    </Carte>
  );
}

export function PageAgenda() {
  const { data, isPending, error } = useDonnees();
  const contacts = useContacts();
  if (isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-48" />
      </div>
    );
  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger l’agenda">{error.message}</EtatVide>;

  const tous = evenementsAgenda(data.offres, contacts.data?.contacts);
  const s = sectionsAgenda(tous);
  const aVenir = s.aujourdhui.length + s.semaine.length + s.plusTard.length;

  return (
    <>
      <EntetePage
        titre="Agenda"
        description={`Entretiens, relances et contacts à reprendre · ${pluriel(aVenir, 'événement')} à venir`}
        actions={
          <>
            <DialogueAbonnementCalendrier />
            <a href={URL_AGENDA_ICS} download className={variantesBouton({ taille: 'petit' })} title="Fichier .ics à importer dans votre calendrier">
              <CalendarPlus aria-hidden /> Exporter (.ics)
            </a>
          </>
        }
      />
      {tous.length === 0 ? (
        <EtatVide icone={CalendarDays} titre="Rien de prévu">
          Les entretiens se saisissent sur la page de l’offre, les relances dans son suivi, les prises de contact dans la page Contacts.
        </EtatVide>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Section titre="En retard" evenements={s.enRetard} tonAttention />
            <Section titre="Aujourd’hui" evenements={s.aujourdhui} vide="Rien aujourd’hui." />
            <Section titre="7 prochains jours" evenements={s.semaine} vide="Rien dans les 7 prochains jours." />
          </div>
          <div className="space-y-6">
            <Section titre="Plus tard" evenements={s.plusTard} />
            <Section titre="Entretiens passés (30 derniers jours)" evenements={s.passes} />
          </div>
        </div>
      )}
      <p className="mt-6 text-[12px] text-subtle">
        L’abonnement est un lien secret que votre téléphone relit lui-même (réseau local ou VPN) ; l’export .ics est un fichier ponctuel à importer. Dans les deux cas,
        OpenPiston ne se connecte à aucun calendrier en ligne, et chaque événement garde le même identifiant d’une version à l’autre.
      </p>
    </>
  );
}
