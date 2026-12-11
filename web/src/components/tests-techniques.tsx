// Tests techniques et études de cas d'une offre (/data/suivi.json) :
// titre, type, statut, date limite (intégrée à l'Agenda et l'export .ics), lien/dépôt et notes/débriefing.
import { CalendarClock, Check, ChevronDown, Code2, Copy, ExternalLink, Link2, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import {
  LIBELLES_STATUT_TEST,
  LIBELLES_TEST,
  STATUTS_TEST,
  TYPES_TEST,
  type Offre,
  type StatutTest,
  type TestTechnique,
  type TypeTest,
} from '@shared/types';
import { Markdown } from '@/components/markdown';
import { LectureSeule, Retour } from '@/components/suivi';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { useModifierSuivi } from '@/lib/api';
import { estUrlHttp } from '@/lib/briefing';
import { copier } from '@/lib/copier';
import { ajouterJours, aujourdhui, dateFr } from '@/lib/format';
import { cn } from '@/lib/utils';

type BrouillonTest = Omit<TestTechnique, 'id'> & { id?: string };

const nouveauTest = (): BrouillonTest => ({
  titre: '',
  type: 'maison',
  statut: 'a_faire',
  echeance: null,
  lien: '',
  notes: '',
});

const tonStatut = (s: StatutTest): 'neutre' | 'accent' | 'ok' | 'attention' => {
  if (s === 'corrige') return 'ok';
  if (s === 'rendu') return 'accent';
  if (s === 'en_cours') return 'attention';
  return 'neutre';
};

function FormulaireTest({
  base,
  enCours,
  surAnnuler,
  surEnregistrer,
}: {
  base: BrouillonTest;
  enCours: boolean;
  surAnnuler: () => void;
  surEnregistrer: (b: BrouillonTest) => void;
}) {
  const [b, setB] = useState<BrouillonTest>(base);
  const id = useId();
  const maj = <K extends keyof BrouillonTest>(k: K, v: BrouillonTest[K]) => setB((x) => ({ ...x, [k]: v }));
  const etiquette = 'mb-1 block text-[12px] font-medium text-muted';

  return (
    <form
      className="grid gap-3 rounded-lg border border-border bg-surface-2/50 p-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        surEnregistrer(b);
      }}
    >
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-titre`} className={etiquette}>
          Sujet / titre du test
        </label>
        <Champ
          id={`${id}-titre`}
          required
          maxLength={140}
          value={b.titre}
          onChange={(e) => maj('titre', e.target.value)}
          placeholder="Ex. API REST en Rust, Étude de cas architecture, CodinGame…"
        />
      </div>
      <div>
        <label htmlFor={`${id}-type`} className={etiquette}>
          Type
        </label>
        <Liste id={`${id}-type`} value={b.type} onChange={(e) => maj('type', e.target.value as TypeTest)}>
          {TYPES_TEST.map((t) => (
            <option key={t} value={t}>
              {LIBELLES_TEST[t]}
            </option>
          ))}
        </Liste>
      </div>
      <div>
        <label htmlFor={`${id}-statut`} className={etiquette}>
          Statut
        </label>
        <Liste id={`${id}-statut`} value={b.statut} onChange={(e) => maj('statut', e.target.value as StatutTest)}>
          {STATUTS_TEST.map((s) => (
            <option key={s} value={s}>
              {LIBELLES_STATUT_TEST[s]}
            </option>
          ))}
        </Liste>
      </div>
      <div>
        <label htmlFor={`${id}-echeance`} className={etiquette}>
          Date limite <span className="font-normal text-subtle">(facultative)</span>
        </label>
        <Champ id={`${id}-echeance`} type="date" value={b.echeance ?? ''} onChange={(e) => maj('echeance', e.target.value || null)} />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-lien`} className={etiquette}>
          Lien vers l’énoncé, la plateforme ou votre dépôt <span className="font-normal text-subtle">(facultatif)</span>
        </label>
        <Champ id={`${id}-lien`} maxLength={500} value={b.lien} onChange={(e) => maj('lien', e.target.value)} placeholder="https://github.com/…" />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-notes`} className={etiquette}>
          Consignes, pistes et débriefing <span className="font-normal text-subtle">(Markdown)</span>
        </label>
        <ZoneTexte
          id={`${id}-notes`}
          maxLength={20_000}
          value={b.notes}
          onChange={(e) => maj('notes', e.target.value)}
          className="min-h-24"
          placeholder="Contraintes, temps passé, compromis techniques, retour du recruteur…"
        />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-3">
        <Bouton taille="petit" variante="fantome" onClick={surAnnuler}>
          Annuler
        </Bouton>
        <Bouton taille="petit" type="submit" variante="principal" disabled={enCours || !b.titre.trim()}>
          {enCours && <Loader2 aria-hidden className="animate-spin" />} Enregistrer
        </Bouton>
      </div>
    </form>
  );
}

function LigneTest({
  t,
  lectureSeule,
  changerStatut,
  modifier,
  supprimer,
}: {
  t: TestTechnique;
  lectureSeule: boolean;
  changerStatut: (s: StatutTest) => void;
  modifier: () => void;
  supprimer: () => void;
}) {
  const [notesOuvertes, setNotesOuvertes] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [copie, setCopie] = useState(false);
  const jour = aujourdhui();
  const fini = t.statut === 'rendu' || t.statut === 'corrige';
  const enRetard = !fini && !!t.echeance && t.echeance < jour;
  const urgent = !fini && !!t.echeance && t.echeance >= jour && t.echeance <= ajouterJours(jour, 2);

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn('text-[13.5px] font-medium', fini && 'text-muted')}>{t.titre}</span>
            <Badge>{LIBELLES_TEST[t.type]}</Badge>
            <Badge ton={tonStatut(t.statut)}>{LIBELLES_STATUT_TEST[t.statut]}</Badge>
            {t.echeance && (
              <Badge ton={enRetard || urgent ? 'attention' : 'neutre'} title="Date limite de rendu (apparaît dans l’Agenda et l’export .ics)">
                <CalendarClock aria-hidden className="size-3" /> {dateFr(t.echeance)}
                {enRetard ? ' (en retard)' : t.echeance === jour ? ' (aujourd’hui)' : ''}
              </Badge>
            )}
          </div>

          {t.lien && (
            <p className="flex items-center gap-1.5 text-[12.5px] break-all text-muted">
              <Link2 aria-hidden className="size-3.5 shrink-0" />
              {estUrlHttp(t.lien) ? (
                <a href={t.lien.trim()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent hover:underline">
                  {t.lien.trim()} <ExternalLink aria-hidden className="size-3 shrink-0" />
                </a>
              ) : (
                <span>{t.lien}</span>
              )}
              <button
                type="button"
                aria-label="Copier le lien du test"
                title="Copier le lien"
                onClick={async () => {
                  if (await copier(t.lien.trim())) {
                    setCopie(true);
                    setTimeout(() => setCopie(false), 1500);
                  }
                }}
                className="rounded p-1 text-subtle hover:bg-surface-2 hover:text-foreground"
              >
                {copie ? <Check aria-hidden className="size-3.5 text-ok-fg" /> : <Copy aria-hidden className="size-3.5" />}
              </button>
            </p>
          )}
        </div>

        {!lectureSeule && (
          <div className="flex shrink-0 items-center gap-1">
            <Liste
              aria-label={`Statut du test ${t.titre}`}
              value={t.statut}
              onChange={(e) => changerStatut(e.target.value as StatutTest)}
              className="h-7 w-28 text-[12px]"
            >
              {STATUTS_TEST.map((s) => (
                <option key={s} value={s}>
                  {LIBELLES_STATUT_TEST[s]}
                </option>
              ))}
            </Liste>
            <Bouton taille="iconePetit" variante="fantome" aria-label="Modifier le test" onClick={modifier}>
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
              <Bouton taille="iconePetit" variante="fantome" aria-label="Supprimer le test" onClick={() => setConfirmer(true)}>
                <Trash2 aria-hidden />
              </Bouton>
            )}
          </div>
        )}
      </div>

      {t.notes && (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => setNotesOuvertes((v) => !v)}
            aria-expanded={notesOuvertes}
            className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline"
          >
            <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', notesOuvertes && 'rotate-180')} />
            {notesOuvertes ? 'Masquer' : 'Afficher'} consignes & débriefing
          </button>
          {notesOuvertes && (
            <div className="mt-2 rounded-md bg-surface-2/60 p-3 text-[13px]">
              <Markdown texte={t.notes} sautsDeLigne />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** Carte Tests techniques / études de cas sur la page d'une offre. */
export function CarteTestsTechniques({ offre, lectureSeule }: { offre: Offre; lectureSeule: boolean }) {
  const m = useModifierSuivi(offre.id);
  const [edition, setEdition] = useState<'nouveau' | string | null>(null);
  const tests = offre.suivi.tests ?? [];

  const enregistrer = (b: BrouillonTest) =>
    m.mutate(
      { test: { action: 'enregistrer', test: { ...b, echeance: b.echeance || null } } },
      { onSuccess: () => setEdition(null) },
    );

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <Code2 aria-hidden className="size-4" /> Tests techniques & études de cas
          {tests.length > 0 && <span className="font-normal text-subtle">({tests.length})</span>}
        </TitreCarte>
        {!lectureSeule && edition === null && (
          <Bouton taille="petit" onClick={() => setEdition('nouveau')}>
            <Plus aria-hidden /> Ajouter
          </Bouton>
        )}
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {lectureSeule && <LectureSeule />}
        {edition === 'nouveau' && (
          <FormulaireTest base={nouveauTest()} enCours={m.isPending} surAnnuler={() => setEdition(null)} surEnregistrer={enregistrer} />
        )}
        {tests.length > 0 ? (
          <ul className="divide-y divide-border">
            {tests.map((t) =>
              edition === t.id ? (
                <li key={t.id} className="py-3 first:pt-0">
                  <FormulaireTest base={t} enCours={m.isPending} surAnnuler={() => setEdition(null)} surEnregistrer={enregistrer} />
                </li>
              ) : (
                <LigneTest
                  key={t.id}
                  t={t}
                  lectureSeule={lectureSeule}
                  changerStatut={(statut) => enregistrer({ ...t, statut })}
                  modifier={() => setEdition(t.id)}
                  supprimer={() => m.mutate({ test: { action: 'supprimer', id: t.id } })}
                />
              ),
            )}
          </ul>
        ) : (
          edition !== 'nouveau' && (
            <p className="text-[12.5px] text-subtle">
              Aucun test technique. Ajoutez un exercice à la maison, une étude de cas ou un QCM : sa date limite apparaît dans l’Agenda et l’export calendrier.
            </p>
          )
        )}
        <Retour erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}
