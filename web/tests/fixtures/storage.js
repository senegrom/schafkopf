/** One browser's storage as its windows see it: each `window()` is a storage of its own over the same records, and hears, as a page does, of what the
 * others write and never of its own: at once, or with `isSlow` only when the test has the news delivered. */
export function browser({ isSlow = false } = {}) {
  const records = new Map(), windows = [], news = [];
  const deliver = () => { for (const tellThem of news.splice(0)) tellThem(); };
  const tell = (from, key) => {
    for (const window of windows) if (window !== from) news.push(() => { for (const listen of window.listeners) listen({ key, storageArea: window }); });
    if (!isSlow) deliver();
  };
  return {
    records,
    deliver,
    window() {
      const window = {
        listeners: [],
        getItem: key => records.get(key) ?? null,
        setItem(key, text) {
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
}
