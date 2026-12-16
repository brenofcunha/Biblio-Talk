import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DEFAULT_ACCENT_COLOR, resolveBannerSrc } from '../constants/profilePresets';
import { formatDatePtBr } from '../lib/date';
import type {
  Book,
  PublicProfileResponse,
  PublicProfileShelfBook,
  SocialUser,
} from '../services/api';
import type { BookItem, BookStatus } from '../types/biblio';
import { BookCover } from './BookCover';
import { UserAvatar } from './UserAvatar';

interface PublicProfileScreenProps {
  username: string;
  myBooks: BookItem[];
  onBack: () => void;
  onEditOwnProfile: () => void;
  onOpenUserProfile: (username: string) => void;
  onLoadPublicProfile: (username: string) => Promise<PublicProfileResponse>;
  onToggleFollow: (targetUserId: string, currentlyFollowing: boolean) => Promise<boolean>;
  onLoadConnections: (userIdOrUsername: string, kind: 'followers' | 'following') => Promise<SocialUser[]>;
  onAddToMyShelf: (book: Book | BookItem, status: BookStatus) => Promise<void>;
  onSearchCatalog: (query: string) => Promise<BookItem[]>;
  onSendRecommendation: (bookId: string, recipientIds: string[], message?: string) => Promise<void>;
}

type ShelfFilter = 'all' | 'reading' | 'read' | 'tbr';

export function PublicProfileScreen({
  username,
  myBooks,
  onBack,
  onEditOwnProfile,
  onOpenUserProfile,
  onLoadPublicProfile,
  onToggleFollow,
  onLoadConnections,
  onAddToMyShelf,
  onSearchCatalog,
  onSendRecommendation,
}: PublicProfileScreenProps) {
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'shelf' | 'notes'>('shelf');
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('all');
  const [followBusy, setFollowBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [addingBookId, setAddingBookId] = useState<string | null>(null);

  // Connections modal
  const [connectionsModal, setConnectionsModal] = useState<'followers' | 'following' | null>(null);
  const [connectionsList, setConnectionsList] = useState<SocialUser[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);

  // Quick recommend modal directly to this reader
  const [recommendOpen, setRecommendOpen] = useState(false);
  const [recQuery, setRecQuery] = useState('');
  const [recResults, setRecResults] = useState<BookItem[]>([]);
  const [recSearching, setRecSearching] = useState(false);
  const [recSelectedBook, setRecSelectedBook] = useState<BookItem | null>(null);
  const [recMessage, setRecMessage] = useState('');
  const [recSending, setRecSending] = useState(false);

  const myBookIds = useMemo(() => new Set(myBooks.map((b) => b.id)), [myBooks]);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await onLoadPublicProfile(username);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Perfil não encontrado.');
    } finally {
      setLoading(false);
    }
  }, [onLoadPublicProfile, username]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!recommendOpen) return;
    const trimmed = recQuery.trim();
    if (!trimmed) {
      setRecResults(myBooks.slice(0, 12));
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRecSearching(true);
      try {
        const found = await onSearchCatalog(trimmed);
        if (!cancelled) setRecResults(found);
      } catch {
        if (!cancelled) setRecResults([]);
      } finally {
        if (!cancelled) setRecSearching(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [myBooks, onSearchCatalog, recQuery, recommendOpen]);

  const handleToggleFollow = async () => {
    if (!data) return;
    setFollowBusy(true);
    try {
      const next = await onToggleFollow(data.id, data.isFollowing);
      setData((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: next,
              followersCount: Math.max(
                0,
                prev.followersCount + (next === prev.isFollowing ? 0 : next ? 1 : -1),
              ),
            }
          : prev,
      );
      // Reload full profile when following/unfollowing a private profile so content locks/unlocks immediately
      if (!data.isPublic) {
        await fetchProfile();
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleCopyProfileLink = () => {
    if (!data) return;
    const url = `${window.location.origin}/u/${encodeURIComponent(data.username)}`;
    void navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const openConnections = async (kind: 'followers' | 'following') => {
    if (!data || !data.canViewFull) return;
    setConnectionsModal(kind);
    setConnectionsLoading(true);
    try {
      const list = await onLoadConnections(data.id, kind);
      setConnectionsList(list);
    } catch {
      setConnectionsList([]);
    } finally {
      setConnectionsLoading(false);
    }
  };

  const handleQuickAddTbr = async (book: PublicProfileShelfBook) => {
    setAddingBookId(book.id);
    try {
      await onAddToMyShelf(
        {
          id: book.id,
          title: book.title,
          authors: Array.isArray(book.authors) ? book.authors : [],
          coverUrl: book.coverUrl ?? null,
          pageCount: book.pageCount ?? book.totalPages ?? null,
          publishYear: book.publishYear ?? null,
          genres: Array.isArray(book.genres) ? book.genres : [],
        },
        'want_to_read',
      );
    } finally {
      setAddingBookId(null);
    }
  };

  const handleRecommendSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !recSelectedBook) return;
    setRecSending(true);
    try {
      await onSendRecommendation(recSelectedBook.id, [data.id], recMessage.trim() || undefined);
      setRecommendOpen(false);
      setRecSelectedBook(null);
      setRecMessage('');
      setRecQuery('');
    } finally {
      setRecSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5 animate-pulse">
        <div className="h-44 rounded-2xl bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
        <div className="h-24 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-start gap-3">
        <h2 className="font-headline text-[22px] font-semibold">Leitor não encontrado</h2>
        <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {error || `Não encontramos o perfil @${username}.`}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold"
        >
          Voltar
        </button>
      </div>
    );
  }

  const accent = data.accentColor || DEFAULT_ACCENT_COLOR;
  const bannerSrc = resolveBannerSrc(data.bannerUrl);
  const shelf = Array.isArray(data.shelf) ? data.shelf : [];
  const filteredShelf =
    shelfFilter === 'all' ? shelf : shelf.filter((b) => b.status === shelfFilter);
  const pinnedBooks = Array.isArray(data.pinnedBooks) ? data.pinnedBooks : [];
  const currentlyReading = Array.isArray(data.currentlyReading) ? data.currentlyReading : [];
  const commonBooks = Array.isArray(data.commonBooks) ? data.commonBooks : [];
  const publicNotes = Array.isArray(data.publicNotes) ? data.publicNotes : [];

  const statusBadge = (status: string) => {
    if (status === 'reading') return 'Lendo';
    if (status === 'read') return 'Lido';
    if (status === 'abandoned') return 'Abandonado';
    return 'Quero ler';
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Voltar</span>
        </button>
        <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          /u/{data.username}
        </span>
      </div>

      {/* Reader Header Card */}
      <section className="rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
        <div
          className="h-36 sm:h-48 w-full relative"
          style={{
            backgroundColor: accent,
            backgroundImage: bannerSrc ? `url(${bannerSrc})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
        </div>

        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="flex items-end gap-4 min-w-0">
              <UserAvatar
                name={data.displayName}
                avatarUrl={data.avatarUrl}
                accentColor={accent}
                size="xl"
                className="shadow-md"
              />
              <div className="min-w-0 pb-1">
                <h2 className="font-headline text-[24px] sm:text-[28px] leading-tight font-semibold truncate">
                  {data.displayName}
                </h2>
                <p className="font-mono text-[13px] font-medium truncate" style={{ color: accent }}>
                  @{data.username}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data.isOwner ? (
                <button
                  type="button"
                  onClick={onEditOwnProfile}
                  style={{ backgroundColor: accent }}
                  className="min-h-[40px] px-4 py-2 rounded-lg text-white text-[13px] font-semibold hover:opacity-90"
                >
                  Editar perfil
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={() => void handleToggleFollow()}
                    style={!data.isFollowing ? { backgroundColor: accent } : undefined}
                    className={`min-h-[40px] px-4 py-2 rounded-lg text-[13px] font-semibold transition-colors disabled:opacity-50 ${
                      data.isFollowing
                        ? 'border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                        : 'text-white hover:opacity-90'
                    }`}
                  >
                    {followBusy ? '...' : data.isFollowing ? 'Seguindo' : 'Seguir'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecommendOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      send
                    </span>
                    <span>Indicar um livro</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  link
                </span>
                <span>{copiedLink ? 'Copiado!' : 'Copiar link'}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            {data.bio && (
              <p className="font-body text-[14px] leading-5 text-light-on-surface dark:text-dark-on-surface">
                {data.bio}
              </p>
            )}

            {data.location && (
              <p className="inline-flex items-center gap-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  location_on
                </span>
                <span>{data.location}</span>
              </p>
            )}

            {Array.isArray(data.favoriteGenres) && data.favoriteGenres.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {data.favoriteGenres.map((genre) => (
                  <span
                    key={genre}
                    style={{ borderColor: `${accent}55`, color: accent }}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-light-surface dark:bg-dark-surface"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5 pt-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <button
                type="button"
                disabled={!data.canViewFull}
                onClick={() => void openConnections('followers')}
                className="hover:underline disabled:no-underline"
              >
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {data.followersCount}
                </strong>{' '}
                {data.followersCount === 1 ? 'seguidor' : 'seguidores'}
              </button>
              <button
                type="button"
                disabled={!data.canViewFull}
                onClick={() => void openConnections('following')}
                className="hover:underline disabled:no-underline"
              >
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {data.followingCount}
                </strong>{' '}
                seguindo
              </button>
              <span>
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {data.booksReadCount}
                </strong>{' '}
                {data.booksReadCount === 1 ? 'livro lido' : 'livros lidos'}
              </span>
              <span>
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {data.publicNotesCount}
                </strong>{' '}
                {data.publicNotesCount === 1 ? 'nota pública' : 'notas públicas'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Private Profile Gate */}
      {!data.canViewFull ? (
        <section className="p-8 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center text-center gap-3">
          <span
            className="material-symbols-outlined text-[40px]"
            style={{ color: accent }}
            aria-hidden="true"
          >
            lock
          </span>
          <h3 className="font-headline text-[20px] font-semibold">Este perfil é privado</h3>
          <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Siga este leitor para ver sua estante, leituras em andamento e notas compartilhadas.
          </p>
          <button
            type="button"
            disabled={followBusy}
            onClick={() => void handleToggleFollow()}
            style={{ backgroundColor: accent }}
            className="mt-1 min-h-[42px] px-5 py-2 rounded-lg text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {followBusy ? 'Seguindo...' : `Seguir @${data.username}`}
          </button>
        </section>
      ) : (
        <>
          {/* Summary Row: Pinned Showcase, Currently Reading, Annual Goal & Common Books */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 flex flex-col gap-5">
              {/* Pinned Showcase */}
              {pinnedBooks.length > 0 && (
                <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
                  <h3 className="font-headline text-[18px] font-semibold">Estante em destaque</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {pinnedBooks.slice(0, 4).map((book) => {
                      const authors = Array.isArray(book.authors)
                        ? book.authors.join(', ')
                        : 'Autor desconhecido';
                      return (
                        <div key={book.id} className="flex flex-col items-center text-center gap-1.5">
                          <BookCover
                            title={book.title}
                            author={authors}
                            coverUrl={book.coverUrl}
                            size="lg"
                          />
                          <p className="text-[12px] font-semibold line-clamp-2 leading-tight">
                            {book.title}
                          </p>
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate w-full">
                            {authors}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Currently Reading */}
              {data.showActivity && currentlyReading.length > 0 && (
                <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
                  <h3 className="font-headline text-[18px] font-semibold">Lendo agora</h3>
                  <div className="flex flex-col gap-2.5">
                    {currentlyReading.slice(0, 3).map((book) => {
                      const authors = Array.isArray(book.authors)
                        ? book.authors.join(', ')
                        : 'Autor desconhecido';
                      const pct =
                        book.totalPages > 0
                          ? Math.min(100, Math.floor((book.currentPage / book.totalPages) * 100))
                          : 0;
                      return (
                        <div key={book.id} className="flex items-center gap-3">
                          <BookCover
                            title={book.title}
                            author={authors}
                            coverUrl={book.coverUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-title text-[14px] font-semibold truncate">
                              {book.title}
                            </p>
                            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {authors}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${pct}%`, backgroundColor: accent }}
                                />
                              </div>
                              <span className="font-mono text-[11px] tabular-nums">{pct}%</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>

            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Annual Challenge Progress */}
              {data.annualChallenge && (
                <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-headline text-[18px] font-semibold">
                      Meta anual {data.annualChallenge.year}
                    </h3>
                    <span className="font-mono text-[13px] font-semibold tabular-nums" style={{ color: accent }}>
                      {data.annualChallenge.booksRead}/{data.annualChallenge.targetBooks}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        backgroundColor: accent,
                        width: `${Math.min(
                          100,
                          Math.round(
                            (data.annualChallenge.booksRead /
                              Math.max(1, data.annualChallenge.targetBooks)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </section>
              )}

              {/* Literary Affinity: Common Books */}
              {!data.isOwner && (
                <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
                  <h3 className="font-headline text-[18px] font-semibold">Em comum com você</h3>
                  {commonBooks.length === 0 ? (
                    <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Vocês ainda não têm livros em comum na estante.
                    </p>
                  ) : (
                    <>
                      <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Vocês têm{' '}
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          {commonBooks.length}{' '}
                          {commonBooks.length === 1 ? 'livro em comum' : 'livros em comum'}
                        </strong>{' '}
                        na estante.
                      </p>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {commonBooks.slice(0, 6).map((book) => (
                          <div key={book.id} title={book.title} className="shrink-0">
                            <BookCover
                              title={book.title}
                              author={Array.isArray(book.authors) ? book.authors.join(', ') : ''}
                              coverUrl={book.coverUrl}
                              size="sm"
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>
          </div>

          {/* Exploration Tabs: Estante | Notas Públicas */}
          <section className="flex flex-col gap-4">
            <div
              role="tablist"
              className="inline-flex self-start p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'shelf'}
                onClick={() => setActiveTab('shelf')}
                style={activeTab === 'shelf' ? { backgroundColor: accent } : undefined}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                  activeTab === 'shelf'
                    ? 'text-white'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                Estante ({shelf.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'notes'}
                onClick={() => setActiveTab('notes')}
                style={activeTab === 'notes' ? { backgroundColor: accent } : undefined}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                  activeTab === 'notes'
                    ? 'text-white'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                Notas Públicas ({publicNotes.length})
              </button>
            </div>

            {activeTab === 'shelf' ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'reading', label: 'Lendo' },
                      { id: 'read', label: 'Lidos' },
                      { id: 'tbr', label: 'Quero ler' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setShelfFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors ${
                        shelfFilter === f.id
                          ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary border-transparent'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredShelf.length === 0 ? (
                  <p className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Nenhum livro encontrado neste filtro.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredShelf.map((book) => {
                      const authors = Array.isArray(book.authors)
                        ? book.authors.join(', ')
                        : 'Autor desconhecido';
                      const inMine = myBookIds.has(book.id);
                      const busy = addingBookId === book.id;
                      return (
                        <article
                          key={book.id}
                          className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3"
                        >
                          <BookCover
                            title={book.title}
                            author={authors}
                            coverUrl={book.coverUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="font-title text-[14px] font-semibold truncate">
                              {book.title}
                            </h4>
                            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {authors}
                            </p>
                            <span className="inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                              {statusBadge(book.status)}
                            </span>
                          </div>
                          {!data.isOwner && (
                            inMine ? (
                              <span className="text-[11px] font-semibold text-light-primary dark:text-dark-primary shrink-0">
                                Na estante
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleQuickAddTbr(book)}
                                className="min-h-[36px] px-3 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0 disabled:opacity-50"
                              >
                                {busy ? '...' : '+ Quero ler'}
                              </button>
                            )
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : !data.showNotes && !data.isOwner ? (
              <p className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Este leitor optou por não exibir suas notas no perfil.
              </p>
            ) : publicNotes.length === 0 ? (
              <p className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhuma nota pública compartilhada ainda.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {publicNotes.map((note) => (
                  <article
                    key={note.id}
                    className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-title text-[14px] font-semibold truncate">
                          {note.bookTitle}
                        </h4>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {note.noteType === 'quote'
                            ? 'Citação'
                            : note.noteType === 'vocabulary'
                              ? 'Vocabulário'
                              : 'Reflexão'}
                          {note.pageNumber ? ` · p. ${note.pageNumber}` : ''}
                          {' · '}
                          {formatDatePtBr(note.createdAt, 'Recentemente')}
                        </p>
                      </div>
                      {note.visibility === 'followers' && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">
                          Seguidores
                        </span>
                      )}
                    </div>
                    {note.imageUrl && (
                      <img
                        src={note.imageUrl}
                        alt={`Anexo em ${note.bookTitle}`}
                        className="w-full max-h-52 object-cover rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                      />
                    )}
                    {note.noteType === 'quote' ? (
                      <blockquote className="py-2 px-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container font-headline italic text-[15px] leading-6 whitespace-pre-line">
                        “{note.content}”
                      </blockquote>
                    ) : (
                      <p className="text-[13px] leading-5 whitespace-pre-line">{note.content}</p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Connections Modal */}
      {connectionsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-headline text-[20px] font-semibold">
                {connectionsModal === 'followers' ? 'Seguidores' : 'Seguindo'}
              </h3>
              <button
                type="button"
                onClick={() => setConnectionsModal(null)}
                aria-label="Fechar"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            {connectionsLoading ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Carregando...
              </p>
            ) : connectionsList.length === 0 ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhum registro encontrado.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                {connectionsList.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setConnectionsModal(null);
                      onOpenUserProfile(person.username);
                    }}
                    className="w-full py-2.5 px-2 flex items-center gap-3 text-left rounded-lg hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60"
                  >
                    <UserAvatar
                      name={person.displayName || person.username}
                      avatarUrl={person.avatarUrl}
                      accentColor={person.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold truncate">
                        {person.displayName || person.username}
                      </p>
                      <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                        @{person.username}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Recommend Modal for this specific user */}
      {recommendOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRecommendSubmit}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-[20px] font-semibold">
                Indicar livro para @{data.username}
              </h3>
              <button
                type="button"
                onClick={() => setRecommendOpen(false)}
                aria-label="Fechar"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <input
              type="search"
              value={recQuery}
              onChange={(e) => setRecQuery(e.target.value)}
              placeholder="Buscar livro na sua estante ou catálogo..."
              className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
            />

            <div className="max-h-48 overflow-y-auto divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant">
              {recSearching ? (
                <p className="p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Buscando livros...
                </p>
              ) : recResults.length === 0 ? (
                <p className="p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nenhum livro encontrado.
                </p>
              ) : (
                recResults.map((b) => {
                  const selected = recSelectedBook?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setRecSelectedBook(b)}
                      className={`w-full p-2.5 flex items-center gap-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-light-secondary-container/70 dark:bg-dark-secondary-container/60'
                          : 'hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      <BookCover title={b.title} author={b.author} coverUrl={b.coverUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold truncate">{b.title}</p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {b.author}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <textarea
              rows={2}
              maxLength={500}
              value={recMessage}
              onChange={(e) => setRecMessage(e.target.value)}
              placeholder="Mensagem curta opcional..."
              className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecommendOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={recSending || !recSelectedBook}
                style={{ backgroundColor: accent }}
                className="min-h-[40px] px-4 py-2 rounded-lg text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {recSending ? 'Enviando...' : 'Enviar indicação'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
