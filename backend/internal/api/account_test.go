package api_test

import (
	"testing"

	"github.com/ohmygodvt95/one-last-key/backend/internal/store"
)

func TestAccountNotInitialized(t *testing.T) {
	e := newTestApp(t)
	code, b := e.do("a", "GET", "/api/v1/account", nil)
	if code != 200 || b["initialized"] != false || b["kdf"] != nil || b["email"] != "a@x.com" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestSetupThenGet(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	code, b := e.do("a", "GET", "/api/v1/account", nil)
	kdf, _ := b["kdf"].(map[string]any)
	if code != 200 || b["initialized"] != true || b["protectedVaultKey"] != "v1.aaa.bbb" ||
		b["recoveryProtectedVaultKey"] != "v1.ccc.ddd" || b["keyRevision"] != float64(1) ||
		kdf["memoryKiB"] != float64(65536) || kdf["salt"] != "c2FsdHNhbHRzYWx0c2FsdA" {
		t.Fatalf("got %d %v", code, b)
	}
	if _, leaked := b["masterProofHash"]; leaked {
		t.Fatal("proof hash must not be returned")
	}
}

func TestSetupTwiceConflicts(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "POST", "/api/v1/account/setup", setupBody()); code != 409 || b["error"] != "already_initialized" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestSetupValidates(t *testing.T) {
	e := newTestApp(t)
	body := setupBody()
	delete(body, "recoveryProofHash")
	if code, b := e.do("a", "POST", "/api/v1/account/setup", body); code != 400 || b["error"] != "invalid_request" {
		t.Fatalf("got %d %v", code, b)
	}
	body = setupBody()
	body["masterProofHash"] = "nothex"
	if code, _ := e.do("a", "POST", "/api/v1/account/setup", body); code != 400 {
		t.Fatalf("got %d", code)
	}
}

func changeBody(proof string, rev int) map[string]any {
	return map[string]any{
		"proof": proof, "keyRevision": rev,
		"kdf":               map[string]any{"salt": "bmV3c2FsdG5ld3NhbHQxMg", "memoryKiB": 65536, "iterations": 3, "parallelism": 4},
		"protectedVaultKey": "v1.new.key",
		"masterProofHash":   proofHash(recoveryProof),
	}
}

func TestChangeKeysRequiresProof(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "PUT", "/api/v1/account/keys", changeBody("AAAA", 1)); code != 403 || b["error"] != "invalid_proof" {
		t.Fatalf("got %d %v", code, b)
	}
	_, b := e.do("a", "GET", "/api/v1/account", nil)
	if b["protectedVaultKey"] != "v1.aaa.bbb" || b["keyRevision"] != float64(1) {
		t.Fatalf("changed without proof: %v", b)
	}
}

func TestChangeKeysWithMasterProof(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	code, b := e.do("a", "PUT", "/api/v1/account/keys", changeBody(masterProof, 1))
	if code != 200 || b["protectedVaultKey"] != "v1.new.key" || b["keyRevision"] != float64(2) {
		t.Fatalf("got %d %v", code, b)
	}
	// Recovery wrap untouched when not provided.
	if b["recoveryProtectedVaultKey"] != "v1.ccc.ddd" {
		t.Fatalf("recovery key changed: %v", b)
	}
}

func TestChangeKeysWithRecoveryProof(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	body := changeBody(recoveryProof, 1)
	body["recoveryProtectedVaultKey"] = "v1.rec.new"
	body["recoveryProofHash"] = proofHash(masterProof)
	code, b := e.do("a", "PUT", "/api/v1/account/keys", body)
	if code != 200 || b["recoveryProtectedVaultKey"] != "v1.rec.new" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestChangeKeysRevisionMismatch(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "PUT", "/api/v1/account/keys", changeBody(masterProof, 7)); code != 409 || b["error"] != "key_revision_mismatch" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestDeleteAccountRequiresProof(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "DELETE", "/api/v1/account", map[string]any{"proof": "AAAA"}); code != 403 || b["error"] != "invalid_proof" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestDeleteAccountRemovesItems(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	id := "11111111-1111-4111-8111-111111111111"
	var u store.User
	e.db.Where("oidc_subject = ?", "a").First(&u)
	e.db.Create(&store.VaultItem{UserID: u.ID, ID: id, Data: "v1.x.y", Revision: 1, CreatedAt: e.now, UpdatedAt: e.now})
	if code, _ := e.do("a", "DELETE", "/api/v1/account", map[string]any{"proof": masterProof}); code != 204 {
		t.Fatalf("delete: %d", code)
	}
	var n int64
	e.db.Table("vault_items").Count(&n)
	if n != 0 {
		t.Fatalf("items left: %d", n)
	}
	_, b := e.do("a", "GET", "/api/v1/account", nil)
	if b["initialized"] != false {
		t.Fatalf("account still initialized: %v", b)
	}
}

func TestUsersIsolated(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	_, b := e.do("b", "GET", "/api/v1/account", nil)
	if b["initialized"] != false || b["protectedVaultKey"] != "" {
		t.Fatalf("b sees a: %v", b)
	}
}
