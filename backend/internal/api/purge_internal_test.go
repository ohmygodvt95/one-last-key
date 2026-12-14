package api

import (
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

// An item restored after PurgeTrash listed it must not be purged.
func TestPurgeItemSkipsRestoredItem(t *testing.T) {
	db, err := store.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	db.Create(&store.User{ID: "u", OIDCSubject: "s", VaultRevision: 1})
	db.Create(&store.VaultItem{UserID: "u", ID: "i", Data: "v1.keep.me", Revision: 1, CreatedAt: now, UpdatedAt: now}) // deleted_at NULL: restored
	purged, err := purgeItem(db, "u", "i", now.Add(-TrashRetention), now)
	if err != nil || purged {
		t.Fatalf("purged=%v err=%v", purged, err)
	}
	var it store.VaultItem
	db.First(&it, "id = ?", "i")
	var u store.User
	db.First(&u, "id = ?", "u")
	if it.Data != "v1.keep.me" || it.PurgedAt != nil || u.VaultRevision != 1 {
		t.Fatalf("item=%+v rev=%d", it, u.VaultRevision)
	}
}
