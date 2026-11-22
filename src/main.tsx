import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { createServices } from '@/app/services';
import { DiagnosticsOverlay } from '@/ui/components/DiagnosticsOverlay';
import './styles/lwkcast.css';

const root = document.getElementById('root');
if (!root) throw new Error('LwkCast: #root not found');

try {
  const services = createServices();
  // Exposed for the automated browser tests and for debugging; carries no secrets.
  (window as unknown as { __lwkcast?: unknown }).__lwkcast = services;
  createRoot(root).render(<><App services={services} /><DiagnosticsOverlay services={services} /></>);
} catch (e) {
  root.innerHTML = '<div style="padding:2rem;font:16px system-ui;color:#e8ebff"><h1>LwkCast could not start</h1><p>Your browser may not support a feature the game needs. Try a current version of Chrome, Edge, Firefox or Safari.</p></div>';
  console.error('LwkCast failed to start', e);
}
