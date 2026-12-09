import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { Application } from './App';
import { clientRequetes } from './lib/api';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clientRequetes}>
      <Application />
    </QueryClientProvider>
  </StrictMode>,
);

// Application installable (PWA). Les navigateurs n'acceptent un service worker qu'en contexte sécurisé :
// HTTPS, ou localhost. En HTTP sur le réseau local, on s'en passe : l'application marche pareil.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* pas de service worker : rien ne change pour l'utilisateur */
    });
  });
}
