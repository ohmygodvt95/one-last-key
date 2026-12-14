// Package api implements the HTTP API.
package api

import (
	"log"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/limiter"

	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"gorm.io/gorm"
)

// PublicConfig is served unauthenticated so the extension can discover the
// identity provider from the server URL alone.
type PublicConfig struct {
	OIDCIssuer        string `json:"oidcIssuer"`
	ExtensionClientID string `json:"extensionClientId"`
	WebURL            string `json:"webUrl"`
	WebClientID       string `json:"webClientId"`
	// GoogleLogin: the web app sends users straight to Google (Keycloak kc_idp_hint).
	GoogleLogin bool `json:"googleLogin"`
	// GTMID: the Google Tag Manager container the web app loads, when the operator set one.
	GTMID string `json:"gtmId,omitempty"`
}

// RateLimit caps requests per authenticated user and, for public routes, per IP.
// Zero values use the defaults (300 per minute each).
type RateLimit struct {
	PerUser int
	PerIP   int
	Window  time.Duration
}

type Deps struct {
	Public    PublicConfig
	RateLimit RateLimit
	// TrustedProxies lists proxy IPs/CIDRs whose X-Forwarded-For is believed (e.g. Caddy).
	TrustedProxies []string
	DB             *gorm.DB
	Auth           fiber.Handler
	CORSOrigins    []string
	Now            func() time.Time
	// MaxItemsPerUser caps the items (trashed included, purged excluded) one user can create; 0 = no cap.
	MaxItemsPerUser int
}

type server struct {
	db       *gorm.DB
	now      func() time.Time
	maxItems int
}

func NewApp(d Deps) *fiber.App {
	if d.Now == nil {
		d.Now = time.Now
	}
	s := &server{db: d.DB, now: d.Now, maxItems: d.MaxItemsPerUser}
	cfg := fiber.Config{BodyLimit: 256 * 1024, ErrorHandler: errorHandler}
	if len(d.TrustedProxies) > 0 {
		cfg.TrustProxy = true
		cfg.ProxyHeader = fiber.HeaderXForwardedFor
		cfg.TrustProxyConfig = fiber.TrustProxyConfig{Proxies: d.TrustedProxies}
	}
	app := fiber.New(cfg)
	rl := d.RateLimit
	if rl.PerUser == 0 {
		rl.PerUser = 300
	}
	if rl.PerIP == 0 {
		// Public routes serve static data; this only stops floods (offices share one IP).
		rl.PerIP = 300
	}
	if rl.Window == 0 {
		rl.Window = time.Minute
	}
	limited := func(c fiber.Ctx) error { return apiError(c, fiber.StatusTooManyRequests, "rate_limited") }
	perIP := limiter.New(limiter.Config{Max: rl.PerIP, Expiration: rl.Window, LimitReached: limited})
	perUser := limiter.New(limiter.Config{
		Max: rl.PerUser, Expiration: rl.Window, LimitReached: limited,
		KeyGenerator: func(c fiber.Ctx) string {
			if u := auth.CurrentUser(c); u != nil {
				return "user:" + u.ID
			}
			return "ip:" + c.IP()
		},
	})
	if len(d.CORSOrigins) > 0 {
		app.Use(cors.New(cors.Config{
			AllowOrigins: d.CORSOrigins,
			AllowHeaders: []string{"Authorization", "Content-Type"},
			AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		}))
	}
	app.Get("/healthz", func(c fiber.Ctx) error { return c.JSON(fiber.Map{"status": "ok"}) })

	app.Get("/api/v1/config", perIP, func(c fiber.Ctx) error { return c.JSON(d.Public) })
	// Failed requests (e.g. forged tokens) also count per IP before authentication.
	failedPerIP := limiter.New(limiter.Config{Max: rl.PerIP, Expiration: rl.Window, LimitReached: limited, SkipSuccessfulRequests: true})
	v1 := app.Group("/api/v1", failedPerIP, d.Auth, perUser)
	s.routes(v1)
	return app
}

func (s *server) routes(r fiber.Router) {
	s.accountRoutes(r)
	s.itemRoutes(r)
}

// apiError writes the uniform {"error": code} body.
func apiError(c fiber.Ctx, status int, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": code})
}

func errorHandler(c fiber.Ctx, err error) error {
	if e, ok := err.(*fiber.Error); ok {
		switch e.Code {
		case fiber.StatusRequestEntityTooLarge:
			return apiError(c, e.Code, "item_too_large")
		case fiber.StatusNotFound:
			return apiError(c, e.Code, "not_found")
		case fiber.StatusMethodNotAllowed:
			return apiError(c, e.Code, "method_not_allowed")
		}
		return apiError(c, e.Code, "invalid_request")
	}
	log.Printf("internal error on %s %s: %v", c.Method(), c.Path(), err)
	return apiError(c, fiber.StatusInternalServerError, "internal")
}
