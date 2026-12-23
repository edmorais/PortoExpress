// Paste into the browser console on a page opened with ?drive=foz,campanha&bench
// Drives the route as fast as possible and measures the work in every frame,
// waiting for the graphics card each time. Loading is under more pressure than in play.
window.bench = async (seconds = 55, dt = 1 / 30) => {
  const { game } = window, gl = game.renderer.getContext(), px = new Uint8Array(4), ms = [], slow = [];
  const channel = new MessageChannel(), breathe = () => new Promise((r) => { channel.port1.onmessage = r; channel.port2.postMessage(0); });
  const info = gl.getExtension('WEBGL_debug_renderer_info'), began = performance.now();
  let hits = 0, triangles = 0, calls = 0;
  while (!game.pilot.done && performance.now() - began < seconds * 1000) {
    const t = performance.now();
    game.tick(dt, t);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const took = performance.now() - t;
    ms.push(took);
    if (took > 16.7) slow.push([ms.length, +took.toFixed(1)]);
    if (game.car.impact > 2) hits++;
    triangles = Math.max(triangles, game.renderer.info.render.triangles); calls = Math.max(calls, game.renderer.info.render.calls);
    await breathe();
  }
  const s = [...ms].sort((a, b) => a - b), at = (q) => +s[Math.floor(q * (s.length - 1))].toFixed(1);
  return { gpu: gl.getParameter(info.UNMASKED_RENDERER_WEBGL), pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight], progress: +game.pilot.progress.toFixed(3), frames: ms.length,
    gameSpeed: +((ms.length * dt * 1000) / (performance.now() - began)).toFixed(1), median: at(.5), p95: at(.95), p99: at(.99), worst: at(1), over16: slow.length, slow: slow.slice(0, 8),
    waits: game.log.stalls, gaps: game.log.gaps, hits, recoveries: game.pilot.recoveries, triangles, calls, memory: game.renderer.info.memory };
};
