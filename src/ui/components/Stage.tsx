import { useEffect, useRef } from 'react';
import { useServices, useSettings, useTracking, isCameraLive } from '@/app/ServicesContext';

/**
 * The persistent play surface, layered deliberately (bottom → top):
 *   1. backdrop canvas  — static star field (opaque-looking, but it is BELOW the video)
 *   2. <video>          — camera preview, mirrored, dimmable; keeps playing even when hidden so tracking never stops
 *   3. tint             — gradient that keeps UI readable over any camera image
 *   4. fx canvas        — TRANSPARENT: trail, circles, enemies, particles. It never paints an opaque background.
 * The hand skeleton is drawn on the fx canvas with the same cover/mirror transform as the <video> CSS, so it stays aligned.
 */
export function Stage({ active }: { active: boolean }) {
  const { stage } = useServices();
  const settings = useSettings();
  const tracking = useTracking();
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bg = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const c = container.current, cv = canvas.current, b = bg.current, v = video.current;
    if (!c || !cv || !b || !v) return;
    stage.mount({ container: c, canvas: cv, bg: b, video: v });
    return () => stage.unmount();
  }, [stage]);

  useEffect(() => { stage.setActive(active); }, [stage, active]);

  const live = isCameraLive(tracking);
  const showPreview = settings.camera.previewVisible && live;
  // Dimming darkens the picture only; the element keeps playing so tracking is unaffected by "hide" or "dim".
  const videoStyle = { opacity: showPreview ? 1 - settings.camera.previewDim * 0.9 : 0.001 };

  return (
    <div ref={container} className="stage" data-active={active} data-preview={showPreview} aria-hidden={!active}>
      <canvas ref={bg} className="stage__bg" />
      <video ref={video} className="stage__video" style={videoStyle} playsInline muted aria-hidden="true" tabIndex={-1} />
      <div className="stage__tint" />
      <canvas ref={canvas} className="stage__fx" />
    </div>
  );
}
