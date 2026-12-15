import { useEffect, useRef } from 'react';
import { useServices } from '@/app/ServicesContext';

/**
 * The persistent play surface, layered deliberately (bottom → top):
 *   1. backdrop canvas: static star field (opaque-looking, but it is BELOW the video)
 *   2. <video>: feeds hand tracking only. It is never shown: the player's face does not belong on the game.
 *   3. tint: gradient that keeps UI readable
 *   4. fx canvas: TRANSPARENT: trail, circles, enemies, particles. It never paints an opaque background.
 *   5. hand canvas: small fixed panel in the bottom-right corner showing the tracked hand skeleton.
 */
export function Stage({ active }: { active: boolean }) {
  const { stage } = useServices();
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bg = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hand = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = container.current, cv = canvas.current, b = bg.current, v = video.current, hc = hand.current;
    if (!c || !cv || !b || !v || !hc) return;
    stage.mount({ container: c, canvas: cv, bg: b, video: v, hand: hc });
    return () => stage.unmount();
  }, [stage]);

  useEffect(() => { stage.setActive(active); }, [stage, active]);

  return (
    <div ref={container} className="stage" data-active={active} aria-hidden={!active}>
      <canvas ref={bg} className="stage__bg" />
      {/* Not display:none: some browsers stop decoding hidden video, which would stall tracking. */}
      <video ref={video} className="stage__video" playsInline muted aria-hidden="true" tabIndex={-1} />
      <div className="stage__tint" />
      <canvas ref={canvas} className="stage__fx" />
      <canvas ref={hand} className="stage__hand" hidden aria-hidden="true" />
    </div>
  );
}
