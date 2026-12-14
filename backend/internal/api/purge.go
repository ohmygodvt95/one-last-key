package api

import (
	"errors"
	"time"

	"gorm.io/gorm"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

// TrashRetention is how long a deleted item keeps its ciphertext.
const TrashRetention = 30 * 24 * time.Hour

// PurgeTrash erases the ciphertext of items deleted more than TrashRetention
// before now, leaving a tombstone, and returns how many were purged.
func PurgeTrash(db *gorm.DB, now time.Time) (int64, error) {
	cutoff := now.Add(-TrashRetention)
	var due []store.VaultItem
	if err := db.Select("user_id", "id").
		Where("deleted_at IS NOT NULL AND deleted_at < ? AND purged_at IS NULL", cutoff).
		Find(&due).Error; err != nil {
		return 0, err
	}
	var n int64
	for _, it := range due {
		purged, err := purgeItem(db, it.UserID, it.ID, cutoff, now)
		if err != nil {
			return n, err
		}
		if purged {
			n++
		}
	}
	return n, nil
}

var errNotDue = errors.New("not due")

// purgeItem purges one item if it is still due when re-checked under the user
// lock (it may have been restored or purged since it was listed).
func purgeItem(db *gorm.DB, userID, id string, cutoff, now time.Time) (bool, error) {
	err := db.Transaction(func(tx *gorm.DB) error {
		rev, err := bumpRevision(tx, userID)
		if err != nil {
			return err
		}
		res := tx.Model(&store.VaultItem{}).
			Where("user_id = ? AND id = ? AND purged_at IS NULL AND deleted_at IS NOT NULL AND deleted_at < ?", userID, id, cutoff).
			Updates(map[string]any{"data": "", "purged_at": now, "revision": rev, "updated_at": now})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errNotDue // roll the bump back
		}
		return nil
	})
	if errors.Is(err, errNotDue) {
		return false, nil
	}
	return err == nil, err
}
