import { CAMERA_CONSTRAINTS, cameraProblem } from '../lib/camera.js';
import { asciiRows, INK, PAPER } from '../lib/ascii.js';

const TEXT_PX = 12; // the character size in CSS px; JetBrains Mono's characters are 0.6 em wide
const FRAME_MS = 66; // about 15 frames a second is plenty for text
const FONT = '400 12px "JetBrains Mono"';

// "Try the mirror" (spec §2): an opt-in webcam drawn as ASCII text in its own canvas.
// - It starts only on a click, and asks for video only.
// - While it runs, "Camera on" and a Stop button show.
// - It stops by itself when its controls leave the screen, the camera ends, the tab is hidden or the page closes.
// - Frames never leave the browser. The <video> is never added to the page: it is read into a tiny canvas and drawn as
//   characters. Nothing is sent, stored or recorded.
// `root` holds the controls Mirror.tsx renders (.mirror__start, .mirror__on, .mirror__stop and the .mirror__status
// element); `canvas` is where the characters are drawn. dispose() stops everything and removes every listener, so a
// client-side navigation (which fires no pagehide) leaves nothing behind.
export function createMirror({ root, canvas }) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const startButton = root.querySelector('.mirror__start');
  const indicator = root.querySelector('.mirror__on');
  const stopButton = root.querySelector('.mirror__stop');
  const status = root.querySelector('.mirror__status');
  const ctx = canvas.getContext('2d');

  const video = doc.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const sample = doc.createElement('canvas');
  const sampleCtx = sample.getContext('2d', { willReadFrequently: true });

  let stream = null;
  let wanted = false;
  let session = 0; // each start() takes the next number and stop() moves it on, so a request stopped meanwhile is never picked up
  let disposed = false;
  let raf = 0;
  let lastDraw = 0;
  let fontReady = null;
  let observer = null;

  function clearCanvas() {
    canvas.width = 0; // resetting the size clears the picture, leaving the CSS background
    canvas.height = 0;
  }

  function draw(now) {
    raf = win.requestAnimationFrame(draw);
    if (now - lastDraw < FRAME_MS || video.readyState < 2 || !video.videoWidth) return;
    lastDraw = now;
    const dpr = Math.min(win.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (!cssW || !cssH) return;
    const cols = Math.max(1, Math.floor(cssW / (TEXT_PX * 0.6)));
    const rows = Math.max(1, Math.floor(cssH / TEXT_PX));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (sample.width !== cols || sample.height !== rows) {
      sample.width = cols;
      sample.height = rows;
    }
    const gridAspect = (cols * 0.6) / rows; // cover-fit the video into the grid
    let sw = video.videoWidth;
    let sh = video.videoHeight;
    if (sw / sh > gridAspect) sw = sh * gridAspect;
    else sh = sw / gridAspect;
    sampleCtx.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, cols, rows);
    const lines = asciiRows(sampleCtx.getImageData(0, 0, cols, rows).data, cols, rows, { mirror: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.fillStyle = INK;
    ctx.font = `400 ${TEXT_PX}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'top';
    const left = (cssW - cols * TEXT_PX * 0.6) / 2;
    const top = (cssH - rows * TEXT_PX) / 2;
    for (let y = 0; y < rows; y++) ctx.fillText(lines[y], left, top + y * TEXT_PX);
  }

  function show(on) {
    startButton.hidden = on;
    indicator.hidden = !on;
    stopButton.hidden = !on;
  }

  function stop() {
    const stopHadFocus = doc.activeElement === stopButton;
    wanted = false;
    session += 1;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    status.textContent = '';
    sample.width = 0; // let go of the last low-resolution frame
    sample.height = 0;
    clearCanvas();
    startButton.disabled = false; // every stop path leaves a usable Start
    show(false);
    if (stopHadFocus) startButton.focus({ preventScroll: true }); // never leave focus on a hidden button
  }

  async function start() {
    if (disposed || wanted) return;
    const hadFocus = doc.activeElement === startButton;
    status.textContent = '';
    const devices = win.navigator.mediaDevices;
    if (!devices || typeof devices.getUserMedia !== 'function') {
      status.textContent = cameraProblem(null);
      return;
    }
    wanted = true;
    const id = ++session;
    startButton.disabled = true;
    try {
      const got = await devices.getUserMedia(CAMERA_CONSTRAINTS);
      if (!wanted || id !== session) { // stopped (or stopped and started again) or disposed while the browser was still asking
        got.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = got;
      got.getVideoTracks().forEach((track) => track.addEventListener('ended', () => {
        if (!wanted || stream !== got) return;
        stop();
        status.textContent = 'The camera was turned off.';
      }));
      video.srcObject = stream;
      // The camera is live from here, so "Camera on" and Stop show now, before the video or the font can make us wait.
      show(true);
      if (hadFocus) stopButton.focus();
      status.textContent = 'Camera on. The picture stays in your browser: nothing is sent or saved.';
      try {
        await video.play();
      } catch (err) {
        if (id !== session) return; // stopped while the video was starting, and maybe started again
        stop(); // the picture can't play: turn the camera off and say why
        status.textContent = cameraProblem(err);
        return;
      }
      // The canvas draws in JetBrains Mono, so wait for it. A failed load doesn't stop the mirror.
      fontReady ||= (doc.fonts ? doc.fonts.load(FONT).catch(() => {}) : Promise.resolve());
      await fontReady;
      if (id !== session) return; // stopped while the font was loading
      raf = win.requestAnimationFrame(draw);
    } catch (err) {
      if (!disposed && id === session) {
        stop();
        status.textContent = cameraProblem(err);
      }
    } finally {
      if (id === session) startButton.disabled = false;
    }
  }

  const onVisibility = () => {
    if (!doc.hidden || !wanted) return;
    stop();
    status.textContent = 'The camera stopped when you left the tab.';
  };
  const onPageHide = () => { if (wanted) stop(); };

  startButton.addEventListener('click', start);
  stopButton.addEventListener('click', stop);
  // The camera never stays on behind your back.
  if ('IntersectionObserver' in win) {
    observer = new win.IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry.isIntersecting || !wanted) return;
      stop();
      status.textContent = 'The camera stopped when you scrolled away.';
    });
    observer.observe(root);
  }
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onPageHide);

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop(); // also covers a getUserMedia still pending: its stream is stopped when it arrives, as wanted is false
    startButton.removeEventListener('click', start);
    stopButton.removeEventListener('click', stop);
    if (observer) observer.disconnect();
    observer = null;
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onPageHide);
  }

  return { start, stop, dispose };
}
