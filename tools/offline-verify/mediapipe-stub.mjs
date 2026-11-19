// Offline stand-in used ONLY by tools/offline-verify/build.mjs when @mediapipe/tasks-vision is not installed.
// It fails the way a missing model would, so the app's real error handling is exercised.
export const FilesetResolver = { forVisionTasks: async () => { throw new Error('mediapipe not installed in this offline build'); } };
export const HandLandmarker = { createFromOptions: async () => { throw new Error('mediapipe not installed in this offline build'); } };
