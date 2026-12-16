import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Book, BookDetails, ReaderSearchResult, ReadingList } from '../services/api';
import { trackUsageEvent } from '../services/telemetry';
import { clampNumber, VALIDATION_LIMITS } from '../lib/validation';
import { processBookCoverImage } from '../utils/imageProcessor';
import type { BookItem, BookStatus, NoteType, UserProfileView } from '../types/biblio';
import { BookCover } from './BookCover';

/* -------------------------------------------------------------------------- */
/* Reading Session Modal                                                      */
/* -------------------------------------------------------------------------- */

interface ReadingSessionModalProps {
  book: BookItem;
  onClose: () => void;
  onComplete: (input: {
    bookId: string;
    endPage: number;
    durationMinutes: number;
    quickNote?: string;
  }) => Promise<void>;
}

export function ReadingSessionModal({
  book,
  onClose,
  onComplete,
}: ReadingSessionModalProps) {
  const [running, setRunning] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [endPage, setEndPage] = useState<number>(
    Math.min(book.totalPages, book.currentPage + 10),
  );
  const [quickNote, setQuickNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const pagesDelta = Math.max(0, endPage - book.currentPage);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const durationMinutes = Math.max(1, Math.round(seconds / 60) || 15);
      const safeEndPage = clampNumber(endPage, book.currentPage, book.totalPages);
      const trimmedNote = quickNote.trim();
      await onComplete({
        bookId: book.id,
        endPage: safeEndPage,
        durationMinutes,
        quickNote: trimmedNote || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a sessão.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-modal-title"
    >
      <form
        onSubmit={handleSave}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BookCover
              title={book.title}
              author={book.author}
              coverUrl={book.coverUrl}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-[12px] text-light-primary dark:text-dark-primary font-medium">
                Sessão de leitura
              </p>
              <h2 id="session-modal-title" className="font-headline text-[20px] font-semibold truncate">
                {book.title}
              </h2>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Início na p. {book.currentPage} de {book.totalPages}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sessão"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Timer Box */}
        <div className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
          <div>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tempo decorrido
            </p>
            <p className="font-mono text-[28px] font-medium tabular-nums leading-tight">
              {formattedClock}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[13px] font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {running ? 'pause' : 'play_arrow'}
            </span>
            <span>{running ? 'Pausar' : 'Retomar'}</span>
          </button>
        </div>

        {/* Page Stepper */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="session-end-page" className="text-[13px] font-medium">
              Parei na página
            </label>
            <span className="font-mono text-[12px] text-light-primary dark:text-dark-primary tabular-nums">
              +{pagesDelta} {pagesDelta === 1 ? 'página' : 'páginas'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEndPage((p) => Math.max(book.currentPage, p - 1))}
              className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[18px] font-semibold"
              aria-label="Diminuir uma página"
            >
              -
            </button>
            <input
              id="session-end-page"
              type="number"
              min={book.currentPage}
              max={book.totalPages}
              value={endPage}
              onChange={(e) =>
                setEndPage(
                  clampNumber(
                    Number(e.target.value) || book.currentPage,
                    book.currentPage,
                    book.totalPages,
                  ),
                )
              }
              className="flex-1 min-h-[44px] text-center px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[16px] tabular-nums"
            />
            <button
              type="button"
              onClick={() => setEndPage((p) => Math.min(book.totalPages, p + 1))}
              className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[18px] font-semibold"
              aria-label="Avançar uma página"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="session-quick-note" className="text-[13px] font-medium">
            Anotação rápida da sessão (opcional)
          </label>
          <textarea
            id="session-quick-note"
            rows={2}
            maxLength={500}
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="Registre uma impressão sobre o capítulo..."
            className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
          >
            {saving ? 'Salvando...' : 'Concluir sessão'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Book Detail Modal                                                          */
/* -------------------------------------------------------------------------- */

interface BookDetailModalProps {
  userId: string | null;
  book: BookItem;
  onClose: () => void;
  onLoadDetails: (bookId: string) => Promise<BookDetails | null>;
  onUpdateProgress: (
    bookId: string,
    updates: {
      currentPage?: number;
      totalPages?: number;
      status?: BookStatus;
      rating?: number;
      reviewText?: string;
    },
  ) => Promise<void>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onStartSession: (book: BookItem) => void;
  onAddNote: (input: {
    bookId: string;
    type: NoteType;
    page: number;
    content: string;
    quote?: string;
  }) => Promise<unknown>;
  onUploadCover?: (bookId: string, file: File) => Promise<Book | null>;
}

export function BookDetailModal({
  userId,
  book,
  onClose,
  onLoadDetails,
  onUpdateProgress,
  onDeleteBook,
  onStartSession,
  onAddNote,
  onUploadCover,
}: BookDetailModalProps) {
  const [details, setDetails] = useState<BookDetails | null>(null);
  const [pageInput, setPageInput] = useState(String(book.currentPage));
  const [status, setStatus] = useState<BookStatus>(book.status);
  const [rating, setRating] = useState(book.rating);
  const [reviewText, setReviewText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const commentFocusedRef = useRef(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const handleCoverUpload = async (file: File | null) => {
    if (!file || !onUploadCover) return;
    setUploadingCover(true);
    setError(null);
    try {
      const processed = await processBookCoverImage(file);
      URL.revokeObjectURL(processed.previewUrl);
      const updated = await onUploadCover(book.id, processed.file);
      if (updated?.coverUrl) {
        setDetails((prev) => ({
          ...(prev ?? { id: book.id, title: book.title, authors: book.authors }),
          ...updated,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a capa.');
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  useEffect(() => {
    let active = true;
    void onLoadDetails(book.id).then((loaded) => {
      if (active && loaded) setDetails(loaded);
    });
    return () => {
      active = false;
    };
  }, [book.id, onLoadDetails]);

  const effectiveTotalPages = Math.max(
    1,
    Math.round(Number(details?.pageCount || book.totalPages || 200)),
  );
  const effectiveSynopsis = details?.description || book.synopsis;
  const effectivePublisher = details?.publisher || book.publisher;
  const effectiveYear = details?.publishYear ?? book.year;

  const pct =
    effectiveTotalPages > 0
      ? Math.min(100, Math.floor(((Number(pageInput) || 0) / effectiveTotalPages) * 100))
      : 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedNote = noteText.trim();
    const trimmedReview = reviewText.trim();

    if (trimmedReview && rating < 0.5) {
      setError('Selecione ao menos 0.5 estrela antes de publicar uma resenha pública no diário.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const nextPage = Math.round(clampNumber(Number(pageInput) || 0, 0, effectiveTotalPages));
      const finalPage = status === 'finished' ? effectiveTotalPages : nextPage;
      const shouldSendLog = rating >= 0.5 && (rating !== book.rating || Boolean(trimmedReview));

      await onUpdateProgress(book.id, {
        currentPage: finalPage,
        totalPages: effectiveTotalPages,
        status,
        rating: shouldSendLog ? rating : undefined,
        reviewText: shouldSendLog && trimmedReview ? trimmedReview : undefined,
      });

      if (trimmedNote) {
        await onAddNote({
          bookId: book.id,
          type: 'reflection',
          page: finalPage,
          content: trimmedNote,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as alterações.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
    >
      <form
        onSubmit={handleSave}
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <BookCover
                title={book.title}
                author={book.author}
                coverUrl={details?.coverUrl || book.coverUrl}
                size="md"
              />
              {onUploadCover && (
                <>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleCoverUpload(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                    className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
                  >
                    {uploadingCover ? 'Enviando...' : 'Alterar capa'}
                  </button>
                </>
              )}
            </div>
            <div className="min-w-0">
              <h2 id="book-detail-title" className="font-headline text-[22px] leading-tight font-semibold">
                {book.title}
              </h2>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {book.author}
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-1">
                {book.genre}
                {effectiveYear ? ` · ${effectiveYear}` : ''}
                {effectiveTotalPages > 0 ? ` · ${effectiveTotalPages} p.` : ''}
                {effectivePublisher ? ` · ${effectivePublisher}` : ''}
              </p>
              {details?.averageRating !== undefined && (details.ratingsCount ?? 0) > 0 && (
                <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary mt-1 tabular-nums">
                  ★ {Number(details.averageRating ?? 0).toFixed(1)} ({details.ratingsCount} avaliações)
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {effectiveSynopsis && (
          <p className="text-[13px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-4">
            {effectiveSynopsis}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="detail-status" className="text-[12px] font-medium">
              Estante
            </label>
            <select
              id="detail-status"
              value={status}
              onChange={(e) => {
                const val = e.target.value as BookStatus;
                setStatus(val);
                if (val === 'finished') {
                  setPageInput(String(effectiveTotalPages));
                }
              }}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
            >
              <option value="reading">Lendo agora</option>
              <option value="want_to_read">Quero ler</option>
              <option value="finished">Concluído</option>
              <option value="abandoned">Abandonado</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="detail-page" className="text-[12px] font-medium">
              Página atual ({pct}%)
            </label>
            <input
              id="detail-page"
              type="number"
              min={0}
              max={effectiveTotalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px] tabular-nums"
            />
          </div>
        </div>

        {/* Rating */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium">Avaliação</span>
          <div className="flex items-center gap-1" role="group" aria-label="Avaliação de 1 a 5 estrelas">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => {
                  const nextRating = rating === star ? 0 : star;
                  setRating(nextRating);
                  trackUsageEvent({
                    event_name: 'click_rate_book',
                    screen: 'book_detail',
                    user_id: userId,
                    metadata: {
                      book_id: book.id,
                      book_title: book.title,
                      rating: nextRating,
                    },
                  });
                }}
                aria-label={`${star} estrelas`}
                className={`w-10 h-10 inline-flex items-center justify-center rounded-lg transition-colors ${
                  star <= rating
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-outline-variant dark:text-dark-outline-variant'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[22px]"
                  style={{ fontVariationSettings: star <= rating ? "'FILL' 1" : "'FILL' 0" }}
                  aria-hidden="true"
                >
                  star
                </span>
              </button>
            ))}
          </div>
        </div>

        {(rating > 0 || reviewText.trim().length > 0) && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="detail-review" className="text-[12px] font-medium">
              Resenha pública no diário (opcional)
            </label>
            <textarea
              id="detail-review"
              rows={2}
              maxLength={VALIDATION_LIMITS.REVIEW_MAX}
              value={reviewText}
              onChange={(e) => {
                setReviewText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Compartilhe sua impressão no feed..."
              className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
            />
            {rating < 0.5 && (
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Selecione ao menos 0.5 estrela para publicar a resenha no diário.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="detail-quick-note" className="text-[12px] font-medium">
            Adicionar nota privada rápida (opcional)
          </label>
          <input
            id="detail-quick-note"
            type="text"
            maxLength={VALIDATION_LIMITS.NOTE_CONTENT_MAX}
            value={noteText}
            onFocus={() => {
              if (commentFocusedRef.current) return;
              commentFocusedRef.current = true;
              trackUsageEvent({
                event_name: 'click_comment',
                screen: 'book_detail',
                user_id: userId,
                metadata: {
                  book_id: book.id,
                  book_title: book.title,
                  source: 'book_detail',
                },
              });
            }}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Escreva uma breve observação sobre a leitura..."
            className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
          />
        </div>

        {/* Community reviews from real API */}
        {details?.reviews && details.reviews.length > 0 && (
          <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <p className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Resenhas da comunidade ({details.reviews.length})
            </p>
            <div className="flex flex-col gap-2 max-h-36 overflow-y-auto">
              {details.reviews.slice(0, 3).map((rev) => (
                <div
                  key={rev.id}
                  className="p-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">@{rev.user?.username || 'leitor'}</span>
                    <span className="font-mono text-light-primary dark:text-dark-primary">
                      {Number(rev.rating ?? 0).toFixed(1)} ★
                    </span>
                  </div>
                  {rev.reviewText && (
                    <p className="mt-1 text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                      {rev.reviewText}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="flex items-center gap-2">
            {book.inLibrary &&
              (confirmRemove ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteBook(book.id);
                    onClose();
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error text-[13px] font-semibold"
                >
                  Confirmar remoção
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-[13px] font-medium text-light-error dark:text-dark-error hover:bg-light-error-container/40"
                >
                  Remover
                </button>
              ))}
            {book.inLibrary && book.status !== 'finished' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartSession(book);
                }}
                className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  play_arrow
                </span>
                <span>Sessão</span>
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
          >
            {saving ? 'Salvando...' : book.inLibrary ? 'Salvar alterações' : 'Adicionar à estante'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Reading Log Modal (replaces mock CustomBookModal with real API logging)    */
/* -------------------------------------------------------------------------- */

interface ReadingLogModalProps {
  initialBook?: BookItem | null;
  libraryBooks: BookItem[];
  lists: ReadingList[];
  onClose: () => void;
  onSearchCatalog: (query: string) => Promise<BookItem[]>;
  onSubmitLog: (input: {
    book: Book | BookItem;
    rating: number;
    readDate?: string;
    reviewText?: string;
    containsSpoilers: boolean;
    liked: boolean;
    shelfStatus: BookStatus;
    listId?: string;
  }) => Promise<void>;
}

export function ReadingLogModal({
  initialBook = null,
  libraryBooks,
  lists,
  onClose,
  onSearchCatalog,
  onSubmitLog,
}: ReadingLogModalProps) {
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(initialBook);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BookItem[]>([]);
  const [searching, setSearching] = useState(false);

  const [rating, setRating] = useState(4);
  const [readDate, setReadDate] = useState(new Date().toISOString().slice(0, 10));
  const [reviewText, setReviewText] = useState('');
  const [containsSpoilers, setContainsSpoilers] = useState(false);
  const [liked, setLiked] = useState(false);
  const [shelfStatus, setShelfStatus] = useState<BookStatus>('finished');
  const [listId, setListId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBookSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const results = await onSearchCatalog(searchQuery.trim());
      setSearchResults(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao buscar livro.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBook) {
      setError('Busque e selecione um livro antes de registrar.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmitLog({
        book: selectedBook,
        rating,
        readDate,
        reviewText,
        containsSpoilers,
        liked,
        shelfStatus,
        listId: listId || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a leitura.');
    } finally {
      setSaving(false);
    }
  };

  const quickPickBooks = searchResults.length > 0 ? searchResults : libraryBooks.slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="log-modal-title" className="font-headline text-[22px] font-semibold">
            Registrar leitura
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {!selectedBook ? (
          <div className="flex flex-col gap-3">
            <label htmlFor="log-book-search" className="text-[13px] font-medium">
              Buscar livro no catálogo
            </label>
            <div className="flex gap-2">
              <input
                id="log-book-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleBookSearch();
                  }
                }}
                placeholder="Digite título ou autor..."
                className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              />
              <button
                type="button"
                disabled={searching || !searchQuery.trim()}
                onClick={() => void handleBookSearch()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold disabled:opacity-50"
              >
                {searching ? 'Buscando...' : 'Buscar'}
              </button>
            </div>

            {quickPickBooks.length > 0 && (
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {searchResults.length > 0 ? 'Resultados da API' : 'Da sua biblioteca'}
                </p>
                {quickPickBooks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedBook(item)}
                    className="w-full text-left p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-3"
                  >
                    <BookCover
                      title={item.title}
                      author={item.author}
                      coverUrl={item.coverUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-title text-[14px] font-semibold truncate">{item.title}</p>
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {item.author}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BookCover
                  title={selectedBook.title}
                  author={selectedBook.author}
                  coverUrl={selectedBook.coverUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="font-title text-[15px] font-semibold truncate">
                    {selectedBook.title}
                  </p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {selectedBook.author}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline shrink-0"
              >
                Trocar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="log-date" className="text-[12px] font-medium">
                  Data de leitura
                </label>
                <input
                  id="log-date"
                  type="date"
                  value={readDate}
                  onChange={(e) => setReadDate(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="log-shelf" className="text-[12px] font-medium">
                  Estante
                </label>
                <select
                  id="log-shelf"
                  value={shelfStatus}
                  onChange={(e) => setShelfStatus(e.target.value as BookStatus)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                >
                  <option value="finished">Concluído</option>
                  <option value="reading">Lendo agora</option>
                  <option value="want_to_read">Quero ler</option>
                  <option value="abandoned">Abandonado</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium">Sua avaliação</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} estrelas`}
                    className={`w-10 h-10 inline-flex items-center justify-center rounded-lg ${
                      star <= rating
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-outline-variant dark:text-dark-outline-variant'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[22px]"
                      style={{ fontVariationSettings: star <= rating ? "'FILL' 1" : "'FILL' 0" }}
                      aria-hidden="true"
                    >
                      star
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="log-review" className="text-[13px] font-medium">
                Resenha (opcional)
              </label>
              <textarea
                id="log-review"
                rows={3}
                maxLength={VALIDATION_LIMITS.REVIEW_MAX}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="O que ficou com você depois desta leitura?"
                className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[13px]">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={liked}
                  onChange={(e) => setLiked(e.target.checked)}
                  className="accent-light-primary dark:accent-dark-primary"
                />
                <span>Marcar como favorito</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={containsSpoilers}
                  onChange={(e) => setContainsSpoilers(e.target.checked)}
                  className="accent-light-primary dark:accent-dark-primary"
                />
                <span>Contém spoilers</span>
              </label>
            </div>

            {lists.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="log-list" className="text-[12px] font-medium">
                  Adicionar a uma lista (opcional)
                </label>
                <select
                  id="log-list"
                  value={listId}
                  onChange={(e) => setListId(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                >
                  <option value="">Não adicionar</option>
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !selectedBook}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Salvar no diário'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Goal Editor Modal                                                          */
/* -------------------------------------------------------------------------- */

interface GoalEditorModalProps {
  profile: UserProfileView;
  onClose: () => void;
  onSave: (updates: {
    annualGoal: number;
    dailyPagesGoal: number;
    isPublic: boolean;
  }) => Promise<void>;
}

export function GoalEditorModal({ profile, onClose, onSave }: GoalEditorModalProps) {
  const [annualGoal, setAnnualGoal] = useState(String(profile.annualGoal));
  const [dailyPages, setDailyPages] = useState(String(profile.dailyPagesGoal));
  const [isPublic, setIsPublic] = useState(profile.annualGoalPublic);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        annualGoal: Number(annualGoal) || 24,
        dailyPagesGoal: Number(dailyPages) || 25,
        isPublic,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a meta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="goal-modal-title" className="font-headline text-[22px] font-semibold">
            Meta anual {profile.annualGoalYear}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-goal-annual" className="text-[12px] font-medium">
              Alvo anual
            </label>
            <input
              id="modal-goal-annual"
              type="number"
              min={VALIDATION_LIMITS.ANNUAL_GOAL_MIN}
              max={VALIDATION_LIMITS.ANNUAL_GOAL_MAX}
              value={annualGoal}
              onChange={(e) => setAnnualGoal(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium">Lidos em {profile.annualGoalYear}</span>
            <div className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px] tabular-nums flex items-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {profile.completedBooksYear}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-goal-daily" className="text-[12px] font-medium">
              Páginas/dia
            </label>
            <input
              id="modal-goal-daily"
              type="number"
              min={VALIDATION_LIMITS.DAILY_GOAL_MIN}
              max={VALIDATION_LIMITS.DAILY_GOAL_MAX}
              value={dailyPages}
              onChange={(e) => setDailyPages(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px] tabular-nums"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="accent-light-primary dark:accent-dark-primary"
          />
          <span>Tornar meta pública</span>
        </label>

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
          >
            {saving ? 'Salvando...' : 'Atualizar meta'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Recommend Book Modal                                                       */
/* -------------------------------------------------------------------------- */

interface RecommendBookModalProps {
  book: BookItem;
  onClose: () => void;
  onSearchReaders: (query: string) => Promise<ReaderSearchResult[]>;
  onSend: (bookId: string, recipientIds: string[], message?: string) => Promise<void>;
}

export function RecommendBookModal({
  book,
  onClose,
  onSearchReaders,
  onSend,
}: RecommendBookModalProps) {
  const [query, setQuery] = useState('');
  const [readers, setReaders] = useState<ReaderSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const list = await onSearchReaders(query.trim());
        if (!cancelled) setReaders(list);
      } catch {
        if (!cancelled) setReaders([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onSearchReaders, query]);

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedIds.size === 0) return;
    setSending(true);
    setError(null);
    try {
      await onSend(book.id, Array.from(selectedIds), message.trim() || undefined);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a indicação.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recommend-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="recommend-modal-title" className="font-headline text-[22px] font-semibold">
            Indicar livro
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <BookCover title={book.title} author={book.author} coverUrl={book.coverUrl} size="sm" />
          <div className="min-w-0">
            <p className="font-title text-[14px] font-semibold truncate">{book.title}</p>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {book.author}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rec-reader-search" className="text-[13px] font-medium">
            Escolha os leitores
          </label>
          <input
            id="rec-reader-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por @usuario ou nome..."
            className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
          />
          <div className="max-h-44 overflow-y-auto divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
            {loading ? (
              <p className="p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Carregando leitores...
              </p>
            ) : readers.length === 0 ? (
              <p className="p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhum leitor encontrado.
              </p>
            ) : (
              readers.map((reader) => {
                const checked = selectedIds.has(reader.id);
                return (
                  <label
                    key={reader.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold truncate">{reader.displayName}</p>
                      <p className="font-mono text-[11px] text-light-primary dark:text-dark-primary truncate">
                        @{reader.username}
                        {reader.isFollowing ? ' · Seguindo' : ''}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRecipient(reader.id)}
                      className="accent-light-primary dark:accent-dark-primary w-4 h-4 shrink-0"
                    />
                  </label>
                );
              })
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rec-message" className="text-[13px] font-medium">
            Mensagem curta (opcional)
          </label>
          <textarea
            id="rec-message"
            rows={2}
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ex: Lembrei da nossa conversa quando li esse capítulo..."
            className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={sending || selectedIds.size === 0}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold disabled:opacity-50"
          >
            {sending ? 'Enviando...' : `Indicar (${selectedIds.size})`}
          </button>
        </div>
      </form>
    </div>
  );
}
