import { FileText, Mail, Pencil } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DocumentCandidature, Rattachement } from '@shared/types';
import { urlEditeur, urlPdf, useModifierSuivi } from '@/lib/api';
import { Badge } from './ui/badge';
import { Liste } from './ui/input';

interface Props {
  type: 'cv' | 'lettre';
  r: Rattachement | null;
  doc: DocumentCandidature | undefined;
  /** Pour le rattachement manuel. Absent : lecture seule. */
  edition?: { offreId: string; documents: DocumentCandidature[]; nonRattaches: Set<string>; manuel: boolean; lectureSeule: boolean };
}

function ChoixDocument({ type, r, edition, fermer }: Required<Pick<Props, 'type' | 'edition'>> & { r: Rattachement | null; fermer: () => void }) {
  const m = useModifierSuivi(edition.offreId);
  const id = useId();
  const docs = edition.documents
    .filter((d) => d.type === type)
    .sort((a, b) => Number(edition.nonRattaches.has(b.id)) - Number(edition.nonRattaches.has(a.id)) || a.nom.localeCompare(b.nom));
  const valeur = edition.manuel ? (r ? r.documentId : '__aucun') : '__auto';
  return (
    <div className="mt-2">
      <label htmlFor={id} className="sr-only">
        {type === 'cv' ? 'CV' : 'Lettre'} rattaché
      </label>
      <Liste
        id={id}
        className="h-8 text-[12.5px]"
        value={valeur}
        disabled={m.isPending}
        onChange={(e) => {
          const v = e.target.value;
          m.mutate(
            { rattachement: v === '__auto' ? { type, mode: 'auto' } : v === '__aucun' ? { type, mode: 'aucun' } : { type, mode: 'document', documentId: v } },
            { onSuccess: fermer },
          );
        }}
      >
        <option value="__auto">Automatique (d’après le nom)</option>
        <option value="__aucun">Aucun document</option>
        <optgroup label={type === 'cv' ? 'CV du dépôt' : 'Lettres du dépôt'}>
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nom}
              {edition.nonRattaches.has(d.id) ? ' (non rattaché)' : ''}
            </option>
          ))}
        </optgroup>
      </Liste>
      {m.error && <p className="mt-1 text-[12px] text-danger-fg">{m.error.message}</p>}
    </div>
  );
}

export function LigneDocument({ type, r, doc, edition }: Props) {
  const Icone = type === 'cv' ? FileText : Mail;
  const libelle = type === 'cv' ? 'CV' : 'Lettre';
  const [choix, setChoix] = useState(false);
  const confirmer = useModifierSuivi(edition?.offreId ?? '');
  const boutonModifier = edition && !edition.lectureSeule && (
    <button
      type="button"
      onClick={() => setChoix((c) => !c)}
      aria-expanded={choix}
      className="ml-auto inline-flex items-center gap-1 text-[12px] text-muted hover:text-foreground"
      title={`Choisir le ${libelle.toLowerCase()} à la main`}
    >
      <Pencil aria-hidden className="size-3" /> {choix ? 'Fermer' : 'Modifier'}
    </button>
  );

  return (
    <li className="py-2">
      <div className="flex items-start gap-2.5">
        <Icone aria-hidden className={`mt-0.5 size-4 shrink-0 ${doc ? 'text-muted' : 'text-subtle'}`} />
        <div className="min-w-0 flex-1 text-[13px]">
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{libelle}</span>
            {!r || !doc ? <span className="text-subtle italic">{edition?.manuel ? 'aucun (choisi à la main)' : 'aucun fichier rattaché'}</span> : null}
            {r?.confiance === 'suggestion' && (
              <Badge ton="attention" title={`Rattachement probable (score ${Math.round(r.score * 100)} %), à confirmer`}>
                à confirmer
              </Badge>
            )}
            {r?.confiance === 'manuel' && <Badge ton="neutre">choisi à la main</Badge>}
            {boutonModifier}
          </p>
          {r && doc && (
            <>
              <p className="mt-0.5 break-all text-[12px] text-muted">{doc.nom}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                {doc.pdf ? (
                  <a className="text-accent hover:underline" href={urlPdf(doc.id)} target="_blank" rel="noopener">
                    Ouvrir le PDF
                  </a>
                ) : (
                  <span className="text-subtle">PDF absent</span>
                )}
                {doc.tex ? (
                  <Link className="text-accent hover:underline" to={urlEditeur(doc.tex)}>
                    Modifier le .tex
                  </Link>
                ) : (
                  <span className="text-subtle">.tex absent</span>
                )}
                {r.confiance === 'suggestion' && edition && !edition.lectureSeule && (
                  <button
                    type="button"
                    className="text-accent hover:underline disabled:opacity-50"
                    disabled={confirmer.isPending}
                    onClick={() => confirmer.mutate({ rattachement: { type, mode: 'document', documentId: doc.id } })}
                  >
                    Confirmer ce document
                  </button>
                )}
              </p>
            </>
          )}
          {choix && edition && <ChoixDocument type={type} r={r} edition={edition} fermer={() => setChoix(false)} />}
        </div>
      </div>
    </li>
  );
}
