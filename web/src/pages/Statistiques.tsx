import { AlertCircle, BarChart3, Download } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Offre } from '@shared/types';
import { EtatVide } from '@/components/etat-vide';
import { DialogueExportDemarches } from '@/components/export-demarches';
import { AvecTableau, BarresHorizontales, Colonnes, TableauSimple } from '@/components/graphiques';
import { EntetePage } from '@/components/layout';
import { variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Squelette } from '@/components/ui/skeleton';
import { URL_EXPORT_SUIVI, useDonnees } from '@/lib/api';
import { aujourdhui, dateFr, pluriel } from '@/lib/format';
import { candidaturesParSemaine, modeTravail, repartition, repartitionClotures, synthese, tranchesDelai, typeEntreprise, type LigneRepartition } from '@/lib/statistiques';

const pct = (t: number | null) => (t === null ? '—' : `${Math.round(t * 100)} %`);
const jours = (j: number | null) => (j === null ? '—' : `${Number.isInteger(j) ? j : j.toFixed(1).replace('.', ',')} j`);
const compteEtTaux = (n: number, t: number | null) => (t === null ? '—' : `${n} (${pct(t)})`);

function Indicateur({ libelle, valeur, detail }: { libelle: string; valeur: string; detail: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-xs">
      <p className="text-[13px] text-muted">{libelle}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{valeur}</p>
      <p className="mt-0.5 text-[12px] text-subtle">{detail}</p>
    </div>
  );
}

function Bloc({ titre, sousTitre, children }: { titre: string; sousTitre: string; children: ReactNode }) {
  return (
    <Carte>
      <EnteteCarte>
        <div>
          <TitreCarte>{titre}</TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">{sousTitre}</p>
        </div>
      </EnteteCarte>
      <CorpsCarte>{children}</CorpsCarte>
    </Carte>
  );
}

/** Barres « offres vues » par catégorie, avec candidatures et conversion (réponses, entretiens) en infobulle et en tableau. */
function Repartition({ titre, lignes, max = 8, largeurAxe }: { titre: string; lignes: LigneRepartition[]; max?: number; largeurAxe?: number }) {
  const visibles = lignes.slice(0, max);
  const reste = lignes.slice(max);
  const aDesEntretiens = visibles.some((l) => l.entretiens > 0);
  const donnees = visibles.map((l) => ({
    cle: l.cle,
    vues: l.vues,
    etiquette: l.entretiens > 0 ? `${l.vues} · ${l.postulees} env. · ${l.entretiens} entr.` : `${l.vues} · ${l.postulees} env.`,
  }));
  return (
    <>
      <AvecTableau
        titre={titre}
        graphique={
          <BarresHorizontales
            donnees={donnees}
            cle="cle"
            valeur="vues"
            cleEtiquette="etiquette"
            largeurAxe={largeurAxe}
            margeDroite={aDesEntretiens ? 128 : 88}
            infobulle={(l, v) => {
              const ligne = lignes.find((x) => x.cle === l);
              const p = ligne?.postulees ?? 0;
              return (
                <div className="space-y-0.5">
                  <div>
                    <strong className="font-medium">{l}</strong> : {pluriel(v, 'offre')}, {pluriel(p, 'candidature')}
                  </div>
                  {ligne && p > 0 && (
                    <div className="text-muted">
                      {pluriel(ligne.reponses, 'réponse')} ({pct(ligne.tauxReponse)}) · {pluriel(ligne.entretiens, 'entretien')} ({pct(ligne.tauxEntretien)})
                    </div>
                  )}
                </div>
              );
            }}
          />
        }
        tableau={
          <TableauSimple
            colonnes={[titre, 'Offres', 'Candidatures', 'Réponses', 'Entretiens']}
            lignes={lignes.map((l) => [l.cle, l.vues, l.postulees, compteEtTaux(l.reponses, l.tauxReponse), compteEtTaux(l.entretiens, l.tauxEntretien)])}
          />
        }
      />
      {reste.length > 0 && <p className="mt-2 text-[12px] text-subtle">Et {pluriel(reste.length, 'autre')} (voir le tableau).</p>}
    </>
  );
}

export function PageStatistiques() {
  const { data, isPending, error } = useDonnees();
  if (isPending)
    return (
      <div className="space-y-6">
        <Squelette className="h-7 w-56" />
        <Squelette className="h-24" />
        <Squelette className="h-72" />
      </div>
    );
  if (error) return <EtatVide icone={AlertCircle} titre="Impossible de charger les données">{error.message}</EtatVide>;

  const offres: Offre[] = data.offres;
  const s = synthese(offres);
  const jour = aujourdhui();
  const parSemaine = candidaturesParSemaine(offres, jour);
  const tranches = tranchesDelai(offres);
  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <DialogueExportDemarches offres={offres} />
      <a href={URL_EXPORT_SUIVI} download className={variantesBouton({ variante: 'secondaire', taille: 'petit' })}>
        <Download aria-hidden /> Exporter le suivi (JSON)
      </a>
    </div>
  );

  if (s.suivies === 0)
    return (
      <>
        <EntetePage titre="Statistiques" />
        <EtatVide icone={BarChart3} titre="Pas encore de données">
          Les statistiques apparaîtront avec les premières offres du digest.
        </EtatVide>
      </>
    );

  return (
    <>
      <EntetePage
        titre="Statistiques"
        description="Calculées sur les offres hors écartées. Les délais n’utilisent que les candidatures datées dans le dashboard."
        actions={actions}
      />

      <section aria-label="Indicateurs" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Indicateur libelle="Taux de candidature" valeur={pct(s.tauxCandidature)} detail={`${s.postulees} envoyées sur ${pluriel(s.retenues, 'retenue')}`} />
        <Indicateur libelle="Taux de réponse" valeur={pct(s.tauxReponse)} detail={`${pluriel(s.reponses, 'réponse')} (entretien, offre, refus) sur ${s.postulees}`} />
        <Indicateur libelle="Taux d’entretien" valeur={pct(s.tauxEntretien)} detail={`${pluriel(s.entretiens, 'entretien')} sur ${s.postulees}`} />
        <Indicateur
          libelle="Publication → candidature"
          valeur={jours(s.delaiPublicationCandidature.mediane)}
          detail={s.delaiPublicationCandidature.n ? `médiane sur ${pluriel(s.delaiPublicationCandidature.n, 'candidature')}` : 'aucune candidature datée avec date de publication'}
        />
        <Indicateur
          libelle="Candidature → réponse"
          valeur={jours(s.delaiReponse.mediane)}
          detail={s.delaiReponse.n ? `médiane sur ${pluriel(s.delaiReponse.n, 'réponse')}` : 'aucune réponse enregistrée après une candidature datée'}
        />
      </section>
      {s.postulees > s.postuleesDatees && (
        <p className="mt-2 text-[12px] text-subtle">
          {pluriel(s.postulees - s.postuleesDatees, 'candidature')} sans date d’envoi (statut venu du dépôt) : comptée{s.postulees - s.postuleesDatees > 1 ? 's' : ''} dans les taux, pas
          dans les délais ni par semaine. Ajoutez la date sur la page de l’offre.
        </p>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Bloc titre="Candidatures par semaine" sousTitre="Date d’envoi, 12 dernières semaines">
          <AvecTableau
            titre="candidatures par semaine"
            graphique={
              <Colonnes
                donnees={parSemaine}
                cle="semaine"
                valeur="candidatures"
                formatAxe={(v) => dateFr(v, true) ?? v}
                infobulle={(v, n) => (
                  <>
                    Semaine du {dateFr(v, true)} : <strong className="font-medium">{pluriel(n, 'candidature')}</strong>
                  </>
                )}
              />
            }
            tableau={<TableauSimple colonnes={['Semaine du', 'Candidatures']} lignes={parSemaine.map((d) => [dateFr(d.semaine) ?? d.semaine, d.candidatures])} />}
          />
        </Bloc>

        <Bloc titre="Délai entre publication et candidature" sousTitre="Candidatures datées dont l’annonce indique sa date de publication">
          <AvecTableau
            titre="délai entre publication et candidature"
            graphique={
              <Colonnes
                donnees={tranches}
                cle="tranche"
                valeur="candidatures"
                formatAxe={(v) => v}
                infobulle={(v, n) => (
                  <>
                    {v} : <strong className="font-medium">{pluriel(n, 'candidature')}</strong>
                  </>
                )}
              />
            }
            tableau={<TableauSimple colonnes={['Délai', 'Candidatures']} lignes={tranches.map((t) => [t.tranche, t.candidatures])} />}
          />
        </Bloc>

        <Bloc titre="Par site" sousTitre="Offres · candidatures et conversion (une offre peut être sur plusieurs sites)">
          <Repartition titre="Site" lignes={repartition(offres, (o) => o.sources.map((x) => x.site))} largeurAxe={150} />
        </Bloc>

        <Bloc titre="Par type d’entreprise" sousTitre="Offres · candidatures et conversion (classement : fiche ou data/entreprises.json)">
          <Repartition titre="Type" lignes={repartition(offres, (o) => [typeEntreprise(o)])} largeurAxe={115} />
        </Bloc>

        <Bloc titre="Par mode de travail" sousTitre="Offres · candidatures et conversion (présentiel, hybride, télétravail)">
          <Repartition titre="Mode de travail" lignes={repartition(offres, (o) => [modeTravail(o)])} largeurAxe={115} />
        </Bloc>

        <Bloc titre="Par ville" sousTitre="Offres · candidatures et conversion">
          <Repartition titre="Ville" lignes={repartition(offres, (o) => (o.ville ? [o.ville] : []))} largeurAxe={130} />
        </Bloc>

        <Bloc titre="Par contrat" sousTitre="Offres · candidatures et conversion (contrat tel qu’écrit dans le journal)">
          <Repartition titre="Contrat" lignes={repartition(offres, (o) => (o.contrat ? [o.contrat] : []))} />
        </Bloc>

        {s.refus > 0 && (() => {
          const clotures = repartitionClotures(offres);
          const donneesClotures = clotures.map((c) => ({ cle: c.cle, n: c.n, etiquette: `${c.n}` }));
          return (
            <Bloc titre="Motifs de clôture (refus)" sousTitre="Répartition des motifs renseignés sur les candidatures refusées ou clôturées">
              <AvecTableau
                titre="motifs de clôture"
                graphique={
                  <BarresHorizontales
                    donnees={donneesClotures}
                    cle="cle"
                    valeur="n"
                    cleEtiquette="etiquette"
                    largeurAxe={160}
                    margeDroite={48}
                    infobulle={(l, v) => (
                      <>
                        <strong className="font-medium">{l}</strong> : {pluriel(v, 'refus', 'refus')}
                      </>
                    )}
                  />
                }
                tableau={<TableauSimple colonnes={['Motif', 'Refus']} lignes={clotures.map((c) => [c.cle, c.n])} />}
              />
            </Bloc>
          );
        })()}
      </div>

      <p className="mt-6 text-[12px] text-subtle">
        Le suivi est enregistré dans <code>/data/suivi.json</code>, avec une copie quotidienne dans <code>/data/sauvegardes</code> (30 jours).{' '}
        {data.etatSuivi.nbSuivies > 0 && `${pluriel(data.etatSuivi.nbSuivies, 'offre suivie', 'offres suivies')}.`}
      </p>
    </>
  );
}
