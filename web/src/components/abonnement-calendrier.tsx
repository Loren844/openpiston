// Dialogue « Abonnement calendrier » (v7.4) : un lien secret que le calendrier du téléphone relit tout seul.
// Le téléphone va chercher le flux lui-même (réseau local ou VPN) : aucun service de calendrier en ligne n'est appelé.
import { Check, Copy, RefreshCw, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Bouton, variantesBouton } from '@/components/ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { useCalendrier, useModifierCalendrier } from '@/lib/api';
import { copier } from '@/lib/copier';

export function DialogueAbonnementCalendrier() {
  const { data, error } = useCalendrier();
  const modifier = useModifierCalendrier();
  const [copie, setCopie] = useState(false);
  const url = data?.chemin ? `${window.location.origin}${data.chemin}` : null;
  const webcal = url?.replace(/^https?:/, 'webcal:');
  const enCours = modifier.isPending;

  return (
    <Dialogue>
      <DeclencheurDialogue asChild>
        <Bouton type="button" taille="petit" variante="secondaire">
          <Smartphone aria-hidden /> S’abonner sur le téléphone
        </Bouton>
      </DeclencheurDialogue>
      <ContenuDialogue
        titre="Abonnement calendrier"
        description="Un lien secret que le calendrier de votre téléphone relit tout seul : entretiens, tests, relances et contacts à reprendre s’y mettent à jour sans export."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-xl overflow-y-auto"
      >
        <div className="space-y-4 text-[13px]">
          {(error || data?.erreur || modifier.error) && (
            <p className="rounded-md bg-warning-bg px-3 py-2 text-[12.5px] text-warning-fg">{error?.message ?? data?.erreur ?? modifier.error?.message}</p>
          )}

          {!url ? (
            <section className="space-y-2">
              <p className="text-muted">
                Le calendrier d’un téléphone ne sait pas saisir un mot de passe : l’adresse contient donc un jeton secret qui n’ouvre que l’agenda, en lecture. Vous
                pouvez le changer ou le désactiver à tout moment.
              </p>
              <Bouton type="button" variante="principal" disabled={enCours || !data} onClick={() => modifier.mutate({ type: 'nouveau' })}>
                Créer le lien d’abonnement
              </Bouton>
            </section>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="font-medium">Votre lien</h3>
                <div className="flex gap-2">
                  <input readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-2 py-1.5 font-mono text-[12px]" aria-label="Lien d’abonnement" />
                  <Bouton
                    type="button"
                    taille="petit"
                    variante="secondaire"
                    onClick={async () => {
                      if (await copier(url)) {
                        setCopie(true);
                        setTimeout(() => setCopie(false), 1500);
                      }
                    }}
                  >
                    {copie ? <Check aria-hidden /> : <Copy aria-hidden />} {copie ? 'Copié' : 'Copier'}
                  </Bouton>
                </div>
                <a href={webcal} className={variantesBouton({ variante: 'principal', taille: 'petit' })}>
                  <Smartphone aria-hidden /> Ajouter au calendrier (iPhone, Mac)
                </a>
                <p className="text-[12px] text-subtle">Ouvrez cette page sur le téléphone pour toucher le bouton directement.</p>
              </section>

              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={data!.rappels}
                  disabled={enCours}
                  onChange={(e) => modifier.mutate({ type: 'rappels', rappels: e.target.checked })}
                  className="mt-0.5 size-4 shrink-0 rounded border-border accent-accent"
                />
                <span>
                  Rappels : entretien 1 h avant, relances, tests et contacts à 9 h le jour même.
                  <span className="block text-[12px] text-muted">Sur iPhone, désactivez « Supprimer les alarmes » dans les réglages de l’abonnement pour les recevoir.</span>
                </span>
              </label>

              <section className="space-y-1.5">
                <h3 className="font-medium">Installer</h3>
                <ul className="list-disc space-y-1 pl-5 text-muted">
                  <li>
                    <strong className="text-foreground">iPhone</strong> : le bouton ci-dessus, ou <em>Réglages → Calendrier → Comptes → Ajouter un compte → Autre → Ajouter un calendrier avec abonnement</em>, puis collez le lien.
                  </li>
                  <li>
                    <strong className="text-foreground">Android</strong> : installez l’application libre <em>ICSx⁵</em>, ajoutez le lien, et le calendrier apparaît dans Google Agenda ou tout autre agenda du téléphone.
                  </li>
                  <li>
                    <strong className="text-foreground">Pas Google Agenda « À partir de l’URL »</strong> : ce sont les serveurs de Google qui iraient chercher le lien, or OpenPiston n’est pas joignable depuis Internet (et c’est voulu).
                  </li>
                </ul>
                <p className="text-[12px] text-subtle">
                  Le téléphone se met à jour quand il joint OpenPiston (réseau local ou VPN actif) ; le reste du temps, il garde la dernière version.
                </p>
              </section>

              <section className="space-y-2 border-t border-border pt-3">
                <p className="text-[12px] text-muted">
                  Qui a ce lien voit votre agenda (entreprises, postes, noms des contacts). S’il a fuité, créez-en un nouveau : l’ancien cesse aussitôt de marcher, et il faudra
                  réabonner le téléphone.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Bouton
                    type="button"
                    taille="petit"
                    variante="secondaire"
                    disabled={enCours}
                    onClick={() => window.confirm('Créer un nouveau lien ? L’ancien cessera de marcher sur vos appareils.') && modifier.mutate({ type: 'nouveau' })}
                  >
                    <RefreshCw aria-hidden /> Nouveau lien
                  </Bouton>
                  <Bouton
                    type="button"
                    taille="petit"
                    variante="secondaire"
                    disabled={enCours}
                    onClick={() => window.confirm('Désactiver l’abonnement ? Le lien cessera de marcher.') && modifier.mutate({ type: 'desactiver' })}
                  >
                    Désactiver
                  </Bouton>
                </div>
              </section>
            </>
          )}
        </div>
      </ContenuDialogue>
    </Dialogue>
  );
}
