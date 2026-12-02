import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import { subscribeQueryPersist } from '@/pwa/queryPersist';
import { registerPwa } from '@/pwa/register';
import '@/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');

subscribeQueryPersist();
registerPwa();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
