// Dialogue « Filtre Gmail généré » (v7) : choisit les critères et produit le fichier de filtres à importer dans
// Gmail. OpenPiston n'a aucun accès en écriture à Gmail : le fichier est téléchargé, vous l'importez vous-même.
import { Check, Copy, Download, Filter } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bouton } from '@/components/ui/button';
import { ContenuDialogue, DeclencheurDialogue, Dialogue } from '@/components/ui/dialog';
import { useContacts, useDonnees, useFichesEntreprises, useMails } from '@/lib/api';
import { copier } from '@/lib/copier';
import { criteresDe, domainesSuivis, PLATEFORMES_RECRUTEMENT, xmlFiltresGmail, type OrigineDomaine } from '@/lib/filtre-gmail';
import { pluriel } from '@/lib/format';
import { telecharger } from '@/lib/telecharger';

const ORIGINES: Record<OrigineDomaine, string> = { site: 'site de la fiche', contact: 'e-mail d’un contact', message: 'message rattaché' };

function Case({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={`flex items-start gap-2 text-[13px] ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 rounded border-border accent-accent" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function DialogueFiltreGmail({ alias, libelle }: { alias: string | null; libelle: string }) {
  const donnees = useDonnees();
  const fiches = useFichesEntreprises();
  const contacts = useContacts();
  const mails = useMails();
  const domaines = useMemo(
    () => domainesSuivis(donnees.data?.offres ?? [], fiches.data?.fiches ?? [], contacts.data?.contacts ?? [], mails.data?.mails ?? []),
    [donnees.data, fiches.data, contacts.data, mails.data],
  );
  const [avecAlias, setAvecAlias] = useState(true);
  const [exclus, setExclus] = useState<Set<string>>(new Set());
  const [plateformes, setPlateformes] = useState(false);
  const [copie, setCopie] = useState(false);
  useEffect(() => setAvecAlias(alias !== null), [alias]);

  const choisis = [...domaines.map((d) => d.domaine).filter((d) => !exclus.has(d)), ...(plateformes ? PLATEFORMES_RECRUTEMENT : [])];
  const aliasRetenu = avecAlias ? alias : null;
  const vide = !aliasRetenu && choisis.length === 0;
  const recherche = [aliasRetenu && `to:${aliasRetenu}`, ...criteresDe(choisis).map((c) => `from:(${c})`)].filter(Boolean).join(' OR ');

  return (
    <Dialogue>
      <DeclencheurDialogue asChild>
        <Bouton type="button" taille="petit" variante="secondaire">
          <Filter aria-hidden /> Générer le filtre Gmail
        </Bouton>
      </DeclencheurDialogue>
      <ContenuDialogue
        titre="Filtre Gmail généré"
        description={`Un fichier à importer dans Gmail : il pose le libellé « ${libelle} » sur les e-mails de vos candidatures, y compris ceux envoyés à votre adresse habituelle. OpenPiston ne modifie rien dans Gmail.`}
        className="max-h-[calc(100dvh-2rem)] sm:max-w-xl overflow-y-auto"
      >
        <div className="space-y-4 text-[13px]">
          <section className="space-y-2">
            <h3 className="font-medium">Ce que le filtre range</h3>
            <Case checked={!!aliasRetenu} onChange={setAvecAlias} disabled={!alias}>
              Les e-mails envoyés à <code className="text-[12px]">{alias ?? 'votre alias +candidatures'}</code>
              {!alias && <span className="block text-[12px] text-muted">Saisissez d’abord votre adresse Gmail dans le formulaire de connexion.</span>}
            </Case>
            {domaines.length === 0 ? (
              <p className="rounded-md bg-surface-2 px-3 py-2 text-[12.5px] text-muted">
                Aucun domaine d’entreprise connu. Ajoutez le site dans la{' '}
                <Link to="/entreprises" className="underline">
                  fiche Entreprise
                </Link>{' '}
                ou l’e-mail d’un{' '}
                <Link to="/contacts" className="underline">
                  contact
                </Link>
                , ou rattachez un message à son offre. OpenPiston ne devine pas le domaine d’une entreprise à partir de son nom.
              </p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[12.5px] text-muted">
                  Les e-mails venant des entreprises suivies ({pluriel(domaines.length, 'domaine')}, offres écartées exclues) :
                </p>
                <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-md border border-border p-2">
                  {domaines.map((d) => (
                    <li key={d.domaine}>
                      <Case
                        checked={!exclus.has(d.domaine)}
                        onChange={(v) =>
                          setExclus((x) => {
                            const n = new Set(x);
                            if (v) n.delete(d.domaine);
                            else n.add(d.domaine);
                            return n;
                          })
                        }
                      >
                        <span className="font-medium">{d.domaine}</span> — {d.entreprises.join(', ')}
                        <span className="block text-[12px] text-subtle">d’après : {d.origines.map((o) => ORIGINES[o]).join(', ')}</span>
                      </Case>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Case checked={plateformes} onChange={setPlateformes}>
              Les plateformes de recrutement (Workday, Greenhouse, Lever, SmartRecruiters, Teamtailor…)
              <span className="block text-[12px] text-muted">
                Accusés de réception et invitations envoyés au nom des entreprises. Elles servent toutes les entreprises : un message d’une candidature non suivie sera rangé aussi.
              </span>
            </Case>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-medium">L’importer dans Gmail</h3>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>
                Créez d’abord le libellé <strong className="text-foreground">{libelle}</strong> dans Gmail s’il n’existe pas.
              </li>
              <li>
                Gmail → <em>Paramètres</em> → <em>Voir tous les paramètres</em> → <em>Filtres et adresses bloquées</em> → en bas, <em>Importer des filtres</em>.
              </li>
              <li>
                Choisissez le fichier, <em>Ouvrir le fichier</em>, cochez <em>Appliquer les nouveaux filtres aux conversations existantes</em>, puis <em>Créer des filtres</em>.
              </li>
              <li>
                Pour le mettre à jour plus tard (nouvelles entreprises), supprimez d’abord les anciens filtres « {libelle} » : Gmail ajoute les filtres importés sans remplacer les anciens.
              </li>
            </ol>
          </section>

          <div className="flex flex-wrap gap-2">
            <Bouton
              variante="principal"
              disabled={vide}
              onClick={() => telecharger(xmlFiltresGmail({ alias: aliasRetenu, domaines: choisis, libelle }), 'filtres-gmail-openpiston.xml', 'application/xml;charset=utf-8')}
            >
              <Download aria-hidden /> Télécharger le fichier (.xml)
            </Bouton>
            <Bouton
              disabled={vide}
              onClick={async () => {
                if (await copier(recherche)) {
                  setCopie(true);
                  setTimeout(() => setCopie(false), 1800);
                }
              }}
              title="À coller dans le champ « Contient les mots » d’un filtre créé à la main"
            >
              {copie ? <Check aria-hidden className="text-ok-fg" /> : <Copy aria-hidden />} {copie ? 'Recherche copiée' : 'Copier la recherche Gmail'}
            </Bouton>
          </div>
        </div>
      </ContenuDialogue>
    </Dialogue>
  );
}
