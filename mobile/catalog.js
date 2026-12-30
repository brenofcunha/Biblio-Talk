export async function catalog(q) {
  if (q.length < 3 || q.length > 160) return [];
  const query = encodeURIComponent(q);
  const urls = [
    "https://openlibrary.org/search.json?title=" + query + "&limit=6",
    "https://www.googleapis.com/books/v1/volumes?maxResults=8&langRestrict=pt&q=intitle:" +
      query,
  ];
  for (const [i, url] of urls.entries()) {
    const ac = new AbortController(),
      timer = setTimeout(() => ac.abort(), 3000);
    try {
      const res = await fetch(url, { signal: ac.signal });
      if (!res.ok) continue;
      const d = await res.json();
      const books = i
        ? (d.items || []).map(({ id, volumeInfo: b }) => ({
            id: "demo-gb-" + id,
            title: b.title,
            authors: b.authors || [],
            pageCount: b.pageCount,
            description: b.description,
            coverUrl: b.imageLinks?.thumbnail?.replace("http:", "https:"),
          }))
        : (d.docs || []).map((b) => ({
            id: "demo-ol-" + b.key.split("/").pop(),
            title: b.title,
            authors: b.author_name || [],
            pageCount: b.number_of_pages_median,
            coverUrl: b.cover_i
              ? "https://covers.openlibrary.org/b/id/" + b.cover_i + "-M.jpg"
              : undefined,
          }));
      if (books.length) return books.filter((b) => b.title);
    } catch {
    } finally {
      clearTimeout(timer);
    }
  }
  return [];
}
