package aegisapi

import (
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

// Саундтрек игры (роудмап 0.7.0): мини-плеер в карточке игры играет музыку из локальных файлов.
// Из интернета ничего не скачивается.
//
// GET /api/native/fs/ost?<ром>&title=<название>          → {tracks:[{n,name,size}], folder}
// GET /api/native/fs/ost/track?<ром>&title=…&n=<номер>   → сам файл (с Range, для перемотки)
//
// Где ищется: в папках music/, ost/, soundtrack/ (и media/music/ и т. п.) рядом с ромом и уровнем
// выше. Подходит папка или файл, имя которых совпадает с именем рома, папкой многодисковой игры или
// названием игры без регионов и тегов («Chrono Trigger (USA)» = «Chrono Trigger OST»).
//
// Game soundtrack (roadmap 0.7.0): a mini player in the game card plays local audio files.
// Nothing is downloaded.
//
// Where: music/, ost/, soundtrack/ (and media/music/ etc.) next to the ROM and one level up. A folder
// or file matches when its name equals the ROM name, the multi-disc folder or the game title without
// regions and tags ("Chrono Trigger (USA)" = "Chrono Trigger OST").

// OstSearchDirs: папки саундтреков относительно папки рома. / Soundtrack folders relative to the ROM.
var OstSearchDirs = []string{
	"music", "ost", "soundtrack", "soundtracks", "media/music", "media/ost", "media/soundtrack",
	"downloaded_media/music",
}

// OstAudioExts: форматы, которые играет окно (WebView2/Edge, WebKit). / Formats the window can play.
var OstAudioExts = map[string]bool{
	".mp3": true, ".ogg": true, ".oga": true, ".opus": true, ".flac": true, ".wav": true, ".m4a": true, ".aac": true, ".webm": true,
}

// OstMaxTracks: больше треков не показываем. / Track list cap.
const OstMaxTracks = 500

var (
	ostTagRe   = regexp.MustCompile(`\([^)]*\)|\[[^\]]*\]`)
	ostWordsRe = regexp.MustCompile(`\b(original soundtrack|soundtrack|ost|music|bgm)\b`)
)

// ostNorm приводит имя к виду для сравнения: без тегов, регистра, слов OST/Soundtrack и знаков.
// ostNorm normalizes a name for matching: no tags, case, OST/Soundtrack words or punctuation.
func ostNorm(s string) string {
	s = strings.ToLower(ostTagRe.ReplaceAllString(s, " "))
	s = strings.ReplaceAll(s, "&", " and ")
	s = ostWordsRe.ReplaceAllString(s, " ")
	var b strings.Builder
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isOstAudio(p string) bool { return OstAudioExts[strings.ToLower(filepath.Ext(p))] }

// OstTrack — трек саундтрека. / A soundtrack track.
type OstTrack struct {
	N    int    `json:"n"`
	Name string `json:"name"`
	Size int64  `json:"size"`
	path string
}

// collectAudio собирает аудиофайлы папки (и подпапок дисков, до 2 уровней).
// collectAudio gathers the folder's audio files (and disc subfolders, up to 2 levels).
func collectAudio(dir string, depth int, out *[]string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if len(*out) >= OstMaxTracks {
			return
		}
		p := filepath.Join(dir, e.Name())
		if e.IsDir() {
			if depth > 0 {
				collectAudio(p, depth-1, out)
			}
			continue
		}
		if isOstAudio(p) && !strings.HasPrefix(e.Name(), ".") {
			*out = append(*out, p)
		}
	}
}

// naturalLess: «2 - Title» раньше «10 - Title». / Natural order: "2" before "10".
func naturalLess(a, b string) bool {
	a, b = strings.ToLower(a), strings.ToLower(b)
	for a != "" && b != "" {
		ia, ib := leadingDigits(a), leadingDigits(b)
		if ia > 0 && ib > 0 {
			na, _ := strconv.Atoi(strings.TrimLeft(a[:ia], "0") + "0")
			nb, _ := strconv.Atoi(strings.TrimLeft(b[:ib], "0") + "0")
			if na != nb {
				return na < nb
			}
			a, b = a[ia:], b[ib:]
			continue
		}
		if a[0] != b[0] {
			return a[0] < b[0]
		}
		a, b = a[1:], b[1:]
	}
	return len(a) < len(b)
}

func leadingDigits(s string) int {
	i := 0
	for i < len(s) && i < 9 && s[i] >= '0' && s[i] <= '9' {
		i++
	}
	return i
}

// FindOst ищет саундтрек для рома. title — название игры из библиотеки (может быть пустым),
// consoleCode — код консоли (её папку не считаем папкой игры).
// FindOst finds the soundtrack of a ROM. title is the library title (may be empty); the console
// folder (consoleCode) is not taken for a game folder.
func FindOst(romPath, title, consoleCode string) (string, []OstTrack) {
	stem := strings.TrimSuffix(filepath.Base(romPath), filepath.Ext(romPath))
	dir := filepath.Dir(romPath)
	want := map[string]bool{}
	names := []string{stem, title}
	// Папка многодисковой игры, но не папка консоли («snes.mp3» не саундтрек каждой игры).
	// The multi-disc folder, but not the console folder ("snes.mp3" is not every game's soundtrack).
	if parent := filepath.Base(dir); !strings.EqualFold(parent, consoleCode) {
		names = append(names, parent)
	}
	for _, s := range names {
		if n := ostNorm(s); len(n) >= 2 {
			want[n] = true
		}
	}
	for _, base := range []string{dir, filepath.Dir(dir)} {
		for _, sub := range OstSearchDirs {
			folder := filepath.Join(base, filepath.FromSlash(sub))
			entries, err := os.ReadDir(folder)
			if err != nil {
				continue
			}
			var files []string
			matched := ""
			for _, e := range entries {
				name := e.Name()
				p := filepath.Join(folder, name)
				if e.IsDir() {
					if want[ostNorm(name)] {
						collectAudio(p, 2, &files)
						matched = p
					}
				} else if isOstAudio(p) && want[ostNorm(strings.TrimSuffix(name, filepath.Ext(name)))] {
					files = append(files, p)
					if matched == "" {
						matched = folder
					}
				}
				if len(files) >= OstMaxTracks {
					break
				}
			}
			if len(files) == 0 {
				continue
			}
			sort.SliceStable(files, func(i, j int) bool { return naturalLess(files[i], files[j]) })
			tracks := make([]OstTrack, 0, len(files))
			for i, f := range files {
				var size int64
				if st, err := os.Stat(f); err == nil {
					size = st.Size()
				}
				rel, err := filepath.Rel(matched, f)
				if err != nil || strings.HasPrefix(rel, "..") {
					rel = filepath.Base(f)
				}
				tracks = append(tracks, OstTrack{N: i, Name: filepath.ToSlash(rel), Size: size, path: f})
			}
			return matched, tracks
		}
	}
	return "", nil
}

// resolveOst: ром по запросу (как у мануала) и его саундтрек. / The ROM of a request and its soundtrack.
func resolveOst(q url.Values) (string, []OstTrack) {
	for _, c := range RomPathCandidates(q.Get("consoleCode"), q.Get("romFileName"), q.Get("relativePath"), q.Get("libraryPath"), q.Get("sdCardPath")) {
		if st, err := os.Stat(c); err == nil && !st.IsDir() {
			return FindOst(c, q.Get("title"), q.Get("consoleCode"))
		}
	}
	return "", nil
}

// registerOstRoutes добавляет /api/native/fs/ost и /api/native/fs/ost/track.
// registerOstRoutes adds /api/native/fs/ost and /api/native/fs/ost/track.
func registerOstRoutes(mux *http.ServeMux, touch func()) {
	mux.HandleFunc("/api/native/fs/ost", func(w http.ResponseWriter, r *http.Request) {
		touch()
		folder, tracks := resolveOst(r.URL.Query())
		if tracks == nil {
			tracks = []OstTrack{}
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]any{"folder": filepath.Base(folder), "tracks": tracks})
	})
	// Трек отдаётся по номеру из того же поиска: произвольный путь сюда не передать.
	// A track is served by its index in the same search: no arbitrary path can be passed.
	mux.HandleFunc("/api/native/fs/ost/track", func(w http.ResponseWriter, r *http.Request) {
		touch()
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		n, err := strconv.Atoi(r.URL.Query().Get("n"))
		_, tracks := resolveOst(r.URL.Query())
		if err != nil || n < 0 || n >= len(tracks) {
			http.Error(w, "track not found", http.StatusNotFound)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		http.ServeFile(w, r, tracks[n].path)
	})
}
