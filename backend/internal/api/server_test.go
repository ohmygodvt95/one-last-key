package api_test

import (
	"io"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

func TestHealthz(t *testing.T) {
	db, err := store.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	app := api.NewApp(api.Deps{DB: db, Auth: func(c fiber.Ctx) error { return c.Next() }})
	resp, err := app.Test(httptest.NewRequest("GET", "/healthz", nil))
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != 200 || string(body) != `{"status":"ok"}` {
		t.Fatalf("got %d %s", resp.StatusCode, body)
	}
}
