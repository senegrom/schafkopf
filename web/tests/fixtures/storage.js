/** One browser's storage as its windows see it: each `window()` is a storage of its own over the same records, and hears, as a page does, of what the
 * others write and never of its own: at once, or with `isSlow` only when the test has the news delivered. It has `room` for so many characters, or for fewer
 * once the test says so: what does not fit is refused, and what stood there stays. */
export function browser({ isSlow = false, room = Infinity } = {}) {
  const records = new Map(), windows = [], news = [], used = but => [...records].reduce((sum, [key, text]) => sum + (key === but ? 0 : key.length + text.length), 0);
  const deliver = () => { for (const tellThem of news.splice(0)) tellThem(); };
  const tell = (from, key) => {
    for (const window of windows) if (window !== from) news.push(() => { for (const listen of window.listeners) listen({ key, storageArea: window }); });
    if (!isSlow) deliver();
  };
  const site = {
    room,
    records,
    deliver,
    window() {
      const window = {
        listeners: [],
        getItem: key => records.get(key) ?? null,
        setItem(key, text) {
          if (used(key) + key.length + String(text).length > site.room) throw new DOMException('Quota exceeded.', 'QuotaExceededError');
          records.set(key, String(text));
          tell(window, key);
        },
        removeItem(key) { if (records.delete(key)) tell(window, key); },
      };
      windows.push(window);
      return window;
    },
    /** What the player's own browser does when he deletes the site's data. */
    clear() {
      records.clear();
      tell(null, null);
    },
  };
  return site;
}
