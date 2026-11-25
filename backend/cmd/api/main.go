package main

import (
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/ohmygodvt95/my-password/backend/internal/api"
	"github.com/ohmygodvt95/my-password/backend/internal/auth"
	"github.com/ohmygodvt95/my-password/backend/internal/config"
	"github.com/ohmygodvt95/my-password/backend/internal/store"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	if cfg.DBDriver == "sqlite" && strings.HasPrefix(cfg.DBDSN, "file:data/") {
		_ = os.MkdirAll(filepath.Join("data"), 0o700)
	}
	db, err := store.Open(cfg.DBDriver, cfg.DBDSN)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	if cfg.OIDCIssuer == "" {
		log.Fatal("OIDC_ISSUER is required")
	}
	authMW, err := auth.New(auth.Config{
		Issuer: cfg.OIDCIssuer, JWKSURL: cfg.OIDCJWKSURL, Audience: cfg.OIDCAudience,
		AllowedEmails: cfg.AllowedEmails,
	}, db)
	if err != nil {
		log.Fatalf("auth: %v", err)
	}
	app := api.NewApp(api.Deps{DB: db, Auth: authMW, CORSOrigins: cfg.CORSOrigins})
	log.Fatal(app.Listen(":" + cfg.Port))
}
