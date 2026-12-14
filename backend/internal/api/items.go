package api

import (
	"encoding/json"
	"errors"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

// MaxItemData is the largest accepted ciphertext for one item (64 KiB).
const MaxItemData = 64 * 1024

type itemResponse struct {
	ID        string     `json:"id"`
	Data      string     `json:"data"`
	Revision  int64      `json:"revision"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
	DeletedAt *time.Time `json:"deletedAt"`
	Purged    bool       `json:"purged"`
}

func toItem(it *store.VaultItem) itemResponse {
	return itemResponse{ID: it.ID, Data: it.Data, Revision: it.Revision, CreatedAt: it.CreatedAt,
		UpdatedAt: it.UpdatedAt, DeletedAt: it.DeletedAt, Purged: it.PurgedAt != nil}
}

func (s *server) itemRoutes(r fiber.Router) {
	r.Get("/sync", s.requireInit, s.sync)
	r.Put("/items/:id", s.requireInit, s.putItem)
	r.Delete("/items/:id", s.requireInit, s.deleteItem)
	r.Post("/items/:id/restore", s.requireInit, s.restoreItem)
}

func (s *server) requireInit(c fiber.Ctx) error {
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !u.Initialized() {
		return apiError(c, fiber.StatusConflict, "not_initialized")
	}
	return c.Next()
}

// bumpRevision increments the user's vault revision inside tx and returns it.
func bumpRevision(tx *gorm.DB, userID string) (int64, error) {
	if err := tx.Model(&store.User{}).Where("id = ?", userID).
		Update("vault_revision", gorm.Expr("vault_revision + 1")).Error; err != nil {
		return 0, err
	}
	var u store.User
	if err := tx.Select("vault_revision").First(&u, "id = ?", userID).Error; err != nil {
		return 0, err
	}
	return u.VaultRevision, nil
}

func (s *server) sync(c fiber.Ctx) error {
	since, err := strconv.ParseInt(c.Query("since", "0"), 10, 64)
	if err != nil || since < 0 {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	uid := auth.CurrentUser(c).ID
	var resp struct {
		Revision int64          `json:"revision"`
		Items    []itemResponse `json:"items"`
	}
	resp.Items = []itemResponse{}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var u store.User
		if err := tx.Select("vault_revision").First(&u, "id = ?", uid).Error; err != nil {
			return err
		}
		resp.Revision = u.VaultRevision
		var items []store.VaultItem
		if err := tx.Where("user_id = ? AND revision > ? AND revision <= ?", uid, since, u.VaultRevision).
			Order("revision").Find(&items).Error; err != nil {
			return err
		}
		for i := range items {
			resp.Items = append(resp.Items, toItem(&items[i]))
		}
		return nil
	})
	if err != nil {
		return err
	}
	return c.JSON(resp)
}

var (
	errConflict  = errors.New("conflict")
	errItemLimit = errors.New("item limit")
)

func validID(id string) bool {
	u, err := uuid.Parse(id)
	return err == nil && len(id) == 36 && u.String() == id
}

func (s *server) putItem(c fiber.Ctx) error {
	id := c.Params("id")
	if !validID(id) {
		return apiError(c, fiber.StatusBadRequest, "invalid_id")
	}
	var req struct {
		Data         string `json:"data"`
		BaseRevision *int64 `json:"baseRevision"`
	}
	if err := json.Unmarshal(c.Body(), &req); err != nil || req.BaseRevision == nil {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	if len(req.Data) > MaxItemData {
		return apiError(c, fiber.StatusRequestEntityTooLarge, "item_too_large")
	}
	if req.Data == "" {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	uid := auth.CurrentUser(c).ID
	now := s.now()
	var out, current store.VaultItem
	err := s.db.Transaction(func(tx *gorm.DB) error {
		// Bump first: it locks the user row, so the read below cannot be stale
		// (on MySQL a plain SELECT before the lock would let two writers with
		// the same base both pass). A conflict rolls the bump back.
		rev, err := bumpRevision(tx, uid)
		if err != nil {
			return err
		}
		err = tx.First(&current, "user_id = ? AND id = ?", uid, id).Error
		exists := err == nil
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if (!exists && *req.BaseRevision != 0) ||
			(exists && (current.Revision != *req.BaseRevision || current.PurgedAt != nil)) {
			return errConflict
		}
		if exists {
			out = current
			out.Data, out.Revision, out.UpdatedAt = req.Data, rev, now
			return tx.Save(&out).Error
		}
		if s.maxItems > 0 { // counted under the user-row lock taken by bumpRevision
			var n int64
			if err := tx.Model(&store.VaultItem{}).Where("user_id = ? AND purged_at IS NULL", uid).Count(&n).Error; err != nil {
				return err
			}
			if n >= int64(s.maxItems) {
				return errItemLimit
			}
		}
		out = store.VaultItem{UserID: uid, ID: id, Data: req.Data, Revision: rev, CreatedAt: now, UpdatedAt: now}
		return tx.Create(&out).Error
	})
	if errors.Is(err, errItemLimit) {
		return apiError(c, fiber.StatusForbidden, "item_limit")
	}
	if errors.Is(err, errConflict) {
		body := fiber.Map{"error": "conflict"}
		if current.ID != "" {
			body["item"] = toItem(&current)
		}
		return c.Status(fiber.StatusConflict).JSON(body)
	}
	if err != nil {
		return err
	}
	return c.JSON(toItem(&out))
}

// mutate loads an item, lets fn change it (returning an error code to
// abort), bumps the revision and saves it.
func (s *server) mutate(c fiber.Ctx, fn func(it *store.VaultItem) (string, bool)) error {
	id := c.Params("id")
	if !validID(id) {
		return apiError(c, fiber.StatusBadRequest, "invalid_id")
	}
	uid := auth.CurrentUser(c).ID
	var it store.VaultItem
	var code string
	errNoChange := errors.New("no change")
	err := s.db.Transaction(func(tx *gorm.DB) error {
		rev, err := bumpRevision(tx, uid) // lock before reading; see putItem
		if err != nil {
			return err
		}
		if err := tx.First(&it, "user_id = ? AND id = ?", uid, id).Error; err != nil {
			return err
		}
		var changed bool
		if code, changed = fn(&it); code != "" || !changed {
			return errNoChange // roll the bump back
		}
		it.Revision, it.UpdatedAt = rev, s.now()
		return tx.Save(&it).Error
	})
	if errors.Is(err, errNoChange) {
		err = nil
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return apiError(c, fiber.StatusNotFound, "not_found")
	}
	if err != nil {
		return err
	}
	if code != "" {
		return apiError(c, fiber.StatusConflict, code)
	}
	return c.JSON(toItem(&it))
}

func (s *server) deleteItem(c fiber.Ctx) error {
	purge := c.Query("purge") == "1"
	now := s.now()
	return s.mutate(c, func(it *store.VaultItem) (string, bool) {
		if purge {
			if it.DeletedAt == nil {
				return "not_in_trash", false
			}
			if it.PurgedAt != nil {
				return "", false
			}
			it.Data, it.PurgedAt = "", &now
			return "", true
		}
		if it.DeletedAt != nil {
			return "", false
		}
		it.DeletedAt = &now
		return "", true
	})
}

func (s *server) restoreItem(c fiber.Ctx) error {
	return s.mutate(c, func(it *store.VaultItem) (string, bool) {
		if it.PurgedAt != nil {
			return "purged", false
		}
		if it.DeletedAt == nil {
			return "", false
		}
		it.DeletedAt = nil
		return "", true
	})
}
