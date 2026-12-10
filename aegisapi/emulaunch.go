package aegisapi

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// Запуск игры во внешнем эмуляторе по кнопке «Запуск».
// Ром берётся по пути из базы (окно сначала находит файл, затем шлёт абсолютный путь), окна
// «Укажите файл игры» больше нет. Если эмулятору нужен BIOS, а в его папке BIOS нет, проверенные
// файлы из раздела «BIOS» копируются туда (без замены). Если чего-то не хватает, ответ несёт код:
// emu_missing, rom_missing, bios_missing — окно показывает, что именно и куда идти.
//
// Starting a game in an external emulator from the Play button.
// The ROM comes from the database path (the window finds the file first and sends the absolute
// path); the "Select the game file" dialog is gone. When the emulator needs a BIOS and its folder
// has none, the verified files from the BIOS section are copied there (never replacing). When
// something is missing the answer carries a code: emu_missing, rom_missing, bios_missing.

// BiosCopyItem — файл из папки BIOS AegisROM: From от её корня, To — путь как в RetroArch system/.
// BiosCopyItem is a file of the AegisROM BIOS folder: From from its root, To as in RetroArch system/.
type BiosCopyItem struct {
	From string `json:"from"`
	To   string `json:"to"`
}

// GameLaunchRequest — тело POST /api/native/emulators/launch. / The launch request body.
type GameLaunchRequest struct {
	ConsoleCode  string `json:"consoleCode"`
	EmulatorID   string `json:"emulatorId"`
	ExePath      string `json:"exePath"`
	CoreFile     string `json:"coreFile"`
	RomFileName  string `json:"romFileName"`
	RelativePath string `json:"relativePath"`
	LibraryPath  string `json:"libraryPath"`
	SdCardPath   string `json:"sdCardPath"`
	IsRetroArch  bool   `json:"isRetroArch"`
	// RomPath — абсолютный путь к файлу, найденный окном. / The absolute file path the window found.
	RomPath string `json:"romPath"`
	// M3uPath — плейлист многодисковой игры, если он лежит на диске. / A multi-disc playlist on disk.
	M3uPath string `json:"m3uPath"`
	// BiosDir — папка BIOS AegisROM на диске, BiosFiles — проверенные файлы для консоли.
	// BiosDir is the AegisROM BIOS folder on disk, BiosFiles the verified files for the console.
	BiosDir   string         `json:"biosDir"`
	BiosFiles []BiosCopyItem `json:"biosFiles"`
	// BiosRequired — этому эмулятору без BIOS не запустить игру (справочник BIOS).
	// BiosRequired: this emulator cannot run the game without a BIOS (BIOS guide).
	BiosRequired bool `json:"biosRequired"`
	// Force — «Запустить всё равно» после предупреждения о BIOS. / "Start anyway" after the BIOS warning.
	Force bool `json:"force"`
	// AllowPick — пользователь сам попросил указать файл. / The user asked to pick the file.
	AllowPick bool `json:"allowPick"`
}

// GameLaunchDeps — то, что отличается у оболочек Windows и macOS. / What differs between shells.
type GameLaunchDeps struct {
	// Emulator — путь эмулятора (может быть .app) или "". / The emulator path (may be a .app) or "".
	Emulator func(req GameLaunchRequest) string
	// Executable — бинарник для запуска (из .app). nil — тот же путь. / The binary to run.
	Executable func(emu string) string
	// Core — путь ядра RetroArch или "". / The RetroArch core path or "".
	Core func(emu, coreFile string) string
	// PickFile — окно выбора файла (только по AllowPick). / The file dialog (only with AllowPick).
	PickFile func(title string) (string, error)
	Start    func(cmd *exec.Cmd) error
}

// EmulatorKind — вид эмулятора по имени файла. / The emulator kind from its file name.
func EmulatorKind(emuPath string, isRetroArch bool) string {
	low := strings.ToLower(filepath.Base(emuPath))
	switch {
	case isRetroArch || strings.Contains(low, "retroarch"):
		return "retroarch"
	case strings.Contains(low, "duckstation"):
		return "duckstation"
	case strings.Contains(low, "pcsx2"):
		return "pcsx2"
	case strings.Contains(low, "dolphin"):
		return "dolphin"
	case strings.Contains(low, "rpcs3"):
		return "rpcs3"
	case strings.Contains(low, "xemu"):
		return "xemu"
	case strings.Contains(low, "mgba"):
		return "mgba"
	case strings.Contains(low, "ryujinx"):
		return "ryujinx"
	case strings.Contains(low, "ppsspp"):
		return "ppsspp"
	}
	return "other"
}

// GameLaunchArgs — командная строка по документации эмуляторов:
// PCSX2 (pcsx2-qt -help): -batch, -fullscreen, «--» перед именем файла;
// DuckStation (duckstation-qt -help): то же; Dolphin: -b/--batch, -e/--exec;
// RetroArch: -L <ядро> <файл>; RPCS3: --no-gui; xemu: -dvd_path; mGBA, Ryujinx: -f.
// The command line as the emulators document it (see above).
func GameLaunchArgs(kind, corePath, romPath string) []string {
	switch kind {
	case "retroarch":
		args := []string{}
		if corePath != "" {
			args = append(args, "-L", corePath)
		}
		return append(args, romPath)
	case "duckstation":
		return []string{"-batch", "-fullscreen", "--", romPath}
	case "pcsx2":
		return []string{"-batch", "-fullscreen", "--", romPath}
	case "dolphin":
		return []string{"-b", "-e", romPath}
	case "rpcs3":
		return []string{"--no-gui", romPath}
	case "xemu":
		return []string{"-full-screen", "-dvd_path", romPath}
	case "mgba", "ryujinx":
		return []string{"-f", romPath}
	}
	return []string{romPath}
}

// m3uKinds — эмуляторы, которые сами меняют диски по .m3u. / Emulators that switch discs from an .m3u.
var m3uKinds = map[string]bool{"retroarch": true, "duckstation": true}

func regularFile(p string) bool {
	if p == "" {
		return false
	}
	st, err := os.Stat(p)
	return err == nil && st.Mode().IsRegular()
}

// PickLaunchRom — какой файл отдать эмулятору. / Which file goes to the emulator.
func PickLaunchRom(kind string, req GameLaunchRequest) string {
	if m3uKinds[kind] && regularFile(req.M3uPath) {
		return req.M3uPath
	}
	if regularFile(req.RomPath) {
		return req.RomPath
	}
	for _, c := range RomPathCandidates(req.ConsoleCode, req.RomFileName, req.RelativePath, req.LibraryPath, req.SdCardPath) {
		if regularFile(c) {
			return c
		}
	}
	return ""
}

// userDocumentsDir — «Документы» пользователя (на Windows — известная папка). / The user's Documents.
var userDocumentsDir = func() string {
	if d := platformDocumentsDir(); d != "" {
		return d
	}
	home, _ := os.UserHomeDir()
	if home == "" {
		return ""
	}
	return filepath.Join(home, "Documents")
}

// iniValue — значение key в [section] простого ini. / A key of [section] in a plain ini file.
func iniValue(path, section, key string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	cur := ""
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if strings.HasPrefix(line, "[") && strings.HasSuffix(line, "]") {
			cur = strings.TrimSpace(line[1 : len(line)-1])
			continue
		}
		if !strings.EqualFold(cur, section) {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if ok && strings.EqualFold(strings.TrimSpace(k), key) {
			return strings.Trim(strings.TrimSpace(v), `"`)
		}
	}
	return ""
}

func resolveUnder(root, p string) string {
	if p == "" {
		return ""
	}
	p = filepath.FromSlash(strings.ReplaceAll(p, `\`, "/"))
	if filepath.IsAbs(p) || (runtime.GOOS == "windows" && filepath.VolumeName(p) != "") {
		return p
	}
	return filepath.Join(root, p)
}

// EmulatorBiosDir — где эмулятор ищет BIOS (по исходникам PCSX2/DuckStation и настройкам RetroArch).
// PCSX2: portable.ini/portable.txt рядом с exe → папка exe, иначе Документы\PCSX2; [Folders] Bios
// в inis/PCSX2.ini (по умолчанию bios). DuckStation: portable.txt или settings.ini рядом с exe →
// папка exe, иначе Документы\DuckStation (если есть), иначе %LOCALAPPDATA%\DuckStation;
// [BIOS] SearchDirectory в settings.ini (по умолчанию bios). RetroArch: system_directory в
// retroarch.cfg (":" — папка RetroArch), по умолчанию system. Для остальных — "".
// Where the emulator looks for a BIOS (from the PCSX2/DuckStation sources and RetroArch settings).
func EmulatorBiosDir(kind, exe string) string {
	exeDir := filepath.Dir(exe)
	switch kind {
	case "pcsx2":
		root := ""
		if regularFile(filepath.Join(exeDir, "portable.ini")) || regularFile(filepath.Join(exeDir, "portable.txt")) {
			root = exeDir
		} else {
			root = pcsx2UserRoot()
		}
		if root == "" {
			return ""
		}
		if v := iniValue(filepath.Join(root, "inis", "PCSX2.ini"), "Folders", "Bios"); v != "" {
			return resolveUnder(root, v)
		}
		return filepath.Join(root, "bios")
	case "duckstation":
		root := ""
		if regularFile(filepath.Join(exeDir, "portable.txt")) || regularFile(filepath.Join(exeDir, "settings.ini")) {
			root = exeDir
		} else {
			root = duckstationUserRoot()
		}
		if root == "" {
			return ""
		}
		if v := iniValue(filepath.Join(root, "settings.ini"), "BIOS", "SearchDirectory"); v != "" {
			return resolveUnder(root, v)
		}
		return filepath.Join(root, "bios")
	case "retroarch":
		if v := retroarchCfgValue(filepath.Join(exeDir, "retroarch.cfg"), "system_directory"); v != "" && v != "default" {
			if strings.HasPrefix(v, ":") {
				return filepath.Join(exeDir, filepath.FromSlash(strings.TrimLeft(strings.ReplaceAll(v[1:], `\`, "/"), "/")))
			}
			return resolveUnder(exeDir, v)
		}
		return filepath.Join(exeDir, "system")
	}
	return ""
}

func pcsx2UserRoot() string {
	switch runtime.GOOS {
	case "windows":
		if d := userDocumentsDir(); d != "" {
			return filepath.Join(d, "PCSX2")
		}
	case "darwin":
		if home, _ := os.UserHomeDir(); home != "" {
			return filepath.Join(home, "Library", "Application Support", "PCSX2")
		}
	default:
		if x := os.Getenv("XDG_CONFIG_HOME"); filepath.IsAbs(x) {
			return filepath.Join(x, "PCSX2")
		}
		if home, _ := os.UserHomeDir(); home != "" {
			return filepath.Join(home, ".config", "PCSX2")
		}
	}
	return ""
}

func duckstationUserRoot() string {
	switch runtime.GOOS {
	case "windows":
		if d := userDocumentsDir(); d != "" {
			if st, err := os.Stat(filepath.Join(d, "DuckStation")); err == nil && st.IsDir() {
				return filepath.Join(d, "DuckStation")
			}
		}
		if la := os.Getenv("LOCALAPPDATA"); la != "" {
			return filepath.Join(la, "DuckStation")
		}
	case "darwin":
		if home, _ := os.UserHomeDir(); home != "" {
			return filepath.Join(home, "Library", "Application Support", "DuckStation")
		}
	default:
		if x := os.Getenv("XDG_DATA_HOME"); filepath.IsAbs(x) {
			return filepath.Join(x, "duckstation")
		}
		if home, _ := os.UserHomeDir(); home != "" {
			return filepath.Join(home, ".local", "share", "duckstation")
		}
	}
	return ""
}

func retroarchCfgValue(path, key string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		k, v, ok := strings.Cut(sc.Text(), "=")
		if ok && strings.TrimSpace(k) == key {
			return strings.Trim(strings.TrimSpace(v), `"`)
		}
	}
	return ""
}

// biosLikeFile — файл размером как дамп BIOS (128 КБ…16 МБ). / A file sized like a BIOS dump.
func biosLikeFile(p string) bool {
	st, err := os.Stat(p)
	return err == nil && st.Mode().IsRegular() && st.Size() >= 128<<10 && st.Size() <= 16<<20
}

// dirHasBios — в папке есть хотя бы один файл размера BIOS. / The folder holds a BIOS-sized file.
func dirHasBios(dir string) bool {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return false
	}
	for _, e := range entries {
		if !e.IsDir() && biosLikeFile(filepath.Join(dir, e.Name())) {
			return true
		}
	}
	return false
}

// safeRel — относительный путь без выхода наверх. / A relative path that cannot climb out.
func safeRel(p string) (string, bool) {
	p = strings.ReplaceAll(p, `\`, "/")
	if p == "" || strings.HasPrefix(p, "/") || filepath.VolumeName(p) != "" {
		return "", false
	}
	clean := filepath.Clean(filepath.FromSlash(p))
	if clean == "." || clean == ".." || strings.HasPrefix(clean, ".."+string(filepath.Separator)) {
		return "", false
	}
	return clean, true
}

// biosTarget — куда в папке эмулятора кладём файл. / Where a file goes in the emulator folder.
func biosTarget(kind, console string, item BiosCopyItem) string {
	to := strings.ReplaceAll(item.To, `\`, "/")
	base := to
	if i := strings.LastIndex(base, "/"); i >= 0 {
		base = base[i+1:]
	}
	if kind != "retroarch" {
		// PCSX2 и DuckStation ищут дампы прямо в своей папке bios. / Standalone emulators scan their bios folder.
		return base
	}
	if strings.EqualFold(strings.TrimSpace(console), "ps2") && !strings.HasPrefix(strings.ToLower(to), "pcsx2/bios/") {
		return "pcsx2/bios/" + base
	}
	return to
}

// BiosOutcome — итог проверки BIOS. / The BIOS check result.
type BiosOutcome struct {
	Dir     string   `json:"dir"`
	Present bool     `json:"present"`
	Copied  []string `json:"copied,omitempty"`
	Errors  []string `json:"errors,omitempty"`
}

func copyFileNoReplace(from, to string) error {
	if _, err := os.Stat(to); err == nil {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	src, err := os.Open(from)
	if err != nil {
		return err
	}
	defer src.Close()
	dst, err := os.OpenFile(to, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(dst, src); err != nil {
		dst.Close()
		_ = os.Remove(to)
		return err
	}
	return dst.Close()
}

// EnsureEmulatorBios — есть ли BIOS у эмулятора; если нет, копирует проверенные файлы AegisROM.
// Ничего не заменяет. Для эмуляторов с неизвестной папкой BIOS Present = true (не мешаем запуску).
// Whether the emulator has a BIOS; if not, copies the verified AegisROM files. Never replaces.
// For emulators with an unknown BIOS folder Present is true (the launch is not blocked).
func EnsureEmulatorBios(kind, exe, console, biosDir string, items []BiosCopyItem) BiosOutcome {
	dir := EmulatorBiosDir(kind, exe)
	out := BiosOutcome{Dir: dir}
	if dir == "" {
		out.Present = true
		return out
	}
	have := func() bool {
		if kind != "retroarch" {
			return dirHasBios(dir)
		}
		if len(items) == 0 {
			return true
		}
		for _, it := range items {
			if rel, ok := safeRel(biosTarget(kind, console, it)); ok && biosLikeFile(filepath.Join(dir, rel)) {
				return true
			}
		}
		return false
	}
	if have() {
		out.Present = true
		return out
	}
	if biosDir == "" {
		return out
	}
	for _, it := range items {
		fromRel, ok1 := safeRel(it.From)
		toRel, ok2 := safeRel(biosTarget(kind, console, it))
		if !ok1 || !ok2 {
			continue
		}
		from := filepath.Join(biosDir, fromRel)
		if !biosLikeFile(from) {
			continue
		}
		to := filepath.Join(dir, toRel)
		if err := copyFileNoReplace(from, to); err != nil {
			out.Errors = append(out.Errors, fmt.Sprintf("%s: %v", toRel, err))
			continue
		}
		out.Copied = append(out.Copied, to)
	}
	out.Present = have()
	return out
}

// RunGameLaunch — вся логика запуска; ответ — JSON-объект для окна. / The whole launch; returns the JSON answer.
func RunGameLaunch(req GameLaunchRequest, deps GameLaunchDeps) map[string]any {
	emu := ""
	if deps.Emulator != nil {
		emu = deps.Emulator(req)
	}
	if emu == "" {
		return map[string]any{
			"ok":    false,
			"code":  "emu_missing",
			"error": "Эмулятор для этой консоли не найден на ПК. Укажите его в «Эмуляторы и BIOS». / No emulator for this console on this computer. Set it in Emulators & BIOS.",
		}
	}
	bin := emu
	if deps.Executable != nil {
		bin = deps.Executable(emu)
	}
	kind := EmulatorKind(emu, req.IsRetroArch)

	rom := PickLaunchRom(kind, req)
	if rom == "" && req.AllowPick && deps.PickFile != nil {
		picked, _ := deps.PickFile("Укажите файл игры / Select the game file: " + req.RomFileName)
		if regularFile(picked) {
			rom = picked
		}
	}
	if rom == "" {
		return map[string]any{
			"ok":    false,
			"code":  "rom_missing",
			"error": "Файл игры не найден по пути из базы. / The game file is not at the database path.",
			"tried": RomPathCandidates(req.ConsoleCode, req.RomFileName, req.RelativePath, req.LibraryPath, req.SdCardPath),
		}
	}

	bios := BiosOutcome{Present: true}
	if req.BiosRequired || len(req.BiosFiles) > 0 {
		bios = EnsureEmulatorBios(kind, bin, req.ConsoleCode, req.BiosDir, req.BiosFiles)
	}
	if req.BiosRequired && !bios.Present && !req.Force {
		return map[string]any{
			"ok":        false,
			"code":      "bios_missing",
			"error":     "BIOS для этой консоли не найден ни у эмулятора, ни в разделе «BIOS». / No BIOS for this console in the emulator or the BIOS section.",
			"biosDir":   bios.Dir,
			"biosError": bios.Errors,
			"romPath":   rom,
		}
	}

	core := ""
	if kind == "retroarch" && deps.Core != nil {
		core = deps.Core(emu, req.CoreFile)
	}
	args := GameLaunchArgs(kind, core, rom)
	cmd := exec.Command(bin, args...)
	cmd.Dir = filepath.Dir(bin)
	start := deps.Start
	if start == nil {
		start = func(c *exec.Cmd) error { return c.Start() }
	}
	if err := start(cmd); err != nil {
		return map[string]any{
			"ok":    false,
			"code":  "start_failed",
			"error": "Не удалось запустить процесс / Could not start: " + err.Error(),
		}
	}
	pid := 0
	if cmd.Process != nil {
		pid = cmd.Process.Pid
		go func() { _ = cmd.Wait() }()
	}
	quoted := make([]string, len(args))
	for i, a := range args {
		if strings.ContainsAny(a, " \t") {
			quoted[i] = `"` + a + `"`
		} else {
			quoted[i] = a
		}
	}
	return map[string]any{
		"ok":          true,
		"pid":         pid,
		"exePath":     bin,
		"romPath":     rom,
		"kind":        kind,
		"biosDir":     bios.Dir,
		"biosCopied":  bios.Copied,
		"commandLine": fmt.Sprintf("\"%s\" %s", bin, strings.Join(quoted, " ")),
	}
}

// WindowsCorePath — ядро RetroArch: абсолютный путь или <папка RetroArch>/cores/<файл>.
// The RetroArch core: an absolute path or <RetroArch folder>/cores/<file>.
func WindowsCorePath(emu, coreFile string) string {
	if coreFile == "" {
		return ""
	}
	p := coreFile
	if !filepath.IsAbs(p) {
		p = filepath.Join(filepath.Dir(emu), "cores", coreFile)
	}
	if regularFile(p) {
		return p
	}
	return ""
}
