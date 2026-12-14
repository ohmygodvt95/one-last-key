package api_test

import (
	"bytes"
	"encoding/base64"
	"strings"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/totp"
)

var (
	vaultProof = base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{3}, 32))
	otherProof = base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{4}, 32))
)

// code is the authenticator code for the env's current time, offset by whole steps.
func (e *testEnv) code(secret string, offset int64) string {
	e.t.Helper()
	c, err := totp.Code(secret, totp.Step(e.now)+offset)
	if err != nil {
		e.t.Fatal(err)
	}
	return c
}

// enableTotp sets up and confirms the recovery authenticator for sub, returning its secret.
func (e *testEnv) enableTotp(sub string) string {
	e.t.Helper()
	code, b := e.do(sub, "POST", "/api/v1/account/recovery-totp/setup", map[string]any{"proof": masterProof})
	if code != 200 {
		e.t.Fatalf("setup: %d %v", code, b)
	}
	secret, _ := b["secret"].(string)
	code, b = e.do(sub, "POST", "/api/v1/account/recovery-totp/confirm", map[string]any{
		"proof": masterProof, "code": e.code(secret, 0), "vaultProofHash": proofHash(vaultProof),
	})
	if code != 200 || b["recoveryTotp"] != true {
		e.t.Fatalf("confirm: %d %v", code, b)
	}
	e.now = e.now.Add(30 * time.Second) // the next code is a new one
	return secret
}

func deviceBody(vproof, code string, rev int) map[string]any {
	return map[string]any{
		"vaultProof": vproof, "code": code, "keyRevision": rev,
		"kdf":               map[string]any{"salt": "bmV3c2FsdG5ld3NhbHQxMg", "memoryKiB": 65536, "iterations": 3, "parallelism": 4},
		"protectedVaultKey": "v1.device.key",
		"masterProofHash":   proofHash(otherProof),
	}
}

func TestRecoveryTotpSetupNeedsMasterProofAndGivesAQRAddress(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "POST", "/api/v1/account/recovery-totp/setup", map[string]any{"proof": otherProof}); code != 403 || b["error"] != "invalid_proof" {
		t.Fatalf("got %d %v", code, b)
	}
	code, b := e.do("a", "POST", "/api/v1/account/recovery-totp/setup", map[string]any{"proof": masterProof})
	secret, _ := b["secret"].(string)
	uri, _ := b["uri"].(string)
	if code != 200 || len(secret) != 32 || !strings.HasPrefix(uri, "otpauth://totp/One%20Last%20Key:a@x.com?secret="+secret) {
		t.Fatalf("got %d %v", code, b)
	}
	// Not on until confirmed.
	if _, acc := e.do("a", "GET", "/api/v1/account", nil); acc["recoveryTotp"] != false {
		t.Fatalf("on before confirm: %v", acc)
	}
}

func TestRecoveryTotpConfirmChecksProofCodeAndHash(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	_, b := e.do("a", "POST", "/api/v1/account/recovery-totp/setup", map[string]any{"proof": masterProof})
	secret := b["secret"].(string)
	good := map[string]any{"proof": masterProof, "code": e.code(secret, 0), "vaultProofHash": proofHash(vaultProof)}
	for name, tc := range map[string]struct {
		change map[string]any
		status int
		err    string
	}{
		"proof": {map[string]any{"proof": otherProof}, 403, "invalid_proof"},
		"code":  {map[string]any{"code": "000000"}, 403, "invalid_code"},
		"hash":  {map[string]any{"vaultProofHash": "nothex"}, 400, "invalid_request"},
	} {
		body := map[string]any{}
		for k, v := range good {
			body[k] = v
		}
		for k, v := range tc.change {
			body[k] = v
		}
		if code, got := e.do("a", "POST", "/api/v1/account/recovery-totp/confirm", body); code != tc.status || got["error"] != tc.err {
			t.Fatalf("%s: got %d %v", name, code, got)
		}
	}
	if code, got := e.do("a", "POST", "/api/v1/account/recovery-totp/confirm", good); code != 200 || got["recoveryTotp"] != true {
		t.Fatalf("got %d %v", code, got)
	}
	if _, leaked := got(e, "a")["secret"]; leaked {
		t.Fatal("secret returned by GET /account")
	}
}

func got(e *testEnv, sub string) map[string]any {
	_, b := e.do(sub, "GET", "/api/v1/account", nil)
	return b
}

func TestRecoveryTotpConfirmWithoutSetupConflicts(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	body := map[string]any{"proof": masterProof, "code": "123456", "vaultProofHash": proofHash(vaultProof)}
	if code, b := e.do("a", "POST", "/api/v1/account/recovery-totp/confirm", body); code != 409 || b["error"] != "totp_not_pending" {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestRecoveryTotpDisableNeedsProof(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	e.enableTotp("a")
	if code, b := e.do("a", "DELETE", "/api/v1/account/recovery-totp", map[string]any{"proof": otherProof}); code != 403 || b["error"] != "invalid_proof" {
		t.Fatalf("got %d %v", code, b)
	}
	if code, b := e.do("a", "DELETE", "/api/v1/account/recovery-totp", map[string]any{"proof": recoveryProof}); code != 200 || b["recoveryTotp"] != false {
		t.Fatalf("got %d %v", code, b)
	}
}

func TestDeviceRekeyChangesTheMasterWrapOnly(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	secret := e.enableTotp("a")
	code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 1))
	if code != 200 || b["protectedVaultKey"] != "v1.device.key" || b["keyRevision"] != float64(2) || b["recoveryProtectedVaultKey"] != "v1.ccc.ddd" {
		t.Fatalf("got %d %v", code, b)
	}
	// The new master proof works for a normal key change; the old one no longer does.
	if code, _ := e.do("a", "PUT", "/api/v1/account/keys", changeBody(masterProof, 2)); code != 403 {
		t.Fatalf("old master proof still accepted: %d", code)
	}
	if code, _ := e.do("a", "PUT", "/api/v1/account/keys", changeBody(otherProof, 2)); code != 200 {
		t.Fatalf("new master proof refused: %d", code)
	}
	// The recovery key still opens the vault (its proof still works).
	if code, _ := e.do("a", "PUT", "/api/v1/account/keys", changeBody(recoveryProof, 3)); code != 200 {
		t.Fatalf("recovery proof refused: %d", code)
	}
}

func TestDeviceRekeyRefusals(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, "123456", 1)); code != 409 || b["error"] != "totp_not_enabled" {
		t.Fatalf("not enabled: %d %v", code, b)
	}
	secret := e.enableTotp("a")
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, "000000", 1)); code != 403 || b["error"] != "invalid_code" {
		t.Fatalf("wrong code: %d %v", code, b)
	}
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(masterProof, e.code(secret, 0), 1)); code != 403 || b["error"] != "invalid_proof" {
		t.Fatalf("master proof is not a vault proof: %d %v", code, b)
	}
	e.now = e.now.Add(30 * time.Second)
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 9)); code != 409 || b["error"] != "key_revision_mismatch" {
		t.Fatalf("revision: %d %v", code, b)
	}
	if b := got(e, "a"); b["protectedVaultKey"] != "v1.aaa.bbb" {
		t.Fatalf("changed: %v", b)
	}
}

func TestDeviceRekeyCodeWorksOnce(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	secret := e.enableTotp("a")
	c := e.code(secret, 0)
	if code, _ := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, c, 1)); code != 200 {
		t.Fatalf("first use: %d", code)
	}
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, c, 2)); code != 403 || b["error"] != "invalid_code" {
		t.Fatalf("replay: %d %v", code, b)
	}
}

func TestDeviceRekeyLocksAfterFiveFailures(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	secret := e.enableTotp("a")
	for i := 0; i < 4; i++ {
		e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, "000000", 1))
	}
	// A wrong vault proof with a right code counts too.
	e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(otherProof, e.code(secret, 0), 1))
	e.now = e.now.Add(30 * time.Second)
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 1)); code != 423 || b["error"] != "totp_locked" {
		t.Fatalf("not locked: %d %v", code, b)
	}
	e.now = e.now.Add(15 * time.Minute)
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 1)); code != 200 {
		t.Fatalf("still locked after 15 minutes: %d %v", code, b)
	}
}

func TestDeviceRekeySuccessResetsFailures(t *testing.T) {
	e := newTestApp(t)
	e.setup("a")
	secret := e.enableTotp("a")
	for i := 0; i < 4; i++ {
		e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, "000000", 1))
	}
	if code, _ := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 1)); code != 200 {
		t.Fatalf("got %d", code)
	}
	for i := 0; i < 4; i++ {
		e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, "000000", 2))
	}
	e.now = e.now.Add(30 * time.Second)
	if code, b := e.do("a", "PUT", "/api/v1/account/keys/device", deviceBody(vaultProof, e.code(secret, 0), 2)); code != 200 {
		t.Fatalf("failures not reset: %d %v", code, b)
	}
}
