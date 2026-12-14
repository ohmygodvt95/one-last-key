package api_test

import (
	"encoding/json"
	"io"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
	"github.com/ohmygodvt95/one-last-key/backend/internal/testutil"
)

func TestRateLimitPerUserAndIP(t *testing.T) {
	db, _ := store.Open("sqlite", "file::memory:")
	iss := testutil.NewIssuer(t)
	mw, _ := auth.New(auth.Config{Issuer: testutil.DefaultIssuer, Audience: "vault-api", Keyfunc: iss.Keyfunc()}, db)
	app := api.NewApp(api.Deps{DB: db, Auth: mw, Now: time.Now, RateLimit: api.RateLimit{PerUser: 3, PerIP: 2, Window: time.Minute}})

	retryAfter := ""
	call := func(path, sub string) (int, string) {
		req := httptest.NewRequest("GET", path, nil)
		if sub != "" {
			req.Header.Set("Authorization", "Bearer "+iss.Token(sub, sub+"@x.com"))
		}
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(resp.Body)
		retryAfter = resp.Header.Get("Retry-After")
		var m map[string]any
		_ = json.Unmarshal(b, &m)
		code, _ := m["error"].(string)
		return resp.StatusCode, code
	}
	for i := 0; i < 3; i++ {
		if c, _ := call("/api/v1/account", "a"); c != 200 {
			t.Fatalf("request %d: %d", i, c)
		}
	}
	if c, code := call("/api/v1/account", "a"); c != 429 || code != "rate_limited" || retryAfter == "" {
		t.Fatalf("4th request: %d %s retry-after=%q", c, code, retryAfter)
	}
	if c, _ := call("/api/v1/account", "b"); c != 200 {
		t.Fatalf("other user limited: %d", c)
	}
	for i := 0; i < 2; i++ {
		if c, _ := call("/api/v1/config", ""); c != 200 {
			t.Fatalf("public %d: %d", i, c)
		}
	}
	if c, code := call("/api/v1/config", ""); c != 429 || code != "rate_limited" {
		t.Fatalf("public over limit: %d %s", c, code)
	}
}
