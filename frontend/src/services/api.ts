const RAW_API_URL = (import.meta.env.VITE_API_URL ?? '').trim()
const API_URL = RAW_API_URL.replace(/\/+$/, '')
const TOKEN_KEY = 'biblio-talk-token'
const SESSION_HINT_KEY = 'biblio-talk-has-session'
const TOKEN_EXPIRY_SKEW_MS = 30_000

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: string

  constructor(message: string, status: number, code?: string, details?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function getApiBaseUrl(): string {
  if (!API_URL) {
    throw new ApiError(
      'Configuração ausente: defina VITE_API_URL no arquivo .env do frontend.',
      0,
      'missingApiUrl',
    )
  }
  return API_URL
}

function decodeTokenPayload(token: string) {
  const encoded = token.split('.')[1]
  if (!encoded) throw new Error('Token JWT inválido')
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  return JSON.parse(atob(padded)) as { exp?: number }
}

export type User = {
  id: string
  username: string
  displayName?: string
  email?: string
  bio?: string | null
  avatarUrl?: string | null
  bannerUrl?: string | null
  accentColor?: string
  location?: string | null
  favoriteGenres?: string[]
  pinnedBookIds?: string[]
  top4BookIds?: string[]
  isPublic?: boolean
  showActivity?: boolean
  showNotes?: boolean
  showAnnualGoal?: boolean
  followersCount?: number
  followingCount?: number
}

export type ReaderSearchResult = {
  id: string
  username: string
  displayName: string
  bio?: string | null
  avatarUrl?: string | null
  accentColor?: string
  location?: string | null
  isPublic?: boolean
  booksReadCount: number
  followersCount: number
  isFollowing: boolean
}

export type PublicProfileShelfBook = {
  id: string
  title: string
  authors: string[]
  coverUrl?: string | null
  pageCount?: number | null
  publishYear?: number | null
  genres?: string[]
  status: string
  updatedAt: string
  currentPage: number
  totalPages: number
}

export type PublicProfileNote = {
  id: string
  bookId?: string | null
  bookTitle: string
  bookAuthors: string[]
  bookCoverUrl?: string | null
  noteType: 'quote' | 'reflection' | 'vocabulary'
  pageNumber?: number | null
  imageUrl?: string | null
  visibility: 'private' | 'followers' | 'public'
  shareSlug?: string | null
  content: string
  createdAt: string
  likesCount: number
  commentsCount: number
}

export type PublicProfileResponse = {
  id: string
  username: string
  displayName: string
  bio?: string | null
  avatarUrl?: string | null
  bannerUrl?: string | null
  accentColor: string
  location?: string | null
  favoriteGenres: string[]
  isPublic: boolean
  showActivity: boolean
  showNotes: boolean
  showAnnualGoal: boolean
  isOwner: boolean
  isFollowing: boolean
  canViewFull: boolean
  followersCount: number
  followingCount: number
  booksReadCount: number
  publicNotesCount: number
  createdAt: string
  pinnedBooks?: Book[]
  shelf?: PublicProfileShelfBook[]
  currentlyReading?: PublicProfileShelfBook[]
  commonBooks?: Book[]
  publicNotes?: PublicProfileNote[]
  annualChallenge?: AnnualChallenge
  stats?: Record<string, unknown>
}

export type PrivacySettings = {
  profile: 'public' | 'private'
  diary: 'public' | 'private'
  progress: 'public' | 'private'
  shelf: 'public' | 'private'
  notes: 'public' | 'private'
  comments: 'public' | 'private'
  lists: 'public' | 'private'
  stats: 'public' | 'private'
  favorites: 'public' | 'private'
}

export type AnnualChallenge = {
  year: number
  targetBooks: number
  booksRead: number
  isPublic: boolean
}

export type SocialUser = {
  id: string
  username: string
  displayName?: string
  avatarUrl?: string | null
  accentColor?: string
  followedAt: string
}

export type Book = {
  id: string
  title: string
  authors: string[]
  description?: string | null
  coverUrl?: string | null
  publishYear?: number | null
  publisher?: string | null
  pageCount?: number | null
  isbn?: string | null
  genres?: string[]
}

export type BookDetails = Book & {
  averageRating?: number
  ratingsCount?: number
  histogram?: Record<string, number>
  reviews?: ReadingLog[]
}

export type FeedItem = {
  id: string
  createdAt: string
  source?: 'log' | 'review' | 'note'
  user: { username: string; avatarUrl?: string | null; accentColor?: string }
  bookId?: string
  book: { title: string; authors: string[]; coverUrl?: string | null }
  rating: number | null
  reviewText?: string | null
  containsSpoilers: boolean
  likesCount: number
  commentsCount?: number
  noteType?: 'quote' | 'reflection' | 'vocabulary'
  pageNumber?: number | null
  imageUrl?: string | null
  shareSlug?: string | null
}

export type FeedPage = { items: FeedItem[]; nextCursor?: string; limit: number }

export type ReadingLog = Omit<FeedItem, 'rating'> & {
  rating: number
  userId: string
  bookId: string
  readDate?: string | null
  isReread: boolean
}

export type ReadingNoteTag = {
  id: string
  noteId: string
  tag: string
  createdAt: string
}

export type ReadingNoteQuote = {
  id: string
  noteId: string
  quoteText: string
  page?: number | null
  chapter?: string | null
  createdAt: string
  updatedAt: string
}

export type ReadingNote = {
  id: string
  username?: string
  bookId?: string | null
  readingSessionId?: string | null
  noteType?: 'quote' | 'reflection' | 'vocabulary'
  pageNumber?: number | null
  imageUrl?: string | null
  visibility?: 'private' | 'followers' | 'public'
  shareSlug?: string | null
  content: string
  isPublished: boolean
  publishedAt?: string | null
  createdAt: string
  updatedAt: string
  likesCount?: number
  commentsCount?: number
  likedByMe?: boolean
  tags?: ReadingNoteTag[]
  quotes?: ReadingNoteQuote[]
}

export type NoteComment = {
  id: string
  noteId: string
  userId: string
  username: string
  content: string
  hasSpoiler: boolean
  createdAt: string
}

export type ReadingList = {
  id: string
  userId: string
  title: string
  description?: string | null
  isPrivate: boolean
  createdAt: string
}

export type ShelfEntry = {
  id: string
  userId: string
  bookId: string
  status: string
  updatedAt: string
}

type APIResponse<T> = {
  success: boolean
  message?: string
  data?: T
  error?: { code?: string; details?: string }
}

export type AuthResult = { user: User; token: string }
export type RegistrationResult = { user: User; verificationRequired: boolean; emailSent: boolean }

type RefreshStatus = 'refreshed' | 'unauthorized' | 'transient_error'

let refreshPromise: Promise<RefreshStatus> | null = null
let sessionExpiredHandler: (() => void) | null = null

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler
}

function hasSessionHint(): boolean {
  return sessionStorage.getItem(SESSION_HINT_KEY) === '1'
}

function isTokenExpiringSoon(token: string, skewMs = TOKEN_EXPIRY_SKEW_MS): boolean {
  try {
    const payload = decodeTokenPayload(token)
    if (!payload.exp) return false
    return payload.exp * 1000 <= Date.now() + skewMs
  } catch {
    return true
  }
}

export function getToken(): string | null {
  const token = sessionStorage.getItem(TOKEN_KEY)
  if (!token) {
    localStorage.removeItem(TOKEN_KEY)
    return null
  }
  try {
    const payload = decodeTokenPayload(token)
    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      // Remove only the expired access token so SESSION_HINT_KEY still triggers proactive refresh.
      sessionStorage.removeItem(TOKEN_KEY)
      return null
    }
  } catch {
    sessionStorage.removeItem(TOKEN_KEY)
    return null
  }
  return token
}

export function saveToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token)
  sessionStorage.setItem(SESSION_HINT_KEY, '1')
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(SESSION_HINT_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

export function hasToken() {
  return Boolean(getToken())
}

async function parseJsonSafe<T>(response: Response): Promise<APIResponse<T> | null> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as APIResponse<T>
  } catch {
    return null
  }
}

function refreshAccessToken(): Promise<RefreshStatus> {
  if (!refreshPromise) {
    refreshPromise = (async (): Promise<RefreshStatus> => {
      try {
        const baseUrl = getApiBaseUrl()
        const response = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        })
        if (response.status === 401 || response.status === 403) {
          clearToken()
          return 'unauthorized'
        }
        if (!response.ok) {
          // Do not clear a valid session on transient 429/5xx responses.
          return 'transient_error'
        }
        const body = await parseJsonSafe<AuthResult>(response)
        if (!body?.success || !body.data?.token) {
          clearToken()
          return 'unauthorized'
        }
        saveToken(body.data.token)
        return 'refreshed'
      } catch {
        // Keep session hint intact on offline/network errors.
        return 'transient_error'
      } finally {
        refreshPromise = null
      }
    })()
  }
  return refreshPromise
}

export async function restoreSession() {
  const token = getToken()
  if (token && !isTokenExpiringSoon(token)) return true
  return (await refreshAccessToken()) === 'refreshed'
}

function expireSessionError(hadSession: boolean): ApiError {
  clearToken()
  if (hadSession) {
    sessionExpiredHandler?.()
  }
  return new ApiError(
    'Sua sessão expirou. Faça login novamente para continuar.',
    401,
    'sessionExpired',
  )
}

export async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const baseUrl = getApiBaseUrl()
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const isAuthEntry = ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/refresh'].includes(path)
  let token = getToken()
  const hadSession = Boolean(token) || hasSessionHint()

  const shouldProactiveRefresh =
    !retried &&
    !isAuthEntry &&
    ((token !== null && isTokenExpiringSoon(token)) || (token === null && hasSessionHint()))

  if (shouldProactiveRefresh) {
    const refreshStatus = await refreshAccessToken()
    if (refreshStatus === 'refreshed') {
      token = getToken()
    } else if (refreshStatus === 'unauthorized') {
      throw expireSessionError(hadSession)
    } else if (token === null) {
      throw new ApiError(
        'Não foi possível renovar sua sessão agora. Verifique sua conexão e tente novamente.',
        0,
        'networkError',
      )
    }
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch (networkError) {
    throw new ApiError(
      'Não foi possível conectar à API do Biblio-Talk. Verifique sua conexão e tente novamente.',
      0,
      'networkError',
      networkError instanceof Error ? networkError.message : undefined,
    )
  }

  if (response.status === 401 && !isAuthEntry) {
    if (!retried) {
      const refreshStatus = await refreshAccessToken()
      if (refreshStatus === 'refreshed') {
        return request<T>(path, init, true)
      }
      if (refreshStatus === 'unauthorized') {
        throw expireSessionError(hadSession)
      }
      throw new ApiError(
        'Não foi possível validar sua sessão agora. Verifique sua conexão e tente novamente.',
        401,
        'refreshUnavailable',
      )
    }
    throw expireSessionError(hadSession)
  }

  const body = await parseJsonSafe<T>(response)
  if (!response.ok || !body?.success) {
    const details = body?.error?.details?.trim()
    const baseMessage = body?.message?.trim()
    let message: string
    if (response.status >= 500) {
      message = baseMessage || 'Erro interno no servidor da API. Tente novamente em instantes.'
    } else if (baseMessage && details && baseMessage !== details) {
      message = `${baseMessage}: ${details}`
    } else {
      message = details || baseMessage || 'Não foi possível concluir a operação.'
    }
    throw new ApiError(message, response.status, body?.error?.code, details)
  }

  return body.data as T
}

// ── Autenticação ─────────────────────────────────────────────────────────────

export function logout() {
  return request<null>('/api/v1/auth/logout', { method: 'POST' })
}

export function login(email: string, password: string) {
  return request<AuthResult>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function register(username: string, email: string, password: string) {
  return request<RegistrationResult>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, email, password }),
  })
}

export function requestPasswordReset(email: string) {
  return request<null>('/api/v1/auth/password/reset-request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function resetPassword(token: string, password: string) {
  return request<null>('/api/v1/auth/password/reset-confirm', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
}

export function requestEmailVerification(email: string) {
  return request<null>('/api/v1/auth/email/verify-request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function verifyEmail(token: string) {
  return request<null>('/api/v1/auth/email/verify', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function changePassword(currentPassword: string, newPassword: string) {
  return request<null>('/api/v1/auth/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}

export function getCurrentUser() {
  return request<User>('/api/v1/auth/me')
}

// ── Livros e Catálogo ────────────────────────────────────────────────────────

export function searchBooks(query: string) {
  return request<Book[]>(`/api/v1/books/search?q=${encodeURIComponent(query)}`)
}

export function getPopularBooks(limit = 8) {
  return request<Array<Book & { averageRating?: number }>>(`/api/v1/books/popular?limit=${limit}`)
}

export async function getBook(id: string): Promise<BookDetails> {
  const raw = await request<
    | BookDetails
    | {
        book: Book
        summary?: {
          averageRating?: number
          ratingsCount?: number
          histogram?: Record<string, number>
        }
        reviews?: ReadingLog[]
      }
  >(`/api/v1/books/${encodeURIComponent(id)}`)

  if (raw && typeof raw === 'object' && 'book' in raw && raw.book) {
    return {
      ...raw.book,
      averageRating: raw.summary?.averageRating,
      ratingsCount: raw.summary?.ratingsCount,
      histogram: raw.summary?.histogram,
      reviews: raw.reviews,
    }
  }
  return raw as BookDetails
}

// ── Feed Social ──────────────────────────────────────────────────────────────

export function getFeed() {
  return request<FeedPage>('/api/v1/feed?limit=20')
}

export function getMoreFeed(cursor: string) {
  return request<FeedPage>(`/api/v1/feed?limit=20&cursor=${encodeURIComponent(cursor)}`)
}

export function getGlobalFeed() {
  return request<FeedItem[]>('/api/v1/feed/global?limit=20')
}

export function getReviewFeed() {
  return request<FeedItem[]>('/api/v1/feed/reviews?limit=20')
}

// ── Perfil, Social e Estatísticas ────────────────────────────────────────────

export function getProfile(username: string) {
  return request<User & { stats?: Record<string, unknown>; privacy?: PrivacySettings }>(
    `/api/v1/users/${encodeURIComponent(username)}`,
  )
}

export function getPublicUserProfile(username: string) {
  return request<PublicProfileResponse>(`/api/v1/users/${encodeURIComponent(username)}`)
}

export function updateUserProfile(profile: {
  displayName: string
  bio?: string | null
  avatarUrl?: string | null
  bannerUrl?: string | null
  accentColor?: string
  location?: string | null
  favoriteGenres?: string[]
  pinnedBookIds?: string[]
  isPublic?: boolean
  showActivity?: boolean
  showNotes?: boolean
  showAnnualGoal?: boolean
}) {
  return request<User | null>('/api/v1/users/me/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  })
}

export function uploadUserMedia(kind: 'avatar' | 'banner', file: File) {
  const form = new FormData()
  form.append('kind', kind)
  form.append('file', file)
  return request<{ url: string; kind: 'avatar' | 'banner' }>('/api/v1/users/me/media', {
    method: 'POST',
    body: form,
  })
}

export function updatePrivacy(settings: PrivacySettings) {
  return request<PrivacySettings>('/api/v1/users/me/privacy', {
    method: 'PUT',
    body: JSON.stringify(settings),
  })
}

export function exportMyData() {
  return request<{ exportedAt: string; data: Record<string, unknown> }>('/api/v1/users/me/data-export')
}

export async function deleteMyAccount() {
  const result = await request<null>('/api/v1/users/me', { method: 'DELETE' })
  clearToken()
  return result
}

export function recordConsent(
  consentType: 'terms_of_service' | 'privacy_policy' | 'marketing',
  version: string,
  granted: boolean,
) {
  return request<{ id: string; consentType: string; version: string; granted: boolean; recordedAt: string }>(
    '/api/v1/users/me/consent',
    {
      method: 'POST',
      body: JSON.stringify({ consentType, version, granted }),
    },
  )
}

export function updateFavorites(bookIds: string[]) {
  return request<string[]>('/api/v1/users/me/favorites', {
    method: 'PUT',
    body: JSON.stringify({ bookIds }),
  })
}

export function getUserFavorites(username: string) {
  return request<Book[]>(`/api/v1/users/${encodeURIComponent(username)}/favorites`)
}

export function getUserLists(username: string) {
  return request<ReadingList[]>(`/api/v1/users/${encodeURIComponent(username)}/lists`)
}

export function updateAnnualChallenge(challenge: Pick<AnnualChallenge, 'year' | 'targetBooks' | 'isPublic'>) {
  return request<AnnualChallenge>('/api/v1/users/me/annual-challenge', {
    method: 'PUT',
    body: JSON.stringify(challenge),
  })
}

export function getUserAnnualChallenge(username: string, year = new Date().getFullYear()) {
  return request<AnnualChallenge>(
    `/api/v1/users/${encodeURIComponent(username)}/annual-challenge?year=${year}`,
  )
}

export function followUser(userIdOrUsername: string) {
  return request<{ following: boolean; followersCount?: number; followingCount?: number }>(
    `/api/v1/users/${encodeURIComponent(userIdOrUsername)}/follow`,
    { method: 'POST' },
  )
}

export function unfollowUser(userIdOrUsername: string) {
  return request<{ following: boolean; followersCount?: number; followingCount?: number }>(
    `/api/v1/users/${encodeURIComponent(userIdOrUsername)}/follow`,
    { method: 'DELETE' },
  )
}

export function getFollowers(userId: string) {
  return request<SocialUser[]>(`/api/v1/users/${encodeURIComponent(userId)}/followers`)
}

export function getFollowing(userId: string) {
  return request<SocialUser[]>(`/api/v1/users/${encodeURIComponent(userId)}/following`)
}

export function getUserLogs(username: string) {
  return request<ReadingLog[]>(`/api/v1/users/${encodeURIComponent(username)}/logs`)
}

export function getUserShelf(username: string, status = 'read') {
  return request<ShelfEntry[]>(
    `/api/v1/users/${encodeURIComponent(username)}/shelf?status=${encodeURIComponent(status)}`,
  )
}

export function getAllUserShelves(username: string) {
  return Promise.all(['tbr', 'reading', 'read', 'abandoned'].map(status => getUserShelf(username, status)))
    .then(groups => groups.flat())
}

export function getUserStats(username: string, year = new Date().getFullYear()) {
  return request<Record<string, unknown>>(
    `/api/v1/users/${encodeURIComponent(username)}/stats?year=${year}`,
  )
}

// ── Diário, Notas de Leitura, Estantes e Listas ──────────────────────────────

export function createReadingLog(payload: {
  bookId: string
  rating: number
  reviewText?: string
  readDate?: string
  containsSpoilers: boolean
  liked: boolean
  tags?: string[]
}) {
  return request<unknown>('/api/v1/logs/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function createLog(payload: {
  bookId: string
  rating: number
  reviewText?: string
  readDate?: string
  containsSpoilers: boolean
  liked: boolean
}) {
  return createReadingLog(payload)
}

export function updateReadingLog(
  logId: string,
  payload: {
    bookId: string
    rating: number
    reviewText?: string
    readDate?: string
    isReread?: boolean
    containsSpoilers: boolean
    liked?: boolean
  },
) {
  return request<unknown>(`/api/v1/logs/${encodeURIComponent(logId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function likeLog(logId: string) {
  return request<unknown>(`/api/v1/logs/${encodeURIComponent(logId)}/like`, { method: 'POST' })
}

export function unlikeLog(logId: string) {
  return request<unknown>(`/api/v1/logs/${encodeURIComponent(logId)}/like`, { method: 'DELETE' })
}

export function listNotes(query = '', limit = 50) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (query.trim()) params.set('q', query.trim())
  return request<ReadingNote[]>(`/api/v1/users/me/notes?${params.toString()}`)
}

export function getNote(noteId: string) {
  return request<ReadingNote>(`/api/v1/notes/${encodeURIComponent(noteId)}`)
}

export function createNote(payload: {
  bookId?: string
  readingSessionId?: string
  noteType?: 'quote' | 'reflection' | 'vocabulary'
  pageNumber?: number
  visibility?: 'private' | 'followers' | 'public'
  content: string
}) {
  return request<ReadingNote>('/api/v1/notes/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateNote(
  noteId: string,
  payload:
    | string
    | {
        content: string
        noteType?: 'quote' | 'reflection' | 'vocabulary'
        pageNumber?: number
        visibility?: 'private' | 'followers' | 'public'
      },
) {
  const body = typeof payload === 'string' ? { content: payload } : payload
  return request<ReadingNote>(`/api/v1/notes/${encodeURIComponent(noteId)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

export function uploadNoteImage(noteId: string, file: File) {
  const form = new FormData()
  form.append('image', file)
  return request<ReadingNote>(`/api/v1/notes/${encodeURIComponent(noteId)}/image`, {
    method: 'POST',
    body: form,
  })
}

export function deleteNoteImage(noteId: string) {
  return request<ReadingNote>(`/api/v1/notes/${encodeURIComponent(noteId)}/image`, {
    method: 'DELETE',
  })
}

export function likeNote(noteId: string) {
  return request<{ liked: boolean; likesCount: number }>(
    `/api/v1/notes/${encodeURIComponent(noteId)}/like`,
    { method: 'POST' },
  )
}

export function unlikeNote(noteId: string) {
  return request<{ liked: boolean; likesCount: number }>(
    `/api/v1/notes/${encodeURIComponent(noteId)}/like`,
    { method: 'DELETE' },
  )
}

export function listNoteComments(noteId: string) {
  return request<NoteComment[]>(`/api/v1/notes/${encodeURIComponent(noteId)}/comments`)
}

export function addNoteComment(noteId: string, content: string, hasSpoiler = false) {
  return request<NoteComment>(`/api/v1/notes/${encodeURIComponent(noteId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content, hasSpoiler }),
  })
}

export function deleteNoteComment(noteId: string, commentId: string) {
  return request<null>(
    `/api/v1/notes/${encodeURIComponent(noteId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' },
  )
}

export function deleteNote(noteId: string) {
  return request<null>(`/api/v1/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
  })
}

export function publishNote(noteId: string) {
  return request<ReadingNote>(`/api/v1/notes/${encodeURIComponent(noteId)}/publish`, {
    method: 'POST',
  })
}

export function updateShelf(bookId: string, status: string) {
  return request<unknown>('/api/v1/shelf/', {
    method: 'PUT',
    body: JSON.stringify({ bookId, status }),
  })
}

export function getMyLists() {
  return request<ReadingList[]>('/api/v1/lists/')
}

export function getTrendingLists() {
  return request<ReadingList[]>('/api/v1/lists/trending?limit=10')
}

export function createReadingList(title: string, description = '', isPrivate = false) {
  return request<ReadingList>('/api/v1/lists/', {
    method: 'POST',
    body: JSON.stringify({ title, description: description || undefined, isPrivate }),
  })
}

export function addBookToList(listId: string, bookId: string, position = 1) {
  return request<unknown>(`/api/v1/lists/${encodeURIComponent(listId)}/items`, {
    method: 'POST',
    body: JSON.stringify({ bookId, position }),
  })
}

export function uploadBookCover(bookId: string, file: File) {
  const form = new FormData()
  form.append('cover', file)
  return request<Book>(`/api/v1/books/${encodeURIComponent(bookId)}/cover`, {
    method: 'POST',
    body: form,
  })
}

export function searchReaders(query: string, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (query.trim()) params.set('q', query.trim())
  return request<ReaderSearchResult[]>(`/api/v1/users/search?${params.toString()}`)
}

export function getUserFollowers(userId: string) {
  return request<SocialUser[]>(`/api/v1/users/${encodeURIComponent(userId)}/followers`)
}

export function getUserFollowing(userId: string) {
  return request<SocialUser[]>(`/api/v1/users/${encodeURIComponent(userId)}/following`)
}

export type ReceivedRecommendation = {
  id: string
  status: 'pending' | 'accepted' | 'dismissed'
  message?: string | null
  createdAt: string
  sender: {
    id: string
    username: string
    displayName: string
    avatarUrl?: string | null
  }
  book: {
    id: string
    title: string
    authors: string[]
    coverUrl?: string | null
  }
}

export function sendBookRecommendations(payload: {
  bookId: string
  recipientIds: string[]
  message?: string
}) {
  return request<unknown[]>('/api/v1/recommendations/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getReceivedRecommendations(status: '' | 'pending' | 'accepted' | 'dismissed' = 'pending', limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (status) params.set('status', status)
  return request<ReceivedRecommendation[]>(`/api/v1/recommendations/received?${params.toString()}`)
}

export function updateRecommendationStatus(
  recId: string,
  status: 'accepted' | 'dismissed',
  addToShelf = true,
) {
  return request<{ id: string; bookId: string; status: string; addedToTbr: boolean }>(
    `/api/v1/recommendations/${encodeURIComponent(recId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, addToShelf }),
    },
  )
}

export type BugCategory =
  | 'ui'
  | 'auth'
  | 'books'
  | 'feed'
  | 'notes'
  | 'profile'
  | 'performance'
  | 'other'

export type BugSeverity = 'low' | 'medium' | 'high' | 'critical'

export type BugStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export type BugReport = {
  id: string
  userId: string
  title: string
  description: string
  category: BugCategory
  severity: BugSeverity
  status: BugStatus
  pageUrl?: string | null
  screenName?: string | null
  stepsToReproduce?: string | null
  screenshotUrl?: string | null
  clientMetadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export function createBugReport(payload: {
  title: string
  description: string
  category: BugCategory
  severity: BugSeverity
  pageUrl?: string
  screenName?: string
  stepsToReproduce?: string
  clientMetadata?: Record<string, unknown>
}) {
  return request<BugReport>('/api/v1/bug-reports/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function uploadBugReportScreenshot(reportId: string, file: File) {
  const form = new FormData()
  form.append('screenshot', file)
  return request<BugReport>(`/api/v1/bug-reports/${encodeURIComponent(reportId)}/screenshot`, {
    method: 'POST',
    body: form,
  })
}

export function listMyBugReports(limit = 20) {
  return request<BugReport[]>(`/api/v1/bug-reports/me?limit=${limit}`)
}

export function deleteMyBugReport(reportId: string) {
  return request<null>(`/api/v1/bug-reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
  })
}
