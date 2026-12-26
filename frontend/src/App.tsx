import { useEffect, useRef, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { BugReportModal } from './components/BugReportModal';
import { HomeScreen } from './components/HomeScreen';
import { LibraryScreen } from './components/LibraryScreen';
import {
  BookDetailModal,
  GoalEditorModal,
  ReadingLogModal,
  ReadingSessionModal,
  RecommendBookModal,
} from './components/Modals';
import { NotesScreen } from './components/NotesScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { PublicProfileScreen } from './components/PublicProfileScreen';
import { SearchScreen } from './components/SearchScreen';
import { mapApiBookToBookItem, useBiblioStore } from './hooks/useBiblioStore';
import type { FeedItem } from './services/api';
import { trackUsageEvent } from './services/telemetry';
import type { AuthMode, BookItem, NavTab, SearchScope } from './types/biblio';

const NAV_ITEMS: { id: NavTab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: 'home' },
  { id: 'busca', label: 'Busca', icon: 'search' },
  { id: 'biblioteca', label: 'Biblioteca', icon: 'library_books' },
  { id: 'notas', label: 'Notas', icon: 'edit_note' },
  { id: 'perfil', label: 'Perfil', icon: 'person' },
];

const SCREEN_TITLES: Record<NavTab, string> = {
  inicio: 'Início',
  busca: 'Busca',
  biblioteca: 'Biblioteca',
  notas: 'Notas',
  perfil: 'Perfil',
};

function extractUsernameFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/u\/([^/]+)\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/^@/, '').trim() || null;
  } catch {
    return match[1].replace(/^@/, '').trim() || null;
  }
}

export default function App() {
  const searchParams = new URLSearchParams(window.location.search);
  const verificationToken = searchParams.get('verifyToken') ?? '';
  const resetToken = searchParams.get('resetToken') ?? '';
  const initialAuthMode: AuthMode = verificationToken
    ? 'verify'
    : resetToken
      ? 'reset'
      : 'login';
  const authActionToken = verificationToken || resetToken;

  const store = useBiblioStore(authActionToken);
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    window.location.pathname.toLowerCase() === '/perfil' ? 'perfil' : 'inicio',
  );
  const [viewingUsername, setViewingUsername] = useState<string | null>(() =>
    extractUsernameFromPath(window.location.pathname),
  );
  const [searchScope, setSearchScope] = useState<SearchScope>('books');
  const [sessionBook, setSessionBook] = useState<BookItem | null>(null);
  const [detailBook, setDetailBook] = useState<BookItem | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [recommendBook, setRecommendBook] = useState<BookItem | null>(null);
  const [bugModalOpen, setBugModalOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      const nextUser = extractUsernameFromPath(window.location.pathname);
      setViewingUsername(nextUser);
      if (!nextUser && window.location.pathname.toLowerCase() === '/perfil') {
        setActiveTab('perfil');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTab = (tab: NavTab) => {
    setViewingUsername(null);
    setActiveTab(tab);
    const nextPath = tab === 'perfil' ? '/perfil' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
  };

  const openPublicProfile = (username: string) => {
    const clean = username.replace(/^@/, '').trim();
    if (!clean) return;
    setViewingUsername(clean);
    const targetPath = `/u/${encodeURIComponent(clean)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closePublicProfile = () => {
    setViewingUsername(null);
    const nextPath = activeTab === 'perfil' ? '/perfil' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
  };

  const lastTrackedTabRef = useRef<string | null>(null);

  useEffect(() => {
    if (!store.user) return;
    const key = `${store.user.id}:${activeTab}`;
    if (lastTrackedTabRef.current === key) return;
    lastTrackedTabRef.current = key;
    trackUsageEvent({
      event_name: 'page_view',
      screen: activeTab,
      user_id: store.user.id,
      metadata: {
        page: activeTab,
        screen_title: SCREEN_TITLES[activeTab],
      },
    });
  }, [activeTab, store.user]);

  // Keep detailBook synced with latest store updates while open
  const resolvedDetailBook = detailBook
    ? (store.books.find((b) => b.id === detailBook.id) ?? detailBook)
    : null;

  const primaryReadingBook = store.books.find((b) => b.status === 'reading') ?? null;

  const handleOpenBookDetails = (book: BookItem, source: string) => {
    trackUsageEvent({
      event_name: 'open_book_details',
      screen: activeTab,
      user_id: store.user?.id ?? null,
      metadata: {
        book_id: book.id,
        book_title: book.title,
        author: book.author,
        status: book.status,
        source,
      },
    });
    setDetailBook(book);
  };

  const handleStartSession = (book: BookItem, source: string) => {
    trackUsageEvent({
      event_name: 'start_reading_session',
      screen: activeTab,
      user_id: store.user?.id ?? null,
      metadata: {
        book_id: book.id,
        book_title: book.title,
        start_page: book.currentPage,
        source,
      },
    });
    setSessionBook(book);
  };

  const handleOpenFeedBook = (item: FeedItem) => {
    const bookId = item.bookId || item.id;
    const existing = store.books.find((b) => b.id === bookId);
    if (existing) {
      handleOpenBookDetails(existing, 'feed');
      return;
    }
    const mapped = mapApiBookToBookItem(
      {
        id: bookId,
        title: item.book?.title || 'Livro',
        authors: Array.isArray(item.book?.authors) ? item.book.authors : [],
        coverUrl: item.book?.coverUrl || null,
      },
      { inLibrary: false },
    );
    handleOpenBookDetails(mapped, 'feed');
  };

  if (store.authLoading) {
    return (
      <div className="min-h-screen w-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="font-headline text-[28px] font-bold tracking-tight">Biblio-Talk</span>
          <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Restaurando sua sessão...
          </p>
        </div>
      </div>
    );
  }

  if (!store.user) {
    return (
      <AuthScreen
        initialMode={initialAuthMode}
        actionToken={authActionToken}
        initialNotice={store.authNotice}
        theme={store.theme}
        onToggleTheme={store.toggleTheme}
        onAuthenticated={store.handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      <div className="max-w-6xl mx-auto min-h-screen flex">
        {/* Desktop Navigation Rail */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-light-outline-variant dark:border-dark-outline-variant px-5 py-6 sticky top-0 h-screen">
          <div className="flex flex-col gap-7">
            <a
              href="#inicio"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('inicio');
              }}
              className="font-headline text-[26px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface whitespace-nowrap shrink-0 px-2"
            >
              Biblio-Talk
            </a>

            <nav aria-label="Navegação desktop" className="flex flex-col gap-1.5">
              {NAV_ITEMS.map((item) => {
                const active = !viewingUsername && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-[44px] w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] font-medium whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setBugModalOpen(true)}
              className="min-h-[42px] w-full flex items-center gap-3 px-3 py-2 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                bug_report
              </span>
              <span className="whitespace-nowrap">Reportar bug</span>
            </button>

            <button
              type="button"
              onClick={store.toggleTheme}
              className="min-h-[44px] w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                {store.theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
              <span className="whitespace-nowrap">
                {store.theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
              </span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col max-w-[430px] lg:max-w-none mx-auto w-full">
          {/* Mobile Sticky Header */}
          <header className="lg:hidden sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 flex items-center justify-between gap-3">
            <h1 className="font-headline text-[24px] leading-[30px] font-semibold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate">
              {viewingUsername ? `@${viewingUsername}` : SCREEN_TITLES[activeTab]}
            </h1>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setBugModalOpen(true)}
                aria-label="Reportar um bug"
                title="Reportar um bug"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-150 shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  bug_report
                </span>
              </button>
              <button
                id="theme-toggle"
                type="button"
                onClick={store.toggleTheme}
                aria-label="Alternar tema claro e escuro"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-150 shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {store.theme === 'dark' ? 'light_mode' : 'dark_mode'}
                </span>
              </button>
            </div>
          </header>

          {/* Desktop Header */}
          <header className="hidden lg:flex items-center justify-between gap-8 px-8 py-5 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h1 className="font-headline text-[32px] leading-[38px] font-semibold tracking-[-0.25px] text-light-on-surface dark:text-dark-on-surface">
              {viewingUsername ? `Perfil de @${viewingUsername}` : SCREEN_TITLES[activeTab]}
            </h1>
            <div className="flex items-center gap-2.5">
              {primaryReadingBook && (
                <button
                  type="button"
                  onClick={() => handleStartSession(primaryReadingBook, 'desktop_header')}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    play_arrow
                  </span>
                  <span>Continuar leitura</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLogModalOpen(true)}
                className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-opacity ${
                  primaryReadingBook
                    ? 'border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                    : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span>Registrar leitura</span>
              </button>
            </div>
          </header>

          {/* API feedback banners */}
          {store.apiError && (
            <div
              role="alert"
              className="mx-4 lg:mx-8 mt-4 p-3.5 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[13px] flex items-center justify-between gap-3"
            >
              <span>{store.apiError}</span>
              <button
                type="button"
                onClick={() => store.setApiError(null)}
                className="font-semibold underline shrink-0"
              >
                Fechar
              </button>
            </div>
          )}

          {store.actionNotice && (
            <div
              role="status"
              className="mx-4 lg:mx-8 mt-4 p-3.5 rounded-xl bg-light-secondary-container/80 dark:bg-dark-secondary-container/70 text-light-on-secondary-container dark:text-dark-on-secondary-container text-[13px] flex items-center justify-between gap-3"
            >
              <span>{store.actionNotice}</span>
              <button
                type="button"
                onClick={() => store.setActionNotice(null)}
                className="font-semibold underline shrink-0"
              >
                OK
              </button>
            </div>
          )}

          {/* Screen Body */}
          <main className="flex-1 px-4 lg:px-8 py-6 pb-24 lg:pb-10">
            {store.dataLoading && store.books.length === 0 && activeTab !== 'busca' && (
              <p className="mb-4 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Sincronizando sua biblioteca com a API...
              </p>
            )}

            {viewingUsername ? (
              <PublicProfileScreen
                username={viewingUsername}
                myBooks={store.books}
                onBack={closePublicProfile}
                onEditOwnProfile={() => navigateTab('perfil')}
                onOpenUserProfile={openPublicProfile}
                onLoadPublicProfile={store.fetchPublicProfile}
                onToggleFollow={store.toggleFollowReader}
                onLoadConnections={store.loadConnectionsForUser}
                onAddToMyShelf={store.addBookToShelf}
                onSearchCatalog={store.searchCatalog}
                onSendRecommendation={store.sendBookRecommendation}
              />
            ) : (
              <>
            {activeTab === 'inicio' && (
              <HomeScreen
                books={store.books}
                popularBooks={store.popularBooks}
                notes={store.notes}
                profile={store.profile}
                feedItems={store.feedItems}
                feedMode={store.feedMode}
                feedLoading={store.feedLoading}
                feedError={store.feedError}
                hasMoreFeed={Boolean(store.feedCursor)}
                likedLogIds={store.likedLogIds}
                onStartSession={(book) => handleStartSession(book, 'inicio')}
                onSelectBook={(book) => handleOpenBookDetails(book, 'inicio')}
                onNavigate={navigateTab}
                onEditGoal={() => setGoalModalOpen(true)}
                onFeedModeChange={store.changeFeedMode}
                onRefreshFeed={() => void store.loadFeed(store.feedMode, false)}
                onLoadMoreFeed={() => void store.loadFeed('following', true)}
                onToggleLikeFeed={(logId) => void store.toggleLikeFeedItem(logId)}
                onOpenFeedBook={handleOpenFeedBook}
                onOpenUserProfile={openPublicProfile}
                onFindReaders={() => {
                  setSearchScope('readers');
                  navigateTab('busca');
                }}
                onLoadNoteComments={store.loadNoteComments}
                onAddNoteComment={store.createNoteComment}
                onSaveQuoteFromFeed={store.saveQuoteFromFeed}
                receivedRecommendations={store.receivedRecommendations}
                onRespondRecommendation={(recId, status) =>
                  store.respondBookRecommendation(recId, status, true)
                }
              />
            )}

            {activeTab === 'busca' && (
              <SearchScreen
                userId={store.user.id}
                scope={searchScope}
                onScopeChange={setSearchScope}
                libraryBooks={store.books}
                popularBooks={store.popularBooks}
                onSearchCatalog={store.searchCatalog}
                onSearchReaders={store.searchReaders}
                onToggleFollow={store.toggleFollowReader}
                onAddToShelf={store.addBookToShelf}
                onSelectBook={(book) => handleOpenBookDetails(book, 'busca')}
                onRecommendBook={(book) => setRecommendBook(book)}
                onOpenUserProfile={openPublicProfile}
                onOpenLogModal={() => setLogModalOpen(true)}
              />
            )}

            {activeTab === 'biblioteca' && (
              <LibraryScreen
                books={store.books}
                lists={store.lists}
                onSelectBook={(book) => handleOpenBookDetails(book, 'biblioteca')}
                onStartSession={(book) => handleStartSession(book, 'biblioteca')}
                onNavigate={navigateTab}
                onOpenLogModal={() => setLogModalOpen(true)}
                onCreateList={store.createList}
                onAddBookToList={store.addBookToUserList}
              />
            )}

            {activeTab === 'notas' && (
              <NotesScreen
                userId={store.user.id}
                books={store.books}
                popularBooks={store.popularBooks}
                notes={store.notes}
                onAddNote={store.addNote}
                onUpdateNote={store.updateNote}
                onDeleteNote={store.deleteNote}
                onPublishNote={store.publishNote}
                onSearchNotes={store.searchNotesOnServer}
              />
            )}

            {activeTab === 'perfil' && (
              <ProfileScreen
                profile={store.profile}
                books={store.books}
                notes={store.notes}
                recentActivity={store.recentActivity}
                theme={store.theme}
                onToggleTheme={store.toggleTheme}
                onSignOut={store.signOutUser}
                onUpdateGoals={store.updateGoals}
                onUpdateProfile={store.saveUserProfile}
                onUploadMedia={store.uploadProfileMedia}
                onOpenPublicProfile={openPublicProfile}
                onLoadConnections={store.loadConnectionsForUser}
                bugReports={store.myBugReports}
                onOpenBugModal={() => setBugModalOpen(true)}
                onDeleteBugReport={store.removeMyBugReport}
              />
            )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom 5-Tab Navigation */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const active = !viewingUsername && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[54px] flex flex-col items-center justify-center py-1.5 gap-0.5 border-t-2 transition-colors duration-150 ${
                active
                  ? 'border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                  : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-label text-[11px] leading-4 font-medium whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {sessionBook && (
        <ReadingSessionModal
          book={sessionBook}
          onClose={() => setSessionBook(null)}
          onComplete={store.logReadingSession}
        />
      )}

      {resolvedDetailBook && (
        <BookDetailModal
          userId={store.user.id}
          book={resolvedDetailBook}
          onClose={() => setDetailBook(null)}
          onLoadDetails={store.loadBookDetails}
          onUpdateProgress={store.updateBookProgress}
          onDeleteBook={store.removeBookFromShelf}
          onStartSession={(book) => handleStartSession(book, 'book_detail')}
          onAddNote={store.addNote}
          onUploadCover={store.updateBookCover}
        />
      )}

      {logModalOpen && (
        <ReadingLogModal
          libraryBooks={store.books}
          lists={store.lists}
          onClose={() => setLogModalOpen(false)}
          onSearchCatalog={store.searchCatalog}
          onSubmitLog={store.submitReadingLog}
        />
      )}

      {goalModalOpen && (
        <GoalEditorModal
          profile={store.profile}
          onClose={() => setGoalModalOpen(false)}
          onSave={store.updateGoals}
        />
      )}

      {recommendBook && (
        <RecommendBookModal
          book={recommendBook}
          onClose={() => setRecommendBook(null)}
          onSearchReaders={store.searchReaders}
          onSend={store.sendBookRecommendation}
        />
      )}

      {bugModalOpen && (
        <BugReportModal
          currentScreen={viewingUsername ? `/u/${viewingUsername}` : SCREEN_TITLES[activeTab]}
          theme={store.theme}
          onClose={() => setBugModalOpen(false)}
          onSubmit={store.submitBugReport}
        />
      )}
    </div>
  );
}
