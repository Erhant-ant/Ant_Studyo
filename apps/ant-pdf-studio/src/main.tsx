import React from 'react';
import { createRoot } from 'react-dom/client';
import './ui/styles/studio.css';
import { StudioApp } from './ui/StudioApp';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <StudioApp />
    </React.StrictMode>,
  );
}
