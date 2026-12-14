// Offres ajoutées à la main (v4) : gardées dans /data/offres.json, jamais écrites dans le dépôt.
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ChampsOffreManuelle, Offre } from '@shared/types';
import { useOffreManuelle } from '@/lib/api';
import { Retour } from './suivi';
import { Bouton } from './ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from './ui/dialog';
import { Champ, ZoneTexte } from './ui/input';

const VIDE: ChampsOffreManuelle = { poste: '', entreprise: '', lieu: null, contrat: null, url: null, origine: null, publiee: null, texteAnnonce: null };

function Etiquette({ htmlFor, children, obligatoire }: { htmlFor: string; children: ReactNode; obligatoire?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-muted">
      {children}
      {obligatoire && <span className="text-danger-fg"> *</span>}
    </label>
  );
}

/** Formulaire d'ajout (sans `offre`) ou de modification d'une offre ajoutée à la main. */
export function DialogueOffreManuelle({
  offre,
  prerempli,
  declencheur,
}: {
  offre?: Offre;
  prerempli?: Partial<ChampsOffreManuelle>;
  declencheur: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [champs, setChamps] = useState<ChampsOffreManuelle>(VIDE);
  const m = useOffreManuelle();
  const naviguer = useNavigate();
  const id = useId();
  const maj = (cle: keyof ChampsOffreManuelle) => (e: { target: { value: string } }) => setChamps((c) => ({ ...c, [cle]: e.target.value }));
  const val = (cle: keyof ChampsOffreManuelle) => champs[cle] ?? '';

  const ouvrir = (o: boolean) => {
    if (o) {
      const base = offre?.manuelle;
      setChamps(
        base
          ? { poste: base.poste, entreprise: base.entreprise, lieu: base.lieu, contrat: base.contrat, url: base.url, origine: base.origine, publiee: base.publiee, texteAnnonce: base.texteAnnonce }
          : { ...VIDE, ...prerempli },
      );
      m.reset();
    }
    setOuvert(o);
  };

  return (
    <Dialogue open={ouvert} onOpenChange={ouvrir}>
      <DeclencheurDialogue asChild>{declencheur}</DeclencheurDialogue>
      <ContenuDialogue
        titre={offre ? 'Modifier l’offre' : 'Ajouter une offre'}
        description="Pour une offre que vos agents n’ont pas trouvée (salon, réseau, candidature spontanée). Gardée dans OpenPiston seul : le dépôt ne change pas."
        className="max-h-[calc(100dvh-2rem)] sm:max-w-xl overflow-y-auto"
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await m.mutateAsync(offre ? { type: 'modifier', id: offre.id, champs } : { type: 'ajouter', champs });
              setOuvert(false);
              if (!offre && r.offre) naviguer(`/offres/${r.offre.id}`);
            } catch {
              /* erreur affichée sous le formulaire */
            }
          }}
        >
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-poste`} obligatoire>
              Poste
            </Etiquette>
            <Champ id={`${id}-poste`} required maxLength={200} value={val('poste')} onChange={maj('poste')} placeholder="Intitulé du poste" autoFocus />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-entreprise`} obligatoire>
              Entreprise
            </Etiquette>
            <Champ id={`${id}-entreprise`} required maxLength={200} value={val('entreprise')} onChange={maj('entreprise')} />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-lieu`}>Lieu</Etiquette>
            <Champ id={`${id}-lieu`} maxLength={120} value={val('lieu')} onChange={maj('lieu')} placeholder="Paris (75)" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-contrat`}>Contrat</Etiquette>
            <Champ id={`${id}-contrat`} maxLength={60} value={val('contrat')} onChange={maj('contrat')} placeholder="CDI" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-origine`}>Origine</Etiquette>
            <Champ id={`${id}-origine`} maxLength={80} value={val('origine')} onChange={maj('origine')} placeholder="Salon, réseau, spontanée…" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-url`}>Lien de l’annonce</Etiquette>
            <Champ id={`${id}-url`} inputMode="url" maxLength={500} value={val('url')} onChange={maj('url')} placeholder="https://…" />
          </div>
          <div>
            <Etiquette htmlFor={`${id}-publiee`}>Publiée le</Etiquette>
            <Champ id={`${id}-publiee`} type="date" value={val('publiee')} onChange={maj('publiee')} />
          </div>
          <div className="sm:col-span-2">
            <Etiquette htmlFor={`${id}-texte`}>Texte de l’annonce</Etiquette>
            <ZoneTexte id={`${id}-texte`} maxLength={50_000} value={val('texteAnnonce')} onChange={maj('texteAnnonce')} placeholder="Collez le texte : salaire et expérience demandée en sont tirés, comme pour les autres offres." />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
            <Bouton variante="fantome" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="principal" disabled={m.isPending || !champs.poste.trim() || !champs.entreprise.trim()}>
              {m.isPending ? <Loader2 aria-hidden className="animate-spin" /> : offre ? <Pencil aria-hidden /> : <Plus aria-hidden />}
              {offre ? 'Enregistrer' : 'Ajouter'}
            </Bouton>
          </div>
          <div className="sm:col-span-2">
            <Retour erreur={m.error} />
          </div>
        </form>
      </ContenuDialogue>
    </Dialogue>
  );
}

/** Suppression, après confirmation : l'offre et son suivi (statut, notes, entretiens) disparaissent. */
export function SupprimerOffreManuelle({ offre }: { offre: Offre }) {
  const [ouvert, setOuvert] = useState(false);
  const m = useOffreManuelle();
  const naviguer = useNavigate();
  return (
    <Dialogue
      open={ouvert}
      onOpenChange={(o) => {
        m.reset();
        setOuvert(o);
      }}
    >
      <DeclencheurDialogue asChild>
        <Bouton taille="petit" variante="fantome">
          <Trash2 aria-hidden /> Supprimer
        </Bouton>
      </DeclencheurDialogue>
      <ContenuDialogue titre="Supprimer cette offre ?" description="Elle disparaît d’OpenPiston avec son suivi : statut, notes, entretiens.">
        <p className="mb-4 text-sm">
          <span className="font-medium">{offre.poste}</span> · {offre.entreprise}
        </p>
        <div className="flex justify-end gap-2">
          <Bouton variante="fantome" onClick={() => setOuvert(false)}>
            Annuler
          </Bouton>
          <Bouton
            className="border border-danger-fg/30 bg-danger-bg text-danger-fg hover:opacity-90"
            disabled={m.isPending}
            onClick={async () => {
              try {
                await m.mutateAsync({ type: 'supprimer', id: offre.id });
                setOuvert(false);
                naviguer('/offres');
              } catch {
                /* erreur affichée */
              }
            }}
          >
            {m.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />} Supprimer
          </Bouton>
        </div>
        <Retour erreur={m.error} />
      </ContenuDialogue>
    </Dialogue>
  );
}
