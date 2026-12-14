package auth_test

import (
	"io"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
	"github.com/ohmygodvt95/one-last-key/backend/internal/testutil"
	"gorm.io/gorm"
)

func setup(t *testing.T, allowed []string) (*fiber.App, *testutil.Issuer, *gorm.DB) {
	t.Helper()
	db, err := store.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	iss := testutil.NewIssuer(t)
	h, err := auth.New(auth.Config{Issuer: testutil.DefaultIssuer, Audience: "vault-api", AllowedEmails: allowed, Keyfunc: iss.Keyfunc()}, db)
	if err != nil {
		t.Fatal(err)
	}
	app := fiber.New()
	app.Get("/me", h, func(c fiber.Ctx) error { return c.SendString(auth.CurrentUser(c).Email) })
	return app, iss, db
}

func call(t *testing.T, app *fiber.App, token string) (int, string) {
	t.Helper()
	req := httptest.NewRequest("GET", "/me", nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(b)
}

func TestMissingToken(t *testing.T) {
	app, _, _ := setup(t, nil)
	if code, body := call(t, app, ""); code != 401 || body != `{"error":"unauthorized"}` {
		t.Fatalf("got %d %s", code, body)
	}
}

func TestValidTokenCreatesUser(t *testing.T) {
	app, iss, db := setup(t, nil)
	tok := iss.Token("sub-1", "me@x.com")
	for i := 0; i < 2; i++ {
		if code, body := call(t, app, tok); code != 200 || body != "me@x.com" {
			t.Fatalf("got %d %s", code, body)
		}
	}
	var n int64
	db.Model(&store.User{}).Where("oidc_subject = ?", "sub-1").Count(&n)
	if n != 1 {
		t.Fatalf("users = %d", n)
	}
}

func TestRejectsBadTokens(t *testing.T) {
	app, iss, _ := setup(t, nil)
	cases := map[string]string{
		"expired":  iss.Token("s", "e@x.com", testutil.WithExpired()),
		"audience": iss.Token("s", "e@x.com", testutil.WithAudience("other")),
		"issuer":   iss.Token("s", "e@x.com", testutil.WithIssuer("https://evil")),
		"garbage":  "not.a.jwt",
	}
	for name, tok := range cases {
		if code, _ := call(t, app, tok); code != 401 {
			t.Errorf("%s: got %d", name, code)
		}
	}
}

func TestRejectsEmailNotInAllowlist(t *testing.T) {
	app, iss, _ := setup(t, []string{"me@x.com"})
	if code, body := call(t, app, iss.Token("s1", "Other@x.com")); code != 403 || body != `{"error":"email_not_allowed"}` {
		t.Fatalf("got %d %s", code, body)
	}
	if code, _ := call(t, app, iss.Token("s2", "ME@x.com")); code != 200 {
		t.Fatalf("allowed email got %d", code)
	}
}

func TestAllowlistRequiresVerifiedEmail(t *testing.T) {
	app, iss, db := setup(t, []string{"me@x.com"})
	if code, body := call(t, app, iss.Token("s1", "me@x.com", testutil.WithEmailUnverified())); code != 403 || body != `{"error":"email_not_allowed"}` {
		t.Fatalf("got %d %s", code, body)
	}
	var n int64
	db.Model(&store.User{}).Count(&n)
	if n != 0 {
		t.Fatalf("user created for unverified email")
	}
}

func TestNoAllowlistAcceptsUnverifiedEmail(t *testing.T) {
	app, iss, _ := setup(t, nil)
	if code, _ := call(t, app, iss.Token("s1", "me@x.com", testutil.WithEmailUnverified())); code != 200 {
		t.Fatalf("got %d", code)
	}
}
