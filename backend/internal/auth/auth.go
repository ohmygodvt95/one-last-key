// Package auth verifies Keycloak-issued access tokens and loads the caller.
package auth

import (
	"errors"
	"strings"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/gofiber/fiber/v3"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

type Config struct {
	Issuer        string
	JWKSURL       string
	Audience      string
	AllowedEmails []string
	// Keyfunc overrides JWKS fetching (tests).
	Keyfunc jwt.Keyfunc
}

const userKey = "auth.user"

// New returns middleware that requires a valid bearer token and stores the
// matching store.User (created on first sight) in the request context.
func New(cfg Config, db *gorm.DB) (fiber.Handler, error) {
	kf := cfg.Keyfunc
	if kf == nil {
		if cfg.JWKSURL == "" {
			return nil, errors.New("auth: JWKS URL required")
		}
		k, err := keyfunc.NewDefault([]string{cfg.JWKSURL})
		if err != nil {
			return nil, err
		}
		kf = k.Keyfunc
	}
	allowed := map[string]bool{}
	for _, e := range cfg.AllowedEmails {
		allowed[strings.ToLower(strings.TrimSpace(e))] = true
	}
	parser := jwt.NewParser(
		jwt.WithIssuer(cfg.Issuer),
		jwt.WithAudience(cfg.Audience),
		jwt.WithExpirationRequired(),
		jwt.WithValidMethods([]string{"RS256", "RS384", "RS512", "ES256", "ES384", "PS256"}),
	)

	return func(c fiber.Ctx) error {
		raw, ok := strings.CutPrefix(c.Get("Authorization"), "Bearer ")
		if !ok || raw == "" {
			return unauthorized(c)
		}
		claims := jwt.MapClaims{}
		if _, err := parser.ParseWithClaims(raw, claims, kf); err != nil {
			return unauthorized(c)
		}
		sub, _ := claims["sub"].(string)
		email, _ := claims["email"].(string)
		if sub == "" {
			return unauthorized(c)
		}
		verified, _ := claims["email_verified"].(bool)
		if len(allowed) > 0 && (!verified || !allowed[strings.ToLower(email)]) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "email_not_allowed"})
		}
		user, err := loadUser(db, sub, email)
		if err != nil {
			return err
		}
		c.Locals(userKey, user)
		return c.Next()
	}, nil
}

func loadUser(db *gorm.DB, sub, email string) (*store.User, error) {
	var u store.User
	err := db.Where("oidc_subject = ?", sub).First(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		u = store.User{ID: uuid.NewString(), OIDCSubject: sub, Email: email}
		if err := db.Clauses(clause.OnConflict{DoNothing: true}).Create(&u).Error; err != nil {
			return nil, err
		}
		err = db.Where("oidc_subject = ?", sub).First(&u).Error
	}
	if err != nil {
		return nil, err
	}
	if email != "" && u.Email != email {
		u.Email = email
		db.Model(&u).Update("email", email)
	}
	return &u, nil
}

func unauthorized(c fiber.Ctx) error {
	return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
}

// CurrentUser returns the authenticated user set by the middleware.
func CurrentUser(c fiber.Ctx) *store.User {
	u, _ := c.Locals(userKey).(*store.User)
	return u
}
