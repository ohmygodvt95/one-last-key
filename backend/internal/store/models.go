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
