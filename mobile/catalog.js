import {
  cleanAuthors,
  dedupeBooksByWork,
  inferWorkLanguage,
  isPortugueseLanguage,
  looksEnglishProse,
  normalizeLanguage,
  sanitizeDisplayText,
  scoreBook,
} from "./model";

let gbRateLimitedUntil = 0;

async function fetchJSON(url, timeoutMs = 2500) {
  const isGB = url.includes("googleapis.com/books/");
  if (isGB && Date.now() < gbRateLimitedUntil) return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (res.status === 429 && isGB) {
      gbRateLimitedUntil = Date.now() + 2 * 60 * 1000;
      return null;
    }
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mapGoogleBooks(d, fallbackLang = "") {
  return (d?.items || [])
    .map(({ id, volumeInfo: b }) => {
      const cleanTitle = sanitizeDisplayText(b?.title);
      if (!cleanTitle) return null;
      const ids = (b.industryIdentifiers || []).map((x) => x.identifier).filter(Boolean);
      const isbn13 = ids.find((x) => x.replace(/[-\s]/g, "").length === 13) || null;
      const rawCover = b.imageLinks?.thumbnail || b.imageLinks?.smallThumbnail || "";
      const coverUrl = rawCover
        ? rawCover.replace(/^http:/, "https:").replace(/&edge=curl/g, "")
        : undefined;
      return {
        id: "demo-gb-" + id,
        title: cleanTitle,
        authors: cleanAuthors(b.authors || []),
        pageCount: b.pageCount || null,
        publisher: b.publisher ? sanitizeDisplayText(b.publisher) : null,
        publishYear: b.publishedDate ? Number(b.publishedDate.slice(0, 4)) || null : null,
        isbn: ids[0] || null,
        isbn13,
        language: normalizeLanguage(b.language || fallbackLang) || null,
        description: b.description ? sanitizeDisplayText(b.description) : null,
        coverUrl,
        source: "google_books",
      };
    })
    .filter(Boolean);
}

function mapOpenLibrary(d, fallbackLang = "") {
  return (d?.docs || [])
    .map((b) => {
      const cleanTitle = sanitizeDisplayText(b?.title);
      if (!cleanTitle || !b?.key) return null;
      const langs = Array.isArray(b.language) ? b.language : [];
      const lang =
        inferWorkLanguage(cleanTitle, langs, isPortugueseLanguage(fallbackLang)) || null;
      const isbns = Array.isArray(b.isbn) ? b.isbn : [];
      const isbn13 = isbns.find((x) => String(x).replace(/[-\s]/g, "").length === 13) || null;
      const rawDesc = Array.isArray(b.first_sentence)
        ? sanitizeDisplayText(b.first_sentence[0])
        : "";
      const description =
        rawDesc && (!isPortugueseLanguage(lang) || !looksEnglishProse(rawDesc))
          ? rawDesc
          : null;
      return {
        id: "demo-ol-" + b.key.split("/").pop(),
        title: cleanTitle,
        authors: cleanAuthors(b.author_name || []),
        pageCount: b.number_of_pages_median || null,
        publisher: b.publisher?.[0] ? sanitizeDisplayText(b.publisher[0]) : null,
        publishYear: b.first_publish_year || null,
        isbn: isbns[0] || null,
        isbn13,
        language: lang,
        description,
        // Only use verified cover_i to avoid 404 console errors on speculative ISBN URLs
        coverUrl: b.cover_i
          ? "https://covers.openlibrary.org/b/id/" + b.cover_i + "-M.jpg"
          : undefined,
        source: "open_library",
      };
    })
    .filter(Boolean);
}

export async function catalog(q) {
  const trimmed = String(q || "").trim();
  if (trimmed.length < 3 || trimmed.length > 160) return [];
  const query = encodeURIComponent(trimmed);
  const olFields =
    "&fields=key,title,author_name,first_sentence,isbn,publisher,first_publish_year,cover_i,language,number_of_pages_median";

  // PT-first parallel query (Google Books langRestrict=pt + Open Library language:por)
  const [gbPT, olPT] = await Promise.all([
    fetchJSON(
      "https://www.googleapis.com/books/v1/volumes?maxResults=8&langRestrict=pt&q=" +
        query,
    ),
    fetchJSON(
      "https://openlibrary.org/search.json?q=" +
        encodeURIComponent(trimmed + " language:por") +
        "&limit=6" +
        olFields,
    ),
  ]);

  let combined = [
    ...mapGoogleBooks(gbPT, "pt"),
    ...mapOpenLibrary(olPT, "pt"),
  ];

  const hasStrongPT = combined.some(
    (b) => isPortugueseLanguage(b.language) && scoreBook(b) >= 8,
  );

  // Controlled fallback when no strong PT edition is found
  if (!hasStrongPT) {
    const [gbAny, olAny] = await Promise.all([
      fetchJSON(
        "https://www.googleapis.com/books/v1/volumes?maxResults=6&q=" + query,
      ),
      fetchJSON(
        "https://openlibrary.org/search.json?q=" + query + "&limit=6" + olFields,
      ),
    ]);
    combined = [
      ...combined,
      ...mapGoogleBooks(gbAny),
      ...mapOpenLibrary(olAny),
    ];
  }

  return dedupeBooksByWork(combined, trimmed);
}
