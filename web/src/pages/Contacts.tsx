// Contacts et réseau (v5) : liste à gauche, fiche à droite (`?c=<id>`). Sur téléphone, l'une puis l'autre.
import { AlertCircle, ArrowLeft, BellRing, Search, UserRound, UserRoundPlus, Users } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Contact } from '@shared/types';
import { DialogueContact, FicheContact, sousTitreContact } from '@/components/contacts';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Carte, CorpsCarte } from '@/components/ui/card';
import { Champ } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useContacts, useDonnees } from '@/lib/api';
import { aujourdhui, dateFr, pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

/** Texte dans lequel on cherche un contact. */
export const texteContact = (c: Contact) =>
  normaliserRecherche([c.nom, c.entreprise, c.role, c.email, c.telephone, c.origine, c.notes, ...c.echanges.map((e) => e.resume)].filter(Boolean).join(' '));

export function PageContacts() {
  const contacts = useContacts();
  const donnees = useDonnees();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const filtre = params.get('filtre') ?? '';
  const choisi = params.get('c');
  const jour = aujourdhui();

  const maj = (cle: string, valeur: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (valeur) n.set(cle, valeur);
        else n.delete(cle);
        return n;
      },
      { replace: cle !== 'c' },
    );

  const liste = useMemo(() => {
    const tous = contacts.data?.contacts ?? [];
    const mots = motsRecherche(q);
    return tous
      .filter((c) => (filtre === 'a-reprendre' ? c.aRecontacter && c.aRecontacter <= jour : true))
      .filter((c) => !mots.length || correspond(texteContact(c), mots))
      .sort((a, b) => (a.aRecontacter ?? '9999').localeCompare(b.aRecontacter ?? '9999') || a.nom.localeCompare(b.nom, 'fr'));
  }, [contacts.data, q, filtre, jour]);

  if (contacts.isPending)
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-40" />
        <Squelette className="h-64" />
      </div>
    );
  if (contacts.error) return <EtatVide icone={AlertCircle} titre="Contacts indisponibles">{contacts.error.message}</EtatVide>;

  const tous = contacts.data.contacts;
  const contact = tous.find((c) => c.id === choisi);
  const aReprendre = tous.filter((c) => c.aRecontacter && c.aRecontacter <= jour).length;
  const ajouter = (
    <DialogueContact
      onEnregistre={(c) => maj('c', c.id)}
      declencheur={
        <Bouton variante="principal" taille="petit">
          <UserRoundPlus aria-hidden /> Ajouter un contact
        </Bouton>
      }
    />
  );

  return (
    <>
      <EntetePage
        titre="Contacts"
        description={`Votre réseau : ${pluriel(tous.length, 'contact')}${aReprendre ? `, ${aReprendre} à reprendre` : ''}. Gardé dans OpenPiston, jamais dans le dépôt ; rien n’est envoyé à personne.`}
        actions={ajouter}
      />
      {contacts.data.erreur && <p className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-[13px] text-warning-fg">{contacts.data.erreur}</p>}

      {tous.length === 0 ? (
        <EtatVide icone={Users} titre="Aucun contact" action={ajouter}>
          Notez les recruteurs et les personnes rencontrées (salon, école, réseau), liez-les aux offres et prévoyez quand les recontacter.
        </EtatVide>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className={cn('space-y-3', contact && 'hidden lg:block')}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
                <Champ
                  type="search"
                  aria-label="Rechercher un contact (nom, entreprise, notes, échanges)"
                  placeholder="Rechercher…"
                  value={q}
                  onChange={(e) => maj('q', e.target.value)}
                  className="pl-8"
                />
              </div>
              <Bouton
                taille="petit"
                className="h-9"
                aria-pressed={filtre === 'a-reprendre'}
                variante={filtre === 'a-reprendre' ? 'principal' : 'secondaire'}
                onClick={() => maj('filtre', filtre === 'a-reprendre' ? null : 'a-reprendre')}
                title="Prise de contact prévue aujourd’hui ou en retard"
              >
                <BellRing aria-hidden /> À reprendre
              </Bouton>
            </div>
            <Carte>
              {liste.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-muted">Aucun contact ne correspond.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {liste.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={`/contacts?${new URLSearchParams({ ...Object.fromEntries(params), c: c.id })}`}
                        aria-current={c.id === choisi ? 'true' : undefined}
                        className={cn('flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2', c.id === choisi && 'bg-accent-soft hover:bg-accent-soft')}
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-[12px] font-medium text-muted" aria-hidden>
                          {c.nom
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((m) => m[0]?.toUpperCase())
                            .join('')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium">{c.nom}</span>
                          <span className="block truncate text-[12px] text-muted">{sousTitreContact(c) || 'non indiqué'}</span>
                        </span>
                        {c.aRecontacter && (
                          <Badge ton={c.aRecontacter <= jour ? 'attention' : 'neutre'} title="Reprendre contact le">
                            <BellRing aria-hidden className="size-3" /> {dateFr(c.aRecontacter, true)}
                          </Badge>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
          </div>

          <div className={cn(!contact && 'hidden lg:block')}>
            {contact ? (
              <Carte>
                <CorpsCarte className="pt-4">
                  <Bouton variante="fantome" taille="petit" className="mb-2 -ml-2 lg:hidden" onClick={() => maj('c', null)}>
                    <ArrowLeft aria-hidden /> Tous les contacts
                  </Bouton>
                  <FicheContact contact={contact} offres={donnees.data?.offres ?? []} onSupprime={() => maj('c', null)} />
                </CorpsCarte>
              </Carte>
            ) : (
              <EtatVide icone={UserRound} titre={choisi ? 'Contact introuvable' : 'Choisissez un contact'}>
                {choisi ? 'Il a peut-être été supprimé.' : 'Sa fiche s’affiche ici : coordonnées à copier, offres liées, échanges.'}
              </EtatVide>
            )}
          </div>
        </div>
      )}
    </>
  );
}
