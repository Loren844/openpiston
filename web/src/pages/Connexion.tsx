import { Lock, WifiOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Bouton } from '@/components/ui/button';
import { Champ } from '@/components/ui/input';
import { useConnexion } from '@/lib/api';

export function PageConnexion() {
  const [mdp, setMdp] = useState('');
  const connexion = useConnexion();
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (mdp) connexion.mutate(mdp);
  };
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={soumettre} className="w-full max-w-sm rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-8" />
          <div>
            <h1 className="text-base font-semibold tracking-tight">OpenPiston</h1>
            <p className="text-[13px] text-muted">Suivi de recherche d’emploi</p>
          </div>
        </div>
        <label htmlFor="mdp" className="mb-1.5 block text-sm font-medium">
          Mot de passe
        </label>
        <Champ
          id="mdp"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={mdp}
          onChange={(e) => setMdp(e.target.value)}
          aria-invalid={connexion.isError}
          aria-describedby={connexion.isError ? 'erreur-mdp' : undefined}
        />
        {connexion.isError && (
          <p id="erreur-mdp" role="alert" className="mt-2 text-[13px] text-danger-fg">
            {connexion.error.message}
          </p>
        )}
        <Bouton type="submit" variante="principal" className="mt-4 w-full" disabled={!mdp || connexion.isPending}>
          <Lock aria-hidden />
          {connexion.isPending ? 'Vérification…' : 'Se connecter'}
        </Bouton>
        <details className="mt-4 text-[12.5px] text-muted">
          <summary className="cursor-pointer select-none hover:text-foreground">Mot de passe oublié ?</summary>
          <p className="mt-2">
            Il n’est stocké nulle part dans l’application : c’est la variable <code>OPENPISTON_PASSWORD</code> du fichier
            de configuration Docker (<code>docker-compose.yml</code> ou <code>.env</code>) sur la machine qui héberge
            OpenPiston. Lisez-la ou changez-la là, puis redémarrez le conteneur. Vos données ne sont pas touchées.
          </p>
        </details>
      </form>
    </main>
  );
}

/** Le serveur ne répond pas (réseau coupé, VPN déconnecté, NAS éteint). Aucune donnée n'est gardée hors ligne. */
export function PageInjoignable({ horsLigne = false, relancer }: { horsLigne?: boolean; relancer: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <div role="alert" className="w-full max-w-sm rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2.5">
          <WifiOff aria-hidden className="size-6 text-muted" />
          <h1 className="text-base font-semibold tracking-tight">{horsLigne ? 'Hors connexion' : 'Serveur injoignable'}</h1>
        </div>
        <p className="text-sm text-muted">
          {horsLigne ? 'L’appareil n’a pas de réseau.' : 'OpenPiston ne répond pas.'} Vérifiez la connexion au réseau local ou au VPN,
          puis réessayez. Les données restent sur le serveur : rien n’est gardé hors ligne.
        </p>
        <Bouton className="mt-5 w-full" onClick={relancer}>
          Réessayer
        </Bouton>
      </div>
    </main>
  );
}
