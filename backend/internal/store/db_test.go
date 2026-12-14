package store_test

import (
	"testing"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

func TestOpenSQLiteMigrates(t *testing.T) {
	db, err := store.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	if !db.Migrator().HasTable(&store.VaultItem{}) || !db.Migrator().HasTable(&store.User{}) {
		t.Fatal("tables not migrated")
	}
}

func TestOpenRejectsUnknownDriver(t *testing.T) {
	if _, err := store.Open("postgres", "x"); err == nil {
		t.Fatal("expected error")
	}
}
