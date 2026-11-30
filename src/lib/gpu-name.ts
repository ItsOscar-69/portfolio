/**
 * The GPU's name, for pickTier (src/lib/tier.js): the unmasked renderer where the browser allows it, otherwise
 * RENDERER, or '' if asking throws. Shared by the home page's stage and the project pages' world runner, so the two
 * pick their tier from the same string (ruling M3-R19).
 */
export function gpuName(gl: WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return '';
  }
}
