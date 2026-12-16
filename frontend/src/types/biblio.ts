export type BookStatus = 'reading' | 'want_to_read' | 'finished' | 'abandoned';

export type ShelfApiStatus = 'tbr' | 'reading' | 'read' | 'abandoned';

export type SessionApiStatus = 'want_to_read' | 'reading' | 'read' | 'abandoned';

export type NoteType = 'quote' | 'reflection' | 'vocabulary';

export type NoteVisibility = 'private' | 'followers' | 'public';

export type NavTab = 'inicio' | 'busca' | 'biblioteca' | 'notas' | 'perfil';

export type SearchScope = 'books' | 'readers';

export type FeedMode = 'following' | 'global' | 'reviews';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'verifyRequest';

export interface UserProfileView {
  id: string;
  username: string;
  displayName: string;
  email: string;
  bio: string;
  location: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  accentColor: string;
  favoriteGenres: string[];
  pinnedBookIds: string[];
  isPublic: boolean;
  showActivity: boolean;
  showNotes: boolean;
  showAnnualGoal: boolean;
  annualGoal: number;
  annualGoalYear: number;
  annualGoalPublic: boolean;
  completedBooksYear: number;
  dailyPagesGoal: number;
  pagesReadYear: number;
  currentStreakDays: number;
  followersCount: number;
  followingCount: number;
  theme: 'light' | 'dark';
}

export interface BookItem {
  id: string;
  sessionId?: string;
  title: string;
  author: string;
  authors: string[];
  coverUrl: string;
  status: BookStatus;
  currentPage: number;
  totalPages: number;
  genre: string;
  genres: string[];
  year: number | null;
  publisher?: string | null;
  isbn?: string | null;
  rating: number;
  averageRating?: number;
  ratingsCount?: number;
  synopsis: string;
  updatedAt?: string;
  inLibrary: boolean;
}

export interface ReadingNoteItem {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  type: NoteType;
  page: number;
  content: string;
  quote: string;
  quoteId?: string;
  imageUrl?: string | null;
  visibility: NoteVisibility;
  shareSlug?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiReadingSession {
  id: string;
  userId: string;
  bookId: string;
  status: SessionApiStatus;
  currentPage: number;
  totalPages?: number | null;
  progressPercent?: number | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  isReread: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiReadingProgress {
  id: string;
  sessionId: string;
  userId: string;
  date: string;
  currentPage: number;
  pagesRead: number;
  note?: string | null;
  createdAt: string;
}

export interface ApiReadingGoal {
  id: string;
  userId: string;
  year: number;
  type: 'annual' | 'monthly';
  month?: number | null;
  targetBooks?: number | null;
  targetPages?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionSummaryItem {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  status: BookStatus;
  currentPage: number;
  totalPages: number;
  updatedAt: string;
  rating?: number;
  reviewText?: string | null;
  source: 'session' | 'log';
}

export function shelfStatusToUi(status: string): BookStatus {
  if (status === 'reading') return 'reading';
  if (status === 'read' || status === 'finished') return 'finished';
  if (status === 'abandoned') return 'abandoned';
  return 'want_to_read';
}

export function uiStatusToShelf(status: BookStatus): ShelfApiStatus {
  if (status === 'reading') return 'reading';
  if (status === 'finished') return 'read';
  if (status === 'abandoned') return 'abandoned';
  return 'tbr';
}

export function uiStatusToSession(status: BookStatus): SessionApiStatus {
  if (status === 'reading') return 'reading';
  if (status === 'finished') return 'read';
  if (status === 'abandoned') return 'abandoned';
  return 'want_to_read';
}
