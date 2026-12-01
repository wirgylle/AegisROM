package aegisapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeOstFile(t *testing.T, p, body string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestOstNorm(t *testing.T) {
	cases := map[string]string{
		"Chrono Trigger (USA) [!]":             "chronotrigger",
		"Chrono Trigger OST":                   "chronotrigger",
		"Chrono Trigger - Original Soundtrack": "chronotrigger",
		"Mario & Luigi":                        "marioandluigi",
	}
	for in, want := range cases {
		if got := ostNorm(in); got != want {
			t.Fatalf("%q → %q, want %q", in, got, want)
		}
	}
}

func TestFindOst(t *testing.T) {
	lib := t.TempDir()
	rom := filepath.Join(lib, "snes", "Chrono Trigger (USA).sfc")
	writeOstFile(t, rom, "rom")
	ost := filepath.Join(lib, "snes", "music", "Chrono Trigger OST")
	writeOstFile(t, filepath.Join(ost, "10 - Corridors of Time.mp3"), "b")
	writeOstFile(t, filepath.Join(ost, "2 - Peaceful Day.ogg"), "a")
	writeOstFile(t, filepath.Join(ost, "cover.jpg"), "x")
	writeOstFile(t, filepath.Join(ost, "Disc 2", "1 - To Far Away Times.flac"), "c")
	writeOstFile(t, filepath.Join(lib, "snes", "music", "Other Game", "1.mp3"), "z")

	folder, tracks := FindOst(rom, "", "snes")
	if folder != ost || len(tracks) != 3 {
		t.Fatalf("folder %q tracks %+v", folder, tracks)
	}
	names := []string{tracks[0].Name, tracks[1].Name, tracks[2].Name}
	if names[0] != "2 - Peaceful Day.ogg" || names[1] != "10 - Corridors of Time.mp3" || names[2] != "Disc 2/1 - To Far Away Times.flac" {
		t.Fatalf("order: %v", names)
	}

	// Одиночный файл по названию игры на уровень выше. / A single file by title one level up.
	rom2 := filepath.Join(lib, "psx", "Final Fantasy VII (Disc 1)", "FF7 (Disc 1).cue")
	writeOstFile(t, rom2, "cue")
	writeOstFile(t, filepath.Join(lib, "psx", "ost", "Final Fantasy VII.mp3"), "m")
	if _, tr := FindOst(rom2, "Final Fantasy VII", "psx"); len(tr) != 1 {
		t.Fatalf("by title: %+v", tr)
	}
	if _, tr := FindOst(rom2, "", "psx"); len(tr) != 1 {
		t.Fatalf("by multi-disc folder name: %+v", tr)
	}
	writeOstFile(t, filepath.Join(lib, "snes", "music", "snes.mp3"), "s")
	if _, tr := FindOst(filepath.Join(lib, "snes", "Nothing.sfc"), "", "snes"); tr != nil {
		t.Fatalf("nothing expected: %+v", tr)
	}
}

func TestOstRoutes(t *testing.T) {
	lib := t.TempDir()
	writeOstFile(t, filepath.Join(lib, "gba", "Game.gba"), "rom")
	writeOstFile(t, filepath.Join(lib, "gba", "soundtrack", "Game", "01.mp3"), "track-one")
	mux := http.NewServeMux()
	registerOstRoutes(mux, func() {})
	q := url.Values{"consoleCode": {"gba"}, "romFileName": {"Game.gba"}, "libraryPath": {lib}}.Encode()

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/native/fs/ost?"+q, nil))
	var out struct {
		Folder string     `json:"folder"`
		Tracks []OstTrack `json:"tracks"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil || len(out.Tracks) != 1 || out.Folder != "Game" {
		t.Fatalf("list: %v %s", err, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), lib) {
		t.Fatal("absolute paths must not leak")
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/native/fs/ost/track?n=0&"+q, nil))
	if rec.Code != 200 || rec.Body.String() != "track-one" {
		t.Fatalf("track: %d %q", rec.Code, rec.Body.String())
	}
	for _, n := range []string{"1", "-1", "x"} {
		rec = httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/native/fs/ost/track?n="+n+"&"+q, nil))
		if rec.Code != 404 {
			t.Fatalf("n=%s: %d", n, rec.Code)
		}
	}
}
