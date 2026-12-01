package winsetup

import (
	"regexp"
	"sort"
	"strings"
	"testing"
)

var verbRe = regexp.MustCompile(`%[a-z]`)

func TestSetupTextsComplete(t *testing.T) {
	en := setupTexts["en"]
	for _, l := range SetupLanguages {
		m, ok := setupTexts[l.Code]
		if !ok {
			t.Fatalf("no texts for %s", l.Code)
		}
		if len(m) != len(en) {
			t.Errorf("%s: %d keys, en has %d", l.Code, len(m), len(en))
		}
		for k, v := range en {
			got, ok := m[k]
			if !ok {
				t.Errorf("%s: missing %s", l.Code, k)
				continue
			}
			a, b := verbRe.FindAllString(v, -1), verbRe.FindAllString(got, -1)
			if strings.Join(a, ",") != strings.Join(b, ",") {
				t.Errorf("%s/%s: verbs %v, en %v", l.Code, k, b, a)
			}
		}
	}
	if len(setupTexts) != len(SetupLanguages) {
		keys := make([]string, 0, len(setupTexts))
		for k := range setupTexts {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		t.Errorf("texts for %v, languages %d", keys, len(SetupLanguages))
	}
}

func TestPickLang(t *testing.T) {
	cases := map[string][]string{
		"ru": {"ru-RU", "en-US"},
		"en": {"pl-PL", "uk-UA"},
		"sr": {"sr-Latn-RS"},
		"zh": {"hr-HR", "zh-CN"},
		"de": {"de_DE"},
	}
	for want, tags := range cases {
		if got := PickLang(tags); got != want {
			t.Errorf("PickLang(%v) = %s, want %s", tags, got, want)
		}
	}
	if PickLang(nil) != "en" {
		t.Error("empty -> en")
	}
}

func TestTFallback(t *testing.T) {
	SetLang("xx")
	if CurrentLang() != "en" {
		t.Fatal("unknown lang must fall back to en")
	}
	SetLang("ru")
	defer SetLang("en")
	if got := Tf("btn.install", "0.7.0"); got != "Установить v0.7.0 Beta" {
		t.Fatalf("got %q", got)
	}
	if T("no.such.key") != "no.such.key" {
		t.Fatal("missing key returns the key")
	}
}
