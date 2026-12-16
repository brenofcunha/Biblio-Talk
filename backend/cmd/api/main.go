package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"lume_api/internal/async"
	"lume_api/internal/config"
	"lume_api/internal/database"
	"lume_api/internal/handlers"
	"lume_api/internal/repositories"
	"lume_api/internal/router"
	"lume_api/internal/services"
)

func main() {
	cfg := config.Load()
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := database.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("erro ao conectar no banco", "err", err)
		os.Exit(1)
	}
	defer db.Close()

	if err := database.RunMigrations(ctx, db, os.DirFS("migrations"), database.DirectionUp, 0); err != nil {
		logger.Error("erro ao executar migrations", "err", err)
		os.Exit(1)
	}

	userRepo := repositories.NewUserRepository(db)
	authRepo := repositories.NewAuthRepository(db)
	bookRepo := repositories.NewBookRepository(db)
	logRepo := repositories.NewLogRepository(db)
	shelfRepo := repositories.NewShelfRepository(db)
	listRepo := repositories.NewListRepository(db)
	feedRepo := repositories.NewFeedRepository(db)
	statsRepo := repositories.NewStatsRepository(db)
	diaryRepo := repositories.NewDiaryRepository(db)
	recRepo := repositories.NewRecommendationRepository(db)
	bugRepo := repositories.NewBugReportRepository(db)

	statsPool := async.NewStatsWorkerPool(statsRepo, logger, 4, 200)
	defer statsPool.Shutdown()

	mailer := services.NewSMTPMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUsername, cfg.SMTPPassword, cfg.SMTPFrom)
	storageSvc := services.NewSupabaseStorageService(cfg.SupabaseURL, cfg.SupabaseServiceRoleKey, cfg.SupabaseCoversBucket, cfg.SupabaseNotesBucket).
		WithUserMedia(cfg.SupabaseUserMediaBucket, cfg.PublicBaseURL)
	authSvc := services.NewAuthService(userRepo, authRepo, mailer, cfg.JWTSecret, cfg.JWTExpiration, cfg.RefreshTokenExpiration, cfg.FrontendURL)
	usersSvc := services.NewUserService(userRepo, statsRepo).WithStorage(storageSvc)
	booksSvc := services.NewBookService(bookRepo, cfg.OpenLibraryURL, cfg.GoogleBooksURL, cfg.GoogleBooksAPIKey).WithStorage(storageSvc)
	logsSvc := services.NewLogService(db, logRepo, shelfRepo, userRepo, statsPool)
	shelfSvc := services.NewShelfService(shelfRepo)
	listSvc := services.NewListService(listRepo)
	feedSvc := services.NewFeedService(feedRepo)
	statsSvc := services.NewStatsService(statsRepo)
	diarySvc := services.NewDiaryService(diaryRepo).WithStorage(storageSvc)
	recSvc := services.NewRecommendationService(recRepo)
	bugSvc := services.NewBugReportService(bugRepo, storageSvc)

	h := handlers.New(cfg, db, userRepo, authSvc, usersSvc, booksSvc, logsSvc, shelfSvc, listSvc, feedSvc, statsSvc, diarySvc).
		WithRecommendations(recSvc).
		WithBugReports(bugSvc)
	app := router.Build(cfg, h, logger)

	// Background backfill on startup: heal and mirror missing/external book covers into Storage
	go func() {
		backfillCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
		defer cancel()
		if healed := booksSvc.BackfillMissingCovers(backfillCtx, 50); healed > 0 {
			logger.Info("capas de livros espelhadas/corrigidas no startup", "count", healed)
		}
	}()

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = app.ShutdownWithContext(shutdownCtx)
	}()

	logger.Info("API Lume iniciada", "port", cfg.Port)
	if err := app.Listen(":" + cfg.Port); err != nil {
		logger.Error("erro ao iniciar servidor", "err", err)
		os.Exit(1)
	}
}
