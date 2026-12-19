/** Small seeded generator (mulberry32): the same blood at every render. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value: number) => Math.round(value * 10) / 10;

/**
 * Closed band along the four edges (SVG path, `evenodd`): straight outside, wavy inside, with drips from the top.
 * `depth` is the mean thickness in dp. The outside goes past the screen so that a scaled layer never shows its edge.
 */
export function bloodPath(width: number, height: number, depth: number, seed: number): string {
  const next = random(seed);
  const wave = () => depth * (0.35 + next() * 0.9);
  const steps = (length: number) => Math.max(4, Math.round(length / 38));
  const points: [number, number][] = [];

  const across = steps(width);
  for (let i = 1; i < across; i++) {
    const x = (width * i) / across;
    const drip = next() > 0.62 ? depth * (1 + next() * 2.6) : 0;
    if (drip > 0) {
      // A drip: a narrow neck, a round end.
      const half = 4 + next() * 4;
      points.push([x - half * 2, wave()], [x - half, depth * 0.6 + drip], [x + half, depth * 0.6 + drip], [x + half * 2, wave()]);
    } else points.push([x, wave()]);
  }
  const down = steps(height);
  for (let i = 1; i < down; i++) points.push([width - wave() * 0.7, (height * i) / down]);
  for (let i = across - 1; i > 0; i--) points.push([(width * i) / across, height - wave()]);
  for (let i = down - 1; i > 0; i--) points.push([wave() * 0.7, (height * i) / down]);

  // Quadratic curves through the middles: smooth, and every point is a control point.
  const middle = (a: [number, number], b: [number, number]) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
  const last = points[points.length - 1];
  const inner = points.map((p, i) => `Q${n(p[0])} ${n(p[1])} ${middle(p, points[(i + 1) % points.length])}`).join('');
  const out = depth * 4;
  return `M${-out} ${-out}H${n(width + out)}V${n(height + out)}H${-out}ZM${middle(last, points[0])}${inner}Z`;
}
