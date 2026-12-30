// CLI seguro de backfill de metadados de livros (autor, capa espelhada e edições padrão).
//
// Uso:
//
//	go run ./cmd/backfill -dry-run=true -limit=100
//	go run ./cmd/backfill -dry-run=false -limit=50
package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"lume_api/internal/config"
	"lume_api/internal/database"
	"lume_api/internal/repositories"
	"lume_api/internal/services"
)

func main() {
	limit := flag.Int("limit", 50, "quantidade máxima de livros analisados no lote")
	dryRun := flag.Bool("dry-run", true, "quando true, apenas lista a contagem sem modificar registros")
	flag.Parse()

	cfg := config.Load()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	tctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	pool, err := database.NewPool(tctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("falha ao conectar no banco: %v", err)
	}
	defer pool.Close()

	bookRepo := repositories.NewBookRepository(pool)
	storageSvc := services.NewSupabaseStorageService(cfg.SupabaseURL, cfg.SupabaseServiceRoleKey, cfg.SupabaseCoversBucket, cfg.SupabaseNotesBucket).
		WithUserMedia(cfg.SupabaseUserMediaBucket, cfg.PublicBaseURL)
	booksSvc := services.NewBookService(bookRepo, cfg.OpenLibraryURL, cfg.GoogleBooksURL, cfg.GoogleBooksAPIKey).
		WithStorage(storageSvc)

	report := booksSvc.BackfillBooksMetadata(tctx, *limit, *dryRun)
	log.Printf(
		"backfill concluído (dryRun=%v): scanned=%d healedAuthors=%d healedCovers=%d editionsCreated=%d",
		*dryRun, report.Scanned, report.HealedAuthors, report.HealedCovers, report.EditionsCreated,
	)
}
