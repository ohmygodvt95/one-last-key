// Package totp implements RFC 6238 time-based one-time codes (SHA-1, 6 digits, 30 s), the kind
// every authenticator app reads from a QR code.
package totp

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"net/url"
	"strings"
	"time"
)

const period = 30

var enc = base32.StdEncoding.WithPadding(base32.NoPadding)

// NewSecret returns 20 random bytes in base32 (32 characters, no padding).
func NewSecret() (string, error) {
	b := make([]byte, 20)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return enc.EncodeToString(b), nil
}

// Step is the 30-second time step t falls in.
func Step(t time.Time) int64 { return t.Unix() / period }

// Code is the 6-digit code for a step.
func Code(secret string, step int64) (string, error) {
	key, err := enc.DecodeString(strings.ToUpper(secret))
	if err != nil {
		return "", err
	}
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], uint64(step))
	m := hmac.New(sha1.New, key)
	m.Write(msg[:])
	sum := m.Sum(nil)
	off := sum[len(sum)-1] & 0x0f
	n := binary.BigEndian.Uint32(sum[off:off+4]) & 0x7fffffff
	return fmt.Sprintf("%06d", n%1_000_000), nil
}

// Match checks code against the steps around now (one either side, for clock drift), accepting
// only steps after last so a code works once. It returns the step that matched.
func Match(secret, code string, now time.Time, last int64) (int64, bool) {
	if len(code) != 6 {
		return 0, false
	}
	s := Step(now)
	for _, step := range []int64{s - 1, s, s + 1} {
		if step <= last {
			continue
		}
		want, err := Code(secret, step)
		if err != nil {
			return 0, false
		}
		if subtle.ConstantTimeCompare([]byte(want), []byte(code)) == 1 {
			return step, true
		}
	}
	return 0, false
}

// URI is the otpauth:// address an authenticator app reads from the QR code.
func URI(secret, account string) string {
	label := url.PathEscape("One Last Key") + ":" + account
	return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + url.PathEscape("One Last Key") + "&algorithm=SHA1&digits=6&period=30"
}
