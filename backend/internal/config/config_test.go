package config

import "testing"

func TestGoogleLoginSkipsKeycloakOnlyWhenGoogleIsTheDirectWay(t *testing.T) {
	cases := []struct {
		enabled, direct string
		want            bool
	}{
		{"", "", false},
		{"true", "", true},       // Google on: straight to Google, as before
		{"true", "true", true},   //
		{"true", "false", false}, // several sign-in providers: Keycloak's page lets people choose
		{"false", "true", false},
	}
	for _, c := range cases {
		t.Setenv("GOOGLE_IDP_ENABLED", c.enabled)
		t.Setenv("GOOGLE_DIRECT", c.direct)
		got, err := Load()
		if err != nil {
			t.Fatal(err)
		}
		if got.GoogleLogin != c.want {
			t.Errorf("GOOGLE_IDP_ENABLED=%q GOOGLE_DIRECT=%q: GoogleLogin=%v, want %v", c.enabled, c.direct, got.GoogleLogin, c.want)
		}
	}
}

func TestGTMIDIsTakenOnlyWhenItLooksLikeAContainerID(t *testing.T) {
	for in, want := range map[string]string{"": "", "GTM-KPVFPK8Z": "GTM-KPVFPK8Z", " GTM-KPVFPK8Z ": "GTM-KPVFPK8Z", "GTM-x\"><script>": "", "UA-123": ""} {
		t.Setenv("GTM_ID", in)
		got, err := Load()
		if err != nil {
			t.Fatal(err)
		}
		if got.GTMID != want {
			t.Errorf("GTM_ID=%q: got %q, want %q", in, got.GTMID, want)
		}
	}
}
