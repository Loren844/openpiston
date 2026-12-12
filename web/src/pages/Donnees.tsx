import { AlertCircle, Download, FileArchive, History, Loader2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ResultatRestauration } from '@shared/types';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Retour } from '@/components/suivi';
import { Badge } from '@/components/ui/badge';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, Dialogue } from '@/components/ui/dialog';
import { Squelette } from '@/components/ui/skeleton';
import { URL_EXPORT_SUIVI, URL_SAUVEGARDE, urlCopie, useEtatDonnees, useRestaurer } from '@/lib/api';
import { dateHeureFr, pluriel } from '@/lib/format';

const DESCRIPTIONS: Record<string, string> = {
  'suivi.json': 'Suivi : statuts, dates, notes, checklist, entretiens',
  'offres.json': 'Offres ajoutées à la main',
  'infos.json': 'Coordonnées ajoutées dans OpenPiston et sources de CV',
  'entreprises.json': 'Grands groupes et cibles prioritaires',
  'contacts.json': 'Contacts et échanges',
  'fiches-entreprises.json': 'Fiches d’entreprise : catégories, tags, alias et notes',
  'questions.json': 'Banque de questions d’entretien et réponses préparées',
  'carte.json': 'Point de départ et lieux placés à la main sur la carte',
  'checklist.json': 'Points personnalisés de la checklist avant envoi',
  'sources.json': 'Sources de veille manuelle (recherches, pages carrières)',
  'modeles.json': 'Bibliothèque de modèles de messages et réponses courtes ATS',
  'pieces.json': 'Coffre à pièces annexes (diplômes, attestations, portfolio…)',
  'mails.json': 'E-mails de candidatures importés en lecture seule (vos identifiants IMAP dans imap.json restent exclus des sauvegardes)',
};

export function taille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1).replace('.', ',')} ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

function Bilan({ r }: { r: ResultatRestauration }) {
  return (
    <div role="status" className="space-y-1 rounded-md bg-ok-bg px-3 py-2.5 text-[12.5px] text-ok-fg">
      <p className="font-medium">
        Sauvegarde{r.creeeLe ? ` du ${dateHeureFr(r.creeeLe)}` : ''} restaurée : {pluriel(r.restaures.length, 'fichier')}.
      </p>
      {r.supprimes.length > 0 && <p>Absents de la sauvegarde, donc retirés : {r.supprimes.join(', ')}.</p>}
      {r.ignores.length > 0 && <p>Ignorés (inconnus) : {r.ignores.slice(0, 5).join(', ')}{r.ignores.length > 5 ? '…' : ''}</p>}
      {r.avertissements.map((a) => (
        <p key={a}>{a}</p>
      ))}
      <p>
        L’état d’avant est gardé :{' '}
        <a className="underline" href={urlCopie(r.copieAvant)} download>
          {r.copieAvant}
        </a>
        .
      </p>
    </div>
  );
}

export function PageDonnees() {
  const etat = useEtatDonnees();
  const restaurer = useRestaurer();
  const entree = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [bilan, setBilan] = useState<ResultatRestauration | null>(null);

  if (etat.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-56" />
        <Squelette className="h-48" />
      </div>
    );
  if (etat.error) return <EtatVide icone={AlertCircle} titre="Impossible de lire le dossier de données">{etat.error.message}</EtatVide>;
  const d = etat.data;
  const cvs = d.fichiers.filter((f) => f.nom.startsWith('cv/'));
  const json = d.fichiers.filter((f) => !f.nom.startsWith('cv/'));

  return (
    <>
      <EntetePage
        titre="Données et sauvegarde"
        description={
          <>
            Ce qu’OpenPiston garde en dehors du dépôt, dans <code className="text-[12.5px]">{d.dossier}</code>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <Download aria-hidden className="size-4" /> Sauvegarder
              </TitreCarte>
            </EnteteCarte>
            <CorpsCarte className="space-y-3">
              <p className="text-[13px] text-muted">
                Un fichier .zip avec tout ce qui suit : {pluriel(d.offresSuivies, 'offre suivie', 'offres suivies')}, {pluriel(d.offresManuelles, 'offre ajoutée', 'offres ajoutées')} à la main,{' '}
                {pluriel(d.cvImportes, 'CV importé', 'CV importés')}. Le dépôt (CV, lettres, journal) n’y est pas : il est déjà sur GitHub.
              </p>
              <ul className="divide-y divide-border rounded-md border border-border text-[12.5px]">
                {json.map((f) => (
                  <li key={f.nom} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      <code className="font-medium">{f.nom}</code>
                      <span className="block text-muted">{DESCRIPTIONS[f.nom]}</span>
                    </span>
                    <span className="shrink-0 text-right text-[12px] text-subtle tabular-nums">
                      {taille(f.taille)}
                      <span className="block">{dateHeureFr(f.modifieLe)}</span>
                    </span>
                  </li>
                ))}
                {cvs.length > 0 && (
                  <li className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      <code className="font-medium">cv/</code>
                      <span className="block text-muted">{pluriel(cvs.length, 'PDF importé', 'PDF importés')}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-subtle tabular-nums">{taille(cvs.reduce((n, f) => n + f.taille, 0))}</span>
                  </li>
                )}
                {d.fichiers.length === 0 && <li className="px-3 py-2 text-subtle">Rien pour l’instant : le dossier est vide.</li>}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <a href={URL_SAUVEGARDE} download className={variantesBouton({ variante: 'principal' })}>
                  <FileArchive aria-hidden /> Télécharger la sauvegarde (.zip)
                </a>
                <a href={URL_EXPORT_SUIVI} download className={variantesBouton({ variante: 'fantome', taille: 'petit' })}>
                  Suivi seul (.json)
                </a>
              </div>
              <p className="text-[11.5px] text-subtle">Contient vos notes, vos contacts et vos coordonnées : gardez-la en lieu sûr.</p>
            </CorpsCarte>
          </Carte>

          <Carte>
            <EnteteCarte>
              <TitreCarte className="flex items-center gap-1.5">
                <Upload aria-hidden className="size-4" /> Restaurer
              </TitreCarte>
            </EnteteCarte>
            <CorpsCarte className="space-y-3">
              <p className="text-[13px] text-muted">
                Remplace le contenu ci-dessus par celui d’une sauvegarde OpenPiston. Tout est vérifié avant de toucher à quoi que ce soit, et l’état actuel est d’abord copié dans{' '}
                <code className="text-[12px]">sauvegardes/</code>.
              </p>
              <input
                ref={entree}
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                aria-label="Fichier de sauvegarde .zip"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  if (f) {
                    restaurer.reset();
                    setBilan(null);
                    setFichier(f);
                  }
                }}
              />
              <Bouton onClick={() => entree.current?.click()} disabled={restaurer.isPending}>
                <Upload aria-hidden /> Choisir une sauvegarde…
              </Bouton>
              <Retour erreur={restaurer.error} />
              {bilan && <Bilan r={bilan} />}
            </CorpsCarte>
          </Carte>
        </div>

        <Carte>
          <EnteteCarte>
            <TitreCarte className="flex items-center gap-1.5">
              <History aria-hidden className="size-4" /> Copies automatiques
            </TitreCarte>
          </EnteteCarte>
          <CorpsCarte className="space-y-3">
            <p className="text-[13px] text-muted">
              Une copie du suivi chaque jour où il change (30 gardées), et une copie complète avant chaque restauration (10 gardées). Pour revenir en arrière après une restauration, téléchargez la copie « avant restauration » et restaurez-la.
            </p>
            {d.copies.length === 0 ? (
              <p className="text-[12.5px] text-subtle">Aucune copie pour l’instant.</p>
            ) : (
              <ul className="divide-y divide-border text-[12.5px]">
                {d.copies.map((c) => (
                  <li key={c.nom} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <a href={urlCopie(c.nom)} download className="font-medium break-all hover:underline">
                        {c.nom}
                      </a>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-subtle">
                        <Badge ton={c.type === 'avant-restauration' ? 'accent' : 'neutre'}>{c.type === 'avant-restauration' ? 'avant restauration' : 'suivi du jour'}</Badge>
                        {dateHeureFr(c.date)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-subtle tabular-nums">{taille(c.taille)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CorpsCarte>
        </Carte>
      </div>

      <Dialogue open={fichier !== null} onOpenChange={(o) => !o && !restaurer.isPending && setFichier(null)}>
        <ContenuDialogue titre="Restaurer cette sauvegarde ?" description="Tout le contenu de /data (suivi, offres ajoutées à la main, contacts, fiches d’entreprise, questions, carte, coordonnées, listes d’entreprises, checklist, sources de veille, modèles et CV importés) sera remplacé par celui du fichier.">
          <p className="mb-4 text-sm break-all">
            <span className="font-medium">{fichier?.name}</span> <span className="text-muted">· {fichier ? taille(fichier.size) : ''}</span>
          </p>
          <p className="mb-4 text-[12.5px] text-muted">Ce qui n’est pas dans la sauvegarde est retiré. L’état actuel est copié avant, pour pouvoir revenir en arrière.</p>
          <div className="flex justify-end gap-2">
            <Bouton variante="fantome" onClick={() => setFichier(null)} disabled={restaurer.isPending}>
              Annuler
            </Bouton>
            <Bouton
              variante="principal"
              disabled={restaurer.isPending}
              onClick={async () => {
                if (!fichier) return;
                try {
                  setBilan(await restaurer.mutateAsync(fichier));
                } catch {
                  /* erreur affichée sous le bouton */
                }
                setFichier(null);
              }}
            >
              {restaurer.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Upload aria-hidden />} Restaurer
            </Bouton>
          </div>
        </ContenuDialogue>
      </Dialogue>
    </>
  );
}
