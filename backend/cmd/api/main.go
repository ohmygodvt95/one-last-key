package main

import (
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/config"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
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
	app := api.NewApp(api.Deps{
		DB: db, Auth: authMW, CORSOrigins: cfg.CORSOrigins, TrustedProxies: cfg.TrustedProxies,
		MaxItemsPerUser: cfg.MaxItemsPerUser,
		Public: api.PublicConfig{
			OIDCIssuer: cfg.OIDCPublicIssuer, ExtensionClientID: cfg.OIDCExtensionClientID,
			WebURL: cfg.PublicWebURL, WebClientID: cfg.OIDCWebClientID, GoogleLogin: cfg.GoogleLogin,
			GTMID: cfg.GTMID,
		},
	})
	go func() {
		for {
			if n, err := api.PurgeTrash(db, time.Now()); err != nil {
				log.Printf("purge trash: %v", err)
			} else if n > 0 {
				log.Printf("purged %d trashed items", n)
			}
			time.Sleep(time.Hour)
		}
	}()
	log.Fatal(app.Listen(":" + cfg.Port))
}
