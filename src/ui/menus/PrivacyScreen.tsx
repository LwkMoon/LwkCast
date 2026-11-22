import { Button } from '@/ui/components/common';

export const PRIVACY_STATEMENT = 'Your camera is used for real-time hand tracking. Video is processed on your device and is never uploaded to our servers.';

export function PrivacyScreen({ onBack }: { onBack: () => void }) {
  return (
    <section className="panel panel--page" aria-labelledby="privacy-h">
      <h1 id="privacy-h" className="page-title">Privacy</h1>
      <p className="lede" data-testid="privacy-statement">{PRIVACY_STATEMENT}</p>
      <h2 className="h2">What that means in practice</h2>
      <ul className="prose-list">
        <li><strong>Nothing starts on its own.</strong> The camera is requested only after you press a button that says so, and it is released when you leave the game, settings or calibration screen.</li>
        <li><strong>You can always see when it is on.</strong> A “Camera on” indicator is shown while any camera stream is active.</li>
        <li><strong>No recording, no uploads.</strong> Frames go from the camera straight into the hand-tracking model running in your browser, and are discarded. LwkCast never saves, records or sends them.</li>
        <li><strong>No servers.</strong> LwkCast is a static site. It has no backend, accounts, analytics or advertising. The hand-tracking model and its runtime files are served from the same site as the game.</li>
        <li><strong>Lighting check.</strong> Calibration samples a tiny version of the frame to measure brightness. The pixels are not stored; only the resulting numbers (for example, “lighting 0.5”) are saved.</li>
        <li><strong>What is stored.</strong> Your progress and settings are saved in this browser’s local storage. “Reset progress” in Settings erases them.</li>
        <li><strong>Secure connection.</strong> Browsers only allow camera access on https:// pages (and on localhost). Mouse and touch play never use the camera.</li>
        <li><strong>Your choice.</strong> Deny the camera and LwkCast keeps working with mouse or touch. You can revoke permission any time in your browser’s site settings.</li>
      </ul>
      <div className="row"><Button onClick={onBack} autoFocus>Back</Button></div>
    </section>
  );
}
