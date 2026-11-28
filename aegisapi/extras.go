package aegisapi

// «Темы и тулзы» (Среда → Темы и тулзы): набор для флешки собирается заранее.
// Go скачивает выбранные темы и инструменты в кэш приложения (appDir/cache/extras),
// а кнопка «Загрузить на флешку» потом берёт файлы оттуда и раскладывает их в окне.
// Скачиваются только адреса из строгого списка: темы (как в themes.go) и репозитории
// инструментов из extrasRepos. Ничего не запускается, это только файлы.
//
// "Themes and tools" (Environment → Themes & tools): the card kit is put together first.
// Go downloads the chosen themes and tools into the app cache (appDir/cache/extras), and the
// "Copy to card" button later takes the files from there and lays them out in the window.
// Only addresses from a strict list are fetched: themes (as in themes.go) and the tool
// repositories in extrasRepos. Nothing is executed; these are only files.

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"sync"
)

// Репозитории инструментов из каталога src/utils/extrasCatalog.ts. Тест каталога
// проверяет, что каждый адрес оттуда проходит этот список.
// Tool repositories from the catalog in src/utils/extrasCatalog.ts. The catalog test
// checks that every address from there passes this list.
var extrasRepos = []string{
	"JohnIrvine1433/ThemeMaster",
	"SjslTech/R36S-Background-Music-Player",
	"josegonzalez/miyoo-speedtest",
	"hotcereal/time-quick-fix",
	"josegonzalez/minui-terminal-pak",
	"josegonzalez/minui-syncthing-pak",
	"rommapp/grout",
}

const extrasMaxBytes = 1 << 30 // 1 ГБ / 1 GB

var extrasDotSegRe = regexp.MustCompile(`/\.\.?(/|$)`)

var extrasKeyRe = regexp.MustCompile(`^[A-Za-z0-9_.:@%-]{1,200}$`)

var extrasPatterns = func() []*regexp.Regexp {
	var out []*regexp.Regexp
	for _, repo := range extrasRepos {
		r := regexp.QuoteMeta(repo)
		out = append(out,
			// Архив репозитория. / A repository archive.
			regexp.MustCompile(`^https://codeload\.github\.com/`+r+`/zip/HEAD$`),
			// Файл последнего релиза с постоянным именем. / A latest-release file with a fixed name.
			regexp.MustCompile(`^https://github\.com/`+r+`/releases/latest/download/[A-Za-z0-9._-]+$`),
			// Один файл из репозитория. / A single file from the repository.
			regexp.MustCompile(`^https://raw\.githubusercontent\.com/`+r+`/HEAD/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$`),
		)
	}
	return out
}()

func isExtrasDownloadURL(u string) bool {
	if isThemeDownloadURL(u) {
		return true
	}
	for _, re := range extrasPatterns {
		if re.MatchString(u) {
			// «..» в пути не пропускаем. / No ".." path segments.
			if extrasDotSegRe.MatchString(u) {
				return false
			}
			return true
		}
	}
	return false
}

type extrasJob struct {
	mu    sync.Mutex
	State string `json:"state"` // download | done | error
	Done  int64  `json:"done"`
	Total int64  `json:"total"`
	Error string `json:"error,omitempty"`
}

func (j *extrasJob) snapshot() map[string]interface{} {
	j.mu.Lock()
	defer j.mu.Unlock()
	return map[string]interface{}{"ok": true, "state": j.State, "done": j.Done, "total": j.Total, "error": j.Error}
}

type extrasProgress struct {
	job *extrasJob
}

func (p extrasProgress) Write(b []byte) (int, error) {
	p.job.mu.Lock()
	p.job.Done += int64(len(b))
	over := p.job.Done > extrasMaxBytes
	p.job.mu.Unlock()
	if over {
		return 0, fmt.Errorf("file is larger than %d bytes", extrasMaxBytes)
	}
	return len(b), nil
}

// RegisterExtrasRoutes:
//
//	POST   /api/extras/fetch?key=&url=  → скачать в кэш / download into the cache
//	GET    /api/extras/status?key=      → {state, done, total, error} (state=none, если нет)
//	GET    /api/extras/file?key=        → скачанный файл / the downloaded file
//	DELETE /api/extras/file?key=        → удалить из кэша / remove from the cache
func RegisterExtrasRoutes(mux *http.ServeMux, appDir string, touch func(), client *http.Client) {
	if touch == nil {
		touch = func() {}
	}
	if client == nil {
		client = portMasterHTTPClient()
	}
	cacheDir := filepath.Join(appDir, "cache", "extras")
	var mu sync.Mutex
	jobs := map[string]*extrasJob{}

	pathOf := func(key string) string {
		sum := sha1.Sum([]byte(key))
		return filepath.Join(cacheDir, hex.EncodeToString(sum[:])+".bin")
	}
	writeJSON := func(w http.ResponseWriter, code int, v interface{}) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(v)
	}
	keyOf := func(w http.ResponseWriter, r *http.Request) (string, bool) {
		key := r.URL.Query().Get("key")
		if !extrasKeyRe.MatchString(key) {
			writeJSON(w, http.StatusBadRequest, map[string]interface{}{"ok": false, "error": "bad key"})
			return "", false
		}
		return key, true
	}

	run := func(job *extrasJob, src, dst string) {
		fail := func(err error) {
			job.mu.Lock()
			job.State, job.Error = "error", err.Error()
			job.mu.Unlock()
		}
		resp, err := client.Get(src)
		if err != nil {
			fail(err)
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			fail(fmt.Errorf("HTTP %d", resp.StatusCode))
			return
		}
		job.mu.Lock()
		job.Total = resp.ContentLength
		job.mu.Unlock()
		if err := os.MkdirAll(cacheDir, 0o755); err != nil {
			fail(err)
			return
		}
		tmp, err := os.CreateTemp(cacheDir, "dl-*.part")
		if err != nil {
			fail(err)
			return
		}
		_, err = io.Copy(io.MultiWriter(tmp, extrasProgress{job}), resp.Body)
		cerr := tmp.Close()
		if err == nil {
			err = cerr
		}
		if err == nil {
			_ = os.Remove(dst)
			err = os.Rename(tmp.Name(), dst)
		}
		if err != nil {
			_ = os.Remove(tmp.Name())
			fail(err)
			return
		}
		job.mu.Lock()
		job.State = "done"
		job.mu.Unlock()
	}

	mux.HandleFunc("/api/extras/fetch", func(w http.ResponseWriter, r *http.Request) {
		touch()
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]interface{}{"ok": false, "error": "POST only"})
			return
		}
		key, ok := keyOf(w, r)
		if !ok {
			return
		}
		src := r.URL.Query().Get("url")
		if !isExtrasDownloadURL(src) {
			writeJSON(w, http.StatusBadRequest, map[string]interface{}{"ok": false, "error": "url not allowed"})
			return
		}
		mu.Lock()
		if j := jobs[key]; j != nil {
			j.mu.Lock()
			running := j.State == "download"
			j.mu.Unlock()
			if running {
				mu.Unlock()
				writeJSON(w, http.StatusOK, j.snapshot())
				return
			}
		}
		job := &extrasJob{State: "download", Total: -1}
		jobs[key] = job
		mu.Unlock()
		go run(job, src, pathOf(key))
		writeJSON(w, http.StatusOK, job.snapshot())
	})

	mux.HandleFunc("/api/extras/status", func(w http.ResponseWriter, r *http.Request) {
		touch()
		key, ok := keyOf(w, r)
		if !ok {
			return
		}
		mu.Lock()
		job := jobs[key]
		mu.Unlock()
		if job != nil {
			writeJSON(w, http.StatusOK, job.snapshot())
			return
		}
		// Скачано в прошлый запуск. / Downloaded in an earlier run.
		if st, err := os.Stat(pathOf(key)); err == nil {
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "state": "done", "done": st.Size(), "total": st.Size()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "state": "none"})
	})

	mux.HandleFunc("/api/extras/file", func(w http.ResponseWriter, r *http.Request) {
		touch()
		key, ok := keyOf(w, r)
		if !ok {
			return
		}
		p := pathOf(key)
		switch r.Method {
		case http.MethodDelete:
			mu.Lock()
			delete(jobs, key)
			mu.Unlock()
			if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
				writeJSON(w, http.StatusInternalServerError, map[string]interface{}{"ok": false, "error": err.Error()})
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true})
		case http.MethodGet:
			f, err := os.Open(p)
			if err != nil {
				http.Error(w, "not downloaded", http.StatusNotFound)
				return
			}
			defer f.Close()
			st, _ := f.Stat()
			w.Header().Set("Content-Type", "application/octet-stream")
			w.Header().Set("Cache-Control", "no-store")
			if st != nil {
				w.Header().Set("Content-Length", strconv.FormatInt(st.Size(), 10))
			}
			_, _ = io.Copy(w, f)
		default:
			http.Error(w, "GET or DELETE", http.StatusMethodNotAllowed)
		}
	})
}
