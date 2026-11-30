import { it, expect } from 'vitest';
import { CAMERA_CONSTRAINTS, cameraProblem } from '../../src/lib/camera.js';

it('asks for the front camera’s video only, never audio', () => {
  expect(CAMERA_CONSTRAINTS.audio).toBe(false);
  expect(CAMERA_CONSTRAINTS.video.facingMode).toBe('user');
});

it('explains clearly why the camera didn’t start', () => {
  const named = (name) => cameraProblem(Object.assign(new Error('x'), { name }));
  const blocked = 'Camera access was blocked. You can allow the camera for this site in your browser and try again.';
  expect(named('NotAllowedError')).toBe(blocked);
  expect(named('SecurityError')).toBe(blocked);
  expect(named('NotFoundError')).toBe('No camera was found.');
  expect(named('OverconstrainedError')).toBe('No camera was found.');
  expect(named('NotReadableError')).toBe('The camera is busy in another app.');
  expect(named('AbortError')).toBe('The camera is busy in another app.');
  expect(named('SomethingElse')).toBe('The camera isn’t available in this browser.');
  expect(cameraProblem(null)).toBe('The camera isn’t available in this browser.');
  for (const message of [blocked, named('NotFoundError'), named('NotReadableError'), cameraProblem(null)]) expect(message).not.toMatch(/model/);
});
