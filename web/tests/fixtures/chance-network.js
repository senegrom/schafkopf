import { chance } from './evening.js';

/** A network that hangs on every number of what it is asked, and on nothing else: the same question has the same answer, and hardly any other one has. */
export async function answer({ planes, mask }) {
  let sum = 2166136261;
  for (const number of [...planes, ...mask]) sum = Math.imul(sum ^ Math.round(number * 1000), 16777619) >>> 0;
  const random = chance(sum);
  return { ratings: Float32Array.from(mask, isOpen => (isOpen ? 6 * random() : -Infinity)), hands: null };
}
