// Package config loads runtime configuration from environment variables.
package config

import (
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
)

type Config struct {
	Port         string
	DBDriver     string
	DBDSN        string
	OIDCIssuer   string
	OIDCJWKSURL  string
	OIDCAudience string
	// OIDCPublicIssuer is the issuer URL as browsers reach it (defaults to OIDCIssuer).
	OIDCPublicIssuer      string
	OIDCExtensionClientID string
	// PublicWebURL is where users open the web vault (shown by the extension).
	PublicWebURL    string
	OIDCWebClientID string
	// TrustedProxies are reverse proxies whose X-Forwarded-For is trusted (comma-separated IPs/CIDRs).
	TrustedProxies []string
	AllowedEmails  []string
	CORSOrigins    []string
	// MaxItemsPerUser caps items per user (MAX_ITEMS_PER_USER, default 5000; 0 = unlimited).
	MaxItemsPerUser int
	// GoogleLogin tells the web app to send users straight to Google (GOOGLE_IDP_ENABLED), unless
	// GOOGLE_DIRECT=false: with other sign-in providers next to Google, Keycloak's page lets people choose.
	GoogleLogin bool
	// GTMID is the Google Tag Manager container the web app loads (GTM_ID, e.g. GTM-XXXXXXX); empty: none.
	GTMID string
}

var gtmID = regexp.MustCompile(`^GTM-[A-Z0-9]{4,12}$`)

func Load() (Config, error) {
	c := Config{
		Port:          env("PORT", "8080"),
		DBDriver:      env("DB_DRIVER", "sqlite"),
		DBDSN:         env("DB_DSN", "file:data/vault.db?_pragma=foreign_keys(1)"),
		OIDCIssuer:    strings.TrimRight(os.Getenv("OIDC_ISSUER"), "/"),
		OIDCAudience:  env("OIDC_AUDIENCE", "vault-api"),
		AllowedEmails: list(os.Getenv("ALLOWED_EMAILS")),
		CORSOrigins:   list(os.Getenv("CORS_ORIGINS")),
	}
	c.OIDCPublicIssuer = strings.TrimRight(env("OIDC_PUBLIC_ISSUER", c.OIDCIssuer), "/")
	c.PublicWebURL = strings.TrimRight(os.Getenv("PUBLIC_WEB_URL"), "/")
	c.OIDCWebClientID = env("OIDC_WEB_CLIENT_ID", "vault-web")
	c.TrustedProxies = list(os.Getenv("TRUSTED_PROXIES"))
	c.OIDCExtensionClientID = env("OIDC_EXTENSION_CLIENT_ID", "vault-extension")
	c.OIDCJWKSURL = env("OIDC_JWKS_URL", c.OIDCIssuer+"/protocol/openid-connect/certs")
	n, err := strconv.Atoi(env("MAX_ITEMS_PER_USER", "5000"))
	if err != nil || n < 0 {
		return c, fmt.Errorf("MAX_ITEMS_PER_USER must be a number >= 0, got %q", os.Getenv("MAX_ITEMS_PER_USER"))
	}
	c.MaxItemsPerUser = n
	google, _ := strconv.ParseBool(os.Getenv("GOOGLE_IDP_ENABLED"))
	direct, err := strconv.ParseBool(env("GOOGLE_DIRECT", "true"))
	c.GoogleLogin = google && (err != nil || direct)
	if id := strings.TrimSpace(os.Getenv("GTM_ID")); gtmID.MatchString(id) {
		c.GTMID = id
	}
	return c, nil
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func list(s string) []string {
	var out []string
	for _, p := range strings.Split(s, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
