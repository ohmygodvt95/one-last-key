// Package testutil provides a fake OIDC issuer for tests.
package testutil

import (
	"crypto/rand"
	"crypto/rsa"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const DefaultIssuer = "https://issuer.test/realms/x"

type Issuer struct {
	t   testing.TB
	key *rsa.PrivateKey
}

func NewIssuer(t testing.TB) *Issuer {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	return &Issuer{t: t, key: key}
}

func (i *Issuer) Keyfunc() jwt.Keyfunc {
	return func(*jwt.Token) (any, error) { return &i.key.PublicKey, nil }
}

type tokenOpts struct {
	exp      time.Time
	audience string
	issuer   string
	verified bool
}

type TokenOpt func(*tokenOpts)

func WithExpired() TokenOpt          { return func(o *tokenOpts) { o.exp = time.Now().Add(-time.Minute) } }
func WithAudience(a string) TokenOpt { return func(o *tokenOpts) { o.audience = a } }
func WithIssuer(s string) TokenOpt   { return func(o *tokenOpts) { o.issuer = s } }
func WithEmailUnverified() TokenOpt  { return func(o *tokenOpts) { o.verified = false } }

func (i *Issuer) Token(sub, email string, opts ...TokenOpt) string {
	o := tokenOpts{exp: time.Now().Add(5 * time.Minute), audience: "vault-api", issuer: DefaultIssuer, verified: true}
	for _, f := range opts {
		f(&o)
	}
	claims := jwt.MapClaims{
		"sub": sub, "email": email, "email_verified": o.verified, "iss": o.issuer,
		"aud": []string{"account", o.audience}, "exp": o.exp.Unix(), "iat": time.Now().Unix(),
	}
	s, err := jwt.NewWithClaims(jwt.SigningMethodRS256, claims).SignedString(i.key)
	if err != nil {
		i.t.Fatal(err)
	}
	return s
}
