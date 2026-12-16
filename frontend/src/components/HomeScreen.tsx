import { useState, type FormEvent } from 'react';
import { formatDatePtBr } from '../lib/date';
import type { FeedItem, NoteComment, ReceivedRecommendation } from '../services/api';
import type {
  BookItem,
  FeedMode,
  NavTab,
  ReadingNoteItem,
  UserProfileView,
} from '../types/biblio';
import { BookCover } from './BookCover';
import { UserAvatar } from './UserAvatar';

interface HomeScreenProps {
  books: BookItem[];
  popularBooks: BookItem[];
  notes: ReadingNoteItem[];
  profile: UserProfileView;
  feedItems: FeedItem[];
  feedMode: FeedMode;
  feedLoading: boolean;
  feedError: string | null;
  hasMoreFeed: boolean;
  likedLogIds: Set<string>;
  onStartSession: (book: BookItem) => void;
  onSelectBook: (book: BookItem) => void;
  onNavigate: (tab: NavTab) => void;
  onEditGoal: () => void;
  onFeedModeChange: (mode: FeedMode) => void;
  onRefreshFeed: () => void;
  onLoadMoreFeed: () => void;
  onToggleLikeFeed: (logId: string) => void;
  onOpenFeedBook: (item: FeedItem) => void;
  onOpenUserProfile: (username: string) => void;
  onFindReaders: () => void;
  onLoadNoteComments: (noteId: string) => Promise<NoteComment[]>;
  onAddNoteComment: (noteId: string, content: string, hasSpoiler: boolean) => Promise<NoteComment | null>;
  onSaveQuoteFromFeed: (item: FeedItem) => Promise<void>;
  receivedRecommendations: ReceivedRecommendation[];
  onRespondRecommendation: (recId: string, status: 'accepted' | 'dismissed') => Promise<void>;
}

const FEED_TABS: { id: FeedMode; label: string }[] = [
  { id: 'following', label: 'Sua rede' },
  { id: 'global', label: 'Global' },
  { id: 'reviews', label: 'Resenhas' },
];

export function HomeScreen({
  books,
  popularBooks,
  notes,
  profile,
  feedItems,
  feedMode,
  feedLoading,
  feedError,
  hasMoreFeed,
  likedLogIds,
  onStartSession,
  onSelectBook,
  onNavigate,
  onEditGoal,
  onFeedModeChange,
  onRefreshFeed,
  onLoadMoreFeed,
  onToggleLikeFeed,
  onOpenFeedBook,
  onOpenUserProfile,
  onFindReaders,
  onLoadNoteComments,
  onAddNoteComment,
  onSaveQuoteFromFeed,
  receivedRecommendations,
  onRespondRecommendation,
}: HomeScreenProps) {
  const [respondingRecId, setRespondingRecId] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set());
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentsByNote, setCommentsByNote] = useState<Record<string, NoteComment[]>>({});
  const [loadingCommentsId, setLoadingCommentsId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentHasSpoiler, setCommentHasSpoiler] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);

  const toggleNoteComments = async (noteId: string) => {
    if (openCommentsId === noteId) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(noteId);
    setCommentDraft('');
    setCommentHasSpoiler(false);
    if (!commentsByNote[noteId]) {
      setLoadingCommentsId(noteId);
      try {
        const list = await onLoadNoteComments(noteId);
        setCommentsByNote((prev) => ({ ...prev, [noteId]: list }));
      } finally {
        setLoadingCommentsId(null);
      }
    }
  };

  const handleSubmitComment = async (e: FormEvent, noteId: string) => {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    setSubmittingComment(true);
    try {
      const created = await onAddNoteComment(noteId, commentDraft.trim(), commentHasSpoiler);
      if (created) {
        setCommentsByNote((prev) => ({
          ...prev,
          [noteId]: [...(prev[noteId] ?? []), created],
        }));
        setCommentDraft('');
        setCommentHasSpoiler(false);
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const readingBooks = books.filter((b) => b.status === 'reading');
  const wantToReadBooks = books.filter((b) => b.status === 'want_to_read');

  const featuredBook = readingBooks[0] ?? null;
  const secondaryReadingBooks = readingBooks.slice(1);
  const recentNotes = notes.slice(0, 2);

  const calcPercent = (book: BookItem) =>
    book.totalPages > 0 ? Math.min(100, Math.floor((book.currentPage / book.totalPages) * 100)) : 0;

  const revealSpoiler = (id: string) => {
    setRevealedSpoilers((prev) => new Set(prev).add(id));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
      {/* Primary column: Lendo agora + Feed da comunidade */}
      <div className="lg:col-span-7 flex flex-col gap-7">
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Lendo agora
            </h2>
            <span className="font-label text-[12px] leading-4 font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {readingBooks.length} {readingBooks.length === 1 ? 'livro' : 'livros'}
            </span>
          </div>

          {featuredBook ? (
            <article className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onSelectBook(featuredBook)}
                className="flex items-start gap-3 text-left group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              >
                <BookCover
                  title={featuredBook.title}
                  author={featuredBook.author}
                  coverUrl={featuredBook.coverUrl}
                  size="md"
                />
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <h3 className="font-title text-[18px] leading-6 font-semibold text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                    {featuredBook.title}
                  </h3>
                  <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {featuredBook.author}
                  </p>
                  <div className="pt-1 flex flex-col gap-1">
                    <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-150"
                        style={{ width: `${calcPercent(featuredBook)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        p. {featuredBook.currentPage} de {featuredBook.totalPages}
                      </span>
                      <span className="font-mono text-[13px] leading-[18px] font-medium text-light-primary dark:text-dark-primary tabular-nums">
                        {calcPercent(featuredBook)}%
                      </span>
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onStartSession(featuredBook)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-[0.99] transition-all duration-150"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  play_arrow
                </span>
                <span className="font-label text-[14px] leading-5 font-semibold whitespace-nowrap">
                  Continuar leitura
                </span>
              </button>
            </article>
          ) : (
            <div className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
              <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Você não tem nenhum livro em leitura ativa no momento.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('busca')}
                className="self-start min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
              >
                Escolher um livro
              </button>
            </div>
          )}

          {secondaryReadingBooks.map((book) => {
            const pct = calcPercent(book);
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book)}
                className="w-full text-left p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-150 flex items-center gap-3 min-h-[44px]"
              >
                <BookCover
                  title={book.title}
                  author={book.author}
                  coverUrl={book.coverUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <h3 className="font-title text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {book.title}
                  </h3>
                  <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {book.author}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[13px] leading-[18px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {pct}%
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Feed Social conectado à API */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Feed literário
            </h2>
            <button
              type="button"
              onClick={onRefreshFeed}
              disabled={feedLoading}
              className="inline-flex items-center gap-1 font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              <span>{feedLoading ? 'Atualizando...' : 'Atualizar'}</span>
            </button>
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Filtrar feed"
          >
            {FEED_TABS.map((tab) => {
              const active = feedMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFeedModeChange(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    active
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {feedError && (
            <div className="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[13px] flex items-center justify-between gap-3">
              <span>{feedError}</span>
              <button
                type="button"
                onClick={onRefreshFeed}
                className="font-semibold underline shrink-0"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {feedLoading && feedItems.length === 0 ? (
            <div className="flex flex-col gap-3">
              {[1, 2].map((idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant animate-pulse flex gap-3"
                >
                  <div className="w-12 h-[72px] rounded-sm bg-light-surface-container-highest dark:bg-dark-surface-container-highest shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="h-4 w-1/3 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                    <div className="h-4 w-2/3 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                    <div className="h-3 w-full rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                  </div>
                </div>
              ))}
            </div>
          ) : feedItems.length === 0 ? (
            <div className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <p className="font-title text-[15px] font-semibold">
                {feedMode === 'following'
                  ? 'Nenhuma atividade na sua rede ainda'
                  : 'Nenhuma publicação encontrada'}
              </p>
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {feedMode === 'following'
                  ? 'Explore a aba Global ou registre uma leitura para movimentar o feed.'
                  : 'Registre uma leitura com avaliação ou resenha para aparecer aqui.'}
              </p>
              {feedMode === 'following' && (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <button
                    type="button"
                    onClick={onFindReaders}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-90"
                  >
                    Encontrar leitores
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedModeChange('global')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    Ver atividade global
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {feedItems.map((item) => {
                const liked = likedLogIds.has(item.id);
                const spoilerHidden = item.containsSpoilers && !revealedSpoilers.has(item.id);
                const authors = Array.isArray(item.book?.authors)
                  ? item.book.authors.join(', ')
                  : 'Autor desconhecido';

                return (
                  <article
                    key={item.id}
                    className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => item.user?.username && onOpenUserProfile(item.user.username)}
                          className="inline-flex items-center gap-1.5 shrink-0 hover:underline text-left"
                        >
                          <UserAvatar
                            name={item.user?.username || 'leitor'}
                            avatarUrl={item.user?.avatarUrl}
                            accentColor={item.user?.accentColor}
                            size="xs"
                          />
                          <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                            @{item.user?.username || 'leitor'}
                          </strong>
                        </button>
                        <span className="truncate">
                          {item.source === 'review'
                            ? 'publicou uma resenha'
                            : item.source === 'note'
                              ? item.noteType === 'quote'
                                ? 'compartilhou uma citação'
                                : item.noteType === 'vocabulary'
                                  ? 'compartilhou um vocabulário'
                                  : 'compartilhou uma reflexão'
                              : 'registrou uma leitura'}
                          {item.source === 'note' && item.pageNumber ? ` · p. ${item.pageNumber}` : ''}
                        </span>
                      </div>
                      <time className="shrink-0 tabular-nums">
                        {formatDatePtBr(item.createdAt, 'Recentemente')}
                      </time>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenFeedBook(item)}
                      className="flex items-start gap-3 text-left group"
                    >
                      <BookCover
                        title={item.book?.title || 'Livro'}
                        author={authors}
                        coverUrl={item.book?.coverUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <h3 className="font-title text-[15px] leading-5 font-semibold text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                          {item.book?.title}
                        </h3>
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {authors}
                        </p>
                        {item.rating !== null && item.rating !== undefined && (
                          <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary tabular-nums">
                            {'★'.repeat(Math.round(Number(item.rating ?? 0)))} {Number(item.rating ?? 0).toFixed(1)}
                          </p>
                        )}
                      </div>
                    </button>

                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={`Imagem anexada em ${item.book?.title || 'nota'}`}
                        className="w-full max-h-64 object-cover rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                      />
                    )}

                    {item.reviewText && (
                      spoilerHidden ? (
                        <div className="p-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-between gap-3">
                          <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Esta resenha contém spoilers.
                          </span>
                          <button
                            type="button"
                            onClick={() => revealSpoiler(item.id)}
                            className="text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0"
                          >
                            Revelar
                          </button>
                        </div>
                      ) : item.source === 'note' && item.noteType === 'quote' ? (
                        <blockquote className="py-2.5 px-3.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container font-headline italic text-[15px] leading-6 text-light-on-surface dark:text-dark-on-surface whitespace-pre-line">
                          “{item.reviewText}”
                        </blockquote>
                      ) : (
                        <p className="font-body text-[13px] leading-5 text-light-on-surface dark:text-dark-on-surface whitespace-pre-line">
                          {item.reviewText}
                        </p>
                      )
                    )}

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => onToggleLikeFeed(item.id)}
                          className={`inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors ${
                            liked
                              ? 'text-light-primary dark:text-dark-primary font-semibold'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                          }`}
                        >
                          <span
                            className="material-symbols-outlined text-[17px]"
                            style={{ fontVariationSettings: liked ? "'FILL' 1" : "'FILL' 0" }}
                            aria-hidden="true"
                          >
                            favorite
                          </span>
                          <span className="tabular-nums">{item.likesCount}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            item.source === 'note'
                              ? void toggleNoteComments(item.id)
                              : onOpenFeedBook(item)
                          }
                          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            chat_bubble
                          </span>
                          <span className="tabular-nums">{item.commentsCount ?? 0}</span>
                        </button>
                      </div>

                      {item.source === 'note' && item.bookId && (
                        <button
                          type="button"
                          onClick={() => void onSaveQuoteFromFeed(item)}
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            bookmark_add
                          </span>
                          <span>Salvar citação</span>
                        </button>
                      )}
                    </div>

                    {item.source === 'note' && openCommentsId === item.id && (
                      <div className="pt-2 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-col gap-2.5">
                        {loadingCommentsId === item.id ? (
                          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Carregando comentários...
                          </p>
                        ) : (commentsByNote[item.id] ?? []).length === 0 ? (
                          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Seja o primeiro a comentar nesta nota.
                          </p>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {(commentsByNote[item.id] ?? []).map((comment) => {
                              const hideCommentSpoiler =
                                comment.hasSpoiler && !revealedSpoilers.has(`c-${comment.id}`);
                              return (
                                <div
                                  key={comment.id}
                                  className="p-2.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container text-[12px] flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenUserProfile(comment.username)}
                                      className="font-semibold hover:underline"
                                    >
                                      @{comment.username}
                                    </button>
                                    <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                      {formatDatePtBr(comment.createdAt, 'Agora')}
                                    </span>
                                  </div>
                                  {hideCommentSpoiler ? (
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                                        Comentário marcado com spoiler
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => revealSpoiler(`c-${comment.id}`)}
                                        className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                                      >
                                        Revelar
                                      </button>
                                    </div>
                                  ) : (
                                    <p className="whitespace-pre-line">{comment.content}</p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => void handleSubmitComment(e, item.id)}
                          className="flex flex-col gap-2 pt-1"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={commentDraft}
                              onChange={(e) => setCommentDraft(e.target.value)}
                              placeholder="Escreva um comentário..."
                              maxLength={2000}
                              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
                            />
                            <button
                              type="submit"
                              disabled={submittingComment || !commentDraft.trim()}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[12px] font-semibold disabled:opacity-50"
                            >
                              Enviar
                            </button>
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={commentHasSpoiler}
                              onChange={(e) => setCommentHasSpoiler(e.target.checked)}
                              className="accent-light-primary dark:accent-dark-primary"
                            />
                            <span>Contém spoiler</span>
                          </label>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })}

              {hasMoreFeed && (
                <button
                  type="button"
                  onClick={onLoadMoreFeed}
                  disabled={feedLoading}
                  className="min-h-[42px] w-full px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
                >
                  {feedLoading ? 'Carregando...' : 'Carregar mais publicações'}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Secondary column: Indicações recebidas, Próximas leituras, Meta anual, notas recentes e populares */}
      <div className="lg:col-span-5 flex flex-col gap-7">
        {receivedRecommendations.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Indicações recebidas
              </h2>
              <span className="font-mono text-[12px] px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container tabular-nums">
                {receivedRecommendations.length}
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {receivedRecommendations.slice(0, 4).map((rec) => {
                const busy = respondingRecId === rec.id;
                const recAuthors = Array.isArray(rec.book?.authors)
                  ? rec.book.authors.join(', ')
                  : 'Autor desconhecido';
                return (
                  <article
                    key={rec.id}
                    className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <BookCover
                        title={rec.book.title}
                        author={recAuthors}
                        coverUrl={rec.book.coverUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          Indicado por{' '}
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(rec.sender.username)}
                            className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                          >
                            @{rec.sender.username}
                          </button>
                        </p>
                        <h3 className="font-title text-[14px] font-semibold truncate">
                          {rec.book.title}
                        </h3>
                        <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {recAuthors}
                        </p>
                      </div>
                    </div>

                    {rec.message && (
                      <p className="text-[12px] italic text-light-on-surface dark:text-dark-on-surface bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-1.5 rounded-lg">
                        “{rec.message}”
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setRespondingRecId(rec.id);
                          try {
                            await onRespondRecommendation(rec.id, 'accepted');
                          } finally {
                            setRespondingRecId(null);
                          }
                        }}
                        className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        {busy ? 'Salvando...' : '+ Quero ler'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setRespondingRecId(rec.id);
                          try {
                            await onRespondRecommendation(rec.id, 'dismissed');
                          } finally {
                            setRespondingRecId(null);
                          }
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
                      >
                        Dispensar
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Próximas leituras
            </h2>
            {wantToReadBooks.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('biblioteca')}
                className="font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline"
              >
                Ver fila
              </button>
            )}
          </div>

          {wantToReadBooks.length > 0 ? (
            wantToReadBooks.slice(0, 3).map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book)}
                className="w-full text-left p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-150 flex items-center gap-3 min-h-[44px]"
              >
                <BookCover
                  title={book.title}
                  author={book.author}
                  coverUrl={book.coverUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <h3 className="font-title text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {book.title}
                  </h3>
                  <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {book.author}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-label text-[12px] leading-4 font-semibold text-light-primary dark:text-dark-primary shrink-0 whitespace-nowrap">
                  <span>Quero ler</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chevron_right
                  </span>
                </span>
              </button>
            ))
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('busca')}
              className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
            >
              <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Sua fila está vazia. Explore o catálogo para adicionar próximas leituras.
              </p>
            </button>
          )}
        </section>

        {/* Meta anual */}
        <button
          type="button"
          onClick={onEditGoal}
          className="w-full text-left p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-150 flex items-center justify-between gap-3"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <h3 className="font-title text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Meta anual {profile.annualGoalYear}
            </h3>
            <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Alvo configurado: {profile.annualGoal} livros no ano
            </p>
          </div>
          <span className="font-mono text-[13px] leading-[18px] font-medium px-3 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary tabular-nums shrink-0">
            {profile.completedBooksYear}/{profile.annualGoal}
          </span>
        </button>

        {/* Últimas anotações */}
        {recentNotes.length > 0 && (
          <section className="flex flex-col gap-3 pt-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Últimas anotações
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notas')}
                className="font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline"
              >
                Abrir caderno
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              {recentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onNavigate('notas')}
                  className="text-left p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
                >
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                    {note.bookTitle}
                    {note.page > 0 ? ` · p. ${note.page}` : ''}
                  </p>
                  <p className="font-body text-[13px] leading-5 text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                    {note.quote ? `“${note.quote}”` : note.content}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Populares na comunidade (dados reais da API) */}
        {popularBooks.length > 0 && (
          <section className="flex flex-col gap-3 pt-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Em alta na comunidade
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('busca')}
                className="font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline"
              >
                Ver catálogo
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              {popularBooks.slice(0, 3).map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="w-full text-left p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors flex items-center gap-3"
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    coverUrl={book.coverUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-title text-[15px] font-semibold truncate">{book.title}</h3>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {book.author}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
