import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/space-grotesk';
import './styles.css';
import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { ApiProvider } from './api/ApiProvider';
import { AuthProvider } from './auth/AuthProvider';
import { createUserManager } from './auth/oidc';
import { loadConfig } from './config';

const root = document.getElementById('root');
if (!root) {
  throw new Error("Élément #root introuvable dans index.html");
}

const config = loadConfig();
const manager = createUserManager(config);

async function start(element: HTMLElement) {
  // API simulées, en développement seulement (npm run dev:mock) : exclues du build de production.
  if (import.meta.env.DEV && import.meta.env.MODE === 'mock') {
    const { worker } = await import('./mocks/browser');
    await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
  }
  createRoot(element).render(
    <StrictMode>
      <AuthProvider manager={manager}>
        <ApiProvider config={config}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ApiProvider>
      </AuthProvider>
    </StrictMode>,
  );
}

void start(root);
