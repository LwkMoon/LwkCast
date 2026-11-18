import { useEffect, useState } from 'react';
import { useSettings, ServicesProvider } from '@/app/ServicesContext';
import type { Services } from '@/app/services';
import type { Diagnostics } from '@/app/StageHost';

function Inner({ services }: { services: Services }) {
  const settings = useSettings();
  const [d, setD] = useState<Diagnostics | null>(null);
  useEffect(() => {
    if (!settings.graphics.showDiagnostics) return;
    const id = setInterval(() => setD(services.stage.diagnostics), 500);
    return () => clearInterval(id);
  }, [settings.graphics.showDiagnostics, services]);
  if (!settings.graphics.showDiagnostics || !d) return null;
  return (
    <aside className="diag" aria-label="Performance diagnostics">
      <div>{d.fps.toFixed(0)} fps · frame {d.frameMeanMs.toFixed(1)} ms (p95 {d.frameP95Ms.toFixed(1)})</div>
      <div>draw {d.renderMs.toFixed(2)} ms · particles {d.particles} · quality {d.quality}</div>
      <div>tracking {d.trackingFps} Hz · inference {d.inferenceMs.toFixed(1)} ms · {d.delegate}</div>
    </aside>
  );
}
export function DiagnosticsOverlay({ services }: { services: Services }) { return <ServicesProvider services={services}><Inner services={services} /></ServicesProvider>; }
