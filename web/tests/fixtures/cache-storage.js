/** Cache Storage in memory: entries by address, in caches by name. `room` is
 * what it takes in all, in bytes of the bodies: a write that does not fit
 * beside what is there is refused as Chrome refuses it. `held(name)` are the
 * addresses of one cache. */
export function cacheStorage({ room = Infinity } = {}) {
  const stores = new Map(), address = request => String(request.url ?? request);
  const used = () => [...stores.values()].flatMap(entries => [...entries.values()]).reduce((sum, { bytes }) => sum + bytes.length, 0);
  return { held: name => [...(stores.get(name)?.keys() ?? [])],
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async match(request) { const entry = entries.get(address(request)); return entry && new Response(entry.bytes, { headers: entry.headers }); },
        async put(request, response) {
          const bytes = new Uint8Array(await response.arrayBuffer());
          if (used() + bytes.length > room) throw new DOMException('Quota exceeded.', 'QuotaExceededError');
          entries.set(address(request), { bytes, headers: [...response.headers] });
        },
        async delete(request) { return entries.delete(address(request)); },
        async keys() { return [...entries.keys()].map(url => new Request(url)); },
      };
    } };
}
