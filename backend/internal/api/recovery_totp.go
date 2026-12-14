package api

import (
	"encoding/json"
	"time"

	"github.com/gofiber/fiber/v3"
	"gorm.io/gorm"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
	"github.com/ohmygodvt95/one-last-key/backend/internal/totp"
)

// The recovery authenticator. A device that still holds the vault key (an unlocked extension) may
// set a new master password after a code from the user's authenticator app. The server never
// holds anything that opens the vault: the device proves it has the vault key with a proof whose
// hash was registered when the authenticator was turned on (with the master password).

const (
	totpMaxFailures = 5
	totpLockFor     = 15 * time.Minute
)

type proofOnly struct {
	Proof string `json:"proof"`
}

// recoveryTotpSetup starts turning the authenticator on: a new secret, kept pending until a code
// from it is confirmed.
func (s *server) recoveryTotpSetup(c fiber.Ctx) error {
	var req proofOnly
	if err := json.Unmarshal(c.Body(), &req); err != nil {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !checkProof(u, req.Proof) {
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	secret, err := totp.NewSecret()
	if err != nil {
		return err
	}
	if err := s.db.Model(&store.User{}).Where("id = ?", u.ID).Updates(map[string]any{"totp_pending_secret": secret, "updated_at": s.now()}).Error; err != nil {
		return err
	}
	return c.JSON(fiber.Map{"secret": secret, "uri": totp.URI(secret, u.Email)})
}

type confirmTotpRequest struct {
	Proof          string `json:"proof"`
	Code           string `json:"code"`
	VaultProofHash string `json:"vaultProofHash"`
}

// recoveryTotpConfirm turns the authenticator on once a code from the pending secret is right,
// and registers the hash of the vault-key proof.
func (s *server) recoveryTotpConfirm(c fiber.Ctx) error {
	var req confirmTotpRequest
	if err := json.Unmarshal(c.Body(), &req); err != nil || !hexHash.MatchString(req.VaultProofHash) {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !checkProof(u, req.Proof) {
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	if u.TOTPPendingSecret == "" {
		return apiError(c, fiber.StatusConflict, "totp_not_pending")
	}
	step, ok := totp.Match(u.TOTPPendingSecret, req.Code, s.now(), 0)
	if !ok {
		return apiError(c, fiber.StatusForbidden, "invalid_code")
	}
	if err := s.db.Model(&store.User{}).Where("id = ?", u.ID).Updates(map[string]any{
		"totp_secret": u.TOTPPendingSecret, "totp_pending_secret": "", "totp_last_step": step,
		"totp_failures": 0, "totp_locked_until": nil, "vault_proof_hash": req.VaultProofHash, "updated_at": s.now(),
	}).Error; err != nil {
		return err
	}
	return s.getAccount(c)
}

func (s *server) recoveryTotpDisable(c fiber.Ctx) error {
	var req proofOnly
	if err := json.Unmarshal(c.Body(), &req); err != nil {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !checkProof(u, req.Proof) {
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	if err := s.db.Model(&store.User{}).Where("id = ?", u.ID).Updates(map[string]any{
		"totp_secret": "", "totp_pending_secret": "", "totp_last_step": 0, "totp_failures": 0, "totp_locked_until": nil, "updated_at": s.now(),
	}).Error; err != nil {
		return err
	}
	return s.getAccount(c)
}

type deviceKeysRequest struct {
	VaultProof        string     `json:"vaultProof"`
	Code              string     `json:"code"`
	KeyRevision       int64      `json:"keyRevision"`
	KDF               *kdfParams `json:"kdf"`
	ProtectedVaultKey string     `json:"protectedVaultKey"`
	MasterProofHash   string     `json:"masterProofHash"`
}

// changeKeysWithDevice sets a new master password from a device that holds the vault key. Order:
// lock, then code, then proof, so nothing about the proof is learned without a right code. A
// wrong code or proof counts towards the lock; the recovery wrap is left as it is.
func (s *server) changeKeysWithDevice(c fiber.Ctx) error {
	var req deviceKeysRequest
	if err := json.Unmarshal(c.Body(), &req); err != nil || !req.KDF.valid() ||
		!validWrapped(req.ProtectedVaultKey) || !hexHash.MatchString(req.MasterProofHash) {
		return apiError(c, fiber.StatusBadRequest, "invalid_request")
	}
	u, err := s.reload(c)
	if err != nil {
		return err
	}
	if !u.Initialized() || u.TOTPSecret == "" || u.VaultProofHash == "" {
		return apiError(c, fiber.StatusConflict, "totp_not_enabled")
	}
	now := s.now()
	if u.TOTPLockedUntil != nil && now.Before(*u.TOTPLockedUntil) {
		return apiError(c, fiber.StatusLocked, "totp_locked")
	}
	step, ok := totp.Match(u.TOTPSecret, req.Code, now, u.TOTPLastStep)
	if !ok {
		if err := s.totpFailed(u, now); err != nil {
			return err
		}
		return apiError(c, fiber.StatusForbidden, "invalid_code")
	}
	if !matchProof(req.VaultProof, u.VaultProofHash) {
		if err := s.totpFailed(u, now); err != nil {
			return err
		}
		return apiError(c, fiber.StatusForbidden, "invalid_proof")
	}
	params, _ := json.Marshal(kdfParams{MemoryKiB: req.KDF.MemoryKiB, Iterations: req.KDF.Iterations, Parallelism: req.KDF.Parallelism})
	res := s.db.Model(&store.User{}).Where("id = ? AND key_revision = ? AND totp_last_step < ?", u.ID, req.KeyRevision, step).Updates(map[string]any{
		"kdf_salt": req.KDF.Salt, "kdf_params": string(params),
		"protected_vault_key": req.ProtectedVaultKey, "master_proof_hash": req.MasterProofHash,
		"key_revision": gorm.Expr("key_revision + 1"), "totp_last_step": step, "totp_failures": 0, "totp_locked_until": nil,
		"updated_at": now,
	})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return apiError(c, fiber.StatusConflict, "key_revision_mismatch")
	}
	return s.getAccount(c)
}

// totpFailed counts a wrong code or proof; the fifth locks the device path for a while.
func (s *server) totpFailed(u *store.User, now time.Time) error {
	if u.TOTPFailures+1 >= totpMaxFailures {
		until := now.Add(totpLockFor)
		return s.db.Model(&store.User{}).Where("id = ?", u.ID).Updates(map[string]any{"totp_failures": 0, "totp_locked_until": &until}).Error
	}
	return s.db.Model(&store.User{}).Where("id = ?", u.ID).Update("totp_failures", gorm.Expr("totp_failures + 1")).Error
}
