// Bloc « Conditions & package » sur la fiche d'une offre (/data/suivi.json).
// Tous les champs sont facultatifs ; aucune estimation ni conversion en net n'est jamais calculée.
import { CalendarClock, Loader2, Pencil, Scale, Trash2, Wallet } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Offre, PackageOffre } from '@shared/types';
import { Markdown } from '@/components/markdown';
import { LectureSeule, Retour } from '@/components/suivi';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ, ZoneTexte } from '@/components/ui/input';
import { Valeur } from '@/components/valeur';
import { useModifierSuivi } from '@/lib/api';
import { aDesConditions, formatFixeBrut, PACKAGE_VIDE } from '@/lib/comparateur';
import { ajouterJours, aujourdhui, dateFr } from '@/lib/format';

export function CartePackage({ offre, lectureSeule }: { offre: Offre; lectureSeule: boolean }) {
  const m = useModifierSuivi(offre.id);
  const id = useId();
  const actuel = offre.suivi.package ?? null;
  const renseigne = aDesConditions(offre);
  const [edition, setEdition] = useState(false);
  const [fixeTexte, setFixeTexte] = useState('');
  const [brouillon, setBrouillon] = useState<PackageOffre>(PACKAGE_VIDE);
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);

  const ouvrirEdition = () => {
    const base = actuel ?? PACKAGE_VIDE;
    setBrouillon({ ...base });
    setFixeTexte(base.fixeBrutAnnuel !== null ? String(base.fixeBrutAnnuel) : '');
    setErreurLocale(null);
    setEdition(true);
  };

  const maj = <K extends keyof PackageOffre>(k: K, v: PackageOffre[K]) => setBrouillon((b) => ({ ...b, [k]: v }));

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    setErreurLocale(null);
    let fixeBrutAnnuel: number | null = null;
    const brut = fixeTexte.replace(/[\s\u00a0\u202f€]/g, '').trim();
    if (brut) {
      const n = Number(brut);
      if (!Number.isInteger(n) || n < 0 || n > 2_000_000) {
        setErreurLocale('Salaire fixe brut annuel invalide (entier en euros attendu, ex. 45000).');
        return;
      }
      fixeBrutAnnuel = n;
    }
    m.mutate(
      {
        package: {
          ...brouillon,
          fixeBrutAnnuel,
          dateDebut: brouillon.dateDebut || null,
          dateLimiteReponse: brouillon.dateLimiteReponse || null,
        },
      },
      { onSuccess: () => setEdition(false) },
    );
  };

  const effacer = () => {
    m.mutate({ package: null }, { onSuccess: () => setEdition(false) });
  };

  const jour = aujourdhui();
  const limite = actuel?.dateLimiteReponse ?? null;
  const limiteUrgente = !!limite && limite <= ajouterJours(jour, 3);
  const etiquette = 'mb-1 block text-[12px] font-medium text-muted';

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <Wallet aria-hidden className="size-4" /> Conditions & package
        </TitreCarte>
        <div className="flex items-center gap-1.5">
          {renseigne && !edition && (
            <Link
              to={`/candidatures?vue=comparateur&ids=${encodeURIComponent(offre.id)}`}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-accent hover:bg-surface-2 hover:underline"
              title="Ouvrir cette offre dans le comparateur"
            >
              <Scale aria-hidden className="size-3.5" /> Comparer
            </Link>
          )}
          {!lectureSeule && !edition && (
            <Bouton taille="petit" onClick={ouvrirEdition}>
              <Pencil aria-hidden /> {renseigne ? 'Modifier' : 'Renseigner'}
            </Bouton>
          )}
        </div>
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {lectureSeule && <LectureSeule />}
        {edition ? (
          <form onSubmit={soumettre} className="grid gap-3 rounded-lg border border-border bg-surface-2/50 p-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-fixe`} className={etiquette}>
                Salaire fixe brut annuel (€)
              </label>
              <Champ
                id={`${id}-fixe`}
                inputMode="numeric"
                value={fixeTexte}
                onChange={(e) => setFixeTexte(e.target.value)}
                placeholder="Ex. 45000"
              />
            </div>
            <div>
              <label htmlFor={`${id}-var`} className={etiquette}>
                Variable / bonus
              </label>
              <Champ
                id={`${id}-var`}
                maxLength={200}
                value={brouillon.variable}
                onChange={(e) => maj('variable', e.target.value)}
                placeholder="Ex. 10 % sur objectifs, 3 000 €…"
              />
            </div>
            <div>
              <label htmlFor={`${id}-int`} className={etiquette}>
                Intéressement / participation
              </label>
              <Champ
                id={`${id}-int`}
                maxLength={200}
                value={brouillon.interessement}
                onChange={(e) => maj('interessement', e.target.value)}
                placeholder="Ex. 1 mois moyen, PEE abondé…"
              />
            </div>
            <div>
              <label htmlFor={`${id}-tt`} className={etiquette}>
                Télétravail confirmé
              </label>
              <Champ
                id={`${id}-tt`}
                maxLength={200}
                value={brouillon.teletravailConfirme}
                onChange={(e) => maj('teletravailConfirme', e.target.value)}
                placeholder="Ex. 2 jours/semaine, full remote…"
              />
            </div>
            <div>
              <label htmlFor={`${id}-debut`} className={etiquette}>
                Date de début envisagée
              </label>
              <Champ
                id={`${id}-debut`}
                type="date"
                value={brouillon.dateDebut ?? ''}
                onChange={(e) => maj('dateDebut', e.target.value || null)}
              />
            </div>
            <div>
              <label htmlFor={`${id}-limite`} className={etiquette}>
                Date limite de réponse à l’offre
              </label>
              <Champ
                id={`${id}-limite`}
                type="date"
                value={brouillon.dateLimiteReponse ?? ''}
                onChange={(e) => maj('dateLimiteReponse', e.target.value || null)}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-av`} className={etiquette}>
                Avantages <span className="font-normal text-subtle">(tickets-resto, mutuelle, transport, RTT / congés…)</span>
              </label>
              <ZoneTexte
                id={`${id}-av`}
                maxLength={500}
                value={brouillon.avantages}
                onChange={(e) => maj('avantages', e.target.value)}
                className="min-h-16"
                placeholder="Ex. 12 RTT, TR 10 € (60 %), mutuelle prise en charge 80 %, Navigo 50 %…"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-neg`} className={etiquette}>
                Notes de négociation <span className="font-normal text-subtle">(Markdown)</span>
              </label>
              <ZoneTexte
                id={`${id}-neg`}
                maxLength={10_000}
                value={brouillon.notesNegociation}
                onChange={(e) => maj('notesNegociation', e.target.value)}
                className="min-h-24"
                placeholder="Marge de négociation, points à clarifier dans le contrat, période d’essai…"
              />
            </div>
            {erreurLocale && (
              <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-1.5 text-[12px] text-danger-fg sm:col-span-2">
                {erreurLocale}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              {renseigne ? (
                <Bouton taille="petit" variante="fantome" className="text-danger-fg" disabled={m.isPending} onClick={effacer}>
                  <Trash2 aria-hidden /> Effacer les conditions
                </Bouton>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Bouton taille="petit" variante="fantome" onClick={() => setEdition(false)}>
                  Annuler
                </Bouton>
                <Bouton taille="petit" type="submit" variante="principal" disabled={m.isPending}>
                  {m.isPending && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
                </Bouton>
              </div>
            </div>
          </form>
        ) : renseigne && actuel ? (
          <div className="space-y-3 text-[13px]">
            <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              <div>
                <dt className="text-[11.5px] text-muted">Fixe brut annuel</dt>
                <dd className="font-medium">
                  <Valeur v={formatFixeBrut(actuel.fixeBrutAnnuel)} />
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-muted">Variable / bonus</dt>
                <dd>
                  <Valeur v={actuel.variable || null} />
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-muted">Intéressement / participation</dt>
                <dd>
                  <Valeur v={actuel.interessement || null} />
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-muted">Télétravail confirmé</dt>
                <dd>
                  <Valeur v={actuel.teletravailConfirme || null} />
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-muted">Date de début envisagée</dt>
                <dd>
                  <Valeur v={dateFr(actuel.dateDebut)} />
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-muted">Date limite de réponse</dt>
                <dd>
                  {limite ? (
                    <Badge ton={limiteUrgente ? 'attention' : 'neutre'}>
                      <CalendarClock aria-hidden className="size-3" /> {dateFr(limite)}
                      {limite < jour ? ' (dépassée)' : limite === jour ? ' (aujourd’hui)' : ''}
                    </Badge>
                  ) : (
                    <Valeur v={null} />
                  )}
                </dd>
              </div>
              {actuel.avantages && (
                <div className="sm:col-span-2">
                  <dt className="text-[11.5px] text-muted">Avantages</dt>
                  <dd className="whitespace-pre-wrap">{actuel.avantages}</dd>
                </div>
              )}
            </dl>
            {actuel.notesNegociation && (
              <div className="border-t border-border pt-3">
                <p className="mb-1 text-[11.5px] font-medium text-muted">Notes de négociation</p>
                <Markdown texte={actuel.notesNegociation} sautsDeLigne />
              </div>
            )}
          </div>
        ) : (
          <p className="text-[12.5px] text-subtle">
            Renseignez ici le fixe brut annuel, le variable, les avantages, le télétravail confirmé et la date limite de réponse pour comparer plusieurs offres dans{' '}
            <Link to="/candidatures?vue=comparateur" className="text-accent hover:underline">
              Candidatures → Comparateur
            </Link>
            .
          </p>
        )}
        <Retour erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}
