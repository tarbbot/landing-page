// Point samples of the brand letters, so each particle can be given a spot to fly to.
export type Pt = { x: number; y: number };

const sample = (draw: (g: CanvasRenderingContext2D, n: number) => void, N = 360): { pts: Pt[]; w: number; h: number } => {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  if (!g) return { pts: [{ x: 0, y: 0 }], w: 1, h: 1 };
  g.fillStyle = '#fff';
  draw(g, N);
  const px = g.getImageData(0, 0, N, N).data;
  let x0 = N, x1 = 0, y0 = N, y1 = 0;
  const hit: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (px[i * 4 + 3] <= 128) continue;
    const x = i % N, y = (i / N) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    hit.push(x, y);
  }
  if (!hit.length) return { pts: [{ x: 0, y: 0 }], w: 1, h: 1 };
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const pts: Pt[] = [];
  // normalised to the glyph height: y in -1..1, y up
  for (let i = 0; i < hit.length; i += 2) pts.push({ x: (hit[i] - x0 - bw / 2) / (bh / 2), y: -(hit[i + 1] - y0 - bh / 2) / (bh / 2) });
  return { pts, w: bw / bh, h: 1 };
};

// The Z of the ZNIT.IO wordmark (Space Grotesk bold).
export const wordZ = () =>
  sample((g, n) => {
    g.font = `700 ${n * 0.8}px "Space Grotesk", sans-serif`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillText('Z', n / 2, n / 2);
  }).pts;

// The header mark's Z (same outline as brand/ZMark.tsx).
export const markZ = () =>
  sample((g, n) => {
    g.scale(n / 42, n / 42);
    g.translate(-11, -11);
    g.fill(new Path2D('M13 13 H51 V23 L30 41 H51 V51 H13 V41 L34 23 H13 Z'));
  }).pts;

// Where the Z sits inside its own em box (Space Grotesk bold), in em units, so its spot on screen can be found
// from the text range of the first letter of the footer wordmark. The points of wordZ() are normalised to this
// same glyph box.
export const zMetrics = () => {
  const S = 300;
  const c = document.createElement('canvas');
  c.width = c.height = 400;
  const g = c.getContext('2d');
  if (!g) return null;
  g.font = `700 ${S}px "Space Grotesk", sans-serif`;
  g.fillStyle = '#fff';
  g.fillText('Z', 50, 330);
  const asc = (g.measureText('Z').fontBoundingBoxAscent || S * 0.95) / S;
  const px = g.getImageData(0, 0, 400, 400).data;
  let x0 = 400, x1 = 0, y0 = 400, y1 = 0;
  for (let i = 0; i < 400 * 400; i++) {
    if (px[i * 4 + 3] <= 128) continue;
    const x = i % 400, y = (i / 400) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < x0) return null;
  return { left: (x0 - 50) / S, top: (330 - y0) / S, w: (x1 - x0 + 1) / S, h: (y1 - y0 + 1) / S, asc };
};
