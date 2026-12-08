// Package store holds the database models and connection setup.
package store

import "time"

// User is one vault owner. Only ciphertext and wrapped keys are stored.
type User struct {
	ID                        string `gorm:"primaryKey;size:36"`
	OIDCSubject               string `gorm:"column:oidc_subject;uniqueIndex;size:255;not null"`
	Email                     string `gorm:"size:320"`
	KDFSalt                   string `gorm:"column:kdf_salt;size:64"`
	KDFParams                 string `gorm:"column:kdf_params;size:255"`
	ProtectedVaultKey         string `gorm:"type:text"`
	RecoveryProtectedVaultKey string `gorm:"type:text"`
	MasterProofHash           string `gorm:"size:64"`
	RecoveryProofHash         string `gorm:"size:64"`
	KeyRevision               int64  `gorm:"not null;default:0"`
	VaultRevision             int64  `gorm:"not null;default:0"`
	// The recovery authenticator (internal/totp): a gate before a still-unlocked device may set a
	// new master password. VaultProofHash is SHA-256 of a proof derived from the vault key; it
	// lets such a device show it holds the key without ever sending it.
	TOTPSecret        string     `gorm:"column:totp_secret;size:64"`
	TOTPPendingSecret string     `gorm:"column:totp_pending_secret;size:64"`
	TOTPLastStep      int64      `gorm:"column:totp_last_step;not null;default:0"`
	TOTPFailures      int        `gorm:"column:totp_failures;not null;default:0"`
	TOTPLockedUntil   *time.Time `gorm:"column:totp_locked_until"`
	VaultProofHash    string     `gorm:"size:64"`
	CreatedAt                 time.Time
	UpdatedAt                 time.Time
}

// Initialized reports whether the user has completed vault setup.
func (u *User) Initialized() bool { return u.ProtectedVaultKey != "" }

// VaultItem is one encrypted vault entry, keyed by (UserID, ID).
type VaultItem struct {
	UserID    string     `gorm:"primaryKey;size:36"`
	ID        string     `gorm:"primaryKey;size:36"`
	Data      string     `gorm:"type:mediumtext"`
	Revision  int64      `gorm:"index;not null"`
	CreatedAt time.Time  `gorm:"not null"`
	UpdatedAt time.Time  `gorm:"not null"`
	DeletedAt *time.Time `gorm:"index"`
	PurgedAt  *time.Time
}
