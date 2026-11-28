package aegisapi

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestIsExtrasDownloadURL(t *testing.T) {
	ok := []string{
		"https://codeload.github.com/JohnIrvine1433/ThemeMaster/zip/HEAD",
		"https://raw.githubusercontent.com/SjslTech/R36S-Background-Music-Player/HEAD/Background_Music_Player.sh",
		"https://github.com/rommapp/grout/releases/latest/download/Grout-MinUI.zip",
		"https://github.com/josegonzalez/minui-terminal-pak/releases/latest/download/Terminal.pak.zip",
		"https://github.com/spruceUI/PyUI-Themes/releases/download/1/ALEKFULL_NX.7z",
		"https://raw.githubusercontent.com/OnionUI/Themes/main/release/x.zip",
	}
	for _, u := range ok {
		if !isExtrasDownloadURL(u) {
			t.Errorf("want allowed: %s", u)
		}
	}
	bad := []string{
		"",
		"https://github.com/evil/repo/releases/latest/download/x.zip",
		"https://raw.githubusercontent.com/SjslTech/R36S-Background-Music-Player/HEAD/../x",
		"https://raw.githubusercontent.com/SjslTech/R36S-Background-Music-Player/main/x.sh",
		"https://github.com/rommapp/grout/releases/latest/download/x.zip?y=1",
		"https://github.com/spruceUI/PyUI-Themes/releases/download/1/x.exe",
		"http://codeload.github.com/JohnIrvine1433/ThemeMaster/zip/HEAD",
		"file:///etc/passwd",
	}
	for _, u := range bad {
		if isExtrasDownloadURL(u) {
			t.Errorf("want denied: %s", u)
		}
	}
}

func TestExtrasRoutes(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "missing") {
			http.NotFound(w, r)
			return
		}
		_, _ = io.WriteString(w, "BODY:"+r.URL.Path)
	}))
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	mux := http.NewServeMux()
	RegisterExtrasRoutes(mux, t.TempDir(), nil, &http.Client{Transport: rewriteTransport{target: target}})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	do := func(method, p string) (int, string) {
		req, _ := http.NewRequest(method, srv.URL+p, nil)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(resp.Body)
		return resp.StatusCode, string(b)
	}
	waitState := func(key string) string {
		for i := 0; i < 200; i++ {
			_, body := do("GET", "/api/extras/status?key="+key)
			for _, s := range []string{"done", "error", "none"} {
				if strings.Contains(body, `"state":"`+s+`"`) {
					return s
				}
			}
			time.Sleep(10 * time.Millisecond)
		}
		return "timeout"
	}
	src := url.QueryEscape("https://codeload.github.com/JohnIrvine1433/ThemeMaster/zip/HEAD")

	if code, _ := do("GET", "/api/extras/fetch?key=a&url="+src); code != http.StatusMethodNotAllowed {
		t.Fatalf("GET fetch: %d", code)
	}
	if code, _ := do("POST", "/api/extras/fetch?key=a&url="+url.QueryEscape("https://example.com/x.zip")); code != http.StatusBadRequest {
		t.Fatalf("bad url: %d", code)
	}
	if code, _ := do("POST", "/api/extras/fetch?key=a%2F..&url="+src); code != http.StatusBadRequest {
		t.Fatalf("bad key: %d", code)
	}
	if s := waitState("tool:thememaster"); s != "none" {
		t.Fatalf("before fetch: %s", s)
	}
	if code, _ := do("POST", "/api/extras/fetch?key=tool:thememaster&url="+src); code != 200 {
		t.Fatalf("fetch: %d", code)
	}
	if s := waitState("tool:thememaster"); s != "done" {
		t.Fatalf("after fetch: %s", s)
	}
	if code, body := do("GET", "/api/extras/file?key=tool:thememaster"); code != 200 || body != "BODY:/JohnIrvine1433/ThemeMaster/zip/HEAD" {
		t.Fatalf("file: %d %q", code, body)
	}
	if code, _ := do("DELETE", "/api/extras/file?key=tool:thememaster"); code != 200 {
		t.Fatalf("delete: %d", code)
	}
	if code, _ := do("GET", "/api/extras/file?key=tool:thememaster"); code != 404 {
		t.Fatalf("file after delete: %d", code)
	}

	miss := url.QueryEscape("https://github.com/rommapp/grout/releases/latest/download/missing.zip")
	do("POST", "/api/extras/fetch?key=tool:grout&url="+miss)
	if s := waitState("tool:grout"); s != "error" {
		t.Fatalf("missing: %s", s)
	}
}
