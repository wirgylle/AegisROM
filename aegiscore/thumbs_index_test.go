package aegiscore

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type fakeTreeEntry struct {
	Path string `json:"path"`
	Mode string `json:"mode"`
	Type string `json:"type"`
	SHA  string `json:"sha"`
}

// withGitHubServer поднимает фейковый GitHub API. truncated=true — рекурсивное дерево обрезано,
// и клиент должен дочитать папки по одной.
func withGitHubServer(t *testing.T, files map[string]string, truncated bool, status int) *int32 {
	t.Helper()
	var hits int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
		if status != 200 {
			w.WriteHeader(status)
			return
		}
		path := r.URL.Path
		var out struct {
			Tree      []fakeTreeEntry `json:"tree"`
			Truncated bool            `json:"truncated"`
		}
		switch {
		case strings.HasSuffix(path, "/git/trees/HEAD") && r.URL.Query().Get("recursive") == "1":
			out.Truncated = truncated
			if !truncated {
				for p, mode := range files {
					out.Tree = append(out.Tree, fakeTreeEntry{Path: p, Mode: mode, Type: "blob"})
				}
			}
		case strings.HasSuffix(path, "/git/trees/HEAD"):
			dirs := map[string]bool{}
			for p := range files {
				if i := strings.IndexByte(p, '/'); i > 0 {
					dirs[p[:i]] = true
				}
			}
			for d := range dirs {
				out.Tree = append(out.Tree, fakeTreeEntry{Path: d, Type: "tree", SHA: "sha-" + d})
			}
		default:
			dir := strings.TrimPrefix(path[strings.LastIndex(path, "/")+1:], "sha-")
			for p, mode := range files {
				if strings.HasPrefix(p, dir+"/") {
					out.Tree = append(out.Tree, fakeTreeEntry{Path: strings.TrimPrefix(p, dir+"/"), Mode: mode, Type: "blob"})
				}
			}
		}
		_ = json.NewEncoder(w).Encode(out)
	}))
	// Старый сервер в этих тестах всегда недоступен. / The old server is always down here.
	old := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusBadGateway) }))
	oBase, oGH, oRaw, oDelay := libretroThumbnailsBase, libretroGitHubAPIBase, libretroRawBase, libretroIndexRetryDelay
	libretroThumbnailsBase, libretroGitHubAPIBase, libretroRawBase, libretroIndexRetryDelay = old.URL, srv.URL, "https://raw.example", 0
	cacheMu.Lock()
	libretroIndexCache = make(map[string][]libretroEntry)
	libretroIndexInfo = make(map[string]*libretroIndexData)
	libretroIndexFailures = make(map[string]indexFailure)
	libretroDiskCacheDir = ""
	cacheMu.Unlock()
	// Прямую проверку на raw выключаем: в тестах нет сети. / No network in tests: the raw probe is off.
	probeMu.Lock()
	rawDownUntil = time.Now().Add(time.Hour)
	probeCache = map[string]probeResult{}
	probeMu.Unlock()
	t.Cleanup(func() {
		srv.Close()
		old.Close()
		probeMu.Lock()
		rawDownUntil = time.Time{}
		probeMu.Unlock()
		libretroThumbnailsBase, libretroGitHubAPIBase, libretroRawBase, libretroIndexRetryDelay = oBase, oGH, oRaw, oDelay
		SetLibretroIndexCacheDir("")
	})
	return &hits
}

var nesFiles = map[string]string{
	"Named_Boxarts/1942 (Japan, USA).png":                  "100644",
	"Named_Snaps/1942 (Japan, USA).png":                    "100644",
	"Named_Boxarts/Contra (USA).png":                       "100644",
	"Named_Titles/Contra (USA).png":                        "100644",
	"Named_Boxarts/E.T. - The Extra-Terrestrial (USA).png": "100644",
	"Named_Boxarts/Linked Game (USA).png":                  "120000",
	"README.md":                                            "100644",
}

const nesSys = "Nintendo - Nintendo Entertainment System"

func TestGitHubIndexAndExistingTypesOnly(t *testing.T) {
	for _, truncated := range []bool{false, true} {
		withGitHubServer(t, nesFiles, truncated, 200)
		m := MatchLibretroRom(nesSys, "", "Contra", "contra", "USA")
		if m.FileName != "Contra (USA)" {
			t.Fatalf("truncated=%v: %+v", truncated, m)
		}
		media := LibretroMediaURLs(nesSys, m.FileName)
		wantBox := "https://raw.example/libretro-thumbnails/Nintendo_-_Nintendo_Entertainment_System/HEAD/Named_Boxarts/Contra%20%28USA%29.png"
		if media.BoxArt != wantBox {
			t.Errorf("boxart %q", media.BoxArt)
		}
		// Скриншота у Contra нет — ссылки нет (раньше был заведомый 404). / No snap → no URL.
		if media.Snap != "" || media.Title == "" || media.Logo != "" {
			t.Errorf("types: %+v", media)
		}
	}
}

func TestNumberTitleAndFileNameMatch(t *testing.T) {
	withGitHubServer(t, nesFiles, false, 200)
	// Имя файла как в No-Intro — точное совпадение. / No-Intro file name → exact.
	if m := MatchLibretroRom(nesSys, "1942 (Japan, USA)", "1942", "1942", "USA"); m.FileName != "1942 (Japan, USA)" {
		t.Errorf("file stem: %+v", m)
	}
	// Название «1942» без имени файла тоже находится (раньше — «нет названия»).
	if m := MatchLibretroRom(nesSys, "", "1942", BuildComparisonKey("1942"), "USA"); m.FileName != "1942 (Japan, USA)" {
		t.Errorf("number title: %+v", m)
	}
	// «000123» — по-прежнему номер. / Still a number.
	if m := MatchLibretroRom(nesSys, "", "000123", "000123", "USA"); m.ReasonCode != MissNoTitle {
		t.Errorf("000123: %+v", m)
	}
	// Символы, которые Libretro заменяет на «_». / Characters Libretro replaces.
	if got := SanitizeThumbName(`Tom & Jerry: "x"?`); got != `Tom _ Jerry_ _x__` {
		t.Errorf("sanitize %q", got)
	}
	// Симлинк — со старого сервера, raw.githubusercontent отдал бы текст ссылки.
	if u := LibretroMediaURLs(nesSys, "Linked Game (USA)").BoxArt; !strings.HasPrefix(u, libretroThumbnailsBase) {
		t.Errorf("symlink url %q", u)
	}
}

func TestGitHubIndexDiskCache(t *testing.T) {
	hits := withGitHubServer(t, nesFiles, false, 200)
	SetLibretroIndexCacheDir(t.TempDir())
	if m := MatchLibretroRom(nesSys, "", "Contra", "contra", "USA"); m.FileName == "" {
		t.Fatalf("%+v", m)
	}
	first := atomic.LoadInt32(hits)
	cacheMu.Lock()
	libretroIndexCache = make(map[string][]libretroEntry)
	libretroIndexInfo = make(map[string]*libretroIndexData)
	cacheMu.Unlock()
	if m := MatchLibretroRom(nesSys, "", "Contra", "contra", "USA"); m.FileName == "" {
		t.Fatalf("from disk: %+v", m)
	}
	if atomic.LoadInt32(hits) != first {
		t.Errorf("второй запуск должен читать список с диска / second run must use the disk cache")
	}
	if u := LibretroMediaURLs(nesSys, "Contra (USA)").Snap; u != "" {
		t.Errorf("types must survive the disk cache: snap %q", u)
	}
}

func TestGitHubMissingRepoIsNoSystem(t *testing.T) {
	withGitHubServer(t, nil, false, http.StatusNotFound)
	if m := MatchLibretroRom("Nintendo - Switch", "", "Zelda", "zelda", "USA"); m.ReasonCode != MissNoSystem {
		t.Errorf("%+v", m)
	}
}

func TestGitHubRateLimitFallsBackToNetworkReason(t *testing.T) {
	withGitHubServer(t, nil, false, http.StatusForbidden)
	if m := MatchLibretroRom(nesSys, "", "Contra", "contra", "USA"); m.ReasonCode != MissNetwork {
		t.Errorf("%+v", m)
	}
}

// Лимит GitHub + старый сервер 404: это «нет связи» с понятной причиной, а не «консоль не поддерживается».
// GitHub quota + old server 404: a connection problem with a clear reason, not "console unsupported".
func TestGitHubQuotaAndOldServer404IsNetwork(t *testing.T) {
	withGitHubServer(t, nil, false, 200)
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-RateLimit-Remaining", "0")
		w.Header().Set("X-RateLimit-Reset", "1900000000")
		w.WriteHeader(http.StatusForbidden)
	}))
	defer gh.Close()
	old := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusNotFound) }))
	defer old.Close()
	libretroGitHubAPIBase, libretroThumbnailsBase, libretroRawBase = gh.URL, old.URL, ""
	m := MatchLibretroRom("Sony - PlayStation 2", "Okami (USA)", "Okami", "okami", "USA")
	if m.ReasonCode != MissNetwork {
		t.Fatalf("code %+v", m)
	}
	if !strings.Contains(m.Reason, "лимит запросов GitHub") || !strings.Contains(m.Reason, "thumbnails.libretro.com") {
		t.Errorf("reason %q", m.Reason)
	}
}

// Список не загрузился, но картинка с точным именем файла есть на raw.githubusercontent.com.
// The list failed, but an image with the exact file name exists on raw.
func TestProbeByFileNameWhenIndexDown(t *testing.T) {
	withGitHubServer(t, nil, false, http.StatusBadGateway)
	raw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasSuffix(r.URL.Path, "/Named_Boxarts/Okami (USA).png"):
			_, _ = w.Write([]byte("\x89PNG\r\n\x1a\nfake"))
		case strings.HasSuffix(r.URL.Path, "/Named_Snaps/Okami (USA).png"):
			_, _ = w.Write([]byte("Okami (Europe).png"))
		case strings.HasSuffix(r.URL.Path, "/Named_Snaps/Okami (Europe).png"):
			_, _ = w.Write([]byte("\x89PNG\r\n\x1a\nfake"))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer raw.Close()
	libretroRawBase = raw.URL
	ResetLibretroFailures()
	probeMu.Lock()
	probeCache = map[string]probeResult{}
	probeMu.Unlock()
	m := MatchLibretroRom("Sony - PlayStation 2", "Okami (USA)", "Okami", "okami", "USA")
	if m.FileName != "Okami (USA)" || m.Probed == nil {
		t.Fatalf("%+v", m)
	}
	if !strings.Contains(m.Probed.BoxArt, "Okami%20%28USA%29.png") || !strings.Contains(m.Probed.Snap, "Okami%20%28Europe%29.png") || m.Probed.Title != "" {
		t.Errorf("%+v", *m.Probed)
	}
	if m2 := MatchLibretroRom("Sony - PlayStation 2", "Unknown Game (USA)", "Unknown Game", "unknowngame", "USA"); m2.ReasonCode != MissNetwork {
		t.Errorf("%+v", m2)
	}
}

// PS2: рекурсивное дерево GitHub отвечает 500 — список собирается по папкам Named_*.
// PS2: the recursive GitHub tree answers 500, so the list is read folder by folder.
func TestGitHubRecursive500FallsBackToFolders(t *testing.T) {
	withGitHubServer(t, nil, false, 200)
	files := map[string]string{
		"Named_Boxarts/Okami (USA).png":      "100644",
		"Named_Boxarts_1024/Okami (USA).png": "100644",
		"Named_Snaps/Okami (USA).png":        "100644",
	}
	var recursiveHits int32
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("recursive") == "1" {
			atomic.AddInt32(&recursiveHits, 1)
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		var out struct {
			Tree []fakeTreeEntry `json:"tree"`
		}
		path := r.URL.Path
		if strings.HasSuffix(path, "/git/trees/HEAD") {
			for _, d := range []string{"Named_Boxarts", "Named_Boxarts_1024", "Named_Snaps"} {
				out.Tree = append(out.Tree, fakeTreeEntry{Path: d, Type: "tree", SHA: "sha-" + d})
			}
		} else {
			dir := strings.TrimPrefix(path[strings.LastIndex(path, "/")+1:], "sha-")
			if dir == "Named_Boxarts_1024" {
				t.Errorf("Named_Boxarts_1024 не нужен / not needed")
			}
			for p, mode := range files {
				if strings.HasPrefix(p, dir+"/") {
					out.Tree = append(out.Tree, fakeTreeEntry{Path: strings.TrimPrefix(p, dir+"/"), Mode: mode, Type: "blob"})
				}
			}
		}
		_ = json.NewEncoder(w).Encode(out)
	}))
	defer gh.Close()
	libretroGitHubAPIBase = gh.URL
	m := MatchLibretroRom("Sony - PlayStation 2", "Okami (USA)", "Okami", "okami", "USA")
	if m.FileName != "Okami (USA)" {
		t.Fatalf("%+v", m)
	}
	if n := atomic.LoadInt32(&recursiveHits); n != 1 {
		t.Errorf("recursive hits %d, want 1 (then folders)", n)
	}
}

// Оба сервера ответили кодом: причина не «нет связи». / Both answered with a code: not "no connection".
func TestAnsweredErrorsAreNotNoConnection(t *testing.T) {
	withGitHubServer(t, nil, false, http.StatusInternalServerError)
	m := MatchLibretroRom("Sony - PlayStation 2", "", "Okami", "okami", "USA")
	if m.ReasonCode != MissNetwork || strings.Contains(m.Reason, "нет связи") || !strings.Contains(m.Reason, "серверы ответили ошибкой") {
		t.Errorf("%+v", m)
	}
}
