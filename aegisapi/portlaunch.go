package aegisapi

// RU: Запуск порта PortMaster на ПК. Порты собраны для Linux-приставок на ARM (скрипт .sh, бинарники
// aarch64, окружение PortMaster), на Windows и macOS они не запускаются. Исключение — игры на движках,
// у которых есть версия для ПК: Godot (.pck открывает Godot той же версии с --main-pack) и LÖVE
// (.love или папка с main.lua открывается love.exe). Здесь по скрипту порта находим папку игры
// (GAMEDIR=…/ports/<папка>) и в ней .pck или .love; если ничего нет — честно отвечаем «только приставка».
//
// EN: Launching a PortMaster port on a PC. Ports are built for ARM Linux handhelds and do not run on
// Windows or macOS. The exception is games on engines with a PC build: Godot (.pck via Godot of the same
// version with --main-pack) and LÖVE (.love or a folder with main.lua via love.exe). We find the game
// folder from the port script (GAMEDIR=…/ports/<folder>) and a .pck or .love in it; otherwise we answer
// "handheld only".

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

// PortEngine — движок порта, который можно открыть на ПК. / A port engine runnable on a PC.
type PortEngine struct {
	// Engine: "godot", "love" или "" (только приставка). / "godot", "love" or "" (handheld only).
	Engine string `json:"engine"`
	// Target: .pck, .love или папка с main.lua. / The .pck, .love or folder with main.lua.
	Target string `json:"target,omitempty"`
	// GameDir: папка игры порта (если нашли). / The port's game folder (when found).
	GameDir string `json:"gameDir,omitempty"`
}

// Эмуляторы по id в настройках «Эмуляторы и BIOS». / Emulator ids in the Environment settings.
const (
	PortEngineGodotID = "portmaster_godot"
	PortEngineLoveID  = "portmaster_love2d"
)

var gameDirRe = regexp.MustCompile(`(?m)^\s*(?:export\s+)?GAMEDIR\s*=\s*["']?[^"'\n]*?/ports/([^"'/\s]+)`)

// PortGameDir возвращает папку игры порта по его скрипту. / The port's game folder from its script.
func PortGameDir(shPath string) string {
	portsDir := filepath.Dir(shPath)
	if raw, err := os.ReadFile(shPath); err == nil {
		if m := gameDirRe.FindSubmatch(raw); m != nil {
			name := strings.TrimSpace(string(m[1]))
			if name != "" && name != "." && name != ".." {
				dir := filepath.Join(portsDir, name)
				if st, err := os.Stat(dir); err == nil && st.IsDir() {
					return dir
				}
			}
		}
	}
	// Без GAMEDIR: папка с тем же именем, что скрипт (без пробелов и регистра). / Same-name folder.
	stem := strings.ToLower(strings.TrimSuffix(filepath.Base(shPath), filepath.Ext(shPath)))
	norm := func(s string) string {
		return strings.NewReplacer(" ", "", "_", "", "-", "", ".", "").Replace(strings.ToLower(s))
	}
	entries, _ := os.ReadDir(portsDir)
	for _, e := range entries {
		if e.IsDir() && norm(e.Name()) == norm(stem) {
			return filepath.Join(portsDir, e.Name())
		}
	}
	return ""
}

// FindPortEngine ищет в папке игры .pck (Godot) или .love / main.lua (LÖVE). Глубина до 4 уровней.
// FindPortEngine looks for a .pck (Godot) or .love / main.lua (LÖVE) in the game folder, 4 levels deep.
func FindPortEngine(shPath string) PortEngine {
	gameDir := PortGameDir(shPath)
	res := PortEngine{GameDir: gameDir}
	if gameDir == "" {
		return res
	}
	var pcks, loves, mains []string
	base := strings.Count(filepath.Clean(gameDir), string(filepath.Separator))
	_ = filepath.WalkDir(gameDir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if strings.Count(filepath.Clean(p), string(filepath.Separator))-base > 4 {
				return filepath.SkipDir
			}
			return nil
		}
		low := strings.ToLower(d.Name())
		switch {
		case strings.HasSuffix(low, ".pck"):
			pcks = append(pcks, p)
		case strings.HasSuffix(low, ".love"):
			loves = append(loves, p)
		case low == "main.lua":
			mains = append(mains, filepath.Dir(p))
		}
		return nil
	})
	pick := func(list []string) string {
		// Самый большой файл — сама игра, а не патч. / The largest file is the game, not a patch.
		sort.SliceStable(list, func(i, j int) bool { return fileSize(list[i]) > fileSize(list[j]) })
		return list[0]
	}
	switch {
	case len(pcks) > 0:
		res.Engine, res.Target = "godot", pick(pcks)
	case len(loves) > 0:
		res.Engine, res.Target = "love", pick(loves)
	case len(mains) > 0:
		sort.Slice(mains, func(i, j int) bool { return len(mains[i]) < len(mains[j]) })
		res.Engine, res.Target = "love", mains[0]
	}
	return res
}

// PortScriptCandidates — где искать скрипт порта: присланные окном абсолютные пути, затем пути от
// папки библиотеки (как у ромов) и <библиотека>/roms/ports/<скрипт> (корень единой папки).
// PortScriptCandidates: absolute paths from the window first, then library-relative ones (as for ROMs)
// and <library>/roms/ports/<script> (the single-folder root).
func PortScriptCandidates(paths []string, relativePath, romFileName, libraryPath string) []string {
	out := []string{}
	seen := map[string]bool{}
	add := func(p string) {
		if p == "" {
			return
		}
		p = filepath.Clean(filepath.FromSlash(p))
		if !filepath.IsAbs(p) || seen[strings.ToLower(p)] {
			return
		}
		seen[strings.ToLower(p)] = true
		out = append(out, p)
	}
	for _, p := range paths {
		add(p)
	}
	for _, p := range RomPathCandidates("ports", romFileName, relativePath, libraryPath, "") {
		add(p)
	}
	if libraryPath != "" {
		file := filepath.Base(filepath.FromSlash(romFileName))
		if file == "." || file == "" || file == string(filepath.Separator) {
			file = filepath.Base(filepath.FromSlash(relativePath))
		}
		if file != "." && file != "" {
			add(filepath.Join(filepath.FromSlash(libraryPath), "roms", "ports", file))
		}
	}
	return out
}

// FindPortScript возвращает первый существующий .sh и список проверенных путей.
// FindPortScript returns the first existing .sh and the checked paths.
func FindPortScript(paths []string, relativePath, romFileName, libraryPath string) (string, []string) {
	cands := PortScriptCandidates(paths, relativePath, romFileName, libraryPath)
	for _, c := range cands {
		if st, err := os.Stat(c); err == nil && !st.IsDir() && strings.EqualFold(filepath.Ext(c), ".sh") {
			return c, cands
		}
	}
	return "", cands
}

func fileSize(p string) int64 {
	if st, err := os.Stat(p); err == nil {
		return st.Size()
	}
	return 0
}

// PortLaunchArgs — аргументы движка. / Engine arguments.
func PortLaunchArgs(engine, target string) []string {
	if engine == "godot" {
		return []string{"--main-pack", target}
	}
	return []string{target}
}

// PortLaunchOptions: найденные эмуляторы (id → exe) и запуск процесса. / Detected emulators and process start.
type PortLaunchOptions struct {
	Emulators func() map[string]string
	Start     func(*exec.Cmd) error
}

func portJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

// RegisterPortLaunchRoutes adds:
//
//	POST /api/native/ports/launch {relativePath, libraryPath, path?, dryRun?}
//	→ {ok, engine, target, gameDir, scriptPath, pid} или {ok:false, code: not-found|linux-only|no-engine, engine, emulatorId, scriptPath}
//
// RU: Никаких окон выбора файла: если скрипта нет — not-found; если порт только для приставки —
// linux-only; если нужен Godot/LÖVE, а путь к нему не задан — no-engine.
// EN: No file picker: no script → not-found; handheld-only → linux-only; Godot/LÖVE path missing → no-engine.
func RegisterPortLaunchRoutes(mux *http.ServeMux, touch func(), opts PortLaunchOptions) {
	if touch == nil {
		touch = func() {}
	}
	mux.HandleFunc("/api/native/ports/launch", func(w http.ResponseWriter, r *http.Request) {
		touch()
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Path         string   `json:"path"`
			Paths        []string `json:"paths"`
			RelativePath string   `json:"relativePath"`
			RomFileName  string   `json:"romFileName"`
			LibraryPath  string   `json:"libraryPath"`
			DryRun       bool     `json:"dryRun"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		paths := req.Paths
		if req.Path != "" {
			paths = append([]string{req.Path}, paths...)
		}
		sh, checked := FindPortScript(paths, req.RelativePath, req.RomFileName, req.LibraryPath)
		if sh == "" {
			portJSON(w, map[string]any{"ok": false, "code": "not-found", "checked": checked})
			return
		}
		eng := FindPortEngine(sh)
		out := map[string]any{"engine": eng.Engine, "target": eng.Target, "gameDir": eng.GameDir, "scriptPath": sh}
		if eng.Engine == "" {
			out["ok"], out["code"] = false, "linux-only"
			portJSON(w, out)
			return
		}
		id := PortEngineGodotID
		if eng.Engine == "love" {
			id = PortEngineLoveID
		}
		out["emulatorId"] = id
		exe := ""
		if opts.Emulators != nil {
			exe = opts.Emulators()[id]
		}
		if exe == "" {
			out["ok"], out["code"] = false, "no-engine"
			portJSON(w, out)
			return
		}
		if req.DryRun {
			out["ok"], out["exePath"] = true, exe
			portJSON(w, out)
			return
		}
		args := PortLaunchArgs(eng.Engine, eng.Target)
		cmd := exec.Command(exe, args...)
		if st, err := os.Stat(eng.Target); err == nil && st.IsDir() {
			cmd.Dir = eng.Target
		} else {
			cmd.Dir = filepath.Dir(eng.Target)
		}
		start := opts.Start
		if start == nil {
			start = func(c *exec.Cmd) error { return c.Start() }
		}
		if err := start(cmd); err != nil {
			out["ok"], out["code"], out["error"] = false, "start-failed", err.Error()
			portJSON(w, out)
			return
		}
		pid := 0
		if cmd.Process != nil {
			pid = cmd.Process.Pid
			go func() { _ = cmd.Wait() }()
		}
		out["ok"], out["pid"], out["exePath"] = true, pid, exe
		out["commandLine"] = fmt.Sprintf("%q %s", exe, strings.Join(args, " "))
		portJSON(w, out)
	})
}
