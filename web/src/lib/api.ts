import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type {
  ChampsContact,
  ChampsFicheEntreprise,
  ChampsModeleMessage,
  ChampsPieceAnnexe,
  ChampsQuestion,
  ChampsSourceVeille,
  ConfigImapPublique,
  EtatCarte,
  EtatChecklist,
  EtatMails,
  EtatModeles,
  EtatPieces,
  EtatSourcesVeille,
  MailResolu,
  ModeleMessage,
  PieceAnnexe,
  PointChecklist,
  PointDepart,
  SourceVeille,
  Ville,
  EtatQuestions,
  Question,
  EtatFichesEntreprises,
  FicheEntreprise,
  ChampsOffreManuelle,
  Contact,
  EtatContacts,
  TypeEchange,
  ControleEnvoi,
  EtatDonnees,
  EtatEditeur,
  FichierTex,
  JeuDeDonnees,
  ListesEntreprises,
  MetaDepot,
  Offre,
  PatchSuivi,
  ProfilComplet,
  ResultatCompilation,
  ResultatEnregistrement,
  ResultatRestauration,
} from '@shared/types';

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    message: string,
  ) {
    super(message);
  }
}

async function requete<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!r.ok) {
    let message = `Erreur ${r.status}`;
    try {
      message = (await r.json()).erreur ?? message;
    } catch {
      /* pas de JSON */
    }
    if (r.status === 401 && !url.endsWith('/connexion')) {
      window.dispatchEvent(new Event('openpiston:deconnecte'));
    }
    throw new ErreurApi(r.status, message);
  }
  return r.json() as Promise<T>;
}

export const clientRequetes = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => !(e instanceof ErreurApi && e.statut === 401) && n < 2, refetchOnWindowFocus: true, staleTime: 5_000 },
  },
});

export function useSession() {
  return useQuery({ queryKey: ['session'], queryFn: () => requete<{ connecte: boolean }>('/api/session'), staleTime: Infinity });
}

export function useConnexion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (motDePasse: string) => requete<{ connecte: boolean }>('/api/connexion', { method: 'POST', body: JSON.stringify({ motDePasse }) }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeconnexion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => requete('/api/deconnexion', { method: 'POST', body: '{}' }),
    // Rechargement complet : vide d'un coup le cache, les requêtes en cours et l'état des pages, et affiche
    // l'écran de connexion sans qu'il faille recharger à la main.
    onSuccess: () => {
      qc.clear();
      window.location.replace('/');
    },
  });
}

export function useDonnees() {
  return useQuery({ queryKey: ['donnees'], queryFn: () => requete<JeuDeDonnees>('/api/donnees') });
}

/** Interroge la version du dépôt toutes les 5 s ; recharge les données quand elle change. */
export function useMeta() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['meta'], queryFn: () => requete<MetaDepot>('/api/meta'), refetchInterval: 5_000 });
  const precedent = useRef<{ depot: number; suivi: number } | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const actuel = { depot: q.data.version, suivi: q.data.versionSuivi };
    if (precedent.current !== null) {
      const depotChange = precedent.current.depot !== actuel.depot;
      const suiviChange = precedent.current.suivi !== actuel.suivi;
      if (depotChange || suiviChange) {
        qc.invalidateQueries({ queryKey: ['donnees'] });
        qc.invalidateQueries({ queryKey: ['profil'] });
      }
      if (depotChange) {
        qc.invalidateQueries({ queryKey: ['editeur'] });
        qc.invalidateQueries({ queryKey: ['carte'] });
      }
    }
    precedent.current = actuel;
  }, [q.data, qc]);
  return q;
}

export function useProfil() {
  return useQuery({ queryKey: ['profil'], queryFn: () => requete<ProfilComplet>('/api/profil') });
}

export function useEntreprises() {
  return useQuery({ queryKey: ['entreprises'], queryFn: () => requete<{ listes: ListesEntreprises; erreur: string | null }>('/api/entreprises') });
}

/** Remplace les grands groupes et les cibles prioritaires (/data/entreprises.json). Les offres sont reclassées. */
export function useModifierEntreprises() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (listes: ListesEntreprises) =>
      requete<{ listes: ListesEntreprises; erreur: null }>('/api/entreprises', { method: 'PUT', body: JSON.stringify(listes) }),
    onSuccess: (r) => {
      qc.setQueryData(['entreprises'], r);
      void qc.invalidateQueries({ queryKey: ['donnees'] });
    },
  });
}

/** Remplace la liste des coordonnées et liens ajoutés à la main (/data/infos.json). */
export function useModifierLiens() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (liens: { libelle: string; valeur: string }[]) => requete<ProfilComplet>('/api/profil/liens', { method: 'PUT', body: JSON.stringify({ liens }) }),
    onSuccess: (p) => qc.setQueryData(['profil'], p),
  });
}

/** Modifie (`remplacer`) ou ajoute (`ajouter`) une coordonnée dans profil.md : commit local sur le serveur. */
export function useModifierContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { action: 'remplacer'; ancien: string; nouveau: string; libelle: string; empreinte: string } | { action: 'ajouter'; libelle: string; valeur: string; empreinte: string }) =>
      requete<ProfilComplet>('/api/profil/contact', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: (p) => {
      qc.setQueryData(['profil'], p);
      qc.invalidateQueries({ queryKey: ['editeur'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
    },
  });
}

/** Sources de CV (lien ou PDF importé dans /data/cv) et CV principal. */
export function useActionCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      a:
        | { type: 'lien'; libelle: string; url: string }
        | { type: 'fichier'; libelle: string; fichier: File }
        | { type: 'modifier'; id: string; libelle?: string; url?: string }
        | { type: 'supprimer'; id: string }
        | { type: 'principal'; id: string },
    ) => {
      switch (a.type) {
        case 'lien':
          return requete<ProfilComplet>('/api/profil/cv', { method: 'POST', body: JSON.stringify({ libelle: a.libelle, url: a.url }) });
        case 'fichier':
          return requete<ProfilComplet>(`/api/profil/cv/fichier?libelle=${encodeURIComponent(a.libelle)}&nom=${encodeURIComponent(a.fichier.name)}`, {
            method: 'POST',
            body: a.fichier,
            headers: { 'Content-Type': 'application/pdf' },
          });
        case 'modifier':
          return requete<ProfilComplet>(`/api/profil/cv/${encodeURIComponent(a.id)}`, { method: 'PATCH', body: JSON.stringify({ libelle: a.libelle, url: a.url }) });
        case 'supprimer':
          return requete<ProfilComplet>(`/api/profil/cv/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
        case 'principal':
          return requete<ProfilComplet>('/api/profil/cv-principal', { method: 'PUT', body: JSON.stringify({ id: a.id }) });
      }
    },
    onSuccess: (p) => qc.setQueryData(['profil'], p),
  });
}

export function useSynchroniser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => requete<{ ok: boolean; message: string }>('/api/synchroniser', { method: 'POST', body: '{}' }),
    onSettled: () => qc.invalidateQueries(),
  });
}

// --- Éditeur --------------------------------------------------------------

/** Compilateur, commits locaux, conflit éventuel. */
export function useEtatEditeur() {
  return useQuery({ queryKey: ['editeur', 'etat'], queryFn: () => requete<EtatEditeur>('/api/editeur/etat'), refetchInterval: 30_000 });
}

export function useFichierTex(chemin: string | null) {
  return useQuery({
    queryKey: ['editeur', 'fichier', chemin],
    queryFn: () => requete<FichierTex>(`/api/editeur/fichier?chemin=${encodeURIComponent(chemin!)}`),
    enabled: !!chemin,
    // Le contenu ne doit pas changer sous les doigts : relu seulement à la demande.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function versionAuCommit(chemin: string, commit: string) {
  return requete<{ contenu: string }>(`/api/editeur/version?chemin=${encodeURIComponent(chemin)}&commit=${encodeURIComponent(commit)}`);
}

export function useCompiler() {
  return useMutation({
    mutationFn: (p: { chemin: string; source: string }) => requete<ResultatCompilation>('/api/editeur/compiler', { method: 'POST', body: JSON.stringify(p) }),
  });
}

export function useEnregistrerTex() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { chemin: string; source: string; empreinteBase: string; apercu?: string; message: string }) =>
      requete<ResultatEnregistrement>('/api/editeur/enregistrer', { method: 'POST', body: JSON.stringify(p) }),
    onSuccess: (r) => {
      qc.setQueryData(['editeur', 'fichier', r.fichier.chemin], r.fichier);
      qc.invalidateQueries({ queryKey: ['editeur', 'etat'] });
      qc.invalidateQueries({ queryKey: ['donnees'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
      qc.invalidateQueries({ queryKey: ['profil'] });
    },
  });
}

/** Actions sur les commits locaux : abandon (copie gardée) ou envoi manuel sur GitHub. */
export function useActionGit(action: 'abandonner' | 'pousser') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => requete<{ ok?: boolean; message: string }>(`/api/editeur/${action}`, { method: 'POST', body: '{}' }),
    onSettled: () => qc.invalidateQueries(),
  });
}

export const URL_PATCH = '/api/editeur/patch';
export const urlApercu = (id: string) => `/api/editeur/apercu/${encodeURIComponent(id)}`;
export const urlEditeur = (chemin: string) => `/documents/editer?fichier=${encodeURIComponent(chemin)}`;

/** Effet attendu d'une modification, appliqué tout de suite à l'écran (le serveur reste la référence). */
function appliquerLocalement(o: Offre, p: PatchSuivi): Offre {
  const suivi = { ...o.suivi, checklist: { ...o.suivi.checklist } };
  if (p.notes !== undefined) suivi.notes = p.notes;
  if (p.relance !== undefined) suivi.relance = p.relance;
  if (p.relanceFaite) suivi.relance = null;
  if (p.dateCandidature !== undefined) suivi.dateCandidature = p.dateCandidature;
  if (p.motifCloture !== undefined) {
    if (p.motifCloture) suivi.motifCloture = p.motifCloture;
    else delete suivi.motifCloture;
  }
  if (p.detailCloture !== undefined) {
    const d = p.detailCloture.trim();
    if (d) suivi.detailCloture = d;
    else delete suivi.detailCloture;
  }
  if (p.checklist) for (const [k, v] of Object.entries(p.checklist)) suivi.checklist[k] = v;
  if (p.statut !== undefined) {
    suivi.statut = p.statut;
    const eff = p.statut ?? o.statutLu;
    if (eff !== 'refus' && p.motifCloture === undefined && p.detailCloture === undefined) {
      delete suivi.motifCloture;
      delete suivi.detailCloture;
    }
  }
  return { ...o, suivi, statut: p.statut !== undefined ? (p.statut ?? o.statutLu) : o.statut };
}

/** Modifie le suivi d'une offre (statut, dates, notes, checklist, rattachement). N'écrit que dans /data/suivi.json. */
/** Modifie le suivi de n'importe quelle offre (`{ id, patch }`), avec mise à jour optimiste. */
export function useModifierSuiviOffre() {
  const qc = useQueryClient();
  const remplacer = (id: string, offre: Offre | ((o: Offre) => Offre)) =>
    qc.setQueryData<JeuDeDonnees>(['donnees'], (jeu) =>
      jeu ? { ...jeu, offres: jeu.offres.map((o) => (o.id === id ? (typeof offre === 'function' ? offre(o) : offre) : o)) } : jeu,
    );
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: PatchSuivi }) =>
      requete<{ offre: Offre; versionSuivi: number }>(`/api/suivi/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: ['donnees'] });
      const avant = qc.getQueryData<JeuDeDonnees>(['donnees'])?.offres.find((o) => o.id === id);
      remplacer(id, (o) => appliquerLocalement(o, patch));
      return { avant };
    },
    onError: (_e, { id }, contexte) => {
      if (contexte?.avant) remplacer(id, contexte.avant);
    },
    onSuccess: ({ offre }, { id }) => remplacer(id, offre),
    // Documents non rattachés, compteurs, relances : on relit l'ensemble une fois les écritures terminées.
    onSettled: () => {
      if (qc.isMutating() <= 1) qc.invalidateQueries({ queryKey: ['donnees'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
    },
  });
}

/** Modifie le suivi d'une offre : `mutate(patch)`. */
export function useModifierSuivi(id: string) {
  const m = useModifierSuiviOffre();
  return {
    ...m,
    mutate: (patch: PatchSuivi, options?: Parameters<typeof m.mutate>[1]) => m.mutate({ id, patch }, options),
    mutateAsync: (patch: PatchSuivi, options?: Parameters<typeof m.mutateAsync>[1]) => m.mutateAsync({ id, patch }, options),
  };
}

export const URL_EXPORT_SUIVI = '/api/suivi/export';

export const urlPdf = (documentId: string) => `/api/documents/${encodeURIComponent(documentId)}/pdf`;

// --- v4 : offres ajoutées à la main, contrôles, agenda, sauvegarde ---------------

/** Ajoute (sans id), modifie ou supprime une offre ajoutée à la main (/data/offres.json). */
export function useOffreManuelle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { type: 'ajouter'; champs: ChampsOffreManuelle } | { type: 'modifier'; id: string; champs: ChampsOffreManuelle } | { type: 'supprimer'; id: string }) => {
      const url = a.type === 'ajouter' ? '/api/offres' : `/api/offres/${encodeURIComponent(a.id)}`;
      const method = a.type === 'ajouter' ? 'POST' : a.type === 'modifier' ? 'PUT' : 'DELETE';
      return requete<{ offre: Offre | null; versionSuivi: number }>(url, { method, body: a.type === 'supprimer' ? undefined : JSON.stringify(a.champs) });
    },
    // La liste à l'écran suit tout de suite (on navigue juste après) ; la relecture complète suit.
    onSuccess: ({ offre }, a) =>
      qc.setQueryData<JeuDeDonnees>(['donnees'], (jeu) => {
        if (!jeu) return jeu;
        if (a.type === 'supprimer') return { ...jeu, offres: jeu.offres.filter((o) => o.id !== a.id) };
        if (!offre) return jeu;
        return jeu.offres.some((o) => o.id === offre.id)
          ? { ...jeu, offres: jeu.offres.map((o) => (o.id === offre.id ? offre : o)) }
          : { ...jeu, offres: [offre, ...jeu.offres] };
      }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['donnees'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
      qc.invalidateQueries({ queryKey: ['carte'] });
    },
  });
}

/** Contrôles automatiques avant envoi : relus à chaque ouverture (les fichiers changent). */
export function useControles(id: string | undefined) {
  return useQuery({
    queryKey: ['controles', id],
    queryFn: () => requete<{ controles: ControleEnvoi[] }>(`/api/offres/${encodeURIComponent(id!)}/controles`),
    enabled: !!id,
    staleTime: 0,
  });
}

export const URL_AGENDA_ICS = '/api/agenda.ics';
export const URL_SAUVEGARDE = '/api/sauvegarde';

/** Abonnement calendrier : `chemin` (avec le jeton secret) est null tant qu'il n'est pas activé. */
export interface EtatCalendrier {
  chemin: string | null;
  rappels: boolean;
  erreur: string | null;
}

export function useCalendrier() {
  return useQuery({ queryKey: ['calendrier'], queryFn: () => requete<EtatCalendrier>('/api/calendrier') });
}

export function useModifierCalendrier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { type: 'nouveau' } | { type: 'desactiver' } | { type: 'rappels'; rappels: boolean }) =>
      a.type === 'rappels'
        ? requete<EtatCalendrier>('/api/calendrier/rappels', { method: 'PUT', body: JSON.stringify({ rappels: a.rappels }) })
        : requete<EtatCalendrier>('/api/calendrier/jeton', { method: a.type === 'nouveau' ? 'POST' : 'DELETE' }),
    onSuccess: (etat) => qc.setQueryData(['calendrier'], etat),
  });
}
export const urlCopie = (nom: string) => `/api/sauvegarde/copies/${encodeURIComponent(nom)}`;

export function useEtatDonnees() {
  return useQuery({ queryKey: ['sauvegarde'], queryFn: () => requete<EtatDonnees>('/api/sauvegarde/etat') });
}

/** Remplace le contenu de /data par une sauvegarde .zip (l'état d'avant est gardé dans /data/sauvegardes). */
export function useRestaurer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fichier: File) => requete<ResultatRestauration>('/api/restauration', { method: 'POST', body: fichier, headers: { 'Content-Type': 'application/zip' } }),
    onSettled: () => qc.invalidateQueries(),
  });
}

// --- Contacts ----------------------------------------------------------------

export function useContacts() {
  return useQuery({ queryKey: ['contacts'], queryFn: () => requete<EtatContacts>('/api/contacts') });
}

type ReponseContact = { contact: Contact | null; contacts: Contact[] };

export type ActionContact =
  | { action: 'ajouter'; champs: ChampsContact }
  | { action: 'modifier'; id: string; champs: ChampsContact }
  | { action: 'supprimer'; id: string }
  | { action: 'lier'; id: string; offre: string; lie: boolean }
  | { action: 'echange'; id: string; echange: { date: string; type: TypeEchange; resume: string }; fait?: boolean }
  | { action: 'supprimerEchange'; id: string; echange: string };

/** Toutes les modifications de contacts ; la liste renvoyée remplace le cache. */
export function useActionContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionContact) => {
      const json = (methode: string, url: string, corps?: unknown) =>
        requete<ReponseContact>(url, { method: methode, body: corps === undefined ? undefined : JSON.stringify(corps) });
      switch (a.action) {
        case 'ajouter':
          return json('POST', '/api/contacts', a.champs);
        case 'modifier':
          return json('PUT', `/api/contacts/${a.id}`, a.champs);
        case 'supprimer':
          return json('DELETE', `/api/contacts/${a.id}`);
        case 'lier':
          return json('PUT', `/api/contacts/${a.id}/offres`, { offre: a.offre, lie: a.lie });
        case 'echange':
          return json('POST', `/api/contacts/${a.id}/echanges`, { ...a.echange, ...(a.fait ? { fait: true } : {}) });
        case 'supprimerEchange':
          return json('DELETE', `/api/contacts/${a.id}/echanges/${a.echange}`);
      }
    },
    onSuccess: (r) => qc.setQueryData<EtatContacts>(['contacts'], { contacts: r.contacts, erreur: null }),
  });
}

// --- Fiches d'entreprise -------------------------------------------------------

export function useFichesEntreprises() {
  return useQuery({ queryKey: ['fiches-entreprises'], queryFn: () => requete<EtatFichesEntreprises>('/api/fiches-entreprises') });
}

type ReponseFiche = { fiche: FicheEntreprise | null; fiches: FicheEntreprise[] };

/** Crée, modifie (`cle` = clé du nom) ou supprime une fiche ; les offres sont reclassées. */
export function useActionFiche() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { action: 'enregistrer'; cle: string; champs: ChampsFicheEntreprise } | { action: 'supprimer'; cle: string }) =>
      requete<ReponseFiche>(`/api/fiches-entreprises/${encodeURIComponent(a.cle)}`, {
        method: a.action === 'enregistrer' ? 'PUT' : 'DELETE',
        body: a.action === 'enregistrer' ? JSON.stringify(a.champs) : undefined,
      }),
    onSuccess: (r) => {
      qc.setQueryData<EtatFichesEntreprises>(['fiches-entreprises'], { fiches: r.fiches, erreur: null });
      void qc.invalidateQueries({ queryKey: ['donnees'] });
    },
  });
}

// --- Banque de questions d'entretien --------------------------------------------

export function useQuestions() {
  return useQuery({ queryKey: ['questions'], queryFn: () => requete<EtatQuestions>('/api/questions') });
}

type ReponseQuestion = { question: Question | null; questions: Question[] };

export type ActionQuestion =
  | { action: 'ajouter'; champs: ChampsQuestion }
  | { action: 'modifier'; id: string; champs: ChampsQuestion }
  | { action: 'supprimer'; id: string }
  | { action: 'posee'; id: string; offre: string; entretien: string; posee: boolean };

export function useActionQuestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionQuestion) => {
      const json = (methode: string, url: string, corps?: unknown) =>
        requete<ReponseQuestion>(url, { method: methode, body: corps === undefined ? undefined : JSON.stringify(corps) });
      switch (a.action) {
        case 'ajouter':
          return json('POST', '/api/questions', a.champs);
        case 'modifier':
          return json('PUT', `/api/questions/${a.id}`, a.champs);
        case 'supprimer':
          return json('DELETE', `/api/questions/${a.id}`);
        case 'posee':
          return json('PUT', `/api/questions/${a.id}/posee`, { offre: a.offre, entretien: a.entretien, posee: a.posee });
      }
    },
    onSuccess: (r) => qc.setQueryData<EtatQuestions>(['questions'], { questions: r.questions, erreur: null }),
  });
}

// --- Carte ---------------------------------------------------------------------

export function useCarte() {
  return useQuery({ queryKey: ['carte'], queryFn: () => requete<EtatCarte>('/api/carte') });
}

/** Villes embarquées dont le nom commence par `q` (pour le point de départ et le placement à la main). */
export function useVillesCarte(q: string) {
  const t = q.trim();
  return useQuery({
    queryKey: ['carte', 'villes', t],
    queryFn: () => requete<{ villes: Ville[] }>(`/api/carte/villes?q=${encodeURIComponent(t)}`),
    enabled: t.length >= 2,
    staleTime: Infinity,
  });
}

export type ActionCarte =
  | { action: 'depart'; depart: PointDepart | null }
  | { action: 'placer'; lieu: string; position: { nom: string; pays: string | null; lat: number; lon: number } | null };

export function useActionCarte() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionCarte) =>
      a.action === 'depart'
        ? requete<EtatCarte>('/api/carte/depart', { method: 'PUT', body: JSON.stringify(a.depart) })
        : requete<EtatCarte>('/api/carte/placement', { method: 'PUT', body: JSON.stringify({ lieu: a.lieu, position: a.position }) }),
    onSuccess: (r) => qc.setQueryData<EtatCarte>(['carte'], r),
  });
}

// --- Checklist avant envoi configurable ----------------------------------------

export function useChecklist() {
  return useQuery({ queryKey: ['checklist'], queryFn: () => requete<EtatChecklist>('/api/checklist') });
}

export type ActionChecklist = { action: 'enregistrer'; points: PointChecklist[] } | { action: 'reinitialiser' };

export function useActionChecklist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionChecklist) =>
      a.action === 'enregistrer'
        ? requete<EtatChecklist>('/api/checklist', { method: 'PUT', body: JSON.stringify({ points: a.points }) })
        : requete<EtatChecklist>('/api/checklist', { method: 'DELETE' }),
    onSuccess: (r) => {
      qc.setQueryData<EtatChecklist>(['checklist'], r);
      void qc.invalidateQueries({ queryKey: ['donnees'] });
    },
  });
}

// --- Sources de veille manuelle ------------------------------------------------

export function useSourcesVeille() {
  return useQuery({ queryKey: ['sources-veille'], queryFn: () => requete<EtatSourcesVeille>('/api/sources-veille') });
}

type ReponseSource = { source: SourceVeille | null; sources: SourceVeille[] };

export type ActionSourceVeille =
  | { action: 'ajouter'; champs: ChampsSourceVeille }
  | { action: 'modifier'; id: string; champs: ChampsSourceVeille }
  | { action: 'supprimer'; id: string }
  | { action: 'vue'; id: string };

export function useActionSourceVeille() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionSourceVeille) => {
      const json = (methode: string, url: string, corps?: unknown) =>
        requete<ReponseSource>(url, { method: methode, body: corps === undefined ? undefined : JSON.stringify(corps) });
      switch (a.action) {
        case 'ajouter':
          return json('POST', '/api/sources-veille', a.champs);
        case 'modifier':
          return json('PUT', `/api/sources-veille/${a.id}`, a.champs);
        case 'supprimer':
          return json('DELETE', `/api/sources-veille/${a.id}`);
        case 'vue':
          return json('POST', `/api/sources-veille/${a.id}/vue`, {});
      }
    },
    onSuccess: (r) => qc.setQueryData<EtatSourcesVeille>(['sources-veille'], { sources: r.sources, erreur: null }),
  });
}

// --- Bibliothèque de modèles de messages & réponses ATS ------------------------

export function useModeles() {
  return useQuery({ queryKey: ['modeles'], queryFn: () => requete<EtatModeles>('/api/modeles') });
}

type ReponseModele = { modele: ModeleMessage | null; modeles: ModeleMessage[] };

export type ActionModele =
  | { action: 'ajouter'; champs: ChampsModeleMessage }
  | { action: 'modifier'; id: string; champs: ChampsModeleMessage }
  | { action: 'supprimer'; id: string };

export function useActionModele() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionModele) => {
      const json = (methode: string, url: string, corps?: unknown) =>
        requete<ReponseModele>(url, { method: methode, body: corps === undefined ? undefined : JSON.stringify(corps) });
      switch (a.action) {
        case 'ajouter':
          return json('POST', '/api/modeles', a.champs);
        case 'modifier':
          return json('PUT', `/api/modeles/${a.id}`, a.champs);
        case 'supprimer':
          return json('DELETE', `/api/modeles/${a.id}`);
      }
    },
    onSuccess: (r) => qc.setQueryData<EtatModeles>(['modeles'], { modeles: r.modeles, erreur: null }),
  });
}

// --- Coffre à pièces annexes ---------------------------------------------------

export const urlFichierPiece = (id: string, telecharger = false) =>
  `/api/pieces/${encodeURIComponent(id)}/fichier${telecharger ? '?telecharger=1' : ''}`;

export function usePieces() {
  return useQuery({ queryKey: ['pieces'], queryFn: () => requete<EtatPieces>('/api/pieces') });
}

type ReponsePiece = { piece: PieceAnnexe | null; pieces: PieceAnnexe[] };

export type ActionPiece =
  | { action: 'ajouter'; fichier: File; titre: string; categorie: ChampsPieceAnnexe['categorie']; notes: string; offreId?: string }
  | { action: 'modifier'; id: string; champs: ChampsPieceAnnexe }
  | { action: 'lier'; id: string; offre: string; lie: boolean }
  | { action: 'supprimer'; id: string };

export function useActionPiece() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionPiece) => {
      switch (a.action) {
        case 'ajouter': {
          const qs = new URLSearchParams({
            titre: a.titre,
            categorie: a.categorie,
            notes: a.notes,
            nom: a.fichier.name,
            ...(a.offreId ? { offre: a.offreId } : {}),
          });
          return requete<ReponsePiece>(`/api/pieces/fichier?${qs.toString()}`, {
            method: 'POST',
            body: a.fichier,
            headers: { 'Content-Type': 'application/octet-stream' },
          });
        }
        case 'modifier':
          return requete<ReponsePiece>(`/api/pieces/${a.id}`, { method: 'PUT', body: JSON.stringify(a.champs) });
        case 'lier':
          return requete<ReponsePiece>(`/api/pieces/${a.id}/offres`, { method: 'PUT', body: JSON.stringify({ offre: a.offre, lie: a.lie }) });
        case 'supprimer':
          return requete<ReponsePiece>(`/api/pieces/${a.id}`, { method: 'DELETE' });
      }
    },
    onSuccess: (r) => qc.setQueryData<EtatPieces>(['pieces'], { pieces: r.pieces, erreur: null }),
  });
}

// --- Boîte de réception IMAP lecture seule (Messages) -------------------------

export interface SaisieConfigImap {
  hote: string;
  port: number;
  utilisateur: string;
  motDePasse?: string;
  dossier: string;
  synchroMinutes: number;
}

export interface ResultatTestImap {
  ok: boolean;
  dossier: string;
  nbMessages?: number;
  dossiers: string[];
  erreur?: string;
}

export function useMails() {
  return useQuery({
    queryKey: ['mails'],
    queryFn: () => requete<EtatMails>('/api/mails'),
    refetchInterval: 60_000,
  });
}

export function useConfigImap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { action: 'enregistrer'; config: SaisieConfigImap } | { action: 'supprimer' }) =>
      a.action === 'enregistrer'
        ? requete<{ config: ConfigImapPublique }>('/api/mails/config', { method: 'PUT', body: JSON.stringify(a.config) })
        : requete<{ config: ConfigImapPublique }>('/api/mails/config', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mails'] }),
  });
}

export function useTesterImap() {
  return useMutation({
    mutationFn: (config?: SaisieConfigImap) =>
      requete<ResultatTestImap>('/api/mails/tester', {
        method: 'POST',
        body: JSON.stringify(config ?? {}),
      }),
  });
}

export function useSynchroniserMails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requete<{ ajoutes: number; total: number; derniereSynchro: string; etat: EtatMails }>('/api/mails/synchroniser', {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: (r) => qc.setQueryData<EtatMails>(['mails'], r.etat),
    onSettled: () => qc.invalidateQueries({ queryKey: ['mails'] }),
  });
}

export type ActionMail =
  | { action: 'modifier'; id: string; patch: { lu?: boolean; ignore?: boolean; offreId?: string | null } }
  | { action: 'supprimer'; id: string };

type ReponseActionMail = { mail?: MailResolu | null; etat?: EtatMails; ok?: true };

export function useActionMail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: ActionMail): Promise<ReponseActionMail> =>
      a.action === 'modifier'
        ? requete<{ mail: MailResolu | null; etat: EtatMails }>(`/api/mails/${encodeURIComponent(a.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(a.patch),
          })
        : requete<{ ok: true }>(`/api/mails/${encodeURIComponent(a.id)}`, { method: 'DELETE' }),
    onSuccess: (r) => {
      if (r.etat) qc.setQueryData<EtatMails>(['mails'], r.etat);
      else qc.invalidateQueries({ queryKey: ['mails'] });
    },
  });
}

