package totp_test

import (
	"encoding/base32"
	"strings"
	"testing"
	"time"

	"github.com/ohmygodvt95/one-last-key/backend/internal/totp"
)

// RFC 6238 appendix B (SHA-1), last six digits.
var rfcSecret = base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString([]byte("12345678901234567890"))

func TestCodeMatchesRFC6238(t *testing.T) {
	for _, tc := range []struct {
		unix int64
		want string
	}{{59, "287082"}, {1111111109, "081804"}, {1234567890, "005924"}, {2000000000, "279037"}} {
		got, err := totp.Code(rfcSecret, totp.Step(time.Unix(tc.unix, 0)))
		if err != nil || got != tc.want {
			t.Fatalf("at %d: got %q %v, want %q", tc.unix, got, err, tc.want)
		}
	}
}

func TestMatchAcceptsOneStepEitherSideOnlyOnce(t *testing.T) {
	now := time.Unix(1234567890, 0)
	s := totp.Step(now)
	for _, d := range []int64{-1, 0, 1} {
		code, _ := totp.Code(rfcSecret, s+d)
		step, ok := totp.Match(rfcSecret, code, now, 0)
		if !ok || step != s+d {
			t.Fatalf("offset %d: got %d %v", d, step, ok)
		}
		// Already used (or an earlier step): refused.
		if _, ok := totp.Match(rfcSecret, code, now, s+d); ok {
			t.Fatalf("offset %d: replay accepted", d)
		}
	}
	far, _ := totp.Code(rfcSecret, s+2)
	if _, ok := totp.Match(rfcSecret, far, now, 0); ok {
		t.Fatal("two steps away accepted")
	}
	for _, bad := range []string{"", "12345", "1234567", "abcdef", " 05924"} {
		if _, ok := totp.Match(rfcSecret, bad, now, 0); ok {
			t.Fatalf("%q accepted", bad)
		}
	}
	if _, ok := totp.Match("not base32!", "005924", now, 0); ok {
		t.Fatal("bad secret accepted")
	}
}

func TestNewSecretAndURI(t *testing.T) {
	a, err := totp.NewSecret()
	if err != nil {
		t.Fatal(err)
	}
	b, _ := totp.NewSecret()
	if len(a) != 32 || a == b || strings.ContainsAny(a, "=") {
		t.Fatalf("secrets %q %q", a, b)
	}
	if _, err := totp.Code(a, 1); err != nil {
		t.Fatal(err)
	}
	uri := totp.URI(a, "a@x.com")
	want := "otpauth://totp/One%20Last%20Key:a@x.com?secret=" + a + "&issuer=One%20Last%20Key&algorithm=SHA1&digits=6&period=30"
	if uri != want {
		t.Fatalf("uri\n got %s\nwant %s", uri, want)
	}
}
