// Can this device draw the 3D guide? (Checked without loading Three.js.)
export function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    // Three.js r163+ requires WebGL 2, even for its overhead camera.
    return Boolean(c.getContext("webgl2"));
  } catch { return false; }
}
