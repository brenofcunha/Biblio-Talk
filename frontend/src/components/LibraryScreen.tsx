import { useMemo, useState, type FormEvent } from 'react';
import type { ReadingList } from '../services/api';
import type { BookItem, BookStatus, NavTab } from '../types/biblio';
import { BookCover } from './BookCover';

interface LibraryScreenProps {
  books: BookItem[];
  lists: ReadingList[];
  onSelectBook: (book: BookItem) => void;
  onStartSession: (book: BookItem) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenLogModal: () => void;
  onCreateList: (title: string, description?: string, isPrivate?: boolean) => Promise<unknown>;
  onAddBookToList: (listId: string, bookId: string) => Promise<void>;
}

type FilterOption = 'all' | BookStatus;
type SortOption = 'recent' | 'title' | 'progress';

const FILTER_TABS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'reading', label: 'Lendo' },
  { id: 'want_to_read', label: 'Quero ler' },
  { id: 'finished', label: 'Lidos' },
  { id: 'abandoned', label: 'Abandonados' },
];

export function LibraryScreen({
  books,
  lists,
  onSelectBook,
  onStartSession,
  onNavigate,
  onOpenLogModal,
  onCreateList,
  onAddBookToList,
}: LibraryScreenProps) {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [newListTitle, setNewListTitle] = useState('');
  const [newListPrivate, setNewListPrivate] = useState(false);
  const [creatingList, setCreatingList] = useState(false);
  const [listFeedback, setListFeedback] = useState<string | null>(null);
  const [selectedListForBook, setSelectedListForBook] = useState<Record<string, string>>({});

  const totalPagesRead = useMemo(
    () => books.reduce((sum, book) => sum + book.currentPage, 0),
    [books],
  );

  const visibleBooks = useMemo(() => {
    const filtered = filter === 'all' ? books : books.filter((b) => b.status === filter);

    const copy = [...filtered];
    if (sortBy === 'title') {
      copy.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
    } else if (sortBy === 'progress') {
      copy.sort((a, b) => {
        const pctA = a.totalPages > 0 ? a.currentPage / a.totalPages : 0;
        const pctB = b.totalPages > 0 ? b.currentPage / b.totalPages : 0;
        return pctB - pctA;
      });
    }
    return copy;
  }, [books, filter, sortBy]);

  const statusText = (status: BookStatus) => {
    if (status === 'reading') return 'Lendo agora';
    if (status === 'finished') return 'Concluído';
    if (status === 'abandoned') return 'Abandonado';
    return 'Quero ler';
  };

  const handleCreateList = async (e: FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    setCreatingList(true);
    setListFeedback(null);
    try {
      await onCreateList(newListTitle.trim(), '', newListPrivate);
      setNewListTitle('');
      setNewListPrivate(false);
      setListFeedback('Lista criada na sua conta.');
    } catch (err) {
      setListFeedback(err instanceof Error ? err.message : 'Não foi possível criar a lista.');
    } finally {
      setCreatingList(false);
    }
  };

  const handleAssignToList = async (bookId: string) => {
    const listId = selectedListForBook[bookId] || lists[0]?.id;
    if (!listId) return;
    setListFeedback(null);
    try {
      await onAddBookToList(listId, bookId);
      setListFeedback('Livro adicionado à lista selecionada.');
    } catch (err) {
      setListFeedback(err instanceof Error ? err.message : 'Falha ao adicionar livro à lista.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {books.length} {books.length === 1 ? 'livro na estante' : 'livros na estante'} ·{' '}
          {totalPagesRead} páginas lidas
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="library-sort" className="sr-only">
            Ordenar estante
          </label>
          <select
            id="library-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface"
          >
            <option value="recent">Ordenar: Recentes</option>
            <option value="title">Ordenar: Título</option>
            <option value="progress">Ordenar: Progresso</option>
          </select>
          <button
            type="button"
            onClick={onOpenLogModal}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Registrar leitura</span>
          </button>
        </div>
      </div>

      {/* Shelf tabs */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar estante por status"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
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

      {visibleBooks.length === 0 ? (
        <div className="p-6 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-start gap-3">
          <h3 className="font-headline text-[18px] font-semibold">Estante vazia neste filtro</h3>
          <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Adicione um título pela busca no catálogo ou registre uma leitura para começar a acompanhar seu progresso.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('busca')}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
            >
              Explorar catálogo
            </button>
            <button
              type="button"
              onClick={onOpenLogModal}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold"
            >
              Registrar leitura
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleBooks.map((book) => {
            const pct =
              book.totalPages > 0
                ? Math.min(100, Math.floor((book.currentPage / book.totalPages) * 100))
                : 0;

            return (
              <article
                key={book.id}
                className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="flex items-start gap-3 text-left group rounded-lg"
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    coverUrl={book.coverUrl}
                    size="md"
                  />
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <h3 className="font-title text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors">
                      {book.title}
                    </h3>
                    <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {book.author}
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {statusText(book.status)} · {book.genre}
                      {book.rating > 0 ? ` · ${book.rating}/5 ★` : ''}
                    </p>

                    <div className="pt-1.5 flex flex-col gap-1">
                      <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                        <div
                          className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[12px] tabular-nums">
                        <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          p. {book.currentPage} de {book.totalPages}
                        </span>
                        <span className="font-mono font-medium text-light-primary dark:text-dark-primary">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  </div>
                </button>

                <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                    >
                      Atualizar página
                    </button>
                    {book.status !== 'finished' && (
                      <button
                        type="button"
                        onClick={() => onStartSession(book)}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          play_arrow
                        </span>
                        <span>Ler agora</span>
                      </button>
                    )}
                  </div>

                  {lists.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Selecionar lista para ${book.title}`}
                        value={selectedListForBook[book.id] || lists[0]?.id || ''}
                        onChange={(e) =>
                          setSelectedListForBook((prev) => ({
                            ...prev,
                            [book.id]: e.target.value,
                          }))
                        }
                        className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[12px]"
                      >
                        {lists.map((list) => (
                          <option key={list.id} value={list.id}>
                            {list.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleAssignToList(book.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap"
                      >
                        + Lista
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Listas de leitura reais da API */}
      <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="font-headline text-[20px] font-semibold">Listas de leitura</h2>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Organize seleções temáticas salvas na sua conta.
            </p>
          </div>
          <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {lists.length} {lists.length === 1 ? 'lista' : 'listas'}
          </span>
        </div>

        <form onSubmit={handleCreateList} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newListTitle}
            onChange={(e) => setNewListTitle(e.target.value)}
            placeholder="Nome da nova lista (ex.: Clássicos brasileiros)"
            aria-label="Nome da nova lista"
            className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
          />
          <label className="inline-flex items-center gap-2 px-3 min-h-[42px] rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={newListPrivate}
              onChange={(e) => setNewListPrivate(e.target.checked)}
              className="accent-light-primary dark:accent-dark-primary"
            />
            <span>Privada</span>
          </label>
          <button
            type="submit"
            disabled={creatingList || !newListTitle.trim()}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold whitespace-nowrap disabled:opacity-50"
          >
            {creatingList ? 'Criando...' : 'Criar lista'}
          </button>
        </form>

        {listFeedback && (
          <p role="status" className="text-[12px] font-medium text-light-primary dark:text-dark-primary">
            {listFeedback}
          </p>
        )}

        {lists.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {lists.map((list) => (
              <div
                key={list.id}
                className="p-3 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-title text-[14px] font-semibold truncate">{list.title}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container shrink-0">
                    {list.isPrivate ? 'Privada' : 'Pública'}
                  </span>
                </div>
                {list.description && (
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                    {list.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
