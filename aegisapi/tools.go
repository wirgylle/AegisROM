package aegisapi

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// Папка внешних утилит (chdman и т.п.) / Folder for external tools (chdman etc.).
//
// RU: В режиме «Единая папка» у корня хранилища есть tools/. Фронтенд сообщает
// её путь сюда (POST /api/native/tools/dir {"kind":"root"}), и поиск утилит
// смотрит туда первым. В режиме «Отдельные папки» пользователь может указать
// папку сам ({"kind":"manual"}). Пути хранятся в <appTools>/tools_dirs.json,
// чтобы работать и до того, как страница их пришлёт.
//
// EN: In "Single folder" mode the storage root has a tools/ folder. The frontend
// sends its path here (POST /api/native/tools/dir {"kind":"root"}) and tool
// lookup checks it first. In "Separate folders" mode the user can set a folder
// by hand ({"kind":"manual"}). Paths are kept in <appTools>/tools_dirs.json so
// they work before the page sends them again.

// Источник найденной утилиты. / Where a tool was found.
const (
	ToolSourceRoot   = "rootTools"   // <корень>/tools
	ToolSourceManual = "manualTools" // папка, указанная вручную / folder set by hand
	ToolSourcePicked = "picked"      // файл, выбранный кнопкой / file picked with the button
	ToolSourceApp    = "appTools"    // папка tools приложения / the app's own tools folder
	ToolSourceExeDir = "exeDir"      // рядом с AegisROM / next to the app
	ToolSourceKnown  = "known"       // известные места (MAME, RetroArch, Homebrew) / known places
	ToolSourcePath   = "path"        // PATH
)

// ToolDirs — папки утилит, присланные фронтендом. / Tool folders sent by the frontend.
type ToolDirs struct {
	Root   string `json:"root,omitempty"`
	Manual string `json:"manual,omitempty"`
}

const toolDirsFile = "tools_dirs.json"

// ToolExeName добавляет .exe на Windows. / Adds .exe on Windows.
func ToolExeName(name string) string {
	if runtime.GOOS == "windows" && !strings.HasSuffix(strings.ToLower(name), ".exe") {
		return name + ".exe"
	}
	return name
}

// LoadToolDirs читает сохранённые папки. / Reads the saved folders.
func LoadToolDirs(appToolsDir string) ToolDirs {
	var d ToolDirs
	raw, err := os.ReadFile(filepath.Join(appToolsDir, toolDirsFile))
	if err == nil {
		_ = json.Unmarshal(raw, &d)
	}
	return d
}

// SaveToolDirs сохраняет папки. / Saves the folders.
func SaveToolDirs(appToolsDir string, d ToolDirs) error {
	if err := os.MkdirAll(appToolsDir, 0o755); err != nil {
		return err
	}
	raw, _ := json.MarshalIndent(d, "", "  ")
	return os.WriteFile(filepath.Join(appToolsDir, toolDirsFile), raw, 0o644)
}

// PreferredToolsDir — куда подсказывать положить утилиту: tools/ единой папки,
// затем папка, указанная вручную, затем папка приложения.
// PreferredToolsDir is where to tell the user to put a tool: the single-folder
// tools/, then the manual folder, then the app's own folder.
func PreferredToolsDir(appToolsDir string) string {
	d := LoadToolDirs(appToolsDir)
	if d.Root != "" {
		return d.Root
	}
	if d.Manual != "" {
		return d.Manual
	}
	return appToolsDir
}

// FindInUserToolDirs ищет утилиту в tools/ единой папки, затем в папке, указанной
// вручную. Пустая строка, если нет.
// FindInUserToolDirs looks for a tool in the single-folder tools/, then in the
// manual folder. Empty when absent.
func FindInUserToolDirs(appToolsDir, name string) (string, string) {
	d := LoadToolDirs(appToolsDir)
	exe := ToolExeName(name)
	if d.Root != "" {
		if p := filepath.Join(d.Root, exe); isToolFile(p) {
			return p, ToolSourceRoot
		}
	}
	if d.Manual != "" {
		if p := filepath.Join(d.Manual, exe); isToolFile(p) {
			return p, ToolSourceManual
		}
	}
	return "", ""
}

// ToolStatus — ответ для страницы о найденной утилите. / A tool's status for the page.
func ToolStatus(appToolsDir, path, source string) map[string]any {
	d := LoadToolDirs(appToolsDir)
	return map[string]any{
		"ok":              true,
		"chdmanAvailable": path != "",
		"chdmanPath":      path,
		"chdmanSource":    source,
		"chdmanExe":       ToolExeName("chdman"),
		"toolsDir":        PreferredToolsDir(appToolsDir),
		"appToolsDir":     appToolsDir,
		"rootToolsDir":    d.Root,
		"manualToolsDir":  d.Manual,
	}
}

// ChdmanMissingError — текст ошибки, если chdman не найден. / Error text when chdman is missing.
func ChdmanMissingError(appToolsDir string) string {
	dir := PreferredToolsDir(appToolsDir)
	exe := ToolExeName("chdman")
	return "chdman не найден. Положите " + exe + " в " + dir + " или укажите путь в «Сборки и Конвертер». / chdman not found. Put " + exe + " into " + dir + " or set its path in Builds & Converter."
}

// RegisterToolsRoutes adds POST /api/native/tools/dir {"kind":"root"|"manual","path":"..."}.
// An empty path clears that entry. status returns the converter status (same as
// /api/native/converter/status).
func RegisterToolsRoutes(mux *http.ServeMux, appToolsDir string, touch func(), status func() map[string]any) {
	if touch == nil {
		touch = func() {}
	}
	mux.HandleFunc("/api/native/tools/dir", func(w http.ResponseWriter, r *http.Request) {
		touch()
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == http.MethodPost {
			var req struct {
				Kind string `json:"kind"`
				Path string `json:"path"`
			}
			if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req); err != nil {
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": "bad json"})
				return
			}
			p := strings.TrimSpace(req.Path)
			if p != "" {
				p = filepath.Clean(p)
				st, err := os.Stat(p)
				if !filepath.IsAbs(p) || err != nil || !st.IsDir() {
					w.WriteHeader(http.StatusBadRequest)
					_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": "not a folder: " + p})
					return
				}
			}
			d := LoadToolDirs(appToolsDir)
			switch req.Kind {
			case "root":
				d.Root = p
			case "manual":
				d.Manual = p
			default:
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": "kind must be root or manual"})
				return
			}
			if err := SaveToolDirs(appToolsDir, d); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": err.Error()})
				return
			}
		} else if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		_ = json.NewEncoder(w).Encode(status())
	})
}

func isToolFile(p string) bool {
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}
