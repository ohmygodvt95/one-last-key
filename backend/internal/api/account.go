package api

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"regexp"

	"github.com/gofiber/fiber/v3"
	"gorm.io/gorm"

	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

type kdfParams struct {
	Salt        string `json:"salt"`
	MemoryKiB   int    `json:"memoryKiB"`
	Iterations  int    `json:"iterations"`
	Parallelism int    `json:"parallelism"`
}

func (k *kdfParams) valid() bool {
	return k != nil && k.Salt != "" && len(k.Salt) <= 64 &&
		k.MemoryKiB >= 16*1024 && k.MemoryKiB <= 4*1024*1024 &&
		k.Iterations >= 1 && k.Iterations <= 100 &&
		k.Parallelism >= 1 && k.Parallelism <= 64
}

type accountResponse struct {
	ID                        string     `json:"id"`
	Email                     string     `json:"email"`
	Initialized               bool       `json:"initialized"`
	KDF                       *kdfParams `json:"kdf"`
	ProtectedVaultKey         string     `json:"protectedVaultKey"`
	RecoveryProtectedVaultKey string     `json:"recoveryProtectedVaultKey"`
	KeyRevision               int64      `json:"keyRevision"`
	RecoveryTotp              bool       `json:"recoveryTotp"`
}

func toAccount(u *store.User) accountResponse {
	r := accountResponse{
		ID: u.ID, Email: u.Email, Initialized: u.Initialized(),
		ProtectedVaultKey: u.ProtectedVaultKey, RecoveryProtectedVaultKey: u.RecoveryProtectedVaultKey,
		KeyRevision: u.KeyRevision, RecoveryTotp: u.TOTPSecret != "",
	}
	if u.Initialized() {
		var k kdfParams
		if json.Unmarshal([]byte(u.KDFParams), &k) == nil {
			k.Salt = u.KDFSalt
			r.KDF = &k
		}
	}
	return r
}

var hexHash = regexp.MustCompile(`^[0-9a-f]{64}$`)

const maxWrappedKey = 1024

func validWrapped(s string) bool { return s != "" && len(s) <= maxWrappedKey }

func (s *server) accountRoutes(r fiber.Router) {
	r.Get("/account", s.getAccount)
	r.Post("/account/setup", s.setupAccount)
	r.Put("/account/keys", s.changeKeys)
	r.Put("/account/keys/device", s.changeKeysWithDevice)
	r.Post("/account/recovery-totp/setup", s.recoveryTotpSetup)
	r.Post("/account/recovery-totp/confirm", s.recoveryTotpConfirm)
	r.Delete("/account/recovery-totp", s.recoveryTotpDisable)
	r.Delete("/account", s.deleteAccount)
}

func (s *server) reload(c fiber.Ctx) (*store.User, error) {
	var u store.User
	err := s.db.First(&u, "id = ?", auth.CurrentUser(c).ID).Error
	return &u, err
}

func (s *server) getAccount(c fiber.Ctx) error {
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	return c.JSON(toAccount(u))
}

type setupRequest struct {
	KDF                       *kdfParams `json:"kdf"`
	ProtectedVaultKey         string     `json:"protectedVaultKey"`
	RecoveryProtectedVaultKey string     `json:"recoveryProtectedVaultKey"`
	MasterProofHash           string     `json:"masterProofHash"`
	RecoveryProofHash         string     `json:"recoveryProofHash"`
}

func (s *server) setupAccount(c fiber.Ctx) error {
	var req setupRequest
	if err := json.Unmarshal(c.Body(), &req); err != nil || !req.KDF.valid() ||
		!validWrapped(req.ProtectedVaultKey) || !validWrapped(req.RecoveryProtectedVaultKey) ||
		!hexHash.MatchString(req.MasterProofHash) || !hexHash.MatchString(req.RecoveryProofHash) {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	params, _ := json.Marshal(kdfParams{MemoryKiB: req.KDF.MemoryKiB, Iterations: req.KDF.Iterations, Parallelism: req.KDF.Parallelism})
	res := s.db.Model(&store.User{}).
		Where("id = ? AND protected_vault_key = ''", auth.CurrentUser(c).ID).
		Updates(map[string]any{
			"kdf_salt": req.KDF.Salt, "kdf_params": string(params),
			"protected_vault_key": req.ProtectedVaultKey, "recovery_protected_vault_key": req.RecoveryProtectedVaultKey,
			"master_proof_hash": req.MasterProofHash, "recovery_proof_hash": req.RecoveryProofHash,
			"key_revision": 1, "updated_at": s.now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apiError(c, fiber.StatusConflict, "already_initialized")
	}
	return s.getAccount(c)
}

// checkProof verifies a base64url proof against either stored proof hash in
// constant time.
func checkProof(u *store.User, proof string) bool {
	if !u.Initialized() {
		return false
	}
	m := matchProof(proof, u.MasterProofHash)
	r := matchProof(proof, u.RecoveryProofHash)
	return m || r
}

// matchProof reports, in constant time, whether a base64url proof hashes to hash.
func matchProof(proof, hash string) bool {
	raw, err := base64.RawURLEncoding.DecodeString(proof)
	if err != nil || len(raw) != 32 || hash == "" {
		return false
	}
	sum := sha256.Sum256(raw)
	return subtle.ConstantTimeCompare([]byte(hex.EncodeToString(sum[:])), []byte(hash)) == 1
}

type changeKeysRequest struct {
	Proof                     string     `json:"proof"`
	KeyRevision               int64      `json:"keyRevision"`
	KDF                       *kdfParams `json:"kdf"`
	ProtectedVaultKey         string     `json:"protectedVaultKey"`
	MasterProofHash           string     `json:"masterProofHash"`
	RecoveryProtectedVaultKey string     `json:"recoveryProtectedVaultKey"`
	RecoveryProofHash         string     `json:"recoveryProofHash"`
}

func (s *server) changeKeys(c fiber.Ctx) error {
	var req changeKeysRequest
	if err := json.Unmarshal(c.Body(), &req); err != nil || !req.KDF.valid() ||
		!validWrapped(req.ProtectedVaultKey) || !hexHash.MatchString(req.MasterProofHash) ||
		(req.RecoveryProtectedVaultKey == "") != (req.RecoveryProofHash == "") ||
		(req.RecoveryProtectedVaultKey != "" && (!validWrapped(req.RecoveryProtectedVaultKey) || !hexHash.MatchString(req.RecoveryProofHash))) {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !checkProof(u, req.Proof) {
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	params, _ := json.Marshal(kdfParams{MemoryKiB: req.KDF.MemoryKiB, Iterations: req.KDF.Iterations, Parallelism: req.KDF.Parallelism})
	updates := map[string]any{
		"kdf_salt": req.KDF.Salt, "kdf_params": string(params),
		"protected_vault_key": req.ProtectedVaultKey, "master_proof_hash": req.MasterProofHash,
		"key_revision": gorm.Expr("key_revision + 1"), "updated_at": s.now(),
	}
	if req.RecoveryProtectedVaultKey != "" {
		updates["recovery_protected_vault_key"] = req.RecoveryProtectedVaultKey
		updates["recovery_proof_hash"] = req.RecoveryProofHash
	}
	res := s.db.Model(&store.User{}).Where("id = ? AND key_revision = ?", u.ID, req.KeyRevision).Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apiError(c, fiber.StatusConflict, "key_revision_mismatch")
	}
	return s.getAccount(c)
}

func (s *server) deleteAccount(c fiber.Ctx) error {
	var req struct {
		Proof string `json:"proof"`
	}
	_ = json.Unmarshal(c.Body(), &req)
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !checkProof(u, req.Proof) {
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", u.ID).Delete(&store.VaultItem{}).Error; err != nil {
			return err
		}
		return tx.Delete(&store.User{}, "id = ?", u.ID).Error
	})
	if err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}
