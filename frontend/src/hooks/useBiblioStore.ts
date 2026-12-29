import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  addBookToList,
  addNoteComment,
  clearToken,
  createBugReport,
  createNote,
  createReadingList,
  createReadingLog,
  deleteMyBugReport,
  deleteNote,
  deleteNoteImage,
  followUser,
  getAllUserShelves,
  getBook,
  getCurrentUser,
  getFeed,
  getGlobalFeed,
  getMoreFeed,
  getMyLists,
  getPopularBooks,
  getProfile,
  getPublicUserProfile,
  getReceivedRecommendations,
  getReviewFeed,
  getUserAnnualChallenge,
  getUserFollowers,
  getUserFollowing,
  getUserLogs,
  getUserStats,
  hasToken,
  likeLog,
  likeNote,
  listMyBugReports,
  listNoteComments,
  listNotes,
  logout,
  publishNote,
  request,
  restoreSession,
  searchBooks,
  searchReaders,
  sendBookRecommendations,
  setSessionExpiredHandler,
  unfollowUser,
  unlikeLog,
  unlikeNote,
  updateAnnualChallenge,
  updateNote,
  updateReadingLog,
  updateRecommendationStatus,
  updateShelf,
  updateUserProfile,
  uploadBookCover,
  uploadBugReportScreenshot,
  uploadNoteImage,
  uploadUserMedia,
  type AnnualChallenge,
  type Book,
  type BookDetails,
  type BugCategory,
  type BugReport,
  type BugSeverity,
  type FeedItem,
  type NoteComment,
  type PublicProfileResponse,
  type ReaderSearchResult,
  type ReceivedRecommendation,
  type SocialUser,
  type ReadingList,
  type ReadingLog,
  type ReadingNote as ApiReadingNote,
  type ReadingNoteQuote,
  type ReadingNoteTag,
  type ShelfEntry,
  type User,
} from '../services/api';
import { trackUsageEvent } from '../services/telemetry';
import { safeTimestamp } from '../lib/date';
import { clampNumber, sanitizeString, VALIDATION_LIMITS } from '../lib/validation';
import {
  shelfStatusToUi,
  uiStatusToSession,
  uiStatusToShelf,
  type ApiReadingGoal,
  type ApiReadingProgress,
  type ApiReadingSession,
  type BookItem,
  type BookStatus,
  type FeedMode,
  type NoteType,
  type NoteVisibility,
  type ReadingNoteItem,
  type SessionSummaryItem,
  type UserProfileView,
} from '../types/biblio';

const THEME_KEY = 'biblio-theme';
const DAILY_PAGES_LOCAL_KEY = 'biblio-daily-pages-goal';

function applyThemeClass(theme: 'light' | 'dark'): void {
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function extractNoteType(note: ApiReadingNote): NoteType {
  const tags = asArray(note.tags).map((t) => t.tag.toLowerCase());
  if (tags.includes('vocabulary') || tags.includes('vocabulario')) return 'vocabulary';
  if (tags.includes('quote') || tags.includes('citacao')) return 'quote';
  if (tags.includes('reflection') || tags.includes('reflexao')) return 'reflection';
  if (asArray(note.quotes).length > 0) return 'quote';
  return 'reflection';
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeIsoDate(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : undefined;
}

function normalizeLogRating(rating?: number | null): number | null {
  if (rating === null || rating === undefined) return null;
  const numeric = Number(rating);
  if (!Number.isFinite(numeric) || numeric < 0.5) return null;
  const clamped = clampNumber(numeric, 0.5, 5);
  return Math.round(clamped * 2) / 2;
}

async function fetchAnnualChallengeSafe(
  username: string,
  year: number,
  fallback: AnnualChallenge | null = null,
): Promise<AnnualChallenge | null> {
  try {
    return await getUserAnnualChallenge(username, year);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    return fallback;
  }
}

export function mapApiBookToBookItem(
  book: Book | BookDetails,
  options?: {
    status?: BookStatus;
    currentPage?: number;
    totalPages?: number;
    rating?: number;
    sessionId?: string;
    updatedAt?: string;
    inLibrary?: boolean;
  },
): BookItem {
  const authors = asArray(book.authors);
  const genres = asArray(book.genres);
  const totalPages =
    options?.totalPages && options.totalPages > 0
      ? options.totalPages
      : book.pageCount && book.pageCount > 0
        ? book.pageCount
        : 200;
  const status = options?.status ?? 'want_to_read';
  const currentPage = clampNumber(
    options?.currentPage ?? (status === 'finished' ? totalPages : 0),
    0,
    totalPages,
  );
  const details = book as BookDetails;

  return {
    id: book.id,
    sessionId: options?.sessionId,
    title: book.title || 'Sem título',
    author: authors.join(', ') || 'Autor desconhecido',
    authors,
    coverUrl: book.coverUrl || '',
    status,
    currentPage,
    totalPages,
    genre: genres[0] || 'Literatura',
    genres,
    year: book.publishYear ?? null,
    publisher: book.publisher ?? null,
    isbn: book.isbn ?? null,
    rating: options?.rating ?? 0,
    averageRating: details.averageRating,
    ratingsCount: details.ratingsCount,
    synopsis: book.description || '',
    updatedAt: options?.updatedAt,
    inLibrary: options?.inLibrary ?? false,
  };
}

export function useBiblioStore(authActionToken: string) {
  const currentYear = new Date().getFullYear();

  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profileDetail, setProfileDetail] = useState<User | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string>('');

  const [shelves, setShelves] = useState<ShelfEntry[]>([]);
  const [apiSessions, setApiSessions] = useState<ApiReadingSession[]>([]);
  const [logs, setLogs] = useState<ReadingLog[]>([]);
  const [rawNotes, setRawNotes] = useState<ApiReadingNote[]>([]);
  const [lists, setLists] = useState<ReadingList[]>([]);
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState<Record<string, unknown>>({});
  const [challenge, setChallenge] = useState<AnnualChallenge | null>(null);
  const [goals, setGoals] = useState<ApiReadingGoal[]>([]);
  const [receivedRecommendations, setReceivedRecommendations] = useState<ReceivedRecommendation[]>([]);
  const [myBugReports, setMyBugReports] = useState<BugReport[]>([]);
  const [bookMap, setBookMap] = useState<Record<string, BookDetails>>({});
  const bookMapRef = useRef<Record<string, BookDetails>>({});

  // Feed state
  const [feedMode, setFeedMode] = useState<FeedMode>('following');
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [feedCursor, setFeedCursor] = useState<string | undefined>(undefined);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [likedLogIds, setLikedLogIds] = useState<Set<string>>(() => new Set());

  const [dailyPagesFallback, setDailyPagesFallback] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(DAILY_PAGES_LOCAL_KEY));
      return Number.isFinite(saved) && saved >= 1 ? saved : 25;
    } catch {
      return 25;
    }
  });

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  const mergeBooksIntoCache = useCallback((incoming: Array<Book | BookDetails>) => {
    if (incoming.length === 0) return;
    setBookMap((prev) => {
      const next = { ...prev };
      for (const b of incoming) {
        if (!b?.id) continue;
        const existing = next[b.id];
        next[b.id] = {
          ...existing,
          ...b,
          authors: asArray(b.authors).length ? asArray(b.authors) : asArray(existing?.authors),
          genres: asArray(b.genres).length ? asArray(b.genres) : asArray(existing?.genres),
        };
      }
      bookMapRef.current = next;
      return next;
    });
  }, []);

  const hydrateBookIds = useCallback(
    async (bookIds: string[]) => {
      const missing = Array.from(new Set(bookIds)).filter((id) => {
        if (!id) return false;
        const existing = bookMapRef.current[id];
        return !existing || !existing.title || !existing.pageCount;
      });
      if (missing.length === 0) return;

      const settled = await Promise.allSettled(missing.map((id) => getBook(id)));
      const loaded: BookDetails[] = [];
      for (const res of settled) {
        if (res.status === 'fulfilled' && res.value?.id) {
          loaded.push(res.value);
        }
      }
      if (loaded.length > 0) {
        mergeBooksIntoCache(loaded);
      }
    },
    [mergeBooksIntoCache],
  );

  // Restore JWT session on mount
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        if (authActionToken) return;
        await restoreSession();
        if (hasToken()) {
          const currentUser = await getCurrentUser();
          if (active) setUser(currentUser);
        }
      } catch {
        clearToken();
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [authActionToken]);

  const loadFeed = useCallback(
    async (mode: FeedMode = feedMode, append = false) => {
      setFeedLoading(true);
      setFeedError(null);
      try {
        if (mode === 'following') {
          const page = append && feedCursor ? await getMoreFeed(feedCursor) : await getFeed();
          const items = asArray(page?.items);
          setFeedItems((curr) => (append ? [...curr, ...items] : items));
          setFeedCursor(page?.nextCursor || undefined);
        } else {
          const raw = mode === 'global' ? await getGlobalFeed() : await getReviewFeed();
          setFeedItems(asArray(raw));
          setFeedCursor(undefined);
        }
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Falha ao carregar o feed.');
      } finally {
        setFeedLoading(false);
      }
    },
    [feedCursor, feedMode],
  );

  const refreshLibraryData = useCallback(
    async (activeUser: User) => {
      setDataLoading(true);
      setApiError(null);
      try {
        const [
          nextProfile,
          nextShelves,
          nextLogs,
          nextNotes,
          nextLists,
          nextStats,
          nextChallenge,
          nextPopular,
          nextSessions,
          nextGoals,
        ] = await Promise.all([
          getProfile(activeUser.username).catch(() => activeUser),
          getAllUserShelves(activeUser.username).catch(() => [] as ShelfEntry[]),
          getUserLogs(activeUser.username).catch(() => [] as ReadingLog[]),
          listNotes('', 100).catch(() => [] as ApiReadingNote[]),
          getMyLists().catch(() => [] as ReadingList[]),
          getUserStats(activeUser.username, currentYear).catch(() => ({} as Record<string, unknown>)),
          fetchAnnualChallengeSafe(activeUser.username, currentYear, null),
          getPopularBooks(12).catch(() => [] as Book[]),
          request<ApiReadingSession[]>('/api/v1/users/me/reading-sessions?limit=50').catch(
            () => [] as ApiReadingSession[],
          ),
          request<ApiReadingGoal[]>(`/api/v1/users/me/goals?year=${currentYear}`).catch(
            () => [] as ApiReadingGoal[],
          ),
        ]);

        const safeShelves = asArray(nextShelves);
        const safeLogs = asArray(nextLogs);
        const safeNotes = asArray(nextNotes);
        const safeLists = asArray(nextLists);
        const safePopular = asArray(nextPopular);
        const safeSessions = asArray(nextSessions);
        const safeGoals = asArray(nextGoals);

        setProfileDetail(nextProfile);
        setShelves(safeShelves);
        setLogs(safeLogs);
        setRawNotes(safeNotes);
        setLists(safeLists);
        setStats(nextStats ?? {});
        setChallenge(nextChallenge);
        setPopularBooks(safePopular);
        setApiSessions(safeSessions);
        setGoals(safeGoals);

        // Seed cache with popular books & books embedded in logs
        const seedBooks: Book[] = [
          ...safePopular,
          ...safeLogs.map((l) => ({
            id: l.bookId,
            title: l.book.title,
            authors: asArray(l.book.authors),
            coverUrl: l.book.coverUrl,
          })),
        ];
        mergeBooksIntoCache(seedBooks);

        // Hydrate full details for shelf, session, and note books
        const idsToHydrate = [
          ...safeShelves.map((s) => s.bookId),
          ...safeSessions.map((s) => s.bookId),
          ...safeNotes.map((n) => n.bookId || '').filter(Boolean),
        ];
        await hydrateBookIds(idsToHydrate);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Falha ao carregar dados da biblioteca.');
      } finally {
        setDataLoading(false);
      }
    },
    [currentYear, hydrateBookIds, mergeBooksIntoCache],
  );

  useEffect(() => {
    if (!user) return;
    void refreshLibraryData(user);
    void loadFeed('following', false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Derived Books list from real shelves + reading sessions + logs
  const books: BookItem[] = useMemo(() => {
    const sessionByBook = new Map<string, ApiReadingSession>();
    for (const s of apiSessions) {
      const existing = sessionByBook.get(s.bookId);
      if (!existing || new Date(s.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
        sessionByBook.set(s.bookId, s);
      }
    }

    const logByBook = new Map<string, ReadingLog>();
    for (const l of logs) {
      if (!logByBook.has(l.bookId)) {
        logByBook.set(l.bookId, l);
      }
    }

    const shelfByBook = new Map<string, ShelfEntry>();
    for (const entry of shelves) {
      shelfByBook.set(entry.bookId, entry);
    }

    const allBookIds = new Set<string>([
      ...shelves.map((s) => s.bookId),
      ...apiSessions.map((s) => s.bookId),
    ]);

    const items: BookItem[] = [];
    for (const bookId of allBookIds) {
      const shelf = shelfByBook.get(bookId);
      const session = sessionByBook.get(bookId);
      const log = logByBook.get(bookId);
      const cached = bookMap[bookId];

      const status: BookStatus = shelf
        ? shelfStatusToUi(shelf.status)
        : session
          ? shelfStatusToUi(session.status)
          : 'want_to_read';

      const baseBook: Book = cached ?? {
        id: bookId,
        title: log?.book.title || 'Livro na estante',
        authors: asArray(log?.book.authors),
        coverUrl: log?.book.coverUrl || null,
      };

      const totalPages = session?.totalPages ?? baseBook.pageCount ?? 200;
      const currentPage =
        session?.currentPage ?? (status === 'finished' ? totalPages : 0);

      items.push(
        mapApiBookToBookItem(baseBook, {
          status,
          currentPage,
          totalPages,
          rating: log?.rating ?? 0,
          sessionId: session?.id,
          updatedAt: shelf?.updatedAt || session?.updatedAt || log?.createdAt,
          inLibrary: true,
        }),
      );
    }

    items.sort((a, b) => {
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return tb - ta;
    });
    return items;
  }, [apiSessions, bookMap, logs, shelves]);

  // Derived Notes list from real API notes
  const notes: ReadingNoteItem[] = useMemo(() => {
    const logBookById = new Map<string, { title: string; author: string }>();
    for (const l of logs) {
      logBookById.set(l.bookId, {
        title: l.book.title,
        author: asArray(l.book.authors).join(', ') || 'Autor desconhecido',
      });
    }

    return rawNotes.map((n) => {
      const bookId = n.bookId || '';
      const cached = bookId ? bookMap[bookId] : undefined;
      const fromLog = bookId ? logBookById.get(bookId) : undefined;
      const firstQuote = asArray(n.quotes)[0];

      return {
        id: n.id,
        bookId,
        bookTitle: cached?.title || fromLog?.title || 'Nota avulsa',
        bookAuthor:
          (cached && asArray(cached.authors).join(', ')) ||
          fromLog?.author ||
          'Diário pessoal',
        type: n.noteType || extractNoteType(n),
        page: n.pageNumber ?? firstQuote?.page ?? 0,
        content: n.content,
        quote: firstQuote?.quoteText || '',
        quoteId: firstQuote?.id,
        imageUrl: n.imageUrl ?? null,
        visibility: n.visibility ?? (n.isPublished ? 'public' : 'private'),
        shareSlug: n.shareSlug ?? null,
        isPublished: Boolean(n.isPublished) || (n.visibility !== undefined && n.visibility !== 'private'),
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      };
    });
  }, [bookMap, logs, rawNotes]);

  // Derived Profile View
  const profile: UserProfileView = useMemo(() => {
    const activeUser = profileDetail ?? user;
    const annualGoalEntry = goals.find((g) => g.type === 'annual');
    const derivedDailyFromAnnualPages =
      annualGoalEntry?.targetPages && annualGoalEntry.targetPages > 0
        ? Math.max(1, Math.round(annualGoalEntry.targetPages / 365))
        : dailyPagesFallback;

    const booksReadFromStats = Number(stats.booksRead ?? 0);
    const pagesReadFromStats = Number(stats.pagesRead ?? 0);
    const completedBooks =
      challenge?.booksRead ??
      (booksReadFromStats > 0
        ? booksReadFromStats
        : books.filter((b) => b.status === 'finished').length);

    return {
      id: activeUser?.id || '',
      username: activeUser?.username || '',
      displayName: activeUser?.displayName || activeUser?.username || 'Leitor',
      email: activeUser?.email || '',
      bio: activeUser?.bio || '',
      location: activeUser?.location || '',
      avatarUrl: activeUser?.avatarUrl ?? null,
      bannerUrl: activeUser?.bannerUrl ?? null,
      accentColor: activeUser?.accentColor || '#163A28',
      favoriteGenres: asArray(activeUser?.favoriteGenres),
      pinnedBookIds: asArray(
        activeUser?.pinnedBookIds?.length ? activeUser.pinnedBookIds : activeUser?.top4BookIds,
      ),
      isPublic: activeUser?.isPublic ?? true,
      showActivity: activeUser?.showActivity ?? true,
      showNotes: activeUser?.showNotes ?? true,
      showAnnualGoal: activeUser?.showAnnualGoal ?? challenge?.isPublic ?? true,
      annualGoal: challenge?.targetBooks || annualGoalEntry?.targetBooks || 24,
      annualGoalYear: challenge?.year || currentYear,
      annualGoalPublic: challenge?.isPublic ?? true,
      completedBooksYear: completedBooks,
      dailyPagesGoal: derivedDailyFromAnnualPages,
      pagesReadYear:
        pagesReadFromStats > 0
          ? pagesReadFromStats
          : books.reduce((sum, b) => sum + b.currentPage, 0),
      currentStreakDays: Number(stats.currentStreakDays ?? 0),
      followersCount: Number(activeUser?.followersCount ?? 0),
      followingCount: Number(activeUser?.followingCount ?? 0),
      theme,
    };
  }, [books, challenge, currentYear, dailyPagesFallback, goals, profileDetail, stats, theme, user]);

  // Combined recent activity (reading sessions + reading logs) for ProfileScreen
  const recentActivity: SessionSummaryItem[] = useMemo(() => {
    const sessionItems: SessionSummaryItem[] = apiSessions.map((s) => {
      const cached = bookMap[s.bookId];
      return {
        id: `sess-${s.id}`,
        bookId: s.bookId,
        bookTitle: cached?.title || 'Livro em leitura',
        bookAuthor: cached ? asArray(cached.authors).join(', ') || 'Autor desconhecido' : '',
        status: shelfStatusToUi(s.status),
        currentPage: s.currentPage,
        totalPages: s.totalPages ?? cached?.pageCount ?? 200,
        updatedAt: s.updatedAt || s.createdAt,
        source: 'session',
      };
    });

    const logItems: SessionSummaryItem[] = logs.map((l) => ({
      id: `log-${l.id}`,
      bookId: l.bookId,
      bookTitle: l.book.title,
      bookAuthor: asArray(l.book.authors).join(', ') || 'Autor desconhecido',
      status: 'finished',
      currentPage: bookMap[l.bookId]?.pageCount ?? 0,
      totalPages: bookMap[l.bookId]?.pageCount ?? 0,
      updatedAt: l.readDate || l.createdAt,
      rating: l.rating,
      reviewText: l.reviewText,
      source: 'log',
    }));

    return [...sessionItems, ...logItems].sort(
      (a, b) => safeTimestamp(b.updatedAt) - safeTimestamp(a.updatedAt),
    );
  }, [apiSessions, bookMap, logs]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      trackUsageEvent({
        event_name: 'toggle_theme',
        screen: 'app',
        user_id: user?.id ?? null,
        metadata: { theme: next },
      });
      return next;
    });
  }, [user?.id]);

  const resetLocalSessionState = useCallback(() => {
    clearToken();
    setUser(null);
    setProfileDetail(null);
    setShelves([]);
    setApiSessions([]);
    setLogs([]);
    setRawNotes([]);
    setLists([]);
    setFeedItems([]);
    setStats({});
    setChallenge(null);
    setGoals([]);
    setReceivedRecommendations([]);
    setMyBugReports([]);
    setActionNotice(null);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      resetLocalSessionState();
      setApiError(null);
      setAuthNotice('Sua sessão expirou. Faça login novamente para continuar.');
    });
    return () => {
      setSessionExpiredHandler(null);
    };
  }, [resetLocalSessionState]);

  const handleAuthenticated = useCallback((authenticatedUser: User) => {
    setUser(authenticatedUser);
    setActionNotice(null);
    setApiError(null);
    setAuthNotice('');
  }, []);

  const signOutUser = useCallback(async () => {
    const previousUserId = user?.id ?? null;
    try {
      await logout();
    } catch {
      // Clear local session even if server logout fails
    } finally {
      resetLocalSessionState();
      setAuthNotice('');
      trackUsageEvent({
        event_name: 'auth_logout',
        screen: 'perfil',
        user_id: previousUserId,
      });
    }
  }, [resetLocalSessionState, user?.id]);

  const searchCatalog = useCallback(
    async (queryText: string): Promise<BookItem[]> => {
      const trimmed = queryText.trim();
      if (!trimmed) return [];
      const found = asArray(await searchBooks(trimmed));
      mergeBooksIntoCache(found);
      trackUsageEvent({
        event_name: 'book_search',
        screen: 'busca',
        user_id: user?.id ?? null,
        metadata: { query: trimmed, results_count: found.length },
      });
      return found.map((b) => mapApiBookToBookItem(b));
    },
    [mergeBooksIntoCache, user?.id],
  );

  const loadBookDetails = useCallback(
    async (bookId: string): Promise<BookDetails | null> => {
      try {
        const details = await getBook(bookId);
        if (details?.id) {
          mergeBooksIntoCache([details]);
        }
        return details;
      } catch {
        return bookMapRef.current[bookId] ?? null;
      }
    },
    [mergeBooksIntoCache],
  );

  const updateBookCover = useCallback(
    async (bookId: string, file: File): Promise<Book | null> => {
      if (!user) return null;
      setApiError(null);
      const updated = await uploadBookCover(bookId, file);
      if (updated?.id) {
        mergeBooksIntoCache([updated]);
        setPopularBooks((prev) =>
          prev.map((b) => (b.id === updated.id ? { ...b, coverUrl: updated.coverUrl } : b)),
        );
        setActionNotice('Capa do livro atualizada!');
      }
      return updated;
    },
    [mergeBooksIntoCache, user],
  );

  const ensureReadingSession = useCallback(
    async (
      bookId: string,
      status: BookStatus,
      currentPage: number,
      totalPages: number,
    ): Promise<ApiReadingSession | null> => {
      const cleanBookId = bookId.trim();
      if (!cleanBookId) return null;

      const existing = apiSessions.find((s) => s.bookId === cleanBookId);
      const apiStatus = uiStatusToSession(status);
      const safeTotalPages = Math.max(1, Math.round(Number(totalPages) || 200));
      const safeCurrentPage = Math.round(
        clampNumber(Number(currentPage) || 0, 0, safeTotalPages),
      );
      const effectiveTotalPages = Math.max(safeTotalPages, safeCurrentPage);

      if (existing) {
        if (existing.status !== apiStatus) {
          const updated = await request<ApiReadingSession>(
            `/api/v1/reading-sessions/${encodeURIComponent(existing.id)}/status`,
            {
              method: 'PUT',
              body: JSON.stringify({ status: apiStatus }),
            },
          );
          setApiSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          return updated;
        }
        return existing;
      }

      // Avoid creating a reading session when book is only on "want_to_read" with no page progress
      if (apiStatus === 'want_to_read' && safeCurrentPage === 0) {
        return null;
      }

      const today = todayIsoDate();
      const created = await request<ApiReadingSession>('/api/v1/reading-sessions/', {
        method: 'POST',
        body: JSON.stringify({
          bookId: cleanBookId,
          status: apiStatus,
          currentPage: safeCurrentPage,
          totalPages: effectiveTotalPages,
          startedAt: apiStatus === 'reading' ? today : undefined,
          finishedAt: apiStatus === 'read' ? today : undefined,
          isReread: false,
        }),
      });
      setApiSessions((prev) => [created, ...prev]);
      return created;
    },
    [apiSessions],
  );

  const addBookToShelf = useCallback(
    async (book: Book | BookItem, status: BookStatus) => {
      if (!user) return;
      setApiError(null);
      const apiShelfStatus = uiStatusToShelf(status);
      const totalPages =
        'totalPages' in book
          ? book.totalPages
          : book.pageCount && book.pageCount > 0
            ? book.pageCount
            : 200;

      // Cache book metadata right away
      if ('authors' in book) {
        mergeBooksIntoCache([
          {
            id: book.id,
            title: book.title,
            authors: book.authors,
            coverUrl: book.coverUrl || null,
            description: 'synopsis' in book ? book.synopsis : book.description,
            genres: 'genres' in book ? book.genres : undefined,
            pageCount: totalPages,
            publishYear: 'year' in book ? book.year : book.publishYear,
          },
        ]);
      }

      await updateShelf(book.id, apiShelfStatus);
      await ensureReadingSession(
        book.id,
        status,
        status === 'finished' ? totalPages : 0,
        totalPages,
      ).catch(() => null);

      const refreshedShelves = asArray(await getAllUserShelves(user.username).catch(() => shelves));
      setShelves(refreshedShelves);
      setActionNotice(`"${book.title}" adicionado à estante.`);

      trackUsageEvent({
        event_name: 'shelf_updated',
        screen: 'busca',
        user_id: user.id,
        metadata: {
          book_id: book.id,
          book_title: book.title,
          status: apiShelfStatus,
        },
      });
    },
    [ensureReadingSession, mergeBooksIntoCache, shelves, user],
  );

  const updateBookProgress = useCallback(
    async (
      bookId: string,
      updates: {
        currentPage?: number;
        totalPages?: number;
        status?: BookStatus;
        rating?: number;
        reviewText?: string;
        containsSpoilers?: boolean;
        liked?: boolean;
      },
    ) => {
      if (!user) return;
      setApiError(null);
      const target = books.find((b) => b.id === bookId);
      const cached = bookMapRef.current[bookId];
      const rawTotalPages =
        (updates.totalPages && updates.totalPages > 0 ? updates.totalPages : undefined) ??
        (target?.totalPages && target.totalPages > 0 ? target.totalPages : undefined) ??
        (cached?.pageCount && cached.pageCount > 0 ? cached.pageCount : undefined) ??
        200;
      const totalPages = Math.max(1, Math.round(rawTotalPages));

      const nextStatus: BookStatus = updates.status ?? target?.status ?? 'reading';
      let nextPage =
        updates.currentPage !== undefined
          ? Math.round(clampNumber(Number(updates.currentPage) || 0, 0, totalPages))
          : Math.round(clampNumber(target?.currentPage ?? 0, 0, totalPages));

      if (nextStatus === 'finished' && updates.currentPage === undefined) {
        nextPage = totalPages;
      }

      const resolvedStatus: BookStatus =
        nextPage >= totalPages && updates.status !== 'want_to_read' && updates.status !== 'abandoned'
          ? 'finished'
          : nextStatus;

      const trimmedReview = updates.reviewText?.trim() ?? '';
      const normalizedRating = normalizeLogRating(updates.rating);
      if (trimmedReview && normalizedRating === null) {
        throw new Error(
          'Selecione ao menos 0.5 estrela para publicar uma resenha pública no diário.',
        );
      }

      // 1. Update shelf in API
      await updateShelf(bookId, uiStatusToShelf(resolvedStatus));

      // 2. Ensure / update reading session & record page progress only when needed
      const existingSession = apiSessions.find((s) => s.bookId === bookId);
      const apiSessionStatus = uiStatusToSession(resolvedStatus);
      const shouldSyncSession =
        Boolean(existingSession) || nextPage > 0 || resolvedStatus !== 'want_to_read';

      if (shouldSyncSession) {
        const session = await ensureReadingSession(bookId, resolvedStatus, nextPage, totalPages);

        if (session) {
          const previousPage = target?.currentPage ?? session.currentPage ?? 0;
          const delta = Math.max(1, Math.round(nextPage - previousPage));
          if (nextPage !== session.currentPage) {
            await request<ApiReadingProgress>(
              `/api/v1/reading-sessions/${encodeURIComponent(session.id)}/progress`,
              {
                method: 'POST',
                body: JSON.stringify({
                  date: todayIsoDate(),
                  currentPage: nextPage,
                  pagesRead: delta,
                }),
              },
            ).catch(() => undefined);
          }

          const effectiveTotalPages = Math.max(totalPages, nextPage);
          const sessionNeedsUpdate =
            session.status !== apiSessionStatus ||
            session.currentPage !== nextPage ||
            (session.totalPages ?? 0) !== effectiveTotalPages;

          if (sessionNeedsUpdate) {
            const today = todayIsoDate();
            const existingStart = normalizeIsoDate(session.startedAt);
            const startedAt =
              existingStart ?? (apiSessionStatus === 'reading' ? today : undefined);
            const finishedAt =
              apiSessionStatus === 'read'
                ? startedAt && today < startedAt
                  ? startedAt
                  : today
                : undefined;

            const updatedSession = await request<ApiReadingSession>(
              `/api/v1/reading-sessions/${encodeURIComponent(session.id)}`,
              {
                method: 'PUT',
                body: JSON.stringify({
                  bookId,
                  status: apiSessionStatus,
                  currentPage: nextPage,
                  totalPages: effectiveTotalPages,
                  startedAt,
                  finishedAt,
                  isReread: Boolean(session.isReread),
                }),
              },
            );

            if (updatedSession) {
              setApiSessions((prev) =>
                prev.map((s) => (s.id === updatedSession.id ? updatedSession : s)),
              );
            }
          }
        }
      }

      // 3. Create or update reading log only when there is a valid rating (0.5 - 5.0)
      const previousRating = normalizeLogRating(target?.rating);
      const ratingChanged = normalizedRating !== null && normalizedRating !== previousRating;
      const shouldWriteLog =
        normalizedRating !== null && (ratingChanged || Boolean(trimmedReview));

      if (shouldWriteLog) {
        const today = todayIsoDate();
        const existingTodayLog = logs.find(
          (l) => l.bookId === bookId && normalizeIsoDate(l.readDate) === today,
        );

        if (existingTodayLog) {
          await updateReadingLog(existingTodayLog.id, {
            bookId,
            rating: normalizedRating,
            reviewText: trimmedReview || existingTodayLog.reviewText || undefined,
            readDate: today,
            isReread: existingTodayLog.isReread,
            containsSpoilers: Boolean(updates.containsSpoilers),
            liked: Boolean(updates.liked),
          });
        } else {
          await createReadingLog({
            bookId,
            rating: normalizedRating,
            reviewText: trimmedReview || undefined,
            readDate: today,
            containsSpoilers: Boolean(updates.containsSpoilers),
            liked: Boolean(updates.liked),
          });
          // Backend POST /api/v1/logs/ sets shelf to 'read'; restore chosen shelf if different
          if (resolvedStatus !== 'finished') {
            await updateShelf(bookId, uiStatusToShelf(resolvedStatus)).catch(() => undefined);
          }
        }

        trackUsageEvent({
          event_name: 'reading_log_created',
          screen: 'book_detail',
          user_id: user.id,
          metadata: {
            book_id: bookId,
            rating: normalizedRating,
            shelf_status: uiStatusToShelf(resolvedStatus),
          },
        });
      }

      // Refresh shelves, logs, stats, challenge, and feed
      const [nextShelves, nextLogs, nextStats, nextChallenge] = await Promise.all([
        getAllUserShelves(user.username).catch(() => shelves),
        getUserLogs(user.username).catch(() => logs),
        getUserStats(user.username, currentYear).catch(() => stats),
        fetchAnnualChallengeSafe(user.username, currentYear, challenge),
      ]);
      setShelves(asArray(nextShelves));
      setLogs(asArray(nextLogs));
      setStats(nextStats ?? {});
      setChallenge(nextChallenge);
      void loadFeed(feedMode, false);

      trackUsageEvent({
        event_name: 'update_book_details',
        screen: 'book_detail',
        user_id: user.id,
        metadata: {
          book_id: bookId,
          status: resolvedStatus,
          current_page: nextPage,
          rating: normalizedRating ?? target?.rating ?? 0,
        },
      });
    },
    [
      apiSessions,
      books,
      challenge,
      currentYear,
      ensureReadingSession,
      feedMode,
      loadFeed,
      logs,
      shelves,
      stats,
      user,
    ],
  );

  const removeBookFromShelf = useCallback(
    async (bookId: string) => {
      if (!user) return;
      setApiError(null);
      await request<null>(`/api/v1/shelf/${encodeURIComponent(bookId)}`, {
        method: 'DELETE',
      });

      const session = apiSessions.find((s) => s.bookId === bookId);
      if (session) {
        await request<null>(`/api/v1/reading-sessions/${encodeURIComponent(session.id)}`, {
          method: 'DELETE',
        }).catch(() => undefined);
      }

      setShelves((prev) => prev.filter((s) => s.bookId !== bookId));
      setApiSessions((prev) => prev.filter((s) => s.bookId !== bookId));
      trackUsageEvent({
        event_name: 'shelf_removed',
        screen: 'biblioteca',
        user_id: user.id,
        metadata: { book_id: bookId },
      });
    },
    [apiSessions, user],
  );

  const addNoteItem = useCallback(
    async (input: {
      bookId: string;
      type: NoteType;
      page: number;
      content: string;
      quote?: string;
      visibility?: NoteVisibility;
      imageFile?: File | null;
    }) => {
      if (!user) return;
      setApiError(null);
      const session = !input.bookId ? apiSessions[0] : undefined;
      let created = await createNote({
        bookId: input.bookId || undefined,
        readingSessionId: input.bookId ? undefined : session?.id,
        noteType: input.type,
        pageNumber: input.page > 0 ? input.page : undefined,
        visibility: input.visibility ?? 'private',
        content: sanitizeString(input.content, VALIDATION_LIMITS.NOTE_CONTENT_MAX),
      });

      if (input.imageFile) {
        created = await uploadNoteImage(created.id, input.imageFile).catch(() => created);
      }

      let quoteObj: ReadingNoteQuote | null = null;
      const trimmedQuote = sanitizeString(input.quote || '', VALIDATION_LIMITS.NOTE_QUOTE_MAX);
      if (trimmedQuote) {
        quoteObj = await request<ReadingNoteQuote>(
          `/api/v1/notes/${encodeURIComponent(created.id)}/quotes`,
          {
            method: 'POST',
            body: JSON.stringify({
              quoteText: trimmedQuote,
              page: input.page > 0 ? input.page : undefined,
            }),
          },
        ).catch(() => null);
      }

      const tagObj = await request<ReadingNoteTag>(
        `/api/v1/notes/${encodeURIComponent(created.id)}/tags`,
        {
          method: 'POST',
          body: JSON.stringify({ tag: input.type }),
        },
      ).catch(() => null);

      const enriched: ApiReadingNote = {
        ...created,
        quotes: quoteObj ? [quoteObj] : asArray(created.quotes),
        tags: tagObj ? [tagObj] : asArray(created.tags),
      };
      setRawNotes((prev) => [enriched, ...prev]);

      trackUsageEvent({
        event_name: 'reading_note_created',
        screen: 'notas',
        user_id: user.id,
        metadata: {
          note_id: created.id,
          book_id: input.bookId,
          note_type: input.type,
          page: input.page,
          visibility: input.visibility ?? 'private',
          has_quote: Boolean(trimmedQuote),
          has_image: Boolean(created.imageUrl),
        },
      });
      return enriched;
    },
    [apiSessions, user],
  );

  const updateNoteItem = useCallback(
    async (
      noteId: string,
      updates: {
        type: NoteType;
        page: number;
        content: string;
        quote: string;
        visibility?: NoteVisibility;
        imageFile?: File | null;
        removeImage?: boolean;
      },
    ) => {
      if (!user) return;
      setApiError(null);
      let updated = await updateNote(noteId, {
        content: sanitizeString(updates.content, VALIDATION_LIMITS.NOTE_CONTENT_MAX),
        noteType: updates.type,
        pageNumber: updates.page > 0 ? updates.page : 0,
        visibility: updates.visibility,
      });

      if (updates.removeImage) {
        updated = await deleteNoteImage(noteId).catch(() => updated);
      } else if (updates.imageFile) {
        updated = await uploadNoteImage(noteId, updates.imageFile).catch(() => updated);
      }

      const existing = rawNotes.find((n) => n.id === noteId);
      const existingQuote = asArray(existing?.quotes)[0];
      const trimmedQuote = sanitizeString(updates.quote || '', VALIDATION_LIMITS.NOTE_QUOTE_MAX);

      let nextQuotes = asArray(existing?.quotes);
      if (trimmedQuote) {
        if (existingQuote) {
          const updatedQuote = await request<ReadingNoteQuote>(
            `/api/v1/notes/${encodeURIComponent(noteId)}/quotes/${encodeURIComponent(existingQuote.id)}`,
            {
              method: 'PUT',
              body: JSON.stringify({
                quoteText: trimmedQuote,
                page: updates.page > 0 ? updates.page : undefined,
              }),
            },
          ).catch(() => existingQuote);
          nextQuotes = [updatedQuote];
        } else {
          const createdQuote = await request<ReadingNoteQuote>(
            `/api/v1/notes/${encodeURIComponent(noteId)}/quotes`,
            {
              method: 'POST',
              body: JSON.stringify({
                quoteText: trimmedQuote,
                page: updates.page > 0 ? updates.page : undefined,
              }),
            },
          ).catch(() => null);
          if (createdQuote) nextQuotes = [createdQuote];
        }
      }

      setRawNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                ...updated,
                quotes: nextQuotes,
                tags: asArray(n.tags),
              }
            : n,
        ),
      );

      trackUsageEvent({
        event_name: 'reading_note_updated',
        screen: 'notas',
        user_id: user.id,
        metadata: { note_id: noteId, note_type: updates.type },
      });
    },
    [rawNotes, user],
  );

  const deleteNoteItem = useCallback(
    async (noteId: string) => {
      if (!user) return;
      setApiError(null);
      await deleteNote(noteId);
      setRawNotes((prev) => prev.filter((n) => n.id !== noteId));
      trackUsageEvent({
        event_name: 'reading_note_deleted',
        screen: 'notas',
        user_id: user.id,
        metadata: { note_id: noteId },
      });
    },
    [user],
  );

  const publishNoteItem = useCallback(
    async (noteId: string) => {
      if (!user) return;
      setApiError(null);
      const published = await publishNote(noteId);
      setRawNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, ...published, isPublished: true } : n)),
      );
      trackUsageEvent({
        event_name: 'reading_note_published',
        screen: 'notas',
        user_id: user.id,
        metadata: { note_id: noteId },
      });
    },
    [user],
  );

  const searchNotesOnServer = useCallback(async (queryText: string) => {
    try {
      const found = asArray(await listNotes(queryText, 100));
      setRawNotes(found);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Falha ao buscar notas.');
    }
  }, []);

  const logReadingSession = useCallback(
    async (input: {
      bookId: string;
      endPage: number;
      durationMinutes: number;
      quickNote?: string;
    }) => {
      if (!user) return;
      setApiError(null);
      const book = books.find((b) => b.id === input.bookId);
      if (!book) return;

      const startPage = book.currentPage;
      const clampedEnd = clampNumber(input.endPage, startPage, book.totalPages);
      const pagesRead = Math.max(1, clampedEnd - startPage);
      const nextStatus: BookStatus = clampedEnd >= book.totalPages ? 'finished' : 'reading';

      const session = await ensureReadingSession(
        book.id,
        nextStatus,
        clampedEnd,
        book.totalPages,
      );

      if (session) {
        await request<ApiReadingProgress>(
          `/api/v1/reading-sessions/${encodeURIComponent(session.id)}/progress`,
          {
            method: 'POST',
            body: JSON.stringify({
              date: todayIsoDate(),
              currentPage: clampedEnd,
              pagesRead,
              note: input.quickNote?.trim().slice(0, 500) || undefined,
            }),
          },
        );
      }

      await updateBookProgress(book.id, {
        currentPage: clampedEnd,
        status: nextStatus,
      });

      if (input.quickNote && input.quickNote.trim()) {
        await addNoteItem({
          bookId: book.id,
          type: 'reflection',
          page: clampedEnd,
          content: input.quickNote.trim(),
        });
      }

      trackUsageEvent({
        event_name: 'complete_reading_session',
        screen: 'reading_session',
        user_id: user.id,
        metadata: {
          book_id: book.id,
          book_title: book.title,
          start_page: startPage,
          end_page: clampedEnd,
          pages_read: pagesRead,
          duration_minutes: input.durationMinutes,
          has_quick_note: Boolean(input.quickNote?.trim()),
        },
      });
    },
    [addNoteItem, books, ensureReadingSession, updateBookProgress, user],
  );

  const submitReadingLog = useCallback(
    async (input: {
      book: Book | BookItem;
      rating: number;
      readDate?: string;
      reviewText?: string;
      containsSpoilers: boolean;
      liked: boolean;
      shelfStatus: BookStatus;
      listId?: string;
    }) => {
      if (!user) return;
      setApiError(null);
      const apiShelfStatus = uiStatusToShelf(input.shelfStatus);

      const normalizedRating = normalizeLogRating(input.rating);
      if (normalizedRating === null) {
        throw new Error('Selecione uma avaliação entre 0.5 e 5.0 estrelas para registrar o log.');
      }
      const targetReadDate = normalizeIsoDate(input.readDate) || todayIsoDate();
      const existingLog = logs.find(
        (l) => l.bookId === input.book.id && normalizeIsoDate(l.readDate) === targetReadDate,
      );

      if (existingLog) {
        await updateReadingLog(existingLog.id, {
          bookId: input.book.id,
          rating: normalizedRating,
          readDate: targetReadDate,
          reviewText: input.reviewText?.trim() || undefined,
          isReread: existingLog.isReread,
          containsSpoilers: input.containsSpoilers,
          liked: input.liked,
        });
      } else {
        await createReadingLog({
          bookId: input.book.id,
          rating: normalizedRating,
          readDate: targetReadDate,
          reviewText: input.reviewText?.trim() || undefined,
          containsSpoilers: input.containsSpoilers,
          liked: input.liked,
        });
      }

      await updateShelf(input.book.id, apiShelfStatus);

      const totalPages =
        'totalPages' in input.book
          ? input.book.totalPages
          : input.book.pageCount && input.book.pageCount > 0
            ? input.book.pageCount
            : 200;

      await ensureReadingSession(
        input.book.id,
        input.shelfStatus,
        input.shelfStatus === 'finished' ? totalPages : 0,
        totalPages,
      ).catch(() => null);

      if (input.listId) {
        await addBookToList(input.listId, input.book.id, 1);
        trackUsageEvent({
          event_name: 'list_book_added',
          screen: 'biblioteca',
          user_id: user.id,
          metadata: { list_id: input.listId, book_id: input.book.id },
        });
      }

      trackUsageEvent({
        event_name: 'reading_log_created',
        screen: 'diary',
        user_id: user.id,
        metadata: {
          book_id: input.book.id,
          book_title: input.book.title,
          rating: input.rating,
          shelf_status: apiShelfStatus,
        },
      });

      await refreshLibraryData(user);
      void loadFeed(feedMode, false);
    },
    [ensureReadingSession, feedMode, loadFeed, logs, refreshLibraryData, user],
  );

  const updateGoals = useCallback(
    async (updates: { annualGoal: number; dailyPagesGoal: number; isPublic?: boolean }) => {
      if (!user) return;
      setApiError(null);
      const targetBooks = clampNumber(
        updates.annualGoal,
        VALIDATION_LIMITS.ANNUAL_GOAL_MIN,
        VALIDATION_LIMITS.ANNUAL_GOAL_MAX,
      );
      const dailyPages = clampNumber(
        updates.dailyPagesGoal,
        VALIDATION_LIMITS.DAILY_GOAL_MIN,
        VALIDATION_LIMITS.DAILY_GOAL_MAX,
      );
      const isPublic = updates.isPublic ?? challenge?.isPublic ?? true;

      const updatedChallenge = await updateAnnualChallenge({
        year: currentYear,
        targetBooks,
        isPublic,
      });
      setChallenge(updatedChallenge);

      const targetPagesAnnual = dailyPages * 365;
      const savedGoal = await request<ApiReadingGoal>('/api/v1/users/me/goals', {
        method: 'PUT',
        body: JSON.stringify({
          year: currentYear,
          type: 'annual',
          targetBooks,
          targetPages: targetPagesAnnual,
        }),
      }).catch(() => null);

      if (savedGoal) {
        setGoals((prev) => {
          const rest = prev.filter((g) => g.id !== savedGoal.id && g.type !== 'annual');
          return [savedGoal, ...rest];
        });
      }

      setDailyPagesFallback(dailyPages);
      try {
        localStorage.setItem(DAILY_PAGES_LOCAL_KEY, String(dailyPages));
      } catch {
        // Ignore storage errors
      }

      trackUsageEvent({
        event_name: 'update_reading_goals',
        screen: 'perfil',
        user_id: user.id,
        metadata: {
          year: currentYear,
          annual_goal: targetBooks,
          daily_pages_goal: dailyPages,
          is_public: isPublic,
        },
      });
    },
    [challenge?.isPublic, currentYear, user],
  );

  const saveUserProfile = useCallback(
    async (updates: {
      displayName?: string;
      bio?: string;
      location?: string;
      avatarUrl?: string | null;
      bannerUrl?: string | null;
      accentColor?: string;
      favoriteGenres?: string[];
      pinnedBookIds?: string[];
      isPublic?: boolean;
      showActivity?: boolean;
      showNotes?: boolean;
      showAnnualGoal?: boolean;
    }) => {
      if (!user) return;
      setApiError(null);
      const current = profileDetail ?? user;
      const cleanName =
        updates.displayName !== undefined
          ? sanitizeString(updates.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX) || user.username
          : current.displayName || user.username;
      const cleanBio =
        updates.bio !== undefined
          ? sanitizeString(updates.bio, VALIDATION_LIMITS.BIO_MAX)
          : current.bio || '';
      const cleanLocation =
        updates.location !== undefined
          ? sanitizeString(updates.location, VALIDATION_LIMITS.LOCATION_MAX)
          : current.location || '';
      const nextAvatarUrl =
        updates.avatarUrl !== undefined ? updates.avatarUrl : (current.avatarUrl ?? null);
      const nextBannerUrl =
        updates.bannerUrl !== undefined ? updates.bannerUrl : (current.bannerUrl ?? null);
      const nextAccentColor = updates.accentColor ?? current.accentColor ?? '#163A28';
      const nextFavoriteGenres =
        updates.favoriteGenres !== undefined
          ? updates.favoriteGenres.slice(0, 5)
          : asArray(current.favoriteGenres);
      const nextPinnedBookIds =
        updates.pinnedBookIds !== undefined
          ? updates.pinnedBookIds.slice(0, 4)
          : asArray(current.pinnedBookIds?.length ? current.pinnedBookIds : current.top4BookIds);
      const nextIsPublic = updates.isPublic ?? current.isPublic ?? true;
      const nextShowActivity = updates.showActivity ?? current.showActivity ?? true;
      const nextShowNotes = updates.showNotes ?? current.showNotes ?? true;
      const nextShowAnnualGoal = updates.showAnnualGoal ?? current.showAnnualGoal ?? true;

      const updatedFromApi = await updateUserProfile({
        displayName: cleanName,
        bio: cleanBio || null,
        avatarUrl: nextAvatarUrl,
        bannerUrl: nextBannerUrl,
        accentColor: nextAccentColor,
        location: cleanLocation || null,
        favoriteGenres: nextFavoriteGenres,
        pinnedBookIds: nextPinnedBookIds,
        isPublic: nextIsPublic,
        showActivity: nextShowActivity,
        showNotes: nextShowNotes,
        showAnnualGoal: nextShowAnnualGoal,
      });

      const mergedPatch: Partial<User> = {
        ...(updatedFromApi ?? {}),
        displayName: cleanName,
        bio: cleanBio || null,
        avatarUrl: nextAvatarUrl,
        bannerUrl: nextBannerUrl,
        accentColor: nextAccentColor,
        location: cleanLocation || null,
        favoriteGenres: nextFavoriteGenres,
        pinnedBookIds: nextPinnedBookIds,
        top4BookIds: nextPinnedBookIds,
        isPublic: nextIsPublic,
        showActivity: nextShowActivity,
        showNotes: nextShowNotes,
        showAnnualGoal: nextShowAnnualGoal,
      };

      setProfileDetail((prev) => ({ ...(prev ?? user), ...mergedPatch }));
      setUser((prev) => (prev ? { ...prev, ...mergedPatch } : prev));

      trackUsageEvent({
        event_name: 'profile_updated',
        screen: 'perfil',
        user_id: user.id,
      });
    },
    [profileDetail, user],
  );

  const uploadProfileMedia = useCallback(
    async (kind: 'avatar' | 'banner', file: File): Promise<string | null> => {
      if (!user) return null;
      setApiError(null);
      const res = await uploadUserMedia(kind, file);
      const fieldPatch: Partial<User> =
        kind === 'avatar' ? { avatarUrl: res.url } : { bannerUrl: res.url };
      setProfileDetail((prev) => ({ ...(prev ?? user), ...fieldPatch }));
      setUser((prev) => (prev ? { ...prev, ...fieldPatch } : prev));
      setActionNotice(kind === 'avatar' ? 'Avatar atualizado!' : 'Banner atualizado!');
      return res.url;
    },
    [user],
  );

  const fetchPublicProfile = useCallback(
    async (username: string): Promise<PublicProfileResponse> => {
      return getPublicUserProfile(username);
    },
    [],
  );

  const loadConnectionsForUser = useCallback(
    async (userIdOrUsername: string, kind: 'followers' | 'following'): Promise<SocialUser[]> => {
      return asArray(
        kind === 'followers'
          ? await getUserFollowers(userIdOrUsername)
          : await getUserFollowing(userIdOrUsername),
      );
    },
    [],
  );

  const changeFeedMode = useCallback(
    (mode: FeedMode) => {
      setFeedMode(mode);
      void loadFeed(mode, false);
      trackUsageEvent({
        event_name: 'feed_mode_changed',
        screen: 'inicio',
        user_id: user?.id ?? null,
        metadata: { mode },
      });
    },
    [loadFeed, user?.id],
  );

  const toggleLikeFeedItem = useCallback(
    async (itemId: string) => {
      if (!user) return;
      const target = feedItems.find((f) => f.id === itemId);
      const isNote = target?.source === 'note';
      const alreadyLiked = likedLogIds.has(itemId);
      try {
        if (alreadyLiked) {
          if (isNote) {
            await unlikeNote(itemId);
          } else {
            await unlikeLog(itemId);
          }
          setLikedLogIds((prev) => {
            const next = new Set(prev);
            next.delete(itemId);
            return next;
          });
          setFeedItems((prev) =>
            prev.map((item) =>
              item.id === itemId
                ? { ...item, likesCount: Math.max(0, item.likesCount - 1) }
                : item,
            ),
          );
          trackUsageEvent({
            event_name: 'log_unliked',
            screen: 'inicio',
            user_id: user.id,
            metadata: { log_id: itemId, source: target?.source ?? 'log' },
          });
        } else {
          if (isNote) {
            await likeNote(itemId);
          } else {
            await likeLog(itemId);
          }
          setLikedLogIds((prev) => new Set(prev).add(itemId));
          setFeedItems((prev) =>
            prev.map((item) =>
              item.id === itemId ? { ...item, likesCount: item.likesCount + 1 } : item,
            ),
          );
          trackUsageEvent({
            event_name: 'log_liked',
            screen: 'inicio',
            user_id: user.id,
            metadata: { log_id: itemId, source: target?.source ?? 'log' },
          });
        }
      } catch (err) {
        setFeedError(
          err instanceof Error ? err.message : 'Não foi possível atualizar a curtida.',
        );
      }
    },
    [feedItems, likedLogIds, user],
  );

  const loadNoteComments = useCallback(async (noteId: string): Promise<NoteComment[]> => {
    return asArray(await listNoteComments(noteId));
  }, []);

  const createNoteComment = useCallback(
    async (noteId: string, content: string, hasSpoiler = false): Promise<NoteComment | null> => {
      if (!user || !content.trim()) return null;
      const created = await addNoteComment(noteId, content.trim(), hasSpoiler);
      setFeedItems((prev) =>
        prev.map((item) =>
          item.id === noteId
            ? { ...item, commentsCount: Number(item.commentsCount ?? 0) + 1 }
            : item,
        ),
      );
      return created;
    },
    [user],
  );

  const saveQuoteFromFeed = useCallback(
    async (item: FeedItem) => {
      if (!user || !item.bookId || !item.reviewText) return;
      await addNoteItem({
        bookId: item.bookId,
        type: item.noteType || 'quote',
        page: item.pageNumber ?? 0,
        content: item.reviewText,
        quote: item.noteType === 'quote' ? item.reviewText : undefined,
        visibility: 'private',
      });
      setActionNotice('Citação salva no seu caderno de notas.');
    },
    [addNoteItem, user],
  );

  const createList = useCallback(
    async (title: string, description = '', isPrivate = false) => {
      if (!user) return;
      const cleanTitle = sanitizeString(title, VALIDATION_LIMITS.LIST_TITLE_MAX);
      if (!cleanTitle) return;
      const created = await createReadingList(cleanTitle, description.trim(), isPrivate);
      setLists((prev) => [created, ...prev]);
      trackUsageEvent({
        event_name: 'list_created',
        screen: 'biblioteca',
        user_id: user.id,
        metadata: { list_id: created.id, is_private: isPrivate },
      });
      return created;
    },
    [user],
  );

  const addBookToUserList = useCallback(
    async (listId: string, bookId: string) => {
      if (!user) return;
      await addBookToList(listId, bookId, 1);
      trackUsageEvent({
        event_name: 'list_book_added',
        screen: 'biblioteca',
        user_id: user.id,
        metadata: { list_id: listId, book_id: bookId },
      });
    },
    [user],
  );

  const searchReadersCatalog = useCallback(
    async (queryText: string): Promise<ReaderSearchResult[]> => {
      return asArray(await searchReaders(queryText, 25));
    },
    [],
  );

  const toggleFollowReader = useCallback(
    async (targetUserId: string, currentlyFollowing: boolean): Promise<boolean> => {
      if (!user) return currentlyFollowing;
      const result = currentlyFollowing
        ? await unfollowUser(targetUserId)
        : await followUser(targetUserId);
      const nextFollowing = Boolean(result?.following);
      setProfileDetail((prev) => {
        if (!prev) return prev;
        const delta = nextFollowing === currentlyFollowing ? 0 : nextFollowing ? 1 : -1;
        return {
          ...prev,
          followingCount: Math.max(0, Number(prev.followingCount ?? 0) + delta),
        };
      });
      if (feedMode === 'following') {
        void getFeed().then((page) => {
          setFeedItems(asArray(page.items));
          setFeedCursor(page.nextCursor);
        }).catch(() => undefined);
      }
      return nextFollowing;
    },
    [feedMode, user],
  );

  const loadSocialConnections = useCallback(
    async (kind: 'followers' | 'following') => {
      if (!user) return [];
      return asArray(
        kind === 'followers' ? await getUserFollowers(user.id) : await getUserFollowing(user.id),
      );
    },
    [user],
  );

  // Fetch pending recommendations & user's bug reports whenever user logs in
  useEffect(() => {
    if (!user) {
      setReceivedRecommendations([]);
      setMyBugReports([]);
      return;
    }
    let active = true;
    void getReceivedRecommendations('pending', 20)
      .then((items) => {
        if (active) setReceivedRecommendations(asArray(items));
      })
      .catch(() => undefined);
    void listMyBugReports(20)
      .then((items) => {
        if (active) setMyBugReports(asArray(items));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  const submitBugReport = useCallback(
    async (input: {
      title: string;
      description: string;
      category: BugCategory;
      severity: BugSeverity;
      pageUrl?: string;
      screenName?: string;
      stepsToReproduce?: string;
      clientMetadata?: Record<string, unknown>;
      screenshotFile?: File | null;
    }): Promise<BugReport | null> => {
      if (!user) return null;
      setApiError(null);
      let created = await createBugReport({
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        severity: input.severity,
        pageUrl: input.pageUrl,
        screenName: input.screenName,
        stepsToReproduce: input.stepsToReproduce?.trim() || undefined,
        clientMetadata: input.clientMetadata,
      });

      if (input.screenshotFile) {
        created = await uploadBugReportScreenshot(created.id, input.screenshotFile).catch(
          () => created,
        );
      }

      setMyBugReports((prev) => [created, ...prev]);
      setActionNotice('Bug reportado com sucesso! Obrigado por ajudar a melhorar o Biblio-Talk.');
      trackUsageEvent({
        event_name: 'bug_report_submitted',
        screen: input.screenName || 'app',
        user_id: user.id,
        metadata: {
          report_id: created.id,
          category: created.category,
          severity: created.severity,
          has_screenshot: Boolean(created.screenshotUrl),
        },
      });
      return created;
    },
    [user],
  );

  const removeMyBugReport = useCallback(
    async (reportId: string) => {
      if (!user) return;
      await deleteMyBugReport(reportId);
      setMyBugReports((prev) => prev.filter((r) => r.id !== reportId));
      setActionNotice('Reporte de bug removido.');
    },
    [user],
  );

  const sendBookRecommendation = useCallback(
    async (bookId: string, recipientIds: string[], message?: string) => {
      if (!user || recipientIds.length === 0) return;
      await sendBookRecommendations({ bookId, recipientIds, message });
      setActionNotice(
        recipientIds.length === 1
          ? 'Livro indicado com sucesso!'
          : `Livro indicado para ${recipientIds.length} leitores!`,
      );
    },
    [user],
  );

  const respondBookRecommendation = useCallback(
    async (recId: string, status: 'accepted' | 'dismissed', addToShelf = true) => {
      if (!user) return;
      await updateRecommendationStatus(recId, status, addToShelf);
      setReceivedRecommendations((prev) => prev.filter((r) => r.id !== recId));
      if (status === 'accepted' && addToShelf) {
        const refreshed = asArray(await getAllUserShelves(user.username).catch(() => shelves));
        setShelves(refreshed);
        setActionNotice('Indicação aceita e livro adicionado à estante "Quero ler".');
      }
    },
    [shelves, user],
  );

  const popularBookItems: BookItem[] = useMemo(() => {
    const libraryById = new Map(books.map((b) => [b.id, b]));
    return popularBooks.map((b) => {
      const existing = libraryById.get(b.id);
      if (existing) return existing;
      return mapApiBookToBookItem(b, { inLibrary: false });
    });
  }, [books, popularBooks]);

  return {
    theme,
    toggleTheme,
    authLoading,
    user,
    dataLoading,
    apiError,
    setApiError,
    actionNotice,
    setActionNotice,
    authNotice,
    profile,
    books,
    popularBooks: popularBookItems,
    notes,
    lists,
    logs,
    recentActivity,
    feedMode,
    feedItems,
    feedCursor,
    feedLoading,
    feedError,
    likedLogIds,
    handleAuthenticated,
    signOutUser,
    refreshLibraryData,
    searchCatalog,
    loadBookDetails,
    updateBookCover,
    addBookToShelf,
    updateBookProgress,
    removeBookFromShelf,
    addNote: addNoteItem,
    updateNote: updateNoteItem,
    deleteNote: deleteNoteItem,
    publishNote: publishNoteItem,
    searchNotesOnServer,
    logReadingSession,
    submitReadingLog,
    updateGoals,
    saveUserProfile,
    uploadProfileMedia,
    fetchPublicProfile,
    loadConnectionsForUser,
    loadFeed,
    changeFeedMode,
    toggleLikeFeedItem,
    createList,
    addBookToUserList,
    searchReaders: searchReadersCatalog,
    toggleFollowReader,
    loadSocialConnections,
    loadNoteComments,
    createNoteComment,
    saveQuoteFromFeed,
    receivedRecommendations,
    sendBookRecommendation,
    respondBookRecommendation,
    myBugReports,
    submitBugReport,
    removeMyBugReport,
  };
}
