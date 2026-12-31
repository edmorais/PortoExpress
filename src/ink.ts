/** Ink lines along the edges of everything, found in the finished picture by comparing how far away neighbouring pixels are. */
import { DepthStencilFormat, DepthTexture, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, UnsignedInt248Type, Vector2, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three';

export class Ink {
  private target: WebGLRenderTarget | null = null;
  private scene = new Scene();
  private view = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms = { picture: { value: null as unknown }, depth: { value: null as unknown }, texel: { value: new Vector2() }, near: { value: 0.25 }, fog: { value: 0 } };

  constructor() {
    const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: this.uniforms,
      vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // On a flat surface 1 / distance changes evenly from pixel to pixel, so the sum below is zero except at edges.
      fragmentShader: /* glsl */ `varying vec2 p; uniform sampler2D picture; uniform highp sampler2D depth; uniform vec2 texel; uniform float near, fog;
      const vec3 INK = vec3(0.111, 0.096, 0.172);
      float at(float x, float y) { return 1.0 - texture2D(depth, p + texel * vec2(x, y)).r; }
      float bent(float c, float l, float r, float u, float d) { return max(abs(l + r - 2.0 * c), abs(u + d - 2.0 * c)) / max(c, 1e-5); }
      // A single pixel that is further away than those on both sides looks through a crack between two pieces of ground.
      float closed(float c, float side, float beyond) { return side < c * 0.8 && abs(beyond - c) < c * 0.12 ? 0.5 * (c + beyond) : side; }
      void main() {
        float c = at(0.0, 0.0), l = at(-1.0, 0.0), r = at(1.0, 0.0), u = at(0.0, 1.0), d = at(0.0, -1.0);
        float away = near / max(c, 1e-6);                          // metres
        float bend = bent(c, l, r, u, d);
        if (bend > 0.1 && away < 170.0) bend = bent(c, closed(c, l, at(-2.0, 0.0)), closed(c, r, at(2.0, 0.0)), closed(c, u, at(0.0, 2.0)), closed(c, d, at(0.0, -2.0)));
        vec4 colour = texture2D(picture, p);
        // Seen from a car, a seam of a few centimetres in a road looks like an edge. Such surfaces have alpha 0 (see light.ts), and get lines at real steps only.
        float line = smoothstep(mix(0.08, 0.006, colour.a), mix(0.16, 0.03, colour.a), bend) * smoothstep(170.0, 20.0, away) * exp(-fog * away);
        gl_FragColor = vec4(mix(colour.rgb, INK, line * 0.9), 1.0);
      }`,
    }));
    m.frustumCulled = false;
    this.scene.add(m);
  }

  /** Lines fade in fog like everything else. thick: see lookThroughFog in light.ts. */
  set fog(thick: number) { this.uniforms.fog.value = thick; }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const size = renderer.getDrawingBufferSize(new Vector2());
    if (!this.target || this.target.width !== size.x || this.target.height !== size.y) {
      this.target?.dispose();
      const depth = new DepthTexture(size.x, size.y, UnsignedInt248Type);
      depth.format = DepthStencilFormat;
      this.target = new WebGLRenderTarget(size.x, size.y, { samples: 4, stencilBuffer: true, resolveStencilBuffer: false, depthTexture: depth });
      this.target.texture.colorSpace = SRGBColorSpace;
      // colours are stored as they appear on the screen
      this.target.texture.internalFormat = 'RGBA8';
      Object.assign(this.target, { isXRRenderTarget: true });
      this.uniforms.picture.value = this.target.texture;
      this.uniforms.depth.value = depth;
      this.uniforms.texel.value.set(1 / size.x, 1 / size.y);
    }
    this.uniforms.near.value = camera.near;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(this.scene, this.view);
    renderer.shadowMap.autoUpdate = auto;
  }
}
