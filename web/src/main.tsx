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
