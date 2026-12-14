package api_test

import (
	"bytes"
	"fmt"
	"log"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
	"github.com/ohmygodvt95/one-last-key/backend/internal/testutil"
)

func TestConcurrentCreateSameIDIsConflictNotServerError(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	codes := make(chan int, 6)
	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			c, _ := put(e, "a", "cccccccc-cccc-4ccc-8ccc-cccccccccccc", fmt.Sprintf("v1.n%d.x", i), 0)
			codes <- c
		}(i)
	}
	wg.Wait()
	close(codes)
	ok := 0
	for c := range codes {
		switch c {
		case 200:
			ok++
		case 409:
		default:
			t.Fatalf("status %d", c)
		}
	}
	if ok != 1 {
		t.Fatalf("%d creates succeeded", ok)
	}
}

func TestInternalErrorsAreLogged(t *testing.T) {
	var buf bytes.Buffer
	log.SetOutput(&buf)
	defer log.SetOutput(nil)
	e := newTestApp(t)
	e.setup("a")
	sqlDB, _ := e.db.DB()
	_ = sqlDB.Close()
	if code, b := e.do("a", "GET", "/api/v1/sync?since=0", nil); code != 500 || b["error"] != "internal" {
		t.Fatalf("got %d %v", code, b)
	}
	if !strings.Contains(buf.String(), "sql: database is closed") {
		t.Fatalf("cause not logged: %q", buf.String())
	}
}

func TestBadTokensAreRateLimitedPerIP(t *testing.T) {
	db, _ := store.Open("sqlite", "file::memory:")
	iss := testutil.NewIssuer(t)
	mw, _ := auth.New(auth.Config{Issuer: testutil.DefaultIssuer, Audience: "vault-api", Keyfunc: iss.Keyfunc()}, db)
	app := api.NewApp(api.Deps{DB: db, Auth: mw, Now: time.Now, RateLimit: api.RateLimit{PerUser: 100, PerIP: 2, Window: time.Minute}})
	codes := []int{}
	for i := 0; i < 3; i++ {
		req := httptest.NewRequest("GET", "/api/v1/account", nil)
		req.Header.Set("Authorization", "Bearer forged")
		resp, _ := app.Test(req)
		codes = append(codes, resp.StatusCode)
	}
	if codes[0] != 401 || codes[2] != 429 {
		t.Fatalf("codes %v", codes)
	}
}
