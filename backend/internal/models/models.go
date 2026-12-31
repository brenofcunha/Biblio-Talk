package models

import "time"

const (
	RoleUser  = "user"
	RoleAdmin = "admin"
)

type User struct {
	ID             string    `json:"id" db:"id"`
	Username       string    `json:"username" db:"username"`
	DisplayName    string    `json:"displayName" db:"display_name"`
	Email          string    `json:"email" db:"email"`
	PasswordHash   string    `json:"-" db:"password_hash"`
	Bio            *string   `json:"bio" db:"bio"`
	AvatarURL      *string   `json:"avatarUrl" db:"avatar_url"`
	BannerURL      *string   `json:"bannerUrl" db:"banner_url"`
	AccentColor    string    `json:"accentColor" db:"accent_color"`
	Location       *string   `json:"location" db:"location"`
	FavoriteGenres []string  `json:"favoriteGenres" db:"favorite_genres"`
	PinnedBookIDs  []string  `json:"pinnedBookIds" db:"pinned_book_ids"`
	Top4BookIDs    []string  `json:"top4BookIds" db:"top_4_book_ids"`
	IsPublic       bool      `json:"isPublic" db:"is_public"`
	ShowActivity   bool      `json:"showActivity" db:"show_activity"`
	ShowNotes      bool      `json:"showNotes" db:"show_notes"`
	ShowAnnualGoal bool      `json:"showAnnualGoal" db:"show_annual_goal"`
	Role           string    `json:"role" db:"role"`
	CreatedAt      time.Time `json:"createdAt" db:"created_at"`
}

type PrivacySettings struct {
	Profile           string `json:"profile"`
	Diary             string `json:"diary"`
	Progress          string `json:"progress"`
	Shelf             string `json:"shelf"`
	Notes             string `json:"notes"`
	Comments          string `json:"comments"`
	Lists             string `json:"lists"`
	Stats             string `json:"stats"`
	Favorites         string `json:"favorites"`
	ShareStartedBook  bool   `json:"shareStartedBook"`
	ShareFinishedBook bool   `json:"shareFinishedBook"`
	ShareWantToRead   bool   `json:"shareWantToRead"`
}

type Consent struct {
	ID          string    `json:"id"`
	ConsentType string    `json:"consentType"`
	Version     string    `json:"version"`
	Granted     bool      `json:"granted"`
	RecordedAt  time.Time `json:"recordedAt"`
}

type AuthSessionInfo struct {
	ID        string    `json:"id"`
	CreatedAt time.Time `json:"createdAt"`
	ExpiresAt time.Time `json:"expiresAt"`
	IsCurrent bool      `json:"isCurrent"`
}

type AnnualChallenge struct {
	Year        int  `json:"year"`
	TargetBooks int  `json:"targetBooks"`
	BooksRead   int  `json:"booksRead"`
	IsPublic    bool `json:"isPublic"`
}

type Book struct {
	ID               string    `json:"id" db:"id"`
	ExternalAPIID    *string   `json:"externalApiId" db:"external_api_id"`
	Title            string    `json:"title" db:"title"`
	Authors          []string  `json:"authors" db:"authors"`
	Description      *string   `json:"description" db:"description"`
	ISBN             *string   `json:"isbn" db:"isbn"`
	ISBN13           *string   `json:"isbn13,omitempty" db:"isbn_13"`
	Publisher        *string   `json:"publisher" db:"publisher"`
	PublishYear      *int      `json:"publishYear" db:"publish_year"`
	PageCount        *int      `json:"pageCount" db:"page_count"`
	Language         *string   `json:"language,omitempty" db:"language"`
	CoverURL         *string   `json:"coverUrl" db:"cover_url"`
	CoverStoragePath *string   `json:"coverStoragePath,omitempty" db:"cover_storage_path"`
	CoverSource      *string   `json:"coverSource,omitempty" db:"cover_source"`
	Genres           []string  `json:"genres" db:"genres"`
	EditionsCount    int       `json:"editionsCount,omitempty" db:"-"`
	CreatedAt        time.Time `json:"createdAt" db:"created_at"`
}

type BookEdition struct {
	ID               string    `json:"id" db:"id"`
	BookID           string    `json:"bookId" db:"book_id"`
	ExternalAPIID    *string   `json:"externalApiId,omitempty" db:"external_api_id"`
	Title            string    `json:"title" db:"title"`
	Author           string    `json:"author" db:"author"`
	ISBN             *string   `json:"isbn,omitempty" db:"isbn"`
	ISBN13           *string   `json:"isbn13,omitempty" db:"isbn_13"`
	Publisher        *string   `json:"publisher,omitempty" db:"publisher"`
	PublishYear      *int      `json:"publishYear,omitempty" db:"publish_year"`
	PageCount        *int      `json:"pageCount,omitempty" db:"page_count"`
	Language         *string   `json:"language,omitempty" db:"language"`
	CoverURL         *string   `json:"coverUrl,omitempty" db:"cover_url"`
	CoverStoragePath *string   `json:"coverStoragePath,omitempty" db:"cover_storage_path"`
	Source           string    `json:"source" db:"source"`
	IsDefault        bool      `json:"isDefault" db:"is_default"`
	CreatedAt        time.Time `json:"createdAt" db:"created_at"`
}

type Log struct {
	ID               string     `json:"id" db:"id"`
	UserID           string     `json:"userId" db:"user_id"`
	BookID           string     `json:"bookId" db:"book_id"`
	Rating           float64    `json:"rating" db:"rating"`
	ReviewText       *string    `json:"reviewText" db:"review_text"`
	ReadDate         *time.Time `json:"readDate" db:"read_date"`
	IsReread         bool       `json:"isReread" db:"is_reread"`
	ContainsSpoilers bool       `json:"containsSpoilers" db:"contains_spoilers"`
	IsPrivate        bool       `json:"isPrivate" db:"is_private"`
	LikesCount       int        `json:"likesCount" db:"likes_count"`
	CreatedAt        time.Time  `json:"createdAt" db:"created_at"`
}

type ReadingSession struct {
	ID               string     `json:"id" db:"id"`
	UserID           string     `json:"userId" db:"user_id"`
	BookID           string     `json:"bookId" db:"book_id"`
	Status           string     `json:"status" db:"status"`
	CurrentPage      int        `json:"currentPage" db:"current_page"`
	TotalPages       *int       `json:"totalPages" db:"total_pages"`
	CurrentChapter   *int       `json:"currentChapter,omitempty" db:"current_chapter"`
	CompletedChapter *int       `json:"completedChapter,omitempty" db:"completed_chapter"`
	ProgressPercent  *float64   `json:"progressPercent,omitempty" db:"-"`
	StartedAt        *time.Time `json:"startedAt" db:"started_at"`
	FinishedAt       *time.Time `json:"finishedAt" db:"finished_at"`
	IsReread         bool       `json:"isReread" db:"is_reread"`
	CreatedAt        time.Time  `json:"createdAt" db:"created_at"`
	UpdatedAt        time.Time  `json:"updatedAt" db:"updated_at"`
}

type ReadingProgress struct {
	ID               string    `json:"id" db:"id"`
	SessionID        string    `json:"sessionId" db:"session_id"`
	UserID           string    `json:"userId" db:"user_id"`
	ProgressDate     time.Time `json:"date" db:"progress_date"`
	CurrentPage      int       `json:"currentPage" db:"current_page"`
	PagesRead        int       `json:"pagesRead" db:"pages_read"`
	CurrentChapter   *int      `json:"currentChapter,omitempty" db:"current_chapter"`
	CompletedChapter *int      `json:"completedChapter,omitempty" db:"completed_chapter"`
	Note             *string   `json:"note" db:"note"`
	CreatedAt        time.Time `json:"createdAt" db:"created_at"`
}

type ReadingSessionHistory struct {
	ID         string                 `json:"id" db:"id"`
	SessionID  string                 `json:"sessionId" db:"session_id"`
	EventType  string                 `json:"eventType" db:"event_type"`
	FromStatus *string                `json:"fromStatus" db:"from_status"`
	ToStatus   *string                `json:"toStatus" db:"to_status"`
	Details    map[string]interface{} `json:"details" db:"details"`
	CreatedAt  time.Time              `json:"createdAt" db:"created_at"`
}

type PrivateNote struct {
	ID               string             `json:"id" db:"id"`
	UserID           string             `json:"-" db:"user_id"`
	Username         string             `json:"username,omitempty" db:"-"`
	BookID           *string            `json:"bookId" db:"book_id"`
	ReadingSessionID *string            `json:"readingSessionId" db:"reading_session_id"`
	NoteType         string             `json:"noteType" db:"note_type"`
	PageNumber       *int               `json:"pageNumber,omitempty" db:"page_number"`
	Chapter          *int               `json:"chapter,omitempty" db:"chapter"`
	ProgressPercent  *float64           `json:"progressPercent,omitempty" db:"progress_percent"`
	ContainsSpoilers bool               `json:"containsSpoilers" db:"contains_spoilers"`
	SpoilerProtected bool               `json:"spoilerProtected,omitempty" db:"-"`
	SpoilerWarning   string             `json:"spoilerWarning,omitempty" db:"-"`
	ImageURL         *string            `json:"imageUrl,omitempty" db:"image_url"`
	ImageStoragePath *string            `json:"-" db:"image_storage_path"`
	Visibility       string             `json:"visibility" db:"visibility"`
	ShareSlug        *string            `json:"shareSlug,omitempty" db:"share_slug"`
	Content          string             `json:"content" db:"content"`
	IsPublished      bool               `json:"isPublished" db:"is_published"`
	PublishedAt      *time.Time         `json:"publishedAt" db:"published_at"`
	CreatedAt        time.Time          `json:"createdAt" db:"created_at"`
	UpdatedAt        time.Time          `json:"updatedAt" db:"updated_at"`
	LikesCount       int                `json:"likesCount,omitempty" db:"-"`
	CommentsCount    int                `json:"commentsCount,omitempty" db:"-"`
	LikedByMe        bool               `json:"likedByMe,omitempty" db:"-"`
	Tags             []PrivateNoteTag   `json:"tags,omitempty"`
	Quotes           []PrivateNoteQuote `json:"quotes,omitempty"`
}

type NoteComment struct {
	ID               string    `json:"id" db:"id"`
	NoteID           string    `json:"noteId" db:"note_id"`
	UserID           string    `json:"userId" db:"user_id"`
	Username         string    `json:"username" db:"username"`
	Content          string    `json:"content" db:"content"`
	HasSpoiler       bool      `json:"hasSpoiler" db:"has_spoiler"`
	SpoilerProtected bool      `json:"spoilerProtected,omitempty" db:"-"`
	SpoilerWarning   string    `json:"spoilerWarning,omitempty" db:"-"`
	CreatedAt        time.Time `json:"createdAt" db:"created_at"`
}

type PrivateNoteTag struct {
	ID        string    `json:"id" db:"id"`
	NoteID    string    `json:"noteId" db:"note_id"`
	Tag       string    `json:"tag" db:"tag"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

type PrivateNoteQuote struct {
	ID        string    `json:"id" db:"id"`
	NoteID    string    `json:"noteId" db:"note_id"`
	QuoteText string    `json:"quoteText" db:"quote_text"`
	Page      *int      `json:"page" db:"page"`
	Chapter   *string   `json:"chapter" db:"chapter"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
	UpdatedAt time.Time `json:"updatedAt" db:"updated_at"`
}

type Review struct {
	ID               string     `json:"id" db:"id"`
	UserID           string     `json:"-" db:"user_id"`
	Username         string     `json:"username,omitempty" db:"-"`
	BookID           string     `json:"bookId" db:"book_id"`
	ReadingSessionID *string    `json:"readingSessionId" db:"reading_session_id"`
	Rating           *float64   `json:"rating" db:"rating"`
	ReviewText       string     `json:"reviewText" db:"review_text"`
	ContainsSpoilers bool       `json:"containsSpoilers" db:"contains_spoilers"`
	Status           string     `json:"status" db:"status"`
	AllowComments    bool       `json:"allowComments" db:"allow_comments"`
	AllowLikes       bool       `json:"allowLikes" db:"allow_likes"`
	PublishedAt      *time.Time `json:"publishedAt" db:"published_at"`
	CreatedAt        time.Time  `json:"createdAt" db:"created_at"`
	UpdatedAt        time.Time  `json:"updatedAt" db:"updated_at"`
}

type ReviewHistory struct {
	ID        string                 `json:"id" db:"id"`
	ReviewID  string                 `json:"reviewId" db:"review_id"`
	Action    string                 `json:"action" db:"action"`
	Snapshot  map[string]interface{} `json:"snapshot" db:"snapshot"`
	CreatedAt time.Time              `json:"createdAt" db:"created_at"`
}

type ReadingGoal struct {
	ID          string    `json:"id" db:"id"`
	UserID      string    `json:"userId" db:"user_id"`
	Year        int       `json:"year" db:"goal_year"`
	Type        string    `json:"type" db:"goal_type"`
	Month       *int      `json:"month" db:"goal_month"`
	TargetBooks *int      `json:"targetBooks" db:"target_books"`
	TargetPages *int      `json:"targetPages" db:"target_pages"`
	CreatedAt   time.Time `json:"createdAt" db:"created_at"`
	UpdatedAt   time.Time `json:"updatedAt" db:"updated_at"`
}

type ReadingHistoryImport struct {
	ID            string                 `json:"id" db:"id"`
	Status        string                 `json:"status" db:"status"`
	TotalItems    int                    `json:"totalItems" db:"total_items"`
	ImportedItems int                    `json:"importedItems" db:"imported_items"`
	Result        map[string]interface{} `json:"result" db:"result"`
	CreatedAt     time.Time              `json:"createdAt" db:"created_at"`
	CompletedAt   *time.Time             `json:"completedAt" db:"completed_at"`
}

type Shelf struct {
	ID        string       `json:"id" db:"id"`
	UserID    string       `json:"userId" db:"user_id"`
	BookID    string       `json:"bookId" db:"book_id"`
	EditionID *string      `json:"editionId,omitempty" db:"edition_id"`
	Status    string       `json:"status" db:"status"`
	UpdatedAt time.Time    `json:"updatedAt" db:"updated_at"`
	Book      *Book        `json:"book,omitempty" db:"-"`
	Edition   *BookEdition `json:"edition,omitempty" db:"-"`
}

type List struct {
	ID          string    `json:"id" db:"id"`
	UserID      string    `json:"userId" db:"user_id"`
	Title       string    `json:"title" db:"title"`
	Description *string   `json:"description" db:"description"`
	IsPrivate   bool      `json:"isPrivate" db:"is_private"`
	CreatedAt   time.Time `json:"createdAt" db:"created_at"`
}

type ListItem struct {
	ListID   string  `json:"listId" db:"list_id"`
	BookID   string  `json:"bookId" db:"book_id"`
	Position int     `json:"position" db:"position"`
	Notes    *string `json:"notes" db:"notes"`
}

type Social struct {
	FollowerID  string    `json:"followerId" db:"follower_id"`
	FollowingID string    `json:"followingId" db:"following_id"`
	CreatedAt   time.Time `json:"createdAt" db:"created_at"`
}

type Comment struct {
	ID          string    `json:"id" db:"id"`
	UserID      string    `json:"userId" db:"user_id"`
	LogID       string    `json:"logId" db:"log_id"`
	CommentText string    `json:"commentText" db:"comment_text"`
	CreatedAt   time.Time `json:"createdAt" db:"created_at"`
}

type BookRatingSummary struct {
	AverageRating float64        `json:"averageRating"`
	RatingsCount  int            `json:"ratingsCount"`
	Histogram     map[string]int `json:"histogram"`
}

type YearStats struct {
	Year                int                `json:"year"`
	BooksRead           int                `json:"booksRead"`
	BooksReadDelta      int                `json:"booksReadDelta"`
	PagesRead           int                `json:"pagesRead"`
	PagesPerDay         float64            `json:"pagesPerDay"`
	CurrentStreakDays   int                `json:"currentStreakDays"`
	BestStreakDays      int                `json:"bestStreakDays"`
	GenresPercent       map[string]float64 `json:"genresPercent"`
	BooksPerMonth       map[string]int     `json:"booksPerMonth"`
	MostReadAuthor      string             `json:"mostReadAuthor"`
	MostReadAuthorBooks int                `json:"mostReadAuthorBooks"`
	MostReadAuthorPages int                `json:"mostReadAuthorPages"`
	NetworkWeekBooks    int                `json:"networkWeekBooks"`
	NetworkWeekPeople   int                `json:"networkWeekPeople"`
}

type BugReportAuthor struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName,omitempty"`
}

type BugReport struct {
	ID                    string                 `json:"id" db:"id"`
	UserID                *string                `json:"userId,omitempty" db:"user_id"`
	Author                *BugReportAuthor       `json:"user,omitempty" db:"-"`
	Title                 string                 `json:"title,omitempty" db:"title"`
	Description           string                 `json:"description" db:"description"`
	Category              string                 `json:"category" db:"category"`
	Severity              string                 `json:"severity,omitempty" db:"severity"`
	Status                string                 `json:"status" db:"status"`
	PageURL               *string                `json:"pageUrl,omitempty" db:"page_url"`
	AppVersion            *string                `json:"appVersion,omitempty" db:"app_version"`
	UserAgent             *string                `json:"userAgent,omitempty" db:"user_agent"`
	ScreenName            *string                `json:"screenName,omitempty" db:"screen_name"`
	StepsToReproduce      *string                `json:"stepsToReproduce,omitempty" db:"steps_to_reproduce"`
	ScreenshotURL         *string                `json:"screenshotUrl,omitempty" db:"screenshot_url"`
	ScreenshotStoragePath *string                `json:"-" db:"screenshot_storage_path"`
	ClientMetadata        map[string]interface{} `json:"clientMetadata,omitempty" db:"client_metadata"`
	CreatedAt             time.Time              `json:"createdAt" db:"created_at"`
	UpdatedAt             time.Time              `json:"updatedAt" db:"updated_at"`
}
