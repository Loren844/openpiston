// Page Messages (/messages, raccourci g i) :
// Boîte de réception IMAP lecture seule, tutoriel Gmail + garanties sécurité, filtrage et rattachement aux offres.
import { AlertCircle, Inbox, Mail, RefreshCw, Search, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { EtatVide } from '@/components/etat-vide';
import { EntetePage } from '@/components/layout';
import { LigneMail, PanneauConfigImap } from '@/components/mails';
import { Badge } from '@/components/ui/badge';
import { Bouton } from '@/components/ui/button';
import { Champ } from '@/components/ui/input';
import { Squelette } from '@/components/ui/skeleton';
import { useContacts, useDonnees, useMails, useSynchroniserMails } from '@/lib/api';
import { dateHeureFr, pluriel } from '@/lib/format';
import { correspond, motsRecherche, normaliserRecherche } from '@/lib/recherche';
import { cn } from '@/lib/utils';

type FiltreMail = 'tous' | 'non_lus' | 'a_rattacher' | 'rattaches' | 'ignores';

export function PageMessages() {
  const mails = useMails();
  const donnees = useDonnees();
  const contacts = useContacts();
  const synchro = useSynchroniserMails();
  const [params] = useSearchParams();
  const lieu = useLocation();

  const mailCible = params.get('m') || (lieu.hash ? lieu.hash.slice(1) : null);
  const [filtre, setFiltre] = useState<FiltreMail>('tous');
  const [q, setQ] = useState('');
  const [configOuverte, setConfigOuverte] = useState<boolean | null>(null);
  const [resumeSynchro, setResumeSynchro] = useState<string | null>(null);

  const d = mails.data;
  const afficherConfig = configOuverte ?? (d ? !d.config.configure : false);

  // Si on arrive via Ctrl+K sur un message précis, on s'assure qu'il est visible et on défile jusqu'à lui.
  useEffect(() => {
    if (!mailCible || !d) return;
    const trouve = d.mails.find((m) => m.id === mailCible);
    if (!trouve) return;
    if (trouve.ignore) setFiltre('ignores');
    else setFiltre('tous');
    requestAnimationFrame(() => {
      document.getElementById(mailCible)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [mailCible, d]);

  const offres = donnees.data?.offres ?? [];
  const listeContacts = contacts.data?.contacts ?? [];

  const compteurs = useMemo(() => {
    const tous = d?.mails ?? [];
    const actifs = tous.filter((m) => !m.ignore);
    return {
      tous: actifs.length,
      non_lus: actifs.filter((m) => !m.lu).length,
      a_rattacher: actifs.filter((m) => !m.rattachement || m.rattachement.confiance === 'suggestion').length,
      rattaches: actifs.filter((m) => Boolean(m.rattachement)).length,
      ignores: tous.filter((m) => m.ignore).length,
    };
  }, [d?.mails]);

  const filtres = useMemo(() => {
    const tous = d?.mails ?? [];
    const mots = motsRecherche(q);
    return tous
      .filter((m) => {
        if (filtre === 'ignores') return m.ignore;
        if (m.ignore) return false;
        if (filtre === 'non_lus') return !m.lu;
        if (filtre === 'a_rattacher') return !m.rattachement || m.rattachement.confiance === 'suggestion';
        if (filtre === 'rattaches') return Boolean(m.rattachement);
        return true;
      })
      .filter((m) => {
        if (!mots.length) return true;
        const offre = m.rattachement ? offres.find((o) => o.id === m.rattachement!.offreId) : null;
        const texte = normaliserRecherche(
          [m.objet, m.expediteurNom, m.expediteurEmail, m.texte, offre?.entreprise, offre?.poste].filter(Boolean).join(' '),
        );
        return correspond(texte, mots);
      });
  }, [d?.mails, filtre, q, offres]);

  const lancerSynchro = () => {
    setResumeSynchro(null);
    synchro.mutate(undefined, {
      onSuccess: (r) => {
        setResumeSynchro(
          r.ajoutes > 0 ? `${pluriel(r.ajoutes, 'nouveau message')} importé${r.ajoutes > 1 ? 's' : ''}.` : 'Boîte déjà à jour (aucun nouveau message).',
        );
      },
    });
  };

  if (mails.isPending) {
    return (
      <div className="space-y-4">
        <Squelette className="h-7 w-48" />
        <Squelette className="h-44" />
        <Squelette className="h-64" />
      </div>
    );
  }
  if (mails.error) {
    return (
      <EtatVide icone={AlertCircle} titre="Impossible de charger les messages">
        {mails.error.message}
      </EtatVide>
    );
  }

  const etat = mails.data;
  const onglets: { id: FiltreMail; libelle: string; n: number }[] = [
    { id: 'tous', libelle: 'Tous', n: compteurs.tous },
    { id: 'non_lus', libelle: 'Non lus', n: compteurs.non_lus },
    { id: 'a_rattacher', libelle: 'À rattacher', n: compteurs.a_rattacher },
    { id: 'rattaches', libelle: 'Rattachés', n: compteurs.rattaches },
    { id: 'ignores', libelle: 'Ignorés', n: compteurs.ignores },
  ];

  return (
    <div className="space-y-6">
      <EntetePage
        titre="Messages"
        description={
          etat.config.configure ? (
            <>
              Lecture seule du libellé <strong className="font-medium text-foreground">{etat.config.dossier}</strong> ({etat.config.utilisateur})
              {etat.derniereSynchro ? ` · dernière synchro ${dateHeureFr(etat.derniereSynchro)}` : ' · pas encore synchronisé'}
              {etat.config.synchroMinutes > 0 ? ` · auto toutes les ${etat.config.synchroMinutes} min` : ' · synchro manuelle'}
            </>
          ) : (
            'Centralisez automatiquement les e-mails liés à vos candidatures depuis un libellé Gmail dédié, en lecture seule.'
          )
        }
        actions={
          <>
            {etat.config.configure && (
              <Bouton variante="principal" disabled={synchro.isPending || etat.enCours} onClick={lancerSynchro}>
                <RefreshCw aria-hidden className={cn((synchro.isPending || etat.enCours) && 'animate-spin')} />
                {synchro.isPending || etat.enCours ? 'Synchronisation…' : 'Synchroniser'}
              </Bouton>
            )}
            <Bouton
              variante={afficherConfig ? 'secondaire' : 'fantome'}
              onClick={() => setConfigOuverte((v) => !(v ?? !etat.config.configure))}
            >
              <Settings2 aria-hidden />
              {afficherConfig ? 'Masquer la config' : 'Configuration & guide Gmail'}
            </Bouton>
          </>
        }
      />

      {etat.erreurStockage && (
        <div role="alert" className="rounded-md bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger-fg">
          {etat.erreurStockage}
        </div>
      )}
      {(synchro.error || etat.derniereErreur) && (
        <div role="alert" className="rounded-md bg-warning-bg px-3.5 py-2.5 text-[13px] text-warning-fg">
          {synchro.error?.message ?? etat.derniereErreur}
        </div>
      )}
      {resumeSynchro && (
        <div role="status" className="rounded-md bg-ok-bg px-3.5 py-2 text-[13px] text-ok-fg">
          {resumeSynchro}
        </div>
      )}

      {afficherConfig && (
        <PanneauConfigImap
          config={etat.config}
          onConnecte={() => {
            setConfigOuverte(true);
          }}
        />
      )}

      {(etat.config.configure || etat.mails.length > 0) && (
        <section aria-label="Boîte de réception" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar -mx-3.5 flex flex-nowrap gap-1 overflow-x-auto px-3.5 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filtrer les messages">
              {onglets.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="tab"
                  aria-selected={filtre === o.id}
                  onClick={() => setFiltre(o.id)}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors sm:h-8 sm:px-2.5',
                    filtre === o.id
                      ? 'bg-surface-2 text-foreground'
                      : 'text-muted hover:bg-surface-2/60 hover:text-foreground',
                  )}
                >
                  <span>{o.libelle}</span>
                  {o.n > 0 && (
                    <Badge ton={o.id === 'non_lus' ? 'accent' : o.id === 'a_rattacher' ? 'attention' : 'neutre'}>
                      {o.n}
                    </Badge>
                  )}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle" />
              <Champ
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher un message, expéditeur…"
                className="pl-8"
                aria-label="Rechercher un message"
              />
            </div>
          </div>

          {filtres.length > 0 ? (
            <div className="space-y-2">
              {filtres.map((m) => (
                <LigneMail
                  key={m.id}
                  mail={m}
                  offres={offres}
                  contacts={listeContacts}
                  ouvertParDefaut={m.id === mailCible}
                />
              ))}
            </div>
          ) : (
            <EtatVide
              icone={etat.mails.length === 0 ? Inbox : Mail}
              titre={
                etat.mails.length === 0
                  ? 'Aucun message importé pour le moment'
                  : 'Aucun message ne correspond à ce filtre'
              }
              action={
                etat.mails.length === 0 && etat.config.configure ? (
                  <Bouton variante="principal" disabled={synchro.isPending} onClick={lancerSynchro}>
                    <RefreshCw aria-hidden className={cn(synchro.isPending && 'animate-spin')} />
                    Synchroniser maintenant
                  </Bouton>
                ) : undefined
              }
            >
              {etat.mails.length === 0
                ? `Placez des e-mails de recruteurs dans votre libellé « ${etat.config.dossier} » puis cliquez sur Synchroniser.`
                : 'Essayez un autre onglet ou effacez le texte de recherche.'}
            </EtatVide>
          )}
        </section>
      )}
    </div>
  );
}
