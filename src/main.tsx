import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Tipografías astronómicas locales (offline-first, sin peticiones externas)
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import App from './App.tsx';
import { ObservatoryProvider } from './context/ObservatoryContext.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ObservatoryProvider>
      <App />
    </ObservatoryProvider>
  </StrictMode>
);
