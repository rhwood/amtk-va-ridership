export interface XY {
  x: number;
  y: number;
}

/** Index of the point closest to (x, y), or -1 when there are no points. */
export function nearest(points: readonly XY[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  points.forEach((p, i) => {
    const distance = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
