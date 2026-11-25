// Package api implements the HTTP API.
package api

import (
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"gorm.io/gorm"
)

// PublicConfig is served unauthenticated so the extension can discover the
// identity provider from the server URL alone.
type PublicConfig struct {
	OIDCIssuer        string `json:"oidcIssuer"`
	ExtensionClientID string `json:"extensionClientId"`
	WebURL            string `json:"webUrl"`
}

type Deps struct {
	Public      PublicConfig
	DB          *gorm.DB
	Auth        fiber.Handler
	CORSOrigins []string
	Now         func() time.Time
}

type server struct {
	db  *gorm.DB
	now func() time.Time
}

func NewApp(d Deps) *fiber.App {
	if d.Now == nil {
		d.Now = time.Now
	}
	s := &server{db: d.DB, now: d.Now}
	app := fiber.New(fiber.Config{BodyLimit: 256 * 1024, ErrorHandler: errorHandler})
	if len(d.CORSOrigins) > 0 {
		app.Use(cors.New(cors.Config{
			AllowOrigins: d.CORSOrigins,
			AllowHeaders: []string{"Authorization", "Content-Type"},
			AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		}))
	}
	app.Get("/healthz", func(c fiber.Ctx) error { return c.JSON(fiber.Map{"status": "ok"}) })

	app.Get("/api/v1/config", func(c fiber.Ctx) error { return c.JSON(d.Public) })
	v1 := app.Group("/api/v1", d.Auth)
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
	return apiError(c, fiber.StatusInternalServerError, "internal")
}
