import { AtSign, Check, Copy, Download, ExternalLink, FilePen, FileQuestion, FileText, FileUp, Globe, Link2, Loader2, Pencil, Phone, Plus, Star, Trash2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CvProfil, InfoPerso, ProfilComplet } from '@shared/types';
import { ChecklistConfigurable } from '@/components/checklist-config';
import { EntreprisesSuivies } from '@/components/entreprises';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Markdown } from '@/components/markdown';
import { VisionneusePdf } from '@/components/pdf';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Champ, Liste } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { urlEditeur, useActionCv, useModifierContact, useModifierLiens, useProfil } from '@/lib/api';
import { copier } from '@/lib/copier';
import { cn } from '@/lib/utils';

function IconeGitHub(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.29-1.69-1.29-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function IconeLinkedIn(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

const ICONES: Record<InfoPerso['type'], LucideIcon | typeof IconeGitHub> = {
  email: AtSign,
  telephone: Phone,
  linkedin: IconeLinkedIn,
  github: IconeGitHub,
  gitlab: Globe,
  site: Globe,
  autre: Link2,
};

function BoutonCopier({ texte, libelle, avecTexte = false }: { texte: string; libelle: string; avecTexte?: boolean }) {
  const [etat, setEtat] = useState<'repos' | 'ok' | 'echec'>('repos');
  return (
    <Bouton
      variante={avecTexte ? 'secondaire' : 'fantome'}
      taille={avecTexte ? 'petit' : 'iconePetit'}
      aria-label={avecTexte ? undefined : `Copier : ${libelle}`}
      title={etat === 'echec' ? 'Copie impossible : sélectionnez le texte' : 'Copier'}
      onClick={async () => {
        setEtat((await copier(texte)) ? 'ok' : 'echec');
        setTimeout(() => setEtat('repos'), 1500);
      }}
    >
      {etat === 'ok' ? <Check aria-hidden className="text-ok-fg" /> : <Copy aria-hidden />}
      {avecTexte && (etat === 'ok' ? 'Copié' : libelle)}
      {!avecTexte && (
        <span className="sr-only" role="status">
          {etat === 'ok' ? 'Copié' : ''}
        </span>
      )}
    </Bouton>
  );
}

/** Formulaire de modification sur place (une ou deux valeurs). Échap pour annuler. */
function EditionEnLigne({
  champs,
  surEnregistrer,
  surAnnuler,
  enCours,
  note,
}: {
  champs: { nom: string; valeur: string; max: number; large?: boolean }[];
  surEnregistrer: (valeurs: string[]) => void;
  surAnnuler: () => void;
  enCours: boolean;
  note?: string;
}) {
  const [valeurs, setValeurs] = useState(champs.map((c) => c.valeur));
  const premier = useRef<HTMLInputElement>(null);
  useEffect(() => premier.current?.select(), []);
  const inchange = valeurs.every((v, i) => v.trim() === champs[i].valeur);
  return (
    <form
      className="py-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!inchange && valeurs.every((v) => v.trim())) surEnregistrer(valeurs.map((v) => v.trim()));
      }}
      onKeyDown={(e) => e.key === 'Escape' && surAnnuler()}
    >
      <div className={cn('grid gap-2', champs.length > 1 && 'sm:grid-cols-[9rem_minmax(0,1fr)]')}>
        {champs.map((c, i) => (
          <Champ
            key={c.nom}
            ref={i === 0 ? premier : undefined}
            aria-label={c.nom}
            value={valeurs[i]}
            maxLength={c.max}
            onChange={(e) => setValeurs((v) => v.map((x, k) => (k === i ? e.target.value : x)))}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Bouton type="submit" taille="petit" variante="principal" disabled={enCours || inchange || valeurs.some((v) => !v.trim())}>
          {enCours ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />} Enregistrer
        </Bouton>
        <Bouton taille="petit" variante="fantome" onClick={surAnnuler}>
          Annuler
        </Bouton>
        {note && <span className="text-[11.5px] text-subtle">{note}</span>}
      </div>
    </form>
  );
}

function LigneInfo({ info, modifier, supprimer }: { info: InfoPerso; modifier?: () => void; supprimer?: () => void }) {
  const Icone = ICONES[info.type];
  return (
    <li className="flex items-center gap-3 py-2">
      <Icone className="size-4 shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted">{info.libelle}</p>
        {info.url ? (
          <a
            href={info.url}
            target={info.url.startsWith('http') ? '_blank' : undefined}
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 text-[13.5px] break-all hover:underline"
          >
            {info.valeur}
            {info.url.startsWith('http') && <ExternalLink aria-hidden className="size-3 shrink-0 text-subtle" />}
          </a>
        ) : (
          <p className="text-[13.5px] break-words">{info.valeur}</p>
        )}
      </div>
      {/* Les liens se copient en adresse complète (https://…), prête à coller dans un formulaire. */}
      <BoutonCopier texte={info.url?.startsWith('http') ? info.url : info.valeur} libelle={info.libelle} />
      {modifier && (
        <Bouton variante="fantome" taille="iconePetit" aria-label={`Modifier : ${info.libelle}`} title="Modifier" onClick={modifier}>
          <Pencil aria-hidden />
        </Bouton>
      )}
      {supprimer && (
        <Bouton variante="fantome" taille="iconePetit" aria-label={`Retirer : ${info.libelle}`} title="Retirer" onClick={supprimer}>
          <Trash2 aria-hidden />
        </Bouton>
      )}
    </li>
  );
}

function MesInfos({ profil }: { profil: ProfilComplet }) {
  const { infos, lectureSeule, modifiable } = profil;
  const liens = useModifierLiens();
  const contact = useModifierContact();
  const [libelle, setLibelle] = useState('');
  const [valeur, setValeur] = useState('');
  const [destination, setDestination] = useState<'profil' | 'openpiston'>(modifiable ? 'profil' : 'openpiston');
  const [enEdition, setEnEdition] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const lues = infos.filter((i) => i.origine === 'profil');
  const ajouts = infos.filter((i) => i.origine === 'ajout');
  const enregistrer = (liste: { libelle: string; valeur: string }[]) => liens.mutateAsync(liste.map(({ libelle, valeur }) => ({ libelle, valeur })));
  const erreur = liens.error ?? contact.error;
  const reinitialiser = () => {
    liens.reset();
    contact.reset();
    setSucces(null);
  };
  useEffect(() => {
    if (!modifiable) setDestination('openpiston');
  }, [modifiable]);
  const versProfil = destination === 'profil' && modifiable;
  const NOTE_COMMIT = 'Commit local sur le serveur, pas envoyé sur GitHub.';

  return (
    <Carte>
      <EnteteCarte>
        <div>
          <TitreCarte>Mes coordonnées et liens</TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">À copier en un clic quand vous remplissez un formulaire de candidature.</p>
        </div>
      </EnteteCarte>
      <CorpsCarte className="space-y-4">
        {lues.length > 0 && (
          <section>
            <h3 className="text-[11.5px] font-medium tracking-wide text-subtle uppercase">Lus dans profil.md</h3>
            <ul className="divide-y divide-border">
              {lues.map((i) => {
                const cle = `p:${i.type}-${i.valeur}`;
                return enEdition === cle && profil.empreinte ? (
                  <li key={cle}>
                    <p className="pt-2 text-[12px] text-muted">{i.libelle} — modifié dans profil.md</p>
                    <EditionEnLigne
                      champs={[{ nom: i.libelle, valeur: i.brut ?? i.valeur, max: 300 }]}
                      enCours={contact.isPending}
                      note={NOTE_COMMIT}
                      surAnnuler={() => setEnEdition(null)}
                      surEnregistrer={([nouveau]) =>
                        contact.mutate(
                          { action: 'remplacer', ancien: i.brut ?? i.valeur, nouveau, libelle: i.libelle, empreinte: profil.empreinte! },
                          {
                            onSuccess: () => {
                              setEnEdition(null);
                              setSucces(`${i.libelle} mis à jour dans profil.md (commit local).`);
                            },
                          },
                        )
                      }
                    />
                  </li>
                ) : (
                  <LigneInfo
                    key={cle}
                    info={i}
                    modifier={
                      modifiable && i.brut
                        ? () => {
                            reinitialiser();
                            setEnEdition(cle);
                          }
                        : undefined
                    }
                  />
                );
              })}
            </ul>
          </section>
        )}

        <section>
          <h3 className="text-[11.5px] font-medium tracking-wide text-subtle uppercase">Ajoutés dans OpenPiston</h3>
          {ajouts.length > 0 ? (
            <ul className="divide-y divide-border">
              {ajouts.map((i, n) => {
                const cle = `a:${n}`;
                return enEdition === cle ? (
                  <li key={cle}>
                    <EditionEnLigne
                      champs={[
                        { nom: 'Libellé', valeur: i.libelle, max: 40 },
                        { nom: 'Valeur', valeur: i.valeur, max: 300 },
                      ]}
                      enCours={liens.isPending}
                      surAnnuler={() => setEnEdition(null)}
                      surEnregistrer={([l, v]) =>
                        enregistrer(ajouts.map((x, k) => (k === n ? { libelle: l, valeur: v } : x))).then(
                          () => setEnEdition(null),
                          () => undefined,
                        )
                      }
                    />
                  </li>
                ) : (
                  <LigneInfo
                    key={`${n}-${i.valeur}`}
                    info={i}
                    modifier={
                      lectureSeule
                        ? undefined
                        : () => {
                            reinitialiser();
                            setEnEdition(cle);
                          }
                    }
                    supprimer={lectureSeule ? undefined : () => enregistrer(ajouts.filter((_, k) => k !== n)).catch(() => undefined)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="py-2 text-[12.5px] text-subtle">Rien pour l’instant. Ce qui est ajouté ici n’est visible que dans OpenPiston : vos agents ne le lisent pas.</p>
          )}
        </section>

        <section className="border-t border-border pt-4">
          <h3 className="mb-2 text-[13px] font-medium">Ajouter une coordonnée</h3>
          <form
            className="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!libelle.trim() || !valeur.trim()) return;
              reinitialiser();
              try {
                if (versProfil) {
                  await contact.mutateAsync({ action: 'ajouter', libelle: libelle.trim(), valeur: valeur.trim(), empreinte: profil.empreinte! });
                  setSucces(`${libelle.trim()} ajouté à profil.md (commit local).`);
                } else {
                  await enregistrer([...ajouts, { libelle, valeur }]);
                }
                setLibelle('');
                setValeur('');
              } catch {
                /* erreur affichée sous le formulaire */
              }
            }}
          >
            <Champ aria-label="Libellé" placeholder="Libellé (Portfolio…)" value={libelle} maxLength={40} onChange={(e) => setLibelle(e.target.value)} />
            <Champ aria-label="Valeur" placeholder="Lien, e-mail, numéro ou texte" value={valeur} maxLength={300} onChange={(e) => setValeur(e.target.value)} />
            <Liste
              aria-label="Où l’enregistrer"
              className="sm:col-span-1"
              value={versProfil ? 'profil' : 'openpiston'}
              disabled={!modifiable}
              onChange={(e) => setDestination(e.target.value as 'profil' | 'openpiston')}
            >
              <option value="profil">Dans profil.md</option>
              <option value="openpiston">Dans OpenPiston seul</option>
            </Liste>
            <div className="flex flex-wrap items-center gap-2">
              <Bouton type="submit" disabled={!libelle.trim() || !valeur.trim() || liens.isPending || contact.isPending || (!versProfil && lectureSeule)}>
                {liens.isPending || contact.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Plus aria-hidden />} Ajouter
              </Bouton>
              <span className="text-[11.5px] text-subtle">
                {versProfil ? `Lu par vos agents. ${NOTE_COMMIT}` : 'Gardé dans /data/infos.json, le dépôt ne change pas.'}
              </span>
            </div>
          </form>
          {lectureSeule && <p className="mt-2 rounded-md bg-warning-bg px-2.5 py-2 text-[12px] text-warning-fg">infos.json est illisible : corrigez-le dans le dossier de données.</p>}
          {!modifiable && profil.raison && <p className="mt-2 text-[12px] text-subtle">{profil.raison}</p>}
        </section>

        {erreur && (
          <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-2 text-[12.5px] text-danger-fg">
            {erreur.message}
          </p>
        )}
        {succes && !erreur && (
          <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-md bg-ok-bg px-2.5 py-2 text-[12.5px] text-ok-fg">
            <span>{succes}</span>
            <Link to="/documents" className="underline">
              Voir les modifications en attente
            </Link>
          </p>
        )}
      </CorpsCarte>
    </Carte>
  );
}

const ICONES_CV = { depot: FileText, lien: Link2, fichier: FileUp } as const;

function MesCv({ profil }: { profil: ProfilComplet }) {
  const action = useActionCv();
  const { cvs, lectureSeule } = profil;
  const principal = cvs.find((c) => c.principal);
  const [choisi, setChoisi] = useState<string | null>(null);
  const affiche = cvs.find((c) => c.id === choisi) ?? principal ?? null;
  const [ajout, setAjout] = useState<'lien' | 'fichier' | null>(null);
  const [renomme, setRenomme] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [libelle, setLibelle] = useState('');
  const [url, setUrl] = useState('');
  const [fichier, setFichier] = useState<File | null>(null);
  const fermerAjout = () => {
    setAjout(null);
    setLibelle('');
    setUrl('');
    setFichier(null);
  };

  return (
    <Carte className="flex flex-col">
      <EnteteCarte>
        <div className="min-w-0">
          <TitreCarte>Mes CV</TitreCarte>
          <p className="mt-0.5 text-[12px] text-muted">Le CV de base du dépôt, et ceux que vous ajoutez : un lien ou un PDF.</p>
        </div>
        {!lectureSeule && (
          <div className="flex shrink-0 gap-1.5">
            <Bouton taille="petit" onClick={() => (action.reset(), setAjout(ajout === 'lien' ? null : 'lien'))} aria-expanded={ajout === 'lien'}>
              <Link2 aria-hidden /> Lien
            </Bouton>
            <Bouton taille="petit" onClick={() => (action.reset(), setAjout(ajout === 'fichier' ? null : 'fichier'))} aria-expanded={ajout === 'fichier'}>
              <FileUp aria-hidden /> PDF
            </Bouton>
          </div>
        )}
      </EnteteCarte>
      <CorpsCarte className="flex min-h-0 flex-1 flex-col gap-4">
        {ajout && (
          <form
            className="space-y-2 rounded-lg border border-border bg-surface-2/50 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              const a = ajout === 'lien' ? ({ type: 'lien', libelle, url } as const) : fichier ? ({ type: 'fichier', libelle, fichier } as const) : null;
              if (a) action.mutate(a, { onSuccess: (p) => (fermerAjout(), setChoisi(p.cvs.at(-1)?.id ?? null)) });
            }}
          >
            <p className="text-[13px] font-medium">{ajout === 'lien' ? 'Ajouter un lien vers un CV' : 'Importer un CV en PDF'}</p>
            <div className="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <Champ
                aria-label="Nom du CV"
                placeholder={ajout === 'lien' ? 'Nom (CV sur mon site…)' : 'Nom (facultatif)'}
                value={libelle}
                maxLength={60}
                onChange={(e) => setLibelle(e.target.value)}
              />
              {ajout === 'lien' ? (
                <Champ aria-label="Adresse du CV" inputMode="url" autoCapitalize="off" spellCheck={false} placeholder="https://mon-site.fr/cv.pdf" value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} />
              ) : (
                <input
                  aria-label="Fichier PDF"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="block w-full text-[13px] text-muted file:mr-3 file:h-8 file:rounded-md file:border file:border-border file:bg-surface file:px-2.5 file:text-[13px] file:text-foreground"
                  onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
                />
              )}
            </div>
            <p className="text-[11.5px] text-subtle">
              {ajout === 'lien'
                ? 'OpenPiston ne télécharge jamais ce lien (aucun appel extérieur) : il est affiché, à ouvrir ou copier. Pas d’aperçu dans la page.'
                : 'Gardé sur le serveur dans /data/cv, 10 Mo au plus. Le dépôt ne change pas.'}
            </p>
            <div className="flex gap-2">
              <Bouton type="submit" taille="petit" variante="principal" disabled={action.isPending || (ajout === 'lien' ? !libelle.trim() || !url.trim() : !fichier)}>
                {action.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Plus aria-hidden />} Ajouter
              </Bouton>
              <Bouton taille="petit" variante="fantome" onClick={fermerAjout}>
                Annuler
              </Bouton>
            </div>
          </form>
        )}
        {action.error && (
          <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-2 text-[12.5px] text-danger-fg">
            {action.error.message}
          </p>
        )}

        {cvs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted">
            <FileText aria-hidden className="size-6" />
            Aucun CV de base dans le dépôt (fichier du type cv/cv-fr-AAAA-MM.pdf). Ajoutez un lien ou un PDF.
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {cvs.map((c) => {
              const Icone = ICONES_CV[c.origine];
              const lien = c.pdf ?? c.url;
              return (
                <li key={c.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2', affiche?.id === c.id && 'bg-surface-2/60')}>
                  <Bouton
                    variante="fantome"
                    taille="iconePetit"
                    className="-ml-1"
                    aria-pressed={c.principal}
                    aria-label={c.principal ? `${c.libelle} : CV principal` : `Choisir ${c.libelle} comme CV principal`}
                    title={c.principal ? 'CV principal' : 'Choisir comme CV principal'}
                    disabled={lectureSeule || action.isPending}
                    onClick={() => !c.principal && action.mutate({ type: 'principal', id: c.id })}
                  >
                    <Star aria-hidden className={cn(c.principal && 'fill-current text-accent')} />
                  </Bouton>
                  {renomme === c.id ? (
                    <div className="min-w-0 flex-1">
                      <EditionEnLigne
                        champs={c.origine === 'lien' ? [{ nom: 'Nom', valeur: c.libelle, max: 60 }, { nom: 'Adresse', valeur: c.url ?? '', max: 500 }] : [{ nom: 'Nom', valeur: c.libelle, max: 60 }]}
                        enCours={action.isPending}
                        surAnnuler={() => setRenomme(null)}
                        surEnregistrer={([l, u]) => action.mutate({ type: 'modifier', id: c.id, libelle: l, url: u }, { onSuccess: () => setRenomme(null) })}
                      />
                    </div>
                  ) : (
                    <>
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setChoisi(c.id)} aria-current={affiche?.id === c.id}>
                        <Icone aria-hidden className="size-4 shrink-0 text-muted" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-[13.5px] font-medium">
                            <span className="truncate">{c.libelle}</span>
                            {c.principal && <Badge ton="accent">principal</Badge>}
                          </span>
                          <span className="block truncate text-[12px] text-muted">{c.detail ?? 'non indiqué'}</span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center">
                        {lien && (
                          <a
                            href={lien}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={variantesBouton({ variante: 'fantome', taille: 'iconePetit' })}
                            aria-label={`Ouvrir ${c.libelle}`}
                            title="Ouvrir dans un nouvel onglet"
                          >
                            <ExternalLink aria-hidden />
                          </a>
                        )}
                        {c.pdf && (
                          <a href={c.pdf} download={`${c.detail ?? c.libelle}`.replace(/(\.pdf)?$/i, '.pdf')} className={variantesBouton({ variante: 'fantome', taille: 'iconePetit' })} aria-label={`Télécharger ${c.libelle}`} title="Télécharger">
                            <Download aria-hidden />
                          </a>
                        )}
                        {c.url && <BoutonCopier texte={c.url} libelle={`lien de ${c.libelle}`} />}
                        {c.origine !== 'depot' && !lectureSeule && (
                          <>
                            <Bouton variante="fantome" taille="iconePetit" aria-label={`Modifier ${c.libelle}`} title="Renommer ou changer l’adresse" onClick={() => (action.reset(), setRenomme(c.id))}>
                              <Pencil aria-hidden />
                            </Bouton>
                            {aSupprimer === c.id ? (
                              <span className="ml-1 inline-flex items-center gap-1">
                                <Bouton taille="petit" variante="secondaire" className="text-danger-fg" onClick={() => action.mutate({ type: 'supprimer', id: c.id }, { onSettled: () => setASupprimer(null) })}>
                                  Retirer
                                </Bouton>
                                <Bouton variante="fantome" taille="iconePetit" aria-label="Annuler" onClick={() => setASupprimer(null)}>
                                  <X aria-hidden />
                                </Bouton>
                              </span>
                            ) : (
                              <Bouton variante="fantome" taille="iconePetit" aria-label={`Retirer ${c.libelle}`} title="Retirer" onClick={() => setASupprimer(c.id)}>
                                <Trash2 aria-hidden />
                              </Bouton>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {affiche && <ApercuCv cv={affiche} />}
      </CorpsCarte>
    </Carte>
  );
}

function ApercuCv({ cv }: { cv: CvProfil }) {
  if (cv.pdf) {
    return (
      <div className="h-[560px] overflow-hidden rounded-lg border border-border">
        <VisionneusePdf key={cv.pdf} url={cv.pdf} titre={`${cv.libelle} — ${cv.detail ?? ''}`} hauteur="100%" />
      </div>
    );
  }
  if (cv.url) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
        <Link2 aria-hidden className="size-6 text-subtle" />
        <p className="max-w-sm text-[13px] text-muted">Pas d’aperçu pour un lien : OpenPiston ne télécharge rien sur Internet. Ouvrez-le dans un nouvel onglet, ou copiez-le pour une candidature.</p>
        <p className="max-w-full text-[12.5px] break-all text-subtle">{cv.url}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={cv.url} target="_blank" rel="noopener noreferrer" className={variantesBouton({ taille: 'petit' })}>
            <ExternalLink aria-hidden /> Ouvrir
          </a>
          <BoutonCopier texte={cv.url} libelle="Copier le lien" avecTexte />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted">
      <FileText aria-hidden className="size-6" />
      Le CV de base existe en .tex mais n’est pas compilé en PDF.
    </div>
  );
}

export default function PageProfil() {
  const { data, isPending, error } = useProfil();
  if (isPending)
    return (
      <div className="space-y-6">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-80" />
      </div>
    );
  if (error) return <EtatVide icone={FileQuestion} titre="Profil indisponible">{error.message}</EtatVide>;

  return (
    <>
      <EntetePage
        titre="Profil"
        description="Vos coordonnées, vos CV et profil.md. Les modifications de profil.md font un commit local sur le serveur."
        actions={
          data.modifiable && (
            <Link to={urlEditeur('profil.md')} className={variantesBouton({ taille: 'petit' })}>
              <FilePen aria-hidden /> Modifier profil.md
            </Link>
          )
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <MesInfos profil={data} />
        <MesCv profil={data} />
      </div>

      <EntreprisesSuivies />

      <ChecklistConfigurable />

      <Carte className="mt-6 px-5 py-6 sm:px-8">
        {data.markdown ? (
          <>
            {data.modifiable && (
              <div className="mx-auto mb-2 flex max-w-3xl justify-end">
                <Link to={urlEditeur('profil.md')} className={variantesBouton({ variante: 'fantome', taille: 'petit' })}>
                  <FilePen aria-hidden /> Modifier
                </Link>
              </div>
            )}
            <Markdown texte={data.markdown} className="mx-auto max-w-3xl" />
          </>
        ) : (
          <EtatVide icone={FileQuestion} titre="profil.md absent">
            Le fichier <code>profil.md</code> n’est pas à la racine du dépôt.
          </EtatVide>
        )}
      </Carte>
    </>
  );
}
