package api_test

import (
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/api"
)

const idA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"

func put(e *testEnv, sub, id, data string, base float64) (int, map[string]any) {
	return e.do(sub, "PUT", "/api/v1/items/"+id, map[string]any{"data": data, "baseRevision": base})
}

func syncItems(e *testEnv, sub, since string) (float64, []map[string]any) {
	e.t.Helper()
	code, b := e.do(sub, "GET", "/api/v1/sync?since="+since, nil)
	if code != 200 {
		e.t.Fatalf("sync: %d %v", code, b)
	}
	var items []map[string]any
	for _, it := range b["items"].([]any) {
		items = append(items, it.(map[string]any))
	}
	return b["revision"].(float64), items
}

func TestRequiresInitialized(t *testing.T) {
	e := newTestApp(t)
	if code, b := put(e, "a", idA, "v1.x.y", 0); code != 409 || b["error"] != "not_initialized" {
		t.Fatalf("got %d %v", code, b)
	}
	if code, _ := e.do("a", "GET", "/api/v1/sync?since=0", nil); code != 409 {
		t.Fatalf("sync got %d", code)
	}
}

func TestCreateAndSync(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	code, it := put(e, "a", idA, "v1.x.y", 0)
	if code != 200 || it["revision"] != float64(1) || it["data"] != "v1.x.y" || it["deletedAt"] != nil || it["purged"] != false {
		t.Fatalf("got %d %v", code, it)
	}
	rev, items := syncItems(e, "a", "0")
	if rev != 1 || len(items) != 1 || items[0]["id"] != idA {
		t.Fatalf("got %v %v", rev, items)
	}
	if _, items := syncItems(e, "a", "1"); len(items) != 0 {
		t.Fatalf("since=1 got %v", items)
	}
}

func TestUpdateRequiresBaseRevision(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	put(e, "a", idA, "v1.one.x", 0)
	if code, it := put(e, "a", idA, "v1.two.x", 1); code != 200 || it["revision"] != float64(2) {
		t.Fatalf("update: %d %v", code, it)
	}
	code, b := put(e, "a", idA, "v1.stale.x", 1)
	srv, _ := b["item"].(map[string]any)
	if code != 409 || b["error"] != "conflict" || srv["data"] != "v1.two.x" || srv["revision"] != float64(2) {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestCreateWithNonZeroBaseConflicts(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := put(e, "a", idA, "v1.x.y", 3); code != 409 || b["error"] != "conflict" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestRejectsItemOver64KiB(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := put(e, "a", idA, strings.Repeat("a", 65537), 0); code != 413 || b["error"] != "item_too_large" {
		t.Fatalf("got %d %v", code, b)
	}
	if code, b := put(e, "a", idA, strings.Repeat("a", 65536), 0); code != 200 {
		t.Fatalf("exact limit got %d %v", code, b)
	}
}

func TestRejectsInvalidIDAndEmptyData(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := put(e, "a", "not-a-uuid", "v1.x.y", 0); code != 400 || b["error"] != "invalid_id" {
		t.Fatalf("got %d %v", code, b)
	}
	if code, b := put(e, "a", idA, "", 0); code != 400 || b["error"] != "invalid_request" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestDeleteRestore(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	put(e, "a", idA, "v1.x.y", 0)
	code, it := e.do("a", "DELETE", "/api/v1/items/"+idA, nil)
	if code != 200 || it["deletedAt"] == nil || it["revision"] != float64(2) || it["data"] != "v1.x.y" {
		t.Fatalf("delete: %d %v", code, it)
	}
	// Editing a trashed item keeps it in the trash.
	if code, it := put(e, "a", idA, "v1.edit.y", 2); code != 200 || it["deletedAt"] == nil {
		t.Fatalf("edit trashed: %d %v", code, it)
	}
	code, it = e.do("a", "POST", "/api/v1/items/"+idA+"/restore", nil)
	if code != 200 || it["deletedAt"] != nil || it["revision"] != float64(4) {
		t.Fatalf("restore: %d %v", code, it)
	}
	if code, b := e.do("a", "DELETE", "/api/v1/items/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", nil); code != 404 || b["error"] != "not_found" {
		t.Fatalf("missing: %d %v", code, b)
	}
}

func TestPurgeOnlyFromTrash(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	put(e, "a", idA, "v1.x.y", 0)
	if code, b := e.do("a", "DELETE", "/api/v1/items/"+idA+"?purge=1", nil); code != 409 || b["error"] != "not_in_trash" {
		t.Fatalf("got %d %v", code, b)
	}
	e.do("a", "DELETE", "/api/v1/items/"+idA, nil)
	code, it := e.do("a", "DELETE", "/api/v1/items/"+idA+"?purge=1", nil)
	if code != 200 || it["purged"] != true || it["data"] != "" {
		t.Fatalf("purge: %d %v", code, it)
	}
	if code, b := e.do("a", "POST", "/api/v1/items/"+idA+"/restore", nil); code != 409 || b["error"] != "purged" {
		t.Fatalf("restore purged: %d %v", code, b)
	}
	if code, b := put(e, "a", idA, "v1.x.y", it["revision"].(float64)); code != 409 || b["error"] != "conflict" {
		t.Fatalf("write purged: %d %v", code, b)
	}
}

func TestPurgeTrashAfter30Days(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	put(e, "a", idA, "v1.x.y", 0)
	e.do("a", "DELETE", "/api/v1/items/"+idA, nil)
	deletedAt := e.now

	if n, err := api.PurgeTrash(e.db, deletedAt.Add(29*24*time.Hour)); err != nil || n != 0 {
		t.Fatalf("29 days: n=%d err=%v", n, err)
	}
	if n, err := api.PurgeTrash(e.db, deletedAt.Add(31*24*time.Hour)); err != nil || n != 1 {
		t.Fatalf("31 days: n=%d err=%v", n, err)
	}
	rev, items := syncItems(e, "a", "2")
	if len(items) != 1 || items[0]["purged"] != true || items[0]["data"] != "" || rev != 3 {
		t.Fatalf("got rev=%v %v", rev, items)
	}
}

func TestItemsIsolatedBetweenUsers(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	e.setup("b")
	put(e, "a", idA, "v1.a.a", 0)
	if code, it := put(e, "b", idA, "v1.b.b", 0); code != 200 || it["revision"] != float64(1) {
		t.Fatalf("b create same id: %d %v", code, it)
	}
	if _, items := syncItems(e, "a", "0"); len(items) != 1 || items[0]["data"] != "v1.a.a" {
		t.Fatalf("a sees %v", items)
	}
	if code, _ := e.do("b", "POST", "/api/v1/items/"+idA+"/restore", nil); code != 200 {
		// b's own item exists (not trashed) — restore is a no-op success.
		t.Fatalf("b restore own: %d", code)
	}
	e.do("a", "DELETE", "/api/v1/items/"+idA, nil)
	if _, items := syncItems(e, "b", "0"); items[0]["deletedAt"] != nil {
		t.Fatalf("a's delete affected b: %v", items)
	}
}

func TestConcurrentUpdatesSameBaseOnlyOneWins(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	put(e, "a", idA, "v1.base.x", 0)
	const n = 8
	codes := make(chan int, n)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			code, _ := put(e, "a", idA, fmt.Sprintf("v1.edit%d.x", i), 1)
			codes <- code
		}(i)
	}
	close(start)
	wg.Wait()
	close(codes)
	ok := 0
	for c := range codes {
		if c == 200 {
			ok++
		} else if c != 409 {
			t.Errorf("unexpected status %d", c)
		}
	}
	if ok != 1 {
		t.Fatalf("%d concurrent writes with the same base succeeded, want exactly 1", ok)
	}
}
