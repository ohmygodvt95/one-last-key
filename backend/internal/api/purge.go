package api

import (
	"time"

	"gorm.io/gorm"

	"github.com/ohmygodvt95/my-password/backend/internal/store"
)

// TrashRetention is how long a deleted item keeps its ciphertext.
const TrashRetention = 30 * 24 * time.Hour

// PurgeTrash erases the ciphertext of items deleted more than TrashRetention
// before now, leaving a tombstone, and returns how many were purged.
func PurgeTrash(db *gorm.DB, now time.Time) (int64, error) {
	var due []store.VaultItem
	if err := db.Where("deleted_at IS NOT NULL AND deleted_at < ? AND purged_at IS NULL", now.Add(-TrashRetention)).
		Find(&due).Error; err != nil {
		return 0, err
	}
	var n int64
	for i := range due {
		it := due[i]
		err := db.Transaction(func(tx *gorm.DB) error {
			rev, err := bumpRevision(tx, it.UserID)
			if err != nil {
				return err
			}
			res := tx.Model(&store.VaultItem{}).
				Where("user_id = ? AND id = ? AND purged_at IS NULL", it.UserID, it.ID).
				Updates(map[string]any{"data": "", "purged_at": now, "revision": rev, "updated_at": now})
			n += res.RowsAffected
			return res.Error
		})
		if err != nil {
			return n, err
		}
	}
	return n, nil
}
