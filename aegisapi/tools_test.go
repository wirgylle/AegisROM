package aegisapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeTool(t *testing.T, dir string) string {
	t.Helper()
	p := filepath.Join(dir, ToolExeName("chdman"))
	if err := os.WriteFile(p, []byte("x"), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestFindInUserToolDirsOrder(t *testing.T) {
	app := t.TempDir()
	root := t.TempDir()
	manual := t.TempDir()
	if p, _ := FindInUserToolDirs(app, "chdman"); p != "" {
		t.Fatalf("nothing saved, got %q", p)
	}
	wantManual := writeTool(t, manual)
	if err := SaveToolDirs(app, ToolDirs{Root: root, Manual: manual}); err != nil {
		t.Fatal(err)
	}
	if p, src := FindInUserToolDirs(app, "chdman"); p != wantManual || src != ToolSourceManual {
		t.Fatalf("root empty: got %q %q", p, src)
	}
	wantRoot := writeTool(t, root)
	if p, src := FindInUserToolDirs(app, "chdman"); p != wantRoot || src != ToolSourceRoot {
		t.Fatalf("root first: got %q %q", p, src)
	}
	if got := PreferredToolsDir(app); got != root {
		t.Fatalf("preferred %q", got)
	}
	if !strings.Contains(ChdmanMissingError(app), root) {
		t.Fatal("missing error must name the tools folder")
	}
}

func TestToolsDirRoute(t *testing.T) {
	app := t.TempDir()
	root := t.TempDir()
	mux := http.NewServeMux()
	RegisterToolsRoutes(mux, app, nil, func() map[string]any { return ToolStatus(app, "", "") })

	post := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/native/tools/dir", bytes.NewBufferString(body)))
		return rec
	}
	b, _ := json.Marshal(map[string]string{"kind": "root", "path": root})
	rec := post(string(b))
	if rec.Code != 200 {
		t.Fatalf("code %d %s", rec.Code, rec.Body.String())
	}
	var res map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	if res["rootToolsDir"] != root || res["toolsDir"] != root {
		t.Fatalf("status %v", res)
	}
	if rec := post(`{"kind":"root","path":"relative/dir"}`); rec.Code != 400 {
		t.Fatalf("relative path must fail, got %d", rec.Code)
	}
	if rec := post(`{"kind":"other","path":""}`); rec.Code != 400 {
		t.Fatalf("bad kind must fail, got %d", rec.Code)
	}
	if rec := post(`{"kind":"root","path":""}`); rec.Code != 200 {
		t.Fatalf("clear failed %d", rec.Code)
	}
	if d := LoadToolDirs(app); d.Root != "" {
		t.Fatalf("root not cleared: %+v", d)
	}
}
