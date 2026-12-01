package aegisapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
)

func TestParseAppleLanguages(t *testing.T) {
	got := parseAppleLanguages("(\n    \"ru-RU\",\n    \"en-US\",\n    \"zh-Hans-CN\"\n)\n")
	want := []string{"ru-RU", "en-US", "zh-Hans-CN"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestNormalizeLangTags(t *testing.T) {
	got := normalizeLangTags([]string{"ru_RU.UTF-8", "C", "", "ru-RU", "de_DE@euro", "POSIX"})
	want := []string{"ru-RU", "de-DE"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestSystemLangRoute(t *testing.T) {
	t.Setenv("LANGUAGE", "")
	t.Setenv("LC_ALL", "")
	t.Setenv("LC_MESSAGES", "")
	t.Setenv("LANG", "sr_RS.UTF-8")
	mux := http.NewServeMux()
	RegisterSystemLangRoute(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/native/system-langs", nil))
	var body struct {
		Ok    bool     `json:"ok"`
		Langs []string `json:"langs"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || !body.Ok {
		t.Fatalf("bad body %q: %v", rec.Body.String(), err)
	}
	if len(body.Langs) == 0 {
		t.Fatalf("no langs")
	}
}
