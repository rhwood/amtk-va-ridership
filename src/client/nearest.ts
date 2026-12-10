export interface XY {
  x: number;
  y: number;
}

/**
 * Index of the point closest to (x, y), or -1 when there are no points. With `xOnly`, only the
 * horizontal distance counts (for annual charts, where any height above or below a point should select it).
 */
export function nearest(points: readonly XY[], x: number, y: number, xOnly = false): number {
  let best = -1;
  let bestDistance = Infinity;
  points.forEach((p, i) => {
    const distance = (p.x - x) ** 2 + (xOnly ? 0 : (p.y - y) ** 2);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
