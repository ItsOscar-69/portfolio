'use client';

import { useEffect, useRef } from 'react';
import { createMirror } from './mirror.js';

// The ASCII Mirror's opt-in webcam (spec §2, §6.x): a button that asks for the camera only when clicked, then draws
// it as ASCII text in its own canvas. React renders the controls, the status line and the canvas, so the server HTML is
// final and the status element is there for screen readers from the start; createMirror wires them up. The canvas is a
// 4:3 box (the camera's 640×480 ask) that keeps its size before, during and after the camera runs.
// Leaving the page by a client-side navigation unmounts this, and dispose() stops the camera and removes every listener.

export function Mirror() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!root.current || !canvas.current) return;
    const mirror = createMirror({ root: root.current, canvas: canvas.current });
    return () => mirror.dispose();
  }, []);

  return (
    <div data-testid="mirror">
      <div ref={root} className="mirror" role="group" aria-label="Mirror">
        <button type="button" className="mirror__start">Try the mirror</button>
        <span className="mirror__on" hidden>Camera on</span>
        <button type="button" className="mirror__stop" aria-label="Stop the camera" hidden>Stop</button>
        <p className="mirror__status" role="status" />
      </div>
      <canvas ref={canvas} className="mirror__canvas" aria-hidden="true" />
    </div>
  );
}
