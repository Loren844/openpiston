import { AlertCircle, ArrowRight, BellRing, CalendarDays, FileQuestion, Hourglass, Inbox, ListChecks, Mail, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BadgesCible } from '@/components/badges';
import { EtatVide } from '@/components/etat-vide';
import { AvecTableau, BarresHorizontales, Colonnes, TableauSimple } from '@/components/graphiques';
import { EntetePage } from '@/components/layout';
import { PastilleStatut } from '@/components/statut';
import { Badge } from '@/components/ui/badge';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Squelette } from '@/components/ui/skeleton';
import { evenementsAgenda, sectionsAgenda } from '@/lib/agenda';
import { useContacts, useDonnees, useMails, useModifierSuiviOffre } from '@/lib/api';
import { LigneAgenda } from './Agenda';
import { aujourdhui, dateFr, dateHeureFr, pluriel, pourcentage } from '@/lib/format';
import { activiteParSemaine, compteurs, entonnoir } from '@/lib/indicateurs';
import { candidaturesDormantes, lireSeuilDormante } from '@/lib/suivi';
import { enregistrerNavigationOffres } from '@/lib/triage';

function Tuile({ libelle, valeur, detail, href }: { libelle: string; valeur: number; detail?: string; href?: string }) {
  const contenu = (
    <>
      <p className="text-[13px] text-muted">{libelle}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{valeur}</p>
      {detail && <p className="mt-0.5 text-[12px] text-subtle">{detail}</p>}
    </>
  );
  return href ? (
    <Link to={href} className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-xs transition-colors hover:border-border-strong">
      {contenu}
    </Link>
  ) : (
    <div className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-xs">{contenu}</div>
  );
}

export function PageVueEnsemble() {
  const { data, isPending, error } = useDonnees();
  const contacts = useContacts();
  const mails = useMails();
  const modifierSuivi = useModifierSuiviOffre();

  if (isPending)
    return (
      <div className="space-y-6">
        <Squelette className="h-7 w-56" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Squelette key={i} className="h-24" />
          ))}
        </div>
        <Squelette className="h-64" />
      </div>
    );
  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger les données">{error.message}</EtatVide>;

  const offres = data.offres;
  if (offres.length === 0)
    return (
      <>
        <EntetePage titre="Vue d’ensemble" />
        <EtatVide icone={Inbox} titre="Aucune offre pour l’instant">
          Le journal <code>offres/envoyees.md</code> est vide ou absent. Les offres apparaîtront ici dès le prochain digest.
        </EtatVide>
      </>
    );

  const c = compteurs(offres);
  const etapes = entonnoir(c).map((e) => ({ ...e, etiquette: `${e.n} · ${pourcentage(e.n, c.vues)}` }));
  const activite = activiteParSemaine(offres);
  const prioritaires = offres.filter((o) => o.classification.cible || (o.classification.type === 'grand_groupe' && o.statut !== 'ecartee'));
  const nouvelles = offres.filter((o) => o.statut === 'nouvelle');
  const recentes = offres.filter((o) => o.statut !== 'ecartee').slice(0, 6);
  const agenda = sectionsAgenda(evenementsAgenda(offres, contacts.data?.contacts));
  const cetteSemaine = [...agenda.enRetard, ...agenda.aujourdhui, ...agenda.semaine];
  const seuilDormante = lireSeuilDormante();
  const dormantes = candidaturesDormantes(offres, seuilDormante);
  const mailsActifs = (mails.data?.mails ?? []).filter((m) => !m.ignore);
  const mailsNonLus = mailsActifs.filter((m) => !m.lu);
  const mailsARattacher = mailsActifs.filter((m) => !m.rattachement || m.rattachement.confiance === 'suggestion');
  const mailsAttention = mailsNonLus.length > 0 ? mailsNonLus : mailsARattacher;
  const lectureSeule = data.etatSuivi.lectureSeule;
  const jour = aujourdhui();

  return (
    <>
      <EntetePage
        titre="Vue d’ensemble"
        description={`${pluriel(offres.length, 'offre')} lue${offres.length > 1 ? 's' : ''} dans le dépôt · mis à jour le ${dateFr(data.luLe.slice(0, 10))}`}
        actions={
          nouvelles.length > 0 && (
            <Link to="/offres/triage" className={variantesBouton({ variante: 'principal', taille: 'petit' })}>
              <ListChecks aria-hidden /> Trier les nouvelles ({nouvelles.length})
            </Link>
          )
        }
      />

      <section aria-label="Compteurs" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tuile libelle="Offres vues" valeur={c.vues} detail={`dont ${c.ecartees} écartée${c.ecartees > 1 ? 's' : ''}`} href="/offres?ecartees=1" />
        <Tuile libelle="Retenues" valeur={c.retenues} href="/offres" />
        <Tuile libelle="Candidatures faites" valeur={c.postulees} href="/candidatures" />
        <Tuile libelle="Entretiens" valeur={c.entretiens} />
        <Tuile libelle="Refus" valeur={c.refus} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Carte>
          <EnteteCarte>
            <div>
              <TitreCarte>Entonnoir</TitreCarte>
              <p className="mt-0.5 text-[12px] text-muted">Étape la plus avancée atteinte, en part des offres vues</p>
            </div>
          </EnteteCarte>
          <CorpsCarte>
            <AvecTableau
              titre="entonnoir"
              graphique={<BarresHorizontales donnees={etapes} cle="etape" valeur="n" cleEtiquette="etiquette" infobulle={(l, v) => <><strong className="font-medium">{l}</strong> : {v} ({pourcentage(v, c.vues)} des vues)</>} />}
              tableau={<TableauSimple colonnes={['Étape', 'Offres', 'Part des vues']} lignes={etapes.map((e) => [e.etape, e.n, pourcentage(e.n, c.vues)])} />}
            />
          </CorpsCarte>
        </Carte>

        <Carte>
          <EnteteCarte>
            <div>
              <TitreCarte>Activité par semaine</TitreCarte>
              <p className="mt-0.5 text-[12px] text-muted">Offres vues (date du digest), 12 dernières semaines</p>
            </div>
          </EnteteCarte>
          <CorpsCarte>
            <AvecTableau
              titre="activité par semaine"
              graphique={
                <Colonnes
                  donnees={activite.donnees}
                  cle="semaine"
                  valeur="vues"
                  formatAxe={(s) => dateFr(s, true) ?? s}
                  infobulle={(s, v) => <>Semaine du {dateFr(s, true)} : <strong className="font-medium">{pluriel(v, 'offre vue', 'offres vues')}</strong></>}
                />
              }
              tableau={<TableauSimple colonnes={['Semaine du', 'Offres vues']} lignes={activite.donnees.map((d) => [dateFr(d.semaine) ?? d.semaine, d.vues])} />}
            />
            {(activite.horsPeriode > 0 || activite.sansDate > 0) && (
              <p className="mt-2 text-[12px] text-subtle">
                {activite.horsPeriode > 0 && `${pluriel(activite.horsPeriode, 'offre')} plus ancienne${activite.horsPeriode > 1 ? 's' : ''} non affichée${activite.horsPeriode > 1 ? 's' : ''}. `}
                {activite.sansDate > 0 && `${pluriel(activite.sansDate, 'offre')} sans date.`}
              </p>
            )}
            <p className="mt-2 text-[12px] text-subtle">
              Candidatures par semaine et délais :{' '}
              <Link to="/statistiques" className="text-accent hover:underline">
                statistiques
              </Link>
              .
            </p>
          </CorpsCarte>
        </Carte>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
        <Carte className="xl:col-span-2">
          <EnteteCarte>
            <TitreCarte>Dernières offres</TitreCarte>
            <Link to="/offres" className="inline-flex items-center gap-1 text-[13px] text-accent hover:underline">
              Toutes les offres <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </EnteteCarte>
          <ul className="divide-y divide-border border-t border-border">
            {recentes.map((o) => (
              <li key={o.id}>
                <Link
                  to={`/offres/${o.id}`}
                  onClick={() => enregistrerNavigationOffres({ ids: recentes.map((x) => x.id), retour: '/' })}
                  className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{o.poste ?? 'Poste non indiqué'}</p>
                    <p className="truncate text-[12.5px] text-muted">
                      {o.entreprise ?? 'Entreprise non indiquée'}
                      {o.ville ? ` · ${o.ville}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <div className="flex gap-1">
                      <BadgesCible classification={o.classification} compact />
                    </div>
                    <PastilleStatut statut={o.statut} className="shrink-0 sm:w-36" />
                    <span className="hidden w-20 shrink-0 text-right text-[12px] text-subtle tabular-nums md:block">{dateFr(o.dateDigest ?? o.fiche?.date, true) ?? '—'}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Carte>

        <div className="min-w-0 space-y-6">
          {mailsAttention.length > 0 && (
            <Carte>
              <EnteteCarte>
                <TitreCarte className="flex items-center gap-1.5">
                  <Mail aria-hidden className="size-4 text-accent" />
                  Messages
                  {mailsNonLus.length > 0 && <Badge ton="accent">{pluriel(mailsNonLus.length, 'non lu')}</Badge>}
                  {mailsARattacher.length > 0 && <Badge ton="attention">{mailsARattacher.length} à rattacher</Badge>}
                </TitreCarte>
                <Link to="/messages" className="text-[13px] text-accent hover:underline">
                  Ouvrir
                </Link>
              </EnteteCarte>
              <CorpsCarte>
                <ul className="-my-1.5 divide-y divide-border">
                  {mailsAttention.slice(0, 4).map((m) => (
                    <li key={m.id} className="py-2">
                      <Link to={`/messages?m=${m.id}#${m.id}`} className="block space-y-0.5 hover:underline">
                        <p className="truncate text-[13px] font-medium">{m.objet}</p>
                        <p className="flex items-center justify-between gap-2 text-[12px] text-muted">
                          <span className="truncate">{m.expediteurNom ?? m.expediteurEmail}</span>
                          <span className="shrink-0 text-[11px] text-subtle tabular-nums">{dateHeureFr(m.date)}</span>
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CorpsCarte>
            </Carte>
          )}

          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <CalendarDays aria-hidden className="size-4" /> À faire cette semaine
              </TitreCarte>
              <Link to="/agenda" className="text-[13px] text-accent hover:underline">
                Agenda
              </Link>
            </EnteteCarte>
            <CorpsCarte>
              {cetteSemaine.length === 0 ? (
                <p className="text-[13px] text-muted">Aucun entretien ni relance dans les 7 prochains jours.</p>
              ) : (
                <ul className="-my-2 divide-y divide-border">
                  {cetteSemaine.slice(0, 8).map((e) => (
                    <LigneAgenda key={e.cle} e={e} avecDate />
                  ))}
                </ul>
              )}
              {cetteSemaine.length > 8 && (
                <Link to="/agenda" className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                  {pluriel(cetteSemaine.length - 8, 'autre')} <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              )}
            </CorpsCarte>
          </Carte>

          {dormantes.length > 0 && (
            <Carte>
              <EnteteCarte>
                <TitreCarte className="flex items-center gap-1.5">
                  <Hourglass aria-hidden className="size-4 text-warning-fg" /> Sans réponse ({dormantes.length})
                </TitreCarte>
                <Link to="/candidatures" className="text-[13px] text-accent hover:underline">
                  Candidatures
                </Link>
              </EnteteCarte>
              <CorpsCarte>
                <p className="mb-2 text-[12px] text-muted">Sans activité ni relance prévue depuis {seuilDormante} jours ou plus.</p>
                <ul className="-my-1 divide-y divide-border">
                  {dormantes.slice(0, 5).map(({ offre: o, jours }) => (
                    <li key={o.id} className="space-y-1.5 py-2 text-[13px]">
                      <div className="flex items-baseline justify-between gap-2">
                        <Link to={`/offres/${o.id}`} className="min-w-0 truncate hover:underline">
                          <span className="font-medium">{o.entreprise ?? 'Entreprise non indiquée'}</span>{' '}
                          <span className="text-muted">— {o.poste}</span>
                        </Link>
                        <span className="shrink-0 text-[12px] font-medium text-warning-fg tabular-nums">{jours} j</span>
                      </div>
                      {!lectureSeule && (
                        <div className="flex flex-wrap gap-1.5">
                          <Bouton
                            taille="petit"
                            variante="secondaire"
                            className="h-6 px-2 text-[11.5px]"
                            disabled={modifierSuivi.isPending}
                            onClick={() => modifierSuivi.mutate({ id: o.id, patch: { relance: jour } })}
                          >
                            <BellRing aria-hidden className="size-3" /> Relancer
                          </Bouton>
                          <Bouton
                            taille="petit"
                            variante="fantome"
                            className="h-6 px-2 text-[11.5px]"
                            disabled={modifierSuivi.isPending}
                            onClick={() => modifierSuivi.mutate({ id: o.id, patch: { statut: 'refus', motifCloture: 'sans_reponse' } })}
                          >
                            Clôturer
                          </Bouton>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {dormantes.length > 5 && (
                  <Link to="/candidatures" className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                    {pluriel(dormantes.length - 5, 'autre')} <ArrowRight aria-hidden className="size-3.5" />
                  </Link>
                )}
              </CorpsCarte>
            </Carte>
          )}

          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <Star aria-hidden className="size-4 text-accent" /> Cibles prioritaires
              </TitreCarte>
            </EnteteCarte>
            <CorpsCarte>
              {prioritaires.length === 0 ? (
                <p className="text-[13px] text-muted">Aucune offre de vos cibles prioritaires ni de grand groupe en cours.</p>
              ) : (
                <ul className="space-y-2">
                  {prioritaires.slice(0, 6).map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-2">
                      <Link to={`/offres/${o.id}`} className="min-w-0 truncate text-[13px] hover:underline">
                        <span className="font-medium">{o.entreprise}</span> <span className="text-muted">— {o.poste}</span>
                      </Link>
                      <PastilleStatut statut={o.statut} className="shrink-0 text-[12px]" />
                    </li>
                  ))}
                </ul>
              )}
            </CorpsCarte>
          </Carte>

          <Carte>
            <EnteteCarte>
              <TitreCarte>Lecture du dépôt</TitreCarte>
            </EnteteCarte>
            <CorpsCarte className="space-y-3 text-[13px]">
              <p className="text-muted">
                {pluriel(data.documents.length, 'document')} (CV et lettres) ·{' '}
                {pluriel(offres.filter((o) => o.fiche).length, 'fiche')} d’offre
              </p>
              {data.documentsNonRattaches.length > 0 && (
                <div className="flex gap-2 rounded-md bg-warning-bg p-2.5 text-warning-fg">
                  <FileQuestion aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">{pluriel(data.documentsNonRattaches.length, 'document non rattaché', 'documents non rattachés')}</p>
                    <ul className="mt-1 space-y-0.5">
                      {data.documentsNonRattaches.map((id) => (
                        <li key={id} className="break-all">{data.documents.find((d) => d.id === id)?.nom}</li>
                      ))}
                    </ul>
                    <p className="mt-1 opacity-80">Rattachez-les depuis la page de l’offre (Dossier de candidature → Modifier).</p>
                  </div>
                </div>
              )}
              {data.avertissements.length === 0 ? (
                <p className="text-ok-fg">Aucun problème de format détecté.</p>
              ) : (
                <details className="group">
                  <summary className="cursor-pointer text-warning-fg">{pluriel(data.avertissements.length, 'avertissement')} de lecture</summary>
                  <ul className="mt-2 space-y-1.5">
                    {data.avertissements.map((a, i) => (
                      <li key={i} className="text-muted">
                        <code className="text-[11.5px]">
                          {a.fichier}
                          {a.ligne ? `:${a.ligne}` : ''}
                        </code>{' '}
                        — {a.message}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </CorpsCarte>
          </Carte>
        </div>
      </div>
    </>
  );
}
