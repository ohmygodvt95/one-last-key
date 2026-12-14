package api_test

import (
	"encoding/json"
	"io"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

func TestConfigIsPublic(t *testing.T) {
	db, _ := store.Open("sqlite", "file::memory:")
	deny := func(c fiber.Ctx) error { return c.Status(401).JSON(fiber.Map{"error": "unauthorized"}) }
	app := api.NewApp(api.Deps{DB: db, Auth: deny, Public: api.PublicConfig{OIDCIssuer: "https://id.example/realms/x", ExtensionClientID: "vault-extension", WebURL: "https://vault.example", WebClientID: "vault-web"}})
	resp, _ := app.Test(httptest.NewRequest("GET", "/api/v1/config", nil))
	body, _ := io.ReadAll(resp.Body)
	var raw map[string]any
	_ = json.Unmarshal(body, &raw)
	if raw["googleLogin"] != false {
		t.Fatalf("googleLogin missing or not false: %s", body)
	}
	delete(raw, "googleLogin")
	got := map[string]string{}
	for k, v := range raw {
		got[k], _ = v.(string)
	}
	if resp.StatusCode != 200 || got["oidcIssuer"] != "https://id.example/realms/x" || got["extensionClientId"] != "vault-extension" || got["webUrl"] != "https://vault.example" || got["webClientId"] != "vault-web" {
		t.Fatalf("got %d %s", resp.StatusCode, body)
	}
	resp, _ = app.Test(httptest.NewRequest("GET", "/api/v1/account", nil))
	if resp.StatusCode != 401 {
		t.Fatalf("account without token: %d", resp.StatusCode)
	}
}

func TestConfigReportsGoogleLogin(t *testing.T) {
	db, _ := store.Open("sqlite", "file::memory:")
	app := api.NewApp(api.Deps{DB: db, Auth: func(c fiber.Ctx) error { return c.Next() }, Public: api.PublicConfig{GoogleLogin: true}})
	resp, _ := app.Test(httptest.NewRequest("GET", "/api/v1/config", nil))
	body, _ := io.ReadAll(resp.Body)
	var got map[string]any
	_ = json.Unmarshal(body, &got)
	if got["googleLogin"] != true {
		t.Fatalf("got %s", body)
	}
}

func TestConfigNamesTheTagManagerContainerOnlyWhenSet(t *testing.T) {
	db, _ := store.Open("sqlite", "file::memory:")
	for _, id := range []string{"", "GTM-KPVFPK8Z"} {
		app := api.NewApp(api.Deps{DB: db, Auth: func(c fiber.Ctx) error { return c.Next() }, Public: api.PublicConfig{GTMID: id}})
		resp, _ := app.Test(httptest.NewRequest("GET", "/api/v1/config", nil))
		body, _ := io.ReadAll(resp.Body)
		var got map[string]any
		_ = json.Unmarshal(body, &got)
		if v, ok := got["gtmId"]; (id == "" && ok) || (id != "" && v != id) {
			t.Fatalf("GTMID=%q: got %s", id, body)
		}
	}
}
