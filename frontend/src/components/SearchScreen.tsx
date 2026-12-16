import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ReaderSearchResult } from '../services/api';
import { trackUsageEvent } from '../services/telemetry';
import type { BookItem, BookStatus, SearchScope } from '../types/biblio';
import { BookCover } from './BookCover';

interface SearchScreenProps {
  userId: string | null;
  scope: SearchScope;
  onScopeChange: (scope: SearchScope) => void;
  libraryBooks: BookItem[];
  popularBooks: BookItem[];
  onSearchCatalog: (query: string) => Promise<BookItem[]>;
  onSearchReaders: (query: string) => Promise<ReaderSearchResult[]>;
  onToggleFollow: (targetUserId: string, currentlyFollowing: boolean) => Promise<boolean>;
  onAddToShelf: (book: BookItem, status: BookStatus) => Promise<void>;
  onSelectBook: (book: BookItem) => void;
  onRecommendBook?: (book: BookItem) => void;
  onOpenLogModal: () => void;
}

export function SearchScreen({
  userId,
  scope,
  onScopeChange,
  libraryBooks,
  popularBooks,
  onSearchCatalog,
  onSearchReaders,
  onToggleFollow,
  onAddToShelf,
  onSelectBook,
  onRecommendBook,
  onOpenLogModal,
}: SearchScreenProps) {
  const [queryText, setQueryText] = useState('');
  const [readerQuery, setReaderQuery] = useState('');
  const [readers, setReaders] = useState<ReaderSearchResult[]>([]);
  const [readersLoading, setReadersLoading] = useState(false);
  const [readersError, setReadersError] = useState<string | null>(null);
  const [followingBusyId, setFollowingBusyId] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string>('Todos');
  const [searchResults, setSearchResults] = useState<BookItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const libraryMap = useMemo(() => {
    const map = new Map<string, BookItem>();
    for (const book of libraryBooks) {
      map.set(book.id, book);
    }
    return map;
  }, [libraryBooks]);

  // Debounced live search against real API
  useEffect(() => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearchError(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const results = await onSearchCatalog(trimmed);
        if (!cancelled) {
          setSearchResults(results);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchResults([]);
          setSearchError(
            err instanceof Error ? err.message : 'Falha ao buscar livros na API.',
          );
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onSearchCatalog, queryText]);

  // Debounced live search for readers when scope === 'readers'
  useEffect(() => {
    if (scope !== 'readers') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setReadersLoading(true);
      setReadersError(null);
      try {
        const found = await onSearchReaders(readerQuery.trim());
        if (!cancelled) setReaders(found);
      } catch (err) {
        if (!cancelled) {
          setReaders([]);
          setReadersError(err instanceof Error ? err.message : 'Falha ao buscar leitores.');
        }
      } finally {
        if (!cancelled) setReadersLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onSearchReaders, readerQuery, scope]);

  const handleToggleFollow = async (reader: ReaderSearchResult) => {
    setFollowingBusyId(reader.id);
    try {
      const next = await onToggleFollow(reader.id, reader.isFollowing);
      setReaders((prev) =>
        prev.map((r) =>
          r.id === reader.id
            ? {
                ...r,
                isFollowing: next,
                followersCount: Math.max(
                  0,
                  r.followersCount + (next === reader.isFollowing ? 0 : next ? 1 : -1),
                ),
              }
            : r,
        ),
      );
    } finally {
      setFollowingBusyId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setSearching(true);
    setSearchError(null);
    try {
      const results = await onSearchCatalog(trimmed);
      setSearchResults(results);
    } catch (err) {
      setSearchResults([]);
      setSearchError(err instanceof Error ? err.message : 'Falha ao buscar livros na API.');
    } finally {
      setSearching(false);
    }
  };

  const baseList = searchResults !== null ? searchResults : popularBooks;

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const book of baseList) {
      for (const g of book.genres) {
        if (g.trim()) set.add(g.trim());
      }
      if (book.genre && book.genre !== 'Literatura') {
        set.add(book.genre);
      }
    }
    return ['Todos', ...Array.from(set).slice(0, 6)];
  }, [baseList]);

  useEffect(() => {
    if (!availableGenres.includes(selectedGenre)) {
      setSelectedGenre('Todos');
    }
  }, [availableGenres, selectedGenre]);

  const filteredBooks = useMemo(() => {
    if (selectedGenre === 'Todos') return baseList;
    return baseList.filter(
      (entry) =>
        entry.genre === selectedGenre ||
        entry.genres.some((g) => g.toLowerCase() === selectedGenre.toLowerCase()),
    );
  }, [baseList, selectedGenre]);

  const statusLabel = (status: BookStatus) => {
    if (status === 'reading') return 'Lendo agora';
    if (status === 'finished') return 'Concluído';
    if (status === 'abandoned') return 'Abandonado';
    return 'Quero ler';
  };

  const handleAdd = async (entry: BookItem, status: BookStatus) => {
    const key = `${entry.id}:${status}`;
    setAddingKey(key);
    try {
      await onAddToShelf(entry, status);
    } finally {
      setAddingKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Scope tabs: Livros | Leitores */}
      <div
        role="tablist"
        aria-label="Escopo da busca"
        className="inline-flex self-start p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
      >
        {(
          [
            { id: 'books' as const, label: 'Livros', icon: 'menu_book' },
            { id: 'readers' as const, label: 'Leitores', icon: 'group' },
          ]
        ).map((tab) => {
          const active = scope === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onScopeChange(tab.id)}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {scope === 'readers' ? (
        <div className="flex flex-col gap-4">
          <div className="relative">
            <span
              className="material-symbols-outlined text-[20px] absolute left-3.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
              aria-hidden="true"
            >
              person_search
            </span>
            <input
              type="search"
              value={readerQuery}
              onChange={(e) => setReaderQuery(e.target.value)}
              placeholder="Buscar leitores por @usuario, nome ou localização..."
              aria-label="Buscar leitores"
              className="w-full min-h-[44px] pl-11 pr-10 py-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
            {readerQuery && (
              <button
                type="button"
                onClick={() => setReaderQuery('')}
                aria-label="Limpar busca de leitores"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          {readersError && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[13px]"
            >
              {readersError}
            </div>
          )}

          {readersLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant animate-pulse flex items-center gap-3.5"
                >
                  <div className="w-12 h-12 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="h-4 w-1/2 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                    <div className="h-3 w-1/3 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                  </div>
                </div>
              ))}
            </div>
          ) : readers.length === 0 ? (
            <div className="p-6 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <p className="font-headline text-[18px] font-semibold">Nenhum leitor encontrado</p>
              <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {readerQuery.trim()
                  ? `Não encontramos perfis públicos para “${readerQuery.trim()}”.`
                  : 'Ainda não há outros perfis públicos disponíveis para seguir.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {readers.map((reader) => {
                const busy = followingBusyId === reader.id;
                const initial = (reader.displayName || reader.username || 'L')
                  .slice(0, 1)
                  .toUpperCase();
                return (
                  <article
                    key={reader.id}
                    className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {reader.avatarUrl ? (
                          <img
                            src={reader.avatarUrl}
                            alt={`Avatar de ${reader.displayName}`}
                            className="w-11 h-11 rounded-full object-cover shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full shrink-0 bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-headline font-semibold text-[18px] flex items-center justify-center">
                            {initial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-title text-[15px] font-semibold truncate">
                            {reader.displayName}
                          </h3>
                          <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                            @{reader.username}
                          </p>
                          {reader.location && (
                            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {reader.location}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleFollow(reader)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
                          reader.isFollowing
                            ? 'border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                            : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90'
                        }`}
                      >
                        {busy ? '...' : reader.isFollowing ? 'Seguindo' : 'Seguir'}
                      </button>
                    </div>

                    {reader.bio && (
                      <p className="font-body text-[13px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                        {reader.bio}
                      </p>
                    )}

                    <div className="flex items-center gap-4 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      <span>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          {reader.booksReadCount}
                        </strong>{' '}
                        {reader.booksReadCount === 1 ? 'livro lido' : 'livros lidos'}
                      </span>
                      <span>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          {reader.followersCount}
                        </strong>{' '}
                        {reader.followersCount === 1 ? 'seguidor' : 'seguidores'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <span
            className="material-symbols-outlined text-[20px] absolute left-3.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Buscar por título, autor ou ISBN..."
            aria-label="Buscar livros na API"
            className="w-full min-h-[44px] pl-11 pr-10 py-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label="Limpar busca"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenLogModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Registrar leitura</span>
        </button>
      </form>

      {/* Genre filter buttons (derived dynamically from real API results) */}
      {availableGenres.length > 1 && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filtrar resultados por gênero"
        >
          {availableGenres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedGenre(genre);
                  trackUsageEvent({
                    event_name: 'filter_catalog_genre',
                    screen: 'busca',
                    user_id: userId,
                    metadata: { genre },
                  });
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <span>
          {searching
            ? 'Buscando livros na API...'
            : searchResults !== null
              ? `${filteredBooks.length} resultado(s) para “${queryText.trim()}”`
              : popularBooks.length > 0
                ? 'Em alta na comunidade'
                : 'Digite um título ou autor para pesquisar no catálogo'}
        </span>
      </div>

      {searchError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[13px]"
        >
          {searchError}
        </div>
      )}

      {searching ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant animate-pulse flex gap-3.5"
            >
              <div className="w-16 h-24 rounded-sm bg-light-surface-container-highest dark:bg-dark-surface-container-highest shrink-0" />
              <div className="flex-1 flex flex-col gap-2">
                <div className="h-4 w-3/4 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                <div className="h-3 w-1/2 rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                <div className="h-3 w-full rounded bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="p-6 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-start gap-3">
          <p className="font-headline text-[18px] font-semibold">
            {searchResults !== null ? 'Nenhum título encontrado' : 'Explore o catálogo literário'}
          </p>
          <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {searchResults !== null
              ? `Não encontramos obras com “${queryText.trim()}” na API. Tente outro título, autor ou ISBN.`
              : 'Busque qualquer livro por título, autor ou ISBN para adicioná-lo à sua biblioteca pessoal.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredBooks.map((entry) => {
            const existing = libraryMap.get(entry.id);
            const busyTbr = addingKey === `${entry.id}:want_to_read`;
            const busyReading = addingKey === `${entry.id}:reading`;

            return (
              <article
                key={entry.id}
                className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(existing ?? entry)}
                  className="flex items-start gap-3.5 text-left group"
                >
                  <BookCover
                    title={entry.title}
                    author={entry.author}
                    coverUrl={entry.coverUrl}
                    size="md"
                  />
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <h3 className="font-title text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                      {entry.title}
                    </h3>
                    <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {entry.author}
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {entry.genre}
                      {entry.year ? ` · ${entry.year}` : ''}
                      {entry.totalPages > 0 ? ` · ${entry.totalPages} p.` : ''}
                    </p>
                    {entry.synopsis && (
                      <p className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2 pt-1">
                        {entry.synopsis}
                      </p>
                    )}
                  </div>
                </button>

                {existing ? (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                    <span className="text-[12px] font-medium text-light-primary dark:text-dark-primary">
                      Na biblioteca · {statusLabel(existing.status)}
                    </span>
                    <div className="flex items-center gap-2">
                      {onRecommendBook && (
                        <button
                          type="button"
                          onClick={() => onRecommendBook(existing)}
                          title="Indicar livro"
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap"
                        >
                          Indicar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectBook(existing)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap"
                      >
                        Abrir livro
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                    <button
                      type="button"
                      disabled={busyTbr || busyReading}
                      onClick={() => void handleAdd(entry, 'want_to_read')}
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap disabled:opacity-50"
                    >
                      {busyTbr ? 'Salvando...' : 'Quero ler'}
                    </button>
                    <button
                      type="button"
                      disabled={busyTbr || busyReading}
                      onClick={() => void handleAdd(entry, 'reading')}
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-90 whitespace-nowrap disabled:opacity-50"
                    >
                      {busyReading ? 'Salvando...' : 'Começar a ler'}
                    </button>
                    {onRecommendBook && (
                      <button
                        type="button"
                        onClick={() => onRecommendBook(entry)}
                        title="Indicar livro para seguidores"
                        aria-label={`Indicar ${entry.title}`}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container inline-flex items-center justify-center shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          send
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
