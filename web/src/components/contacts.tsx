// Contacts et réseau (v5) : formulaire, fiche, échanges, carte sur la page d'une offre.
// Tout est gardé dans /data/contacts.json. OpenPiston n'écrit à personne : on copie une adresse, on note un échange.
import { AtSign, BellRing, Check, Copy, ExternalLink, Link2, Loader2, MessageSquareQuote, Pencil, Phone, Plus, Trash2, UserRound, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cleEntreprise } from '@shared/entreprises';
import { LIBELLES_ECHANGE, TYPES_ECHANGE, type ChampsContact, type Contact, type Offre, type TypeEchange } from '@shared/types';
import { Markdown } from '@/components/markdown';
import { DialogueCopierModele } from '@/components/modeles';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from '@/components/ui/card';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { Champ, Liste, ZoneTexte } from '@/components/ui/input';
import { useActionContact, useContacts, useFichesEntreprises } from '@/lib/api';
import { copier } from '@/lib/copier';
import { ajouterJours, aujourdhui, dateFr } from '@/lib/format';
import { valeursDepuisContact } from '@/lib/modeles';
import { cn } from '@/lib/utils';

export const CHAMPS_VIDES: ChampsContact = {
  nom: '',
  entreprise: null,
  role: null,
  email: null,
  telephone: null,
  lien: null,
  origine: null,
  notes: '',
  offres: [],
  aRecontacter: null,
};

export const champsDe = (c: Contact): ChampsContact => ({
  nom: c.nom,
  entreprise: c.entreprise,
  role: c.role,
  email: c.email,
  telephone: c.telephone,
  lien: c.lien,
  origine: c.origine,
  notes: c.notes,
  offres: c.offres,
  aRecontacter: c.aRecontacter,
});

/** Libellé court : « Responsable logiciel, Cortex Mobilité ». */
export const sousTitreContact = (c: Contact) => [c.role, c.entreprise].filter(Boolean).join(', ');

function Etiquette({ htmlFor, children, obligatoire }: { htmlFor: string; children: ReactNode; obligatoire?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
      {obligatoire && <span className="text-danger-fg"> *</span>}
    </label>
  );
}

function Erreur({ erreur }: { erreur: Error | null }) {
  if (!erreur) return null;
  return (
    <p role="alert" className="rounded-md bg-danger-bg px-2.5 py-2 text-[12.5px] text-danger-fg">
      {erreur.message}
    </p>
  );
}

/** Ajout (sans `contact`) ou modification d'un contact. `prerempli` : entreprise ou offre liée, depuis une offre. */
export function DialogueContact({
  contact,
  prerempli,
  declencheur,
  onEnregistre,
}: {
  contact?: Contact;
  prerempli?: Partial<ChampsContact>;
  declencheur: ReactNode;
  onEnregistre?: (c: Contact) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [champs, setChamps] = useState<ChampsContact>(CHAMPS_VIDES);
  const m = useActionContact();
  const id = useId();
  const maj = (cle: keyof ChampsContact) => (e: { target: { value: string } }) => setChamps((c) => ({ ...c, [cle]: e.target.value }));
  const val = (cle: keyof ChampsContact) => (champs[cle] as string | null) ?? '';

  const ouvrir = (o: boolean) => {
    if (o) {
      setChamps(contact ? champsDe(contact) : { ...CHAMPS_VIDES, ...prerempli });
      m.reset();
    }
    setOuvert(o);
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={contact ? 'Modifier le contact' : 'Ajouter un contact'}
        description="Recruteur, personne rencontrée, ancien collègue… Gardé dans OpenPiston seul, jamais dans le dépôt."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-xl overflow-y-auto"
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await m.mutateAsync(contact ? { action: 'modifier', id: contact.id, champs } : { action: 'ajouter', champs });
              setOuvert(false);
              if (r.contact) onEnregistre?.(r.contact);
            } catch {
              /* erreur affichée sous le formulaire */
            }
          }}
        >
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-nom`} obligatoire>
              Nom
            </Etiquette>
            <Champ id={`${id}-nom`} required maxLength={120} value={val('nom')} onChange={maj('nom')} placeholder="Alex Martin" autoFocus />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-entreprise`}>Entreprise</Etiquette>
            <Champ id={`${id}-entreprise`} maxLength={200} value={val('entreprise')} onChange={maj('entreprise')} />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-role`}>Fonction</Etiquette>
            <Champ id={`${id}-role`} maxLength={120} value={val('role')} onChange={maj('role')} placeholder="Responsable recrutement" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-email`}>E-mail</Etiquette>
            <Champ id={`${id}-email`} type="email" maxLength={200} value={val('email')} onChange={maj('email')} />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-tel`}>Téléphone</Etiquette>
            <Champ id={`${id}-tel`} type="tel" maxLength={40} value={val('telephone')} onChange={maj('telephone')} />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-lien`}>LinkedIn ou autre lien</Etiquette>
            <Champ id={`${id}-lien`} maxLength={500} value={val('lien')} onChange={maj('lien')} placeholder="linkedin.com/in/…" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-origine`}>Rencontré comment</Etiquette>
            <Champ id={`${id}-origine`} maxLength={120} value={val('origine')} onChange={maj('origine')} placeholder="Salon, école, recommandation…" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-date`}>Reprendre contact le</Etiquette>
            <Champ id={`${id}-date`} type="date" value={val('aRecontacter')} onChange={maj('aRecontacter')} />
          </div>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-notes`}>Notes (Markdown)</Etiquette>
            <ZoneTexte id={`${id}-notes`} maxLength={20000} value={champs.notes} onChange={maj('notes')} className="min-h-24" />
          </div>
          <div className="sm:col-span-2">
            <Erreur erreur={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Bouton variante="fantome" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={m.isPending}>
              {m.isPending && <Loader2 aria-hidden className="animate-spin" />}
              {contact ? 'Enregistrer' : 'Ajouter'}
            </Bouton>
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

function BoutonCopier({ valeur, libelle }: { valeur: string; libelle: string }) {
  const [etat, setEtat] = useState<'repos' | 'ok' | 'echec'>('repos');
  return (
    <Bouton
      variante="fantome"
      taille="iconePetit"
      aria-label={`Copier ${libelle}`}
      title={etat === 'echec' ? 'Copie impossible : sélectionnez le texte' : `Copier ${libelle}`}
      onClick={async () => {
        setEtat((await copier(valeur)) ? 'ok' : 'echec');
        setTimeout(() => setEtat('repos'), 1500);
      }}
    >
      {etat === 'ok' ? <Check aria-hidden className="text-ok-fg" /> : <Copy aria-hidden />}
    </Bouton>
  );
}

function Coordonnee({ icone: Icone, valeur, libelle, lien }: { icone: typeof AtSign; valeur: string; libelle: string; lien?: string }) {
  return (
    <li className="flex items-center gap-2 py-1 text-[13px]">
      <Icone aria-hidden className="size-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate select-all" title={valeur}>
        {valeur}
      </span>
      {lien && (
        <a href={lien} target="_blank" rel="noreferrer noopener" className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" aria-label={`Ouvrir ${libelle} dans un nouvel onglet`}>
          <ExternalLink aria-hidden className="size-4" />
        </a>
      )}
      <BoutonCopier valeur={valeur} libelle={libelle} />
    </li>
  );
}

/** Formulaire d'un échange. `fait` : l'échange répond à une prise de contact prévue (la date prévue est effacée). */
function FormulaireEchange({ contact, fait, onFini }: { contact: Contact; fait: boolean; onFini: () => void }) {
  const [date, setDate] = useState(aujourdhui());
  const [type, setType] = useState<TypeEchange>('email');
  const [resume, setResume] = useState('');
  const m = useActionContact();
  const id = useId();
  return (
    <form
      className="space-y-2 rounded-lg border border-border bg-surface-2/50 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await m.mutateAsync({ action: 'echange', id: contact.id, echange: { date, type, resume }, fait });
          onFini();
        } catch {
          /* erreur affichée */
        }
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Etiquette htmlFor={`${id}-date`}>Date</Etiquette>
          <Champ id={`${id}-date`} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Etiquette htmlFor={`${id}-type`}>Type</Etiquette>
          <Liste id={`${id}-type`} value={type} onChange={(e) => setType(e.target.value as TypeEchange)}>
            {TYPES_ECHANGE.map((t) => (
              <option key={t} value={t}>
                {LIBELLES_ECHANGE[t]}
              </option>
            ))}
          </Liste>
        </div>
      </div>
      <div>
        <Etiquette htmlFor={`${id}-resume`}>Ce qui s’est dit</Etiquette>
        <ZoneTexte id={`${id}-resume`} maxLength={5000} value={resume} onChange={(e) => setResume(e.target.value)} className="min-h-20" />
      </div>
      <Erreur erreur={m.error} />
      <div className="flex justify-end gap-2">
        <Bouton variante="fantome" taille="petit" onClick={onFini}>
          Annuler
        </Bouton>
        <Bouton type="submit" variante="principal" taille="petit" disabled={m.isPending}>
          {m.isPending && <Loader2 aria-hidden className="animate-spin" />}
          Noter l’échange
        </Bouton>
      </div>
    </form>
  );
}

/** Détail d'un contact : coordonnées à copier, prise de contact prévue, offres liées, notes, échanges. */
export function FicheContact({ contact, offres, onSupprime }: { contact: Contact; offres: Offre[]; onSupprime?: () => void }) {
  const m = useActionContact();
  const [echange, setEchange] = useState<null | { fait: boolean }>(null);
  const [confirmer, setConfirmer] = useState(false);
  const jour = aujourdhui();
  const liees = contact.offres.map((id) => ({ id, offre: offres.find((o) => o.id === id) }));
  const prevoir = (d: string | null) => m.mutate({ action: 'modifier', id: contact.id, champs: { ...champsDe(contact), aRecontacter: d } });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{contact.nom}</h2>
          {sousTitreContact(contact) && <p className="text-[13px] text-muted">{sousTitreContact(contact)}</p>}
          {contact.origine && <p className="mt-0.5 text-[12px] text-subtle">Rencontré : {contact.origine}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <DialogueCopierModele
            valeursInitiales={valeursDepuisContact(contact)}
            declencheur={
              <Bouton taille="petit" variante="secondaire" title="Copier un modèle de message prérempli pour ce contact">
                <MessageSquareQuote aria-hidden /> Modèles
              </Bouton>
            }
          />
          <DialogueContact
            contact={contact}
            declencheur={
              <Bouton taille="petit">
                <Pencil aria-hidden /> Modifier
              </Bouton>
            }
          />
          <Bouton variante="fantome" taille="iconePetit" aria-label="Supprimer le contact" onClick={() => setConfirmer(true)}>
            <Trash2 aria-hidden />
          </Bouton>
        </div>
      </div>

      {confirmer && (
        <div role="alertdialog" aria-label="Supprimer le contact" className="space-y-2 rounded-lg border border-danger-fg/30 bg-danger-bg p-3 text-[13px]">
          <p>
            Supprimer <strong>{contact.nom}</strong> et ses {contact.echanges.length} échange(s) ? Une sauvegarde de la page Données permet de revenir en arrière.
          </p>
          <div className="flex justify-end gap-2">
            <Bouton variante="fantome" taille="petit" onClick={() => setConfirmer(false)}>
              Annuler
            </Bouton>
            <Bouton
              taille="petit"
              onClick={async () => {
                await m.mutateAsync({ action: 'supprimer', id: contact.id });
                onSupprime?.();
              }}
            >
              <Trash2 aria-hidden /> Supprimer
            </Bouton>
          </div>
        </div>
      )}

      {(contact.email || contact.telephone || contact.lien) && (
        <ul className="divide-y divide-border rounded-lg border border-border px-3">
          {contact.email && <Coordonnee icone={AtSign} valeur={contact.email} libelle="l’e-mail" />}
          {contact.telephone && <Coordonnee icone={Phone} valeur={contact.telephone} libelle="le téléphone" />}
          {contact.lien && <Coordonnee icone={Link2} valeur={contact.lien.replace(/^https?:\/\//, '')} libelle="le lien" lien={contact.lien} />}
        </ul>
      )}

      <section className="space-y-2">
        <h3 className="text-[13px] font-medium">Prochaine prise de contact</h3>
        {contact.aRecontacter ? (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Badge ton={contact.aRecontacter <= jour ? 'attention' : 'neutre'}>
              <BellRing aria-hidden className="size-3" /> {dateFr(contact.aRecontacter)}
              {contact.aRecontacter < jour ? ' (en retard)' : contact.aRecontacter === jour ? ' (aujourd’hui)' : ''}
            </Badge>
            <Bouton taille="petit" onClick={() => setEchange({ fait: true })}>
              <Check aria-hidden /> Fait
            </Bouton>
            <Bouton variante="fantome" taille="petit" onClick={() => prevoir(null)}>
              <X aria-hidden /> Retirer
            </Bouton>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
            Rien de prévu.
            {[7, 14, 30].map((n) => (
              <Bouton key={n} variante="fantome" taille="petit" onClick={() => prevoir(ajouterJours(jour, n))}>
                dans {n} jours
              </Bouton>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-medium">Offres liées</h3>
        {liees.length === 0 ? (
          <p className="text-[12.5px] text-subtle">Aucune. Liez un contact depuis la page d’une offre.</p>
        ) : (
          <ul className="space-y-1 text-[13px]">
            {liees.map(({ id, offre }) => (
              <li key={id} className="flex items-center gap-2">
                {offre ? (
                  <Link to={`/offres/${offre.id}`} className="min-w-0 flex-1 truncate hover:underline">
                    <span className="font-medium">{offre.entreprise ?? 'Entreprise non indiquée'}</span> <span className="text-muted">— {offre.poste ?? 'poste non indiqué'}</span>
                  </Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-subtle">Offre introuvable ({id})</span>
                )}
                <Bouton variante="fantome" taille="iconePetit" aria-label="Délier cette offre" onClick={() => m.mutate({ action: 'lier', id: contact.id, offre: id, lie: false })}>
                  <X aria-hidden />
                </Bouton>
              </li>
            ))}
          </ul>
        )}
      </section>

      {contact.notes && (
        <section className="space-y-1">
          <h3 className="text-[13px] font-medium">Notes</h3>
          <Markdown texte={contact.notes} sautsDeLigne className="text-[13px]" />
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-medium">Échanges</h3>
          {!echange && (
            <Bouton variante="fantome" taille="petit" onClick={() => setEchange({ fait: false })}>
              <Plus aria-hidden /> Noter un échange
            </Bouton>
          )}
        </div>
        {echange && <FormulaireEchange contact={contact} fait={echange.fait} onFini={() => setEchange(null)} />}
        {contact.echanges.length === 0 && !echange ? (
          <p className="text-[12.5px] text-subtle">Aucun échange noté.</p>
        ) : (
          <ol className="space-y-2">
            {contact.echanges.map((e) => (
              <li key={e.id} className="group rounded-lg border border-border px-3 py-2 text-[13px]">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-muted tabular-nums">{dateFr(e.date)}</span>
                  <Badge>{LIBELLES_ECHANGE[e.type]}</Badge>
                  <span className="flex-1" />
                  <Bouton
                    variante="fantome"
                    taille="iconePetit"
                    aria-label={`Supprimer l’échange du ${dateFr(e.date)}`}
                    className="opacity-60 group-hover:opacity-100"
                    onClick={() => m.mutate({ action: 'supprimerEchange', id: contact.id, echange: e.id })}
                  >
                    <Trash2 aria-hidden />
                  </Bouton>
                </div>
                {e.resume && <p className="mt-1 whitespace-pre-wrap">{e.resume}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
      <Erreur erreur={m.error} />
    </div>
  );
}

/** Carte « Contacts » de la page d'une offre : contacts liés, suggestions de la même entreprise, lier un contact existant ou en créer un. */
export function CarteContactsOffre({ offre }: { offre: Offre }) {
  const { data } = useContacts();
  const fiches = useFichesEntreprises();
  const m = useActionContact();
  const [choix, setChoix] = useState('');
  const id = useId();
  if (!data) return null;
  if (data.erreur) {
    return (
      <Carte>
        <EnteteCarte>
          <TitreCarte>Contacts</TitreCarte>
        </EnteteCarte>
        <CorpsCarte>
          <p className="text-[12.5px] text-warning-fg">{data.erreur}</p>
        </CorpsCarte>
      </Carte>
    );
  }
  const lies = data.contacts.filter((c) => c.offres.includes(offre.id));
  const cleOffre = offre.cleEntreprise ?? (offre.entreprise ? cleEntreprise(offre.entreprise) : '');
  const clesEntreprise = new Set<string>();
  if (cleOffre) clesEntreprise.add(cleOffre);
  if (cleOffre && fiches.data?.fiches) {
    const fiche = fiches.data.fiches.find((f) => f.cle === cleOffre);
    if (fiche) {
      for (const a of fiche.alias) {
        const k = cleEntreprise(a);
        if (k) clesEntreprise.add(k);
      }
    }
  }
  const memeEntreprise = (c: Contact) => clesEntreprise.size > 0 && !!c.entreprise && clesEntreprise.has(cleEntreprise(c.entreprise));
  const nonLies = data.contacts.filter((c) => !c.offres.includes(offre.id));
  const suggeres = nonLies.filter(memeEntreprise).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const autres = nonLies.filter((c) => !memeEntreprise(c)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <UserRound aria-hidden className="size-4 text-muted" /> Contacts
        </TitreCarte>
        <DialogueContact
          prerempli={{ entreprise: offre.entreprise, offres: [offre.id] }}
          declencheur={
            <Bouton variante="fantome" taille="petit">
              <Plus aria-hidden /> Nouveau
            </Bouton>
          }
        />
      </EnteteCarte>
      <CorpsCarte className="space-y-3">
        {lies.length === 0 ? (
          <p className="text-[12.5px] text-subtle">Aucun contact lié à cette offre.</p>
        ) : (
          <ul className="divide-y divide-border">
            {lies.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5 text-[13px]">
                <Link to={`/contacts?c=${c.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate font-medium">{c.nom}</span>
                  {sousTitreContact(c) && <span className="block truncate text-[12px] text-muted">{sousTitreContact(c)}</span>}
                </Link>
                {c.aRecontacter && (
                  <Badge ton={c.aRecontacter <= aujourdhui() ? 'attention' : 'neutre'} title="Reprendre contact le">
                    <BellRing aria-hidden className="size-3" /> {dateFr(c.aRecontacter, true)}
                  </Badge>
                )}
                <Bouton variante="fantome" taille="iconePetit" aria-label={`Délier ${c.nom}`} onClick={() => m.mutate({ action: 'lier', id: c.id, offre: offre.id, lie: false })}>
                  <X aria-hidden />
                </Bouton>
              </li>
            ))}
          </ul>
        )}
        {suggeres.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-border bg-surface-2/40 p-2.5">
            <p className="text-[12px] font-medium text-muted">
              Déjà noté{suggeres.length > 1 ? 's' : ''} chez {offre.entreprise ?? 'cette entreprise'} :
            </p>
            <ul className="divide-y divide-border/70">
              {suggeres.map((c) => (
                <li key={c.id} className="flex items-center gap-2 py-1 text-[13px] first:pt-0 last:pb-0">
                  <Link to={`/contacts?c=${c.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="font-medium">{c.nom}</span>
                    {c.role && <span className="text-muted"> — {c.role}</span>}
                  </Link>
                  <Bouton
                    variante="secondaire"
                    taille="petit"
                    className="h-7 shrink-0 text-[12px]"
                    disabled={m.isPending}
                    onClick={() => m.mutate({ action: 'lier', id: c.id, offre: offre.id, lie: true })}
                  >
                    <Link2 aria-hidden /> Lier
                  </Bouton>
                </li>
              ))}
            </ul>
          </div>
        )}
        {autres.length > 0 && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (choix) m.mutate({ action: 'lier', id: choix, offre: offre.id, lie: true }, { onSuccess: () => setChoix('') });
            }}
          >
            <label htmlFor={`${id}-lier`} className="sr-only">
              Lier un contact existant
            </label>
            <Liste id={`${id}-lier`} value={choix} onChange={(e) => setChoix(e.target.value)} className={cn('h-8 text-[13px]', !choix && 'text-subtle')}>
              <option value="">Lier un autre contact…</option>
              {autres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                  {c.entreprise ? ` — ${c.entreprise}` : ''}
                </option>
              ))}
            </Liste>
            <Bouton type="submit" taille="petit" disabled={!choix || m.isPending}>
              Lier
            </Bouton>
          </form>
        )}
        <Erreur erreur={m.error} />
      </CorpsCarte>
    </Carte>
  );
}
