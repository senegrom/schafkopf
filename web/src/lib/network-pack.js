/** The network travels with its large weights as halves (float16), at half their bytes. The runtime computes with floats alone, so they are made floats
 * again before it sees the file. neural/web.py packs it, and says how the file is laid out. */

/** The float for each of the 65,536 halves. @type {Float32Array | null} */
let floats = null;
function floatOf() {
  if (floats) return floats;
  floats = new Float32Array(65536);
  for (let half = 0; half < 65536; half++) {
    const sign = half & 0x8000 ? -1 : 1, exponent = half >> 10 & 31, fraction = half & 1023;
    const size = exponent === 31 ? (fraction ? NaN : Infinity) : exponent ? (1 + fraction / 1024) * 2 ** (exponent - 15) : fraction * 2 ** -24;
    floats[half] = sign * size;
  }
  return floats;
}

/** The whole file of a packed one.
 * @param {Uint8Array} packed @returns {Uint8Array} */
export function unpack(packed) {
  const head = new DataView(packed.buffer, packed.byteOffset, packed.byteLength), table = floatOf();
  const whole = new Uint8Array(head.getUint32(0, true)), ranges = head.getUint32(4, true);
  let from = 8 + 8 * ranges, to = 0;
  for (let at = 8; at < 8 + 8 * ranges; at += 8) {
    const start = head.getUint32(at, true), count = head.getUint32(at + 4, true) / 4;
    whole.set(packed.subarray(from, from + start - to), to);
    from += start - to;
    // Neither the halves nor the floats need lie at an even address in the files, so both are read and written through copies.
    const halves = new Uint16Array(packed.slice(from, from + 2 * count).buffer), wide = new Float32Array(count);
    for (let i = 0; i < count; i++) wide[i] = table[halves[i]];
    whole.set(new Uint8Array(wide.buffer), start);
    from += 2 * count;
    to = start + 4 * count;
  }
  whole.set(packed.subarray(from), to);
  return whole;
}
