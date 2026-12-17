import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/space-grotesk';
import './styles.css';
import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createUserManager } from './auth/oidc';
import { loadConfig } from './config';

const root = document.getElementById('root');
if (!root) {
  throw new Error("Élément #root introuvable dans index.html");
}

const manager = createUserManager(loadConfig());

createRoot(root).render(
  <StrictMode>
    <AuthProvider manager={manager}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);
