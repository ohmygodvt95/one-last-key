package api_test

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
	"github.com/ohmygodvt95/one-last-key/backend/internal/testutil"
	"gorm.io/gorm"
)

// testDB opens SQLite in memory, or the MySQL database in TEST_MYSQL_DSN
// (tables are emptied first) so the same suite runs on both.
func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	if dsn := os.Getenv("TEST_MYSQL_DSN"); dsn != "" {
		db, err := store.Open("mysql", dsn)
		if err != nil {
			t.Fatal(err)
		}
		db.Exec("DELETE FROM vault_items")
		db.Exec("DELETE FROM users")
		return db
	}
	db, err := store.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	return db
}

type testEnv struct {
	t   *testing.T
	app *fiber.App
	iss *testutil.Issuer
	db  *gorm.DB
	now time.Time
}

func newTestApp(t *testing.T) *testEnv {
	t.Helper()
	db := testDB(t)
	iss := testutil.NewIssuer(t)
	mw, err := auth.New(auth.Config{Issuer: testutil.DefaultIssuer, Audience: "vault-api", Keyfunc: iss.Keyfunc()}, db)
	if err != nil {
		t.Fatal(err)
	}
	e := &testEnv{t: t, iss: iss, db: db, now: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	e.app = api.NewApp(api.Deps{DB: db, Auth: mw, Now: func() time.Time { return e.now }})
	return e
}

// do sends a request as the user with subject sub and decodes a JSON body.
func (e *testEnv) do(sub, method, path string, body any) (int, map[string]any) {
	e.t.Helper()
	var r io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		r = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, r)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+e.iss.Token(sub, sub+"@x.com"))
	resp, err := e.app.Test(req)
	if err != nil {
		e.t.Fatal(err)
	}
	raw, _ := io.ReadAll(resp.Body)
	out := map[string]any{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &out); err != nil {
			e.t.Fatalf("bad json %q", raw)
		}
	}
	return resp.StatusCode, out
}

func proofHash(proof string) string {
	b, _ := base64.RawURLEncoding.DecodeString(proof)
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:])
}

var (
	masterProof   = base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{1}, 32))
	recoveryProof = base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{2}, 32))
)

func setupBody() map[string]any {
	return map[string]any{
		"kdf":                       map[string]any{"salt": "c2FsdHNhbHRzYWx0c2FsdA", "memoryKiB": 65536, "iterations": 3, "parallelism": 4},
		"protectedVaultKey":         "v1.aaa.bbb",
		"recoveryProtectedVaultKey": "v1.ccc.ddd",
		"masterProofHash":           proofHash(masterProof),
		"recoveryProofHash":         proofHash(recoveryProof),
	}
}

func (e *testEnv) setup(sub string) {
	e.t.Helper()
	if code, body := e.do(sub, "POST", "/api/v1/account/setup", setupBody()); code != 200 {
		e.t.Fatalf("setup: %d %v", code, body)
	}
}
