import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Mise } from './components/layout';
import { Squelette } from './components/ui/skeleton';
import { useSession } from './lib/api';
import { PageConnexion, PageInjoignable } from './pages/Connexion';
import { PageVueEnsemble } from './pages/VueEnsemble';
import { PageOffres } from './pages/Offres';
import { PageOffre } from './pages/Offre';
import { PageTriage } from './pages/Triage';
import { PageCandidatures } from './pages/Candidatures';
import { PageStatistiques } from './pages/Statistiques';
import { PageAgenda } from './pages/Agenda';
import { PageContacts } from './pages/Contacts';
import { PageEntreprises } from './pages/Entreprises';
import { PageQuestions } from './pages/Questions';
import { PageModeles } from './pages/Modeles';
import { PageMessages } from './pages/Messages';
import { PageDonnees } from './pages/Donnees';
import { PageIntrouvable } from './pages/Introuvable';

// Pages qui chargent des bibliothèques lourdes (pdf.js, rendu Markdown) : chargées à la demande.
const PageVerification = lazy(() => import('./pages/Verification'));
const PageBriefingEntretien = lazy(() => import('./pages/BriefingEntretien'));
const PageProfil = lazy(() => import('./pages/Profil'));
// d3-geo et les frontières ne sont chargés qu'à l'ouverture de la carte.
const PageCarte = lazy(() => import('./pages/Carte'));
// L'éditeur charge CodeMirror, seulement quand on l'ouvre.
const PageDocuments = lazy(() => import('./pages/Documents'));
const PageEditeur = lazy(() => import('./pages/Editeur'));

function Chargement() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement">
      <Squelette className="h-7 w-48" />
      <Squelette className="h-40 w-full" />
    </div>
  );
}

export function Application() {
  const session = useSession();
  const qc = useQueryClient();

  useEffect(() => {
    const f = () => qc.setQueryData(['session'], { connecte: false });
    window.addEventListener('openpiston:deconnecte', f);
    return () => window.removeEventListener('openpiston:deconnecte', f);
  }, [qc]);

  // Hors connexion, la requête reste en pause ; serveur injoignable, elle échoue : dans les deux cas, on le dit
  // au lieu d'afficher une page vide ou de redemander le mot de passe.
  if (session.fetchStatus === 'paused' && !session.data) return <PageInjoignable horsLigne relancer={() => session.refetch()} />;
  if (session.isError && !session.data) return <PageInjoignable relancer={() => session.refetch()} />;
  if (session.isPending) return null;
  if (!session.data?.connecte) return <PageConnexion />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Mise />}>
          <Route index element={<PageVueEnsemble />} />
          <Route path="offres" element={<PageOffres />} />
          <Route path="offres/triage" element={<PageTriage />} />
          <Route path="offres/:id" element={<PageOffre />} />
          <Route path="contacts" element={<PageContacts />} />
          <Route path="entreprises" element={<PageEntreprises />} />
          <Route path="questions" element={<PageQuestions />} />
          <Route path="modeles" element={<PageModeles />} />
          <Route path="messages" element={<PageMessages />} />
          <Route
            path="carte"
            element={
              <Suspense fallback={<Chargement />}>
                <PageCarte />
              </Suspense>
            }
          />
          <Route
            path="offres/:id/verification"
            element={
              <Suspense fallback={<Chargement />}>
                <PageVerification />
              </Suspense>
            }
          />
          <Route
            path="offres/:id/entretiens/:entretienId"
            element={
              <Suspense fallback={<Chargement />}>
                <PageBriefingEntretien />
              </Suspense>
            }
          />
          <Route path="candidatures" element={<PageCandidatures />} />
          <Route
            path="documents"
            element={
              <Suspense fallback={<Chargement />}>
                <PageDocuments />
              </Suspense>
            }
          />
          <Route
            path="documents/editer"
            element={
              <Suspense fallback={<Chargement />}>
                <PageEditeur />
              </Suspense>
            }
          />
          <Route path="statistiques" element={<PageStatistiques />} />
          <Route path="agenda" element={<PageAgenda />} />
          <Route path="donnees" element={<PageDonnees />} />
          <Route
            path="profil"
            element={
              <Suspense fallback={<Chargement />}>
                <PageProfil />
              </Suspense>
            }
          />
          <Route path="*" element={<PageIntrouvable />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
