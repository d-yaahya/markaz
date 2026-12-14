import '@markaz/tokens/tokens.css';
import '@markaz/ui/styles.css';
import './gallery.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Gallery } from './gallery.tsx';

const el = document.getElementById('root');
if (el)
  createRoot(el).render(
    <StrictMode>
      <Gallery />
    </StrictMode>,
  );
