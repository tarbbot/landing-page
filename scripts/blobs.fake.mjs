// Netlify Blobs, as far as the functions use it. For the tests.
export const fakeStore = (start = {}) => {
  let n = 0;
  const kept = new Map(Object.entries(start).map(([k, v]) => [k, { text: JSON.stringify(v), etag: `e${++n}` }]));
  return {
    kept,
    get: async (k) => (kept.has(k) ? JSON.parse(kept.get(k).text) : null),
    getWithMetadata: async (k) => (kept.has(k) ? { data: JSON.parse(kept.get(k).text), etag: kept.get(k).etag } : null),
    list: async () => ({ blobs: [...kept.keys()].map((key) => ({ key })) }),
    setJSON: async (k, v, { onlyIfMatch, onlyIfNew } = {}) => {
      if ((onlyIfNew && kept.has(k)) || (onlyIfMatch && kept.get(k)?.etag !== onlyIfMatch)) return { modified: false };
      kept.set(k, { text: JSON.stringify(v), etag: `e${++n}` });
      return { modified: true };
    },
  };
};
