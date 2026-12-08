package aegiscore

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Часть реального индекса Sony_-_PlayStation (libretro-thumbnails). / A slice of the real PSX index.
var psxSample = []string{
	"Final Fantasy (Japan)", "Final Fantasy IX (USA) (Disc 1)", "Final Fantasy IX (USA)",
	"Final Fantasy V (Japan, Asia)", "Final Fantasy VI (Japan)",
	"Final Fantasy VII (Europe) (Disc 1)", "Final Fantasy VII (Europe)", "Final Fantasy VII (Japan) (Disc 1)",
	"Final Fantasy VII (USA) (Disc 1)", "Final Fantasy VII (USA) (Disc 2)", "Final Fantasy VII (USA) (Interactive Sampler CD)",
	"Final Fantasy VII (USA) (Square Soft on PlayStation Previews)", "Final Fantasy VII (USA)",
	"Final Fantasy VII International (Japan) (Disc 1)",
	"Final Fantasy VIII (USA) (Disc 1)", "Final Fantasy VIII (USA) (Disc 2)", "Final Fantasy VIII (USA) (Disc 4)", "Final Fantasy VIII (USA)",
	"Crash Bandicoot (USA)", "Crash Bandicoot 2 - Cortex Strikes Back (USA)", "Tekken 2 (USA)", "Tekken 3 (USA)",
}

func psxEntries() []libretroEntry {
	d := newIndexData(thumbSourceGitHub)
	for _, n := range psxSample {
		d.addPath("Named_Boxarts/"+n+".png", "100644")
	}
	return d.entries()
}

func TestMatchTitleVariants(t *testing.T) {
	entries := psxEntries()
	cases := []struct{ file, want string }{
		{"Final Fantasy VII - Disc 1.chd", "Final Fantasy VII (USA)"},
		{"Final Fantasy VII CD1.chd", "Final Fantasy VII (USA)"},
		{"Final Fantasy 7 Disc 1.pbp", "Final Fantasy VII (USA)"},
		{"Final Fantasy 7 (RUS).chd", "Final Fantasy VII (USA)"},
		{"Final Fantasy VIII - Disc 2.chd", "Final Fantasy VIII (USA) (Disc 2)"},
		{"Crash Bandicoot 2.chd", "Crash Bandicoot 2 - Cortex Strikes Back (USA)"},
		{"Tekken.chd", ""},
	}
	for _, c := range cases {
		stem := strings.TrimSuffix(c.file, c.file[strings.LastIndex(c.file, "."):])
		clean := ExtractCleanTitle(c.file)
		got := matchInEntriesDisc(entries, clean, BuildComparisonKey(clean), "USA", discNumber(stem)).FileName
		if got != c.want {
			t.Errorf("%s: got %q, want %q", c.file, got, c.want)
		}
	}
}

func TestPickRegionSkipsDemos(t *testing.T) {
	got := pickRegionDisc([]string{
		"Final Fantasy VII (USA) (Interactive Sampler CD)", "Final Fantasy VII (USA)", "Final Fantasy VII (Europe)",
	}, "USA", "")
	if got != "Final Fantasy VII (USA)" {
		t.Fatalf("got %q", got)
	}
}

func TestExpandTitleAbbreviationsGo(t *testing.T) {
	cases := map[string]string{
		"FF7":           "Final Fantasy VII",
		"FFVII":         "Final Fantasy VII",
		"FF 8 - Disc 1": "Final Fantasy VIII - Disc 1",
		"MGS":           "Metal Gear Solid",
		"REV":           "REV",
		"Final Fantasy": "Final Fantasy",
	}
	for in, want := range cases {
		if got := ExpandTitleAbbreviations(in); got != want {
			t.Errorf("%q: got %q, want %q", in, got, want)
		}
	}
}

func TestComparisonKeyDropsDisc(t *testing.T) {
	for _, s := range []string{"Final Fantasy VII - Disc 1", "Final Fantasy VII CD1", "Final Fantasy VII Disc 2"} {
		if k := BuildComparisonKey(s); k != "finalfantasy7" {
			t.Errorf("%q → %q", s, k)
		}
	}
	if k := BuildComparisonKey("Disc 1"); k == "" {
		t.Errorf("empty key")
	}
}

// Ссылка «(Disc 1)» ведёт на настоящую картинку на GitHub, а не на старый сервер.
// A "(Disc 1)" link resolves to the real image on GitHub, not the old server.
func TestThumbLinkResolvesToRaw(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "Europe") {
			_, _ = w.Write([]byte("Final Fantasy VII (Europe) [Alt].png"))
			return
		}
		w.WriteHeader(404)
	}))
	defer srv.Close()
	oldRaw := libretroRawBase
	libretroRawBase = srv.URL
	thumbLinkMu.Lock()
	thumbLinkTargets = map[string]string{}
	thumbLinkMu.Unlock()
	defer func() { libretroRawBase = oldRaw }()

	d := newIndexData(thumbSourceGitHub)
	d.addPath("Named_Boxarts/Final Fantasy VII (USA).png", "100644")
	d.addPath("Named_Boxarts/Final Fantasy VII (USA) (Disc 1).png", "120000")
	d.addPath("Named_Boxarts/Final Fantasy VII (Europe) [Alt].png", "100644")
	d.addPath("Named_Boxarts/Final Fantasy VII (Europe) (Rev 1).png", "120000")

	u := thumbURL(d, "Sony - PlayStation", ThumbBoxarts, "Final Fantasy VII (USA) (Disc 1)")
	if !strings.HasPrefix(u, srv.URL) || !strings.Contains(u, "Final%20Fantasy%20VII%20%28USA%29.png") {
		t.Fatalf("disc link: %s", u)
	}
	u = thumbURL(d, "Sony - PlayStation", ThumbBoxarts, "Final Fantasy VII (Europe) (Rev 1)")
	if !strings.HasPrefix(u, srv.URL) || !strings.Contains(u, "%5BAlt%5D") {
		t.Fatalf("fetched link: %s", u)
	}
}
