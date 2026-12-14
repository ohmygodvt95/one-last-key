package api_test

import (
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
	"github.com/ohmygodvt95/one-last-key/backend/internal/auth"
	"github.com/ohmygodvt95/one-last-key/backend/internal/testutil"
)

func newLimitedApp(t *testing.T, limit int) *testEnv {
	t.Helper()
	db := testDB(t)
	iss := testutil.NewIssuer(t)
	mw, err := auth.New(auth.Config{Issuer: testutil.DefaultIssuer, Audience: "vault-api", Keyfunc: iss.Keyfunc()}, db)
	if err != nil {
		t.Fatal(err)
	}
	e := &testEnv{t: t, iss: iss, db: db, now: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	e.app = api.NewApp(api.Deps{DB: db, Auth: mw, MaxItemsPerUser: limit, Now: func() time.Time { return e.now }})
	return e
}

func limitID(n int) string { return fmt.Sprintf("aaaaaaaa-aaaa-4aaa-8aaa-%012d", n) }

func TestItemLimit(t *testing.T) {
	e := newLimitedApp(t, 2)
	e.setup("a")
	e.setup("b")
	for i := 1; i <= 2; i++ {
		if c, b := put(e, "a", limitID(i), "v1.x.y", 0); c != 200 {
			t.Fatalf("create %d: %d %v", i, c, b)
		}
	}
	if c, b := put(e, "a", limitID(3), "v1.x.y", 0); c != 403 || b["error"] != "item_limit" {
		t.Fatalf("over limit: %d %v", c, b)
	}
	// Other users are not affected.
	if c, _ := put(e, "b", limitID(3), "v1.x.y", 0); c != 200 {
		t.Fatalf("other user blocked: %d", c)
	}
	// Editing, trashing and restoring still work when full.
	_, it := put(e, "a", limitID(1), "v1.x.z", 1)
	if it["data"] != "v1.x.z" {
		t.Fatalf("edit when full: %v", it)
	}
	if c, _ := e.do("a", "DELETE", "/api/v1/items/"+limitID(1), nil); c != 200 {
		t.Fatalf("trash when full: %d", c)
	}
	// A trashed item still takes its place until it is purged.
	if c, _ := put(e, "a", limitID(3), "v1.x.y", 0); c != 403 {
		t.Fatalf("trashed items must count: %d", c)
	}
	if c, _ := e.do("a", "DELETE", "/api/v1/items/"+limitID(1)+"?purge=1", nil); c != 200 {
		t.Fatalf("purge: %d", c)
	}
	if c, b := put(e, "a", limitID(3), "v1.x.y", 0); c != 200 {
		t.Fatalf("create after purge: %d %v", c, b)
	}
}

func TestItemLimitZeroMeansUnlimited(t *testing.T) {
	e := newLimitedApp(t, 0)
	e.setup("a")
	for i := 1; i <= 5; i++ {
		if c, _ := put(e, "a", limitID(i), "v1.x.y", 0); c != 200 {
			t.Fatalf("create %d: %d", i, c)
		}
	}
}

func TestItemLimitConcurrentCreates(t *testing.T) {
	e := newLimitedApp(t, 3)
	e.setup("a")
	for i := 1; i <= 2; i++ {
		put(e, "a", limitID(i), "v1.x.y", 0)
	}
	codes := make(chan int, 6)
	var wg sync.WaitGroup
	for i := 10; i < 16; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			c, _ := put(e, "a", limitID(i), "v1.x.y", 0)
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
		case 403:
		default:
			t.Fatalf("status %d", c)
		}
	}
	if ok != 1 {
		t.Fatalf("%d creates succeeded with one free slot", ok)
	}
}
