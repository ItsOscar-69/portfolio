// The mirror's camera rules: the front camera's video only, never audio, and clear messages when it can't start.
export const CAMERA_CONSTRAINTS = { audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } };

export function cameraProblem(error) {
  const name = error && error.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access was blocked. You can allow the camera for this site in your browser and try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera is busy in another app.';
  return 'The camera isn’t available in this browser.';
}
