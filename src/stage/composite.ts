import * as THREE from 'three';

// Puts a rest scene's frame on the stage canvas: one full-screen triangle, drawn at opacity `mix` over the particles
// already there. The stage works in display values, like its particles, so the texture is copied without colour
// conversion. It's clamped to 0..1 because the scene's half-float target can hold more, and the canvas expects
// premultiplied colour no brighter than its alpha.

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D tScene;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(clamp(texture2D(tScene, vUv).rgb, 0.0, 1.0), uOpacity);
}`;

export function createComposite() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const uniforms = { tScene: { value: null as THREE.Texture | null }, uOpacity: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    // Draws `texture` over whatever is on the screen, without clearing it.
    draw(renderer: THREE.WebGLRenderer, texture: THREE.Texture, mix: number): void {
      uniforms.tScene.value = texture;
      uniforms.uOpacity.value = mix;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = autoClear;
      }
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

export type Composite = ReturnType<typeof createComposite>;
