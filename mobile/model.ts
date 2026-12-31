export type BookEdition = {
  id: string;
  bookId?: string;
  externalApiId?: string | null;
  title: string;
  author?: string;
  isbn?: string | null;
  isbn13?: string | null;
  publisher?: string | null;
  publishYear?: number | null;
  pageCount?: number | null;
  language?: string | null;
  coverUrl?: string | null;
  source?: string;
  isDefault?: boolean;
};

export type Book = {
  id: string;
  title: string;
  authors: string[];
  pageCount?: number | null;
  coverUrl?: string | null;
  description?: string | null;
  isbn?: string | null;
  isbn13?: string | null;
  publisher?: string | null;
  publishYear?: number | null;
  language?: string | null;
  editionsCount?: number;
  selectedEditionId?: string | null;
  editions?: BookEdition[];
  source?: string;
};

export const samples: Book[] = [
  "O Caminho do Norte",
  "Órbita",
  "Raízes",
  "Maré",
].map((title, i) => ({
  id: "demo-" + i,
  title,
  authors: [],
  pageCount: [320, 208, 276, 192][i],
}));

export type Screen =
  | "Acesso"
  | "Aparência"
  | "Perfil de leitor"
  | "Gêneros favoritos"
  | "Já lidos"
  | "Leitura atual"
  | "Foto"
  | "Encontrar amigos"
  | "Metas"
  | "Início"
  | "Configurações"
  | "Leitor"
  | "Busca"
  | "Biblioteca"
  | "Lista"
  | "Perfil"
  | "Resenha"
  | "Registro"
  | "Painel Admin";

export const profiles = ["Iniciante", "Casual", "Assíduo"] as const;

export type State = {
  theme: "auto" | "light" | "dark";
  profile: (typeof profiles)[number] | null;
  read: Book[];
  now: Book | null;
  pages: number;
  year: number;
  position: number;
  genres?: string[];
  done: boolean;
  reviews: Record<string, { rating: number; body: string }>;
};

export const initial: State = {
  theme: "auto",
  profile: null,
  read: [],
  now: null,
  pages: 0,
  year: 0,
  position: 0,
  done: false,
  reviews: {},
};

const INVALID_AUTHORS = new Set([
  "",
  "autor nao informado",
  "author not identified",
  "unknown",
  "unknown author",
  "desconhecido",
  "autor desconhecido",
  "anonimo",
  "anonymous",
  "sem autor",
  "na",
  "n a",
]);

const PLACEHOLDER_COVER_PATTERNS = [
  "placeholder",
  "no_cover",
  "nocover",
  "no-cover",
  "nophoto",
  "no_photo",
  "no-photo",
  "no_image",
  "no-image",
  "default-cover",
  "default_cover",
  "blank.gif",
  "missing_cover",
  "image_not_available",
  "avatar-default",
];

const LEADING_ARTICLES = new Set([
  "o",
  "a",
  "os",
  "as",
  "um",
  "uma",
  "uns",
  "umas",
  "el",
  "la",
  "los",
  "las",
  "le",
  "les",
  "the",
]);

export function sanitizeDisplayText(s?: string | null): string {
  return String(s || "")
    .replace(/[\u0000-\u001F\u007F-\u009F\uFFFD]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksEnglishProse(s?: string | null): boolean {
  const norm = " " + normalizeWorkText(sanitizeDisplayText(s)) + " ";
  if (norm.length < 20) return false;
  const enTokens = [
    " the ", " and ", " was ", " were ", " with ", " from ", " that ",
    " this ", " which ", " into ", " evening ", " morning ", " young ",
    " neighborhood ", " coming ", " whom ", " about ", " their ", " there ",
  ];
  const ptTokens = [
    " que ", " uma ", " para ", " com ", " por ", " nao ", " dos ",
    " das ", " pelo ", " pela ", " sobre ", " historia ", " livro ",
    " vida ", " mundo ",
  ];
  const enHits = enTokens.reduce((n, t) => n + (norm.includes(t) ? 1 : 0), 0);
  const ptHits = ptTokens.reduce((n, t) => n + (norm.includes(t) ? 1 : 0), 0);
  return enHits >= 2 && enHits > ptHits;
}

export function inferWorkLanguage(
  title: string,
  rawLangs: (string | null | undefined)[] = [],
  preferPT = false,
): string {
  const cleanTitle = sanitizeDisplayText(title).toLowerCase();
  const normList = rawLangs
    .map((l) => normalizeLanguage(l))
    .filter(Boolean);
  if (cleanTitle.startsWith("the ")) return "en";
  if (cleanTitle.startsWith("le ") || cleanTitle.startsWith("les ")) return "fr";
  if (cleanTitle.startsWith("el ") || cleanTitle.startsWith("los ") || cleanTitle.startsWith("las ")) return "es";
  if (cleanTitle.startsWith("der ") || cleanTitle.startsWith("die ") || cleanTitle.startsWith("das ")) return "de";

  const pt = normList.find((l) => isPortugueseLanguage(l));
  if (pt) return pt;
  if (normList[0]) return normList[0];
  return preferPT ? "pt" : "";
}

export function normalizeWorkText(s: string): string {
  return sanitizeDisplayText(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeWorkTitle(title: string): string {
  let base = sanitizeDisplayText(title);
  for (const sep of [":", " - ", " – ", " — ", " ("]) {
    const idx = base.indexOf(sep);
    if (idx >= 4) {
      const candidate = base.slice(0, idx).trim();
      if (candidate.length >= 4) {
        base = candidate;
        break;
      }
    }
  }
  const parts = normalizeWorkText(base).split(" ").filter(Boolean);
  if (parts.length >= 2 && LEADING_ARTICLES.has(parts[0])) {
    parts.shift();
  }
  return parts.join(" ");
}

export function normalizeLanguage(raw?: string | null): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  if (!cleaned) return "";
  if (cleaned === "pt-br") return "pt-BR";
  if (["pt", "por", "pt-pt", "portuguese", "portugues"].includes(cleaned))
    return "pt";
  if (["es", "spa", "es-es", "es-419", "es-mx", "es-ar"].includes(cleaned))
    return "es";
  if (["en", "eng", "en-us", "en-gb"].includes(cleaned)) return "en";
  if (["fr", "fra", "fre", "fr-fr"].includes(cleaned)) return "fr";
  if (["de", "deu", "ger"].includes(cleaned)) return "de";
  if (["it", "ita"].includes(cleaned)) return "it";
  if (cleaned.includes("-")) {
    const prefix = cleaned.split("-")[0];
    if (prefix === "pt") return cleaned.endsWith("-br") ? "pt-BR" : "pt";
    return prefix;
  }
  return cleaned;
}

export function isPortugueseLanguage(lang?: string | null): boolean {
  const norm = normalizeLanguage(lang);
  return norm === "pt" || norm === "pt-BR";
}

export function formatLanguageBadge(lang?: string | null): string | null {
  const norm = normalizeLanguage(lang);
  if (!norm || norm === "pt" || norm === "pt-BR") return null;
  return norm.slice(0, 2).toUpperCase();
}

export function cleanAuthors(authors?: string[] | null): string[] {
  if (!Array.isArray(authors)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of authors) {
    const trimmed = sanitizeDisplayText(raw);
    const norm = normalizeWorkText(trimmed);
    if (!trimmed || INVALID_AUTHORS.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
  }
  return out;
}

export function hasValidCoverUrl(url?: string | null): boolean {
  const trimmed = String(url || "").trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location?.hostname === "localhost" ||
      window.location?.hostname === "127.0.0.1");
  if (
    !lower.startsWith("https://") &&
    !(isLocalHost && lower.startsWith("http://localhost")) &&
    !lower.startsWith("/uploads/")
  ) {
    return false;
  }
  return !PLACEHOLDER_COVER_PATTERNS.some((p) => lower.includes(p));
}

export function scoreBook(b: Partial<Book>): number {
  let score = 0;
  if (cleanAuthors(b.authors).length > 0) score += 3;
  if (hasValidCoverUrl(b.coverUrl)) score += 3;
  if (isPortugueseLanguage(b.language)) score += 2;
  if (
    String(b.isbn || "").trim() ||
    String(b.isbn13 || "").trim() ||
    String(b.description || "").trim()
  ) {
    score += 1;
  }
  return score;
}

function authorsMatchForWork(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const pa = a.split(" ").filter(Boolean);
  const pb = b.split(" ").filter(Boolean);
  const lastA = pa[pa.length - 1] || "";
  const lastB = pb[pb.length - 1] || "";
  return lastA.length >= 4 && lastA === lastB;
}

function toEdition(book: Book, isDefault = false): BookEdition {
  const cleanTitle = sanitizeDisplayText(book.title);
  return {
    id: book.selectedEditionId || book.id,
    bookId: book.id,
    title: cleanTitle,
    author: cleanAuthors(book.authors).join(", "),
    isbn: book.isbn ?? null,
    isbn13: book.isbn13 ?? null,
    publisher: book.publisher ? sanitizeDisplayText(book.publisher) : null,
    publishYear: book.publishYear ?? null,
    pageCount: book.pageCount ?? null,
    language: inferWorkLanguage(cleanTitle, [book.language], false) || null,
    coverUrl: hasValidCoverUrl(book.coverUrl) ? book.coverUrl : null,
    source: book.source || (book.id.startsWith("demo-") ? "open_library" : "local"),
    isDefault,
  };
}

export function dedupeBooksByWork(list: Book[], query = ""): Book[] {
  type Group = {
    normTitle: string;
    normAuthor: string;
    canonical: Book;
    score: number;
    backendId: string | null;
    items: Book[];
  };
  const groups: Group[] = [];
  const authorless: Book[] = [];

  const isBetter = (a: Book, b: Book) => {
    const sa = scoreBook(a);
    const sb = scoreBook(b);
    if (sa !== sb) return sa > sb;
    const pta = isPortugueseLanguage(a.language);
    const ptb = isPortugueseLanguage(b.language);
    if (pta !== ptb) return pta;
    const ca = hasValidCoverUrl(a.coverUrl);
    const cb = hasValidCoverUrl(b.coverUrl);
    if (ca !== cb) return ca;
    return !a.id.startsWith("demo-") && b.id.startsWith("demo-");
  };

  const add = (g: Group, item: Book) => {
    g.items.push(item);
    if (!item.id.startsWith("demo-") && !g.backendId) {
      g.backendId = item.id;
    }
    if (isBetter(item, g.canonical)) {
      g.canonical = item;
      g.score = scoreBook(item);
    }
  };

  for (const raw of list || []) {
    const cleanTitle = sanitizeDisplayText(raw?.title);
    if (!cleanTitle) continue;
    const authors = cleanAuthors(raw.authors);
    const inferredLang =
      inferWorkLanguage(cleanTitle, [raw.language], false) || raw.language || null;
    const rawDesc = raw.description ? sanitizeDisplayText(raw.description) : null;
    const cleanDesc =
      rawDesc && (!isPortugueseLanguage(inferredLang) || !looksEnglishProse(rawDesc))
        ? rawDesc
        : null;
    const item: Book = {
      ...raw,
      title: cleanTitle,
      authors,
      publisher: raw.publisher ? sanitizeDisplayText(raw.publisher) : null,
      description: cleanDesc,
      language: inferredLang,
    };
    const normTitle = normalizeWorkTitle(item.title) || normalizeWorkText(item.title);
    const normAuthor = authors[0] ? normalizeWorkText(authors[0]) : "";
    if (!normAuthor) {
      authorless.push(item);
      continue;
    }
    let matched = groups.find(
      (g) => g.normTitle === normTitle && authorsMatchForWork(g.normAuthor, normAuthor),
    );
    if (!matched) {
      matched = {
        normTitle,
        normAuthor,
        canonical: item,
        score: scoreBook(item),
        backendId: item.id.startsWith("demo-") ? null : item.id,
        items: [],
      };
      groups.push(matched);
    }
    add(matched, item);
  }

  for (const item of authorless) {
    const normTitle = normalizeWorkTitle(item.title) || normalizeWorkText(item.title);
    const matched = groups
      .filter((g) => g.normTitle === normTitle)
      .sort((a, b) => b.score - a.score)[0];
    if (matched) {
      add(matched, item);
    } else {
      const g: Group = {
        normTitle,
        normAuthor: "",
        canonical: item,
        score: scoreBook(item),
        backendId: item.id.startsWith("demo-") ? null : item.id,
        items: [item],
      };
      groups.push(g);
    }
  }

  const normQ = normalizeWorkTitle(query) || normalizeWorkText(query);
  const relevance = (g: Group) => {
    if (!normQ) return 0;
    if (g.normTitle === normQ) return 0;
    if (g.normTitle.startsWith(normQ)) return 1;
    if (g.normTitle.includes(normQ)) return 2;
    if (g.normAuthor.includes(normQ)) return 3;
    return 4;
  };
  const effectiveRank = (g: Group) => {
    const eds = Math.max(g.canonical.editionsCount || 0, g.items.length);
    const edBoost = Math.min(Math.max(eds - 1, 0), 3);
    return g.score + edBoost;
  };

  groups.sort((a, b) => {
    const ra = relevance(a);
    const rb = relevance(b);
    if (ra !== rb) return ra - rb;
    const ea = effectiveRank(a);
    const eb = effectiveRank(b);
    if (ea !== eb) return eb - ea;
    if (a.score !== b.score) return b.score - a.score;
    return isBetter(a.canonical, b.canonical) ? -1 : 1;
  });

  return groups.map((g) => {
    const sortedItems = [...g.items].sort((a, b) => (isBetter(a, b) ? -1 : 1));
    const seenEd = new Set<string>();
    const editions: BookEdition[] = [];
    for (const item of sortedItems) {
      const k =
        (item.isbn13 || item.isbn || "").trim() ||
        `${normalizeWorkText(item.title)}|${normalizeWorkText(item.publisher || "")}|${normalizeLanguage(item.language)}`;
      if (seenEd.has(k)) continue;
      seenEd.add(k);
      editions.push(toEdition(item, editions.length === 0));
    }
    const merged: Book = {
      ...g.canonical,
      id: g.backendId || g.canonical.id,
      editionsCount: Math.max(g.canonical.editionsCount || 0, editions.length),
      editions: g.canonical.editions?.length ? g.canonical.editions : editions,
    };
    return merged;
  });
}

export function applyEditionToBook(book: Book, edition?: BookEdition | null): Book {
  if (!edition) return book;
  const edAuthors = edition.author
    ? cleanAuthors(edition.author.split(",").map((s) => s.trim()))
    : [];
  const nextTitle = sanitizeDisplayText(edition.title) || sanitizeDisplayText(book.title);
  return {
    ...book,
    title: nextTitle,
    authors: edAuthors.length ? edAuthors : book.authors,
    coverUrl: hasValidCoverUrl(edition.coverUrl) ? edition.coverUrl : book.coverUrl,
    publisher: edition.publisher ? sanitizeDisplayText(edition.publisher) : book.publisher,
    isbn: edition.isbn ?? book.isbn,
    isbn13: edition.isbn13 ?? book.isbn13,
    language: inferWorkLanguage(nextTitle, [edition.language], false) || book.language,
    publishYear: edition.publishYear ?? book.publishYear,
    pageCount: edition.pageCount ?? book.pageCount,
    selectedEditionId: edition.id,
  };
}

export function toggle(list: Book[], book: Book) {
  return list.some((b) => b.id === book.id)
    ? list.filter((b) => b.id !== book.id)
    : list.concat(book);
}

export function next(profile: State["profile"]): Screen {
  return profile === "Iniciante" ? "Metas" : "Já lidos";
}

export function progress(s: State, n: number): Partial<State> {
  if (
    !s.now ||
    !Number.isInteger(n) ||
    n <= s.position ||
    (s.now.pageCount && n > s.now.pageCount)
  )
    throw Error("Confira o número da página.");
  if (n === s.now.pageCount)
    return {
      now: null,
      position: 0,
      read: [s.now, ...s.read.filter((b) => b.id !== s.now?.id)],
    };
  return { position: n };
}
