package aegiscore

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCheckScrapeHosts(t *testing.T) {
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-RateLimit-Remaining", "0")
		w.Header().Set("X-RateLimit-Reset", "1900000000")
	}))
	defer gh.Close()
	down := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusBadGateway) }))
	defer down.Close()
	oGH, oRaw, oOld := libretroGitHubAPIBase, libretroRawBase, libretroThumbnailsBase
	defer func() { libretroGitHubAPIBase, libretroRawBase, libretroThumbnailsBase = oGH, oRaw, oOld }()
	libretroGitHubAPIBase, libretroRawBase, libretroThumbnailsBase = gh.URL, gh.URL, down.URL

	out := CheckScrapeHosts("http://127.0.0.1:1", 3*time.Second)
	got := map[string]HostCheck{}
	for _, c := range out {
		got[c.ID] = c
	}
	if c := got["github-api"]; !c.OK || c.Remaining == nil || *c.Remaining != 0 || c.Reset == "" {
		t.Errorf("github-api %+v", c)
	}
	if c := got["libretro"]; c.OK || c.Status != 502 {
		t.Errorf("libretro %+v", c)
	}
	if c := got["screenscraper"]; c.OK || c.Error == "" {
		t.Errorf("screenscraper %+v", c)
	}
}
