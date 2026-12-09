// Contrôles automatiques avant envoi (v4) : lus sur le serveur à chaque ouverture, rien n'est corrigé tout seul.
import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { ControleEnvoi } from '@shared/types';
import { useControles } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Bouton } from './ui/button';
import { Carte, CorpsCarte, EnteteCarte, TitreCarte } from './ui/card';

const STYLE: Record<ControleEnvoi['niveau'], { icone: typeof Info; classe: string; libelle: string }> = {
  erreur: { icone: XCircle, classe: 'text-danger-fg', libelle: 'À corriger' },
  attention: { icone: AlertTriangle, classe: 'text-warning-fg', libelle: 'À vérifier' },
  info: { icone: Info, classe: 'text-muted', libelle: 'Info' },
  ok: { icone: CheckCircle2, classe: 'text-ok-fg', libelle: 'OK' },
};

const DOCUMENT = { cv: 'CV', lettre: 'Lettre' } as const;

export function CarteControles({ offreId }: { offreId: string }) {
  const q = useControles(offreId);
  const [voirOk, setVoirOk] = useState(false);
  const liste = q.data?.controles ?? [];
  const nb = (n: ControleEnvoi['niveau']) => liste.filter((c) => c.niveau === n).length;
  const visibles = voirOk ? liste : liste.filter((c) => c.niveau !== 'ok');

  return (
    <Carte>
      <EnteteCarte>
        <TitreCarte className="flex items-center gap-1.5">
          <ShieldCheck aria-hidden className="size-4" /> Contrôles automatiques
        </TitreCarte>
        <Bouton taille="iconePetit" variante="fantome" aria-label="Relancer les contrôles" title="Relancer les contrôles" onClick={() => q.refetch()} disabled={q.isFetching}>
          {q.isFetching ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />}
        </Bouton>
      </EnteteCarte>
      <CorpsCarte>
        {q.isPending ? (
          <p className="text-[12.5px] text-muted">Contrôle des documents…</p>
        ) : q.error ? (
          <p role="alert" className="text-[12.5px] text-danger-fg">
            {q.error.message}
          </p>
        ) : (
          <>
            <p className="mb-2 text-[12.5px] text-muted" role="status">
              {nb('erreur') ? `${nb('erreur')} à corriger` : 'Rien à corriger'}
              {nb('attention') ? ` · ${nb('attention')} à vérifier` : ''} · {nb('ok')} contrôle{nb('ok') > 1 ? 's' : ''} passé{nb('ok') > 1 ? 's' : ''}
            </p>
            {visibles.length > 0 && (
              <ul className="space-y-1.5">
                {visibles.map((c, i) => {
                  const s = STYLE[c.niveau];
                  return (
                    <li key={i} className="flex gap-2 text-[12.5px] leading-snug">
                      <s.icone aria-label={s.libelle} className={cn('mt-px size-4 shrink-0', s.classe)} />
                      <span>
                        {c.document && <span className="font-medium">{DOCUMENT[c.document]} : </span>}
                        {c.message}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {nb('ok') > 0 && (
              <button type="button" className="mt-2 text-[12px] text-accent hover:underline" onClick={() => setVoirOk((v) => !v)}>
                {voirOk ? 'Masquer les contrôles passés' : 'Voir les contrôles passés'}
              </button>
            )}
            <p className="mt-2 text-[11.5px] text-subtle">Indicatif : rien n’est corrigé ni envoyé automatiquement.</p>
          </>
        )}
      </CorpsCarte>
    </Carte>
  );
}
