/**
 * Pure keyboard-selection helpers shared by lane-3 scenes (node cycling,
 * layer stepping, nearest-neighbour hopping). No DOM, no three.js.
 */

/**
 * Next id when stepping through `ids` by `step` (+1 next, -1 previous), with
 * wrap-around. With nothing selected (or an unknown id), +1 starts at the
 * first item and -1 at the last. Returns `null` for an empty list.
 */
export function cycleId<T>(ids: readonly T[], current: T | null | undefined, step: number): T | null {
  const n = ids.length;
  if (n === 0) return null;
  const index = current === null || current === undefined ? -1 : ids.indexOf(current);
  const direction = step < 0 ? -1 : 1;
  if (index < 0) return direction > 0 ? ids[0] : ids[n - 1];
  const amount = Math.trunc(step) || direction;
  return ids[(((index + amount) % n) + n) % n];
}

/**
 * Maps common "step through items" keys to a direction: `n`, `]`, `.` = next;
 * `p`, `[`, `,` = previous. Returns 0 for other keys. Arrows are left to the
 * orbit camera, so scenes don't fight over them.
 */
export function keyToStep(key: string): -1 | 0 | 1 {
  switch (key) {
    case 'n':
    case 'N':
    case ']':
    case '.':
      return 1;
    case 'p':
    case 'P':
    case '[':
    case ',':
      return -1;
    default:
      return 0;
  }
}
