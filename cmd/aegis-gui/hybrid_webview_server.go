//go:build windows
// +build windows

package main

import (
	"aegisgui/aegisapi"
	"aegisgui/aegiscore"
	"aegisgui/cmd/winsetup"
	"archive/zip"
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
	"unicode/utf16"
	"unsafe"
)

//go:embed all:webdist
var embeddedWebDist embed.FS

func getAegisAppDataDir() string {
	winsetup.MigrateUserConfigs(nil)
	return winsetup.UserDataAppDir()
}

func isRunningFromInstalledDir() bool {
	selfExe, err := os.Executable()
	if err != nil || selfExe == "" {
		return false
	}
	targetExe := filepath.Join(winsetup.DefaultProgramFilesDir(), "AegisROM.exe")
	return strings.EqualFold(filepath.Clean(selfExe), filepath.Clean(targetExe))
}

// Installs AegisROM.exe into Program Files (or target dir) and creates native Windows .lnk shortcuts via COM IShellLinkW (zero PowerShell).
func installDesktopAppShortcuts() (string, error) {
	targetExe, err := installToCustomDirectory(defaultProgramFilesInstallDir())
	if err != nil {
		return "", err
	}
	desk := winsetup.GetKnownFolderPath(winsetup.CSIDL_DESKTOPDIRECTORY)
	if desk != "" {
		return filepath.Join(desk, "AegisROM.lnk"), nil
	}
	return targetExe, nil
}

func findAppBrowserExecutable() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
	}
	for _, c := range candidates {
		if c != "" {
			if st, err := os.Stat(c); err == nil && !st.IsDir() {
				return c
			}
		}
	}
	if p, err := exec.LookPath("msedge.exe"); err == nil {
		return p
	}
	if p, err := exec.LookPath("chrome.exe"); err == nil {
		return p
	}
	return ""
}

func getAegisToolsDir() string {
	dir := filepath.Join(getAegisAppDataDir(), "tools")
	_ = os.MkdirAll(dir, 0755)
	return dir
}

func findChdmanExecutable() string {
	p, _ := findChdmanWithSource()
	return p
}

// findChdmanWithSource: tools/ единой папки, папка tools, указанная вручную, путь из
// кнопки выбора, AppData\AegisROM\tools, рядом с exe, известные места, PATH.
// findChdmanWithSource: single-folder tools/, the manual tools folder, the picked
// path, AppData\AegisROM\tools, next to the exe, known places, PATH.
func findChdmanWithSource() (string, string) {
	toolsDir := getAegisToolsDir()
	if p, src := aegisapi.FindInUserToolDirs(toolsDir, "chdman"); p != "" {
		return p, src
	}
	pathCfg := filepath.Join(toolsDir, "chdman_path.txt")
	if raw, err := os.ReadFile(pathCfg); err == nil {
		p := strings.TrimSpace(string(raw))
		if p != "" {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p, aegisapi.ToolSourcePicked
			}
		}
	}

	selfExe, _ := os.Executable()
	exeDir := ""
	if selfExe != "" {
		exeDir = filepath.Dir(selfExe)
	}

	type cand struct{ path, src string }
	candidates := []cand{
		{filepath.Join(toolsDir, "chdman.exe"), aegisapi.ToolSourceApp},
		{filepath.Join(getAegisAppDataDir(), "chdman.exe"), aegisapi.ToolSourceApp},
	}
	if exeDir != "" {
		candidates = append(candidates,
			cand{filepath.Join(exeDir, "chdman.exe"), aegisapi.ToolSourceExeDir},
			cand{filepath.Join(exeDir, "tools", "chdman.exe"), aegisapi.ToolSourceExeDir},
		)
	}
	candidates = append(candidates,
		cand{filepath.Join(os.Getenv("APPDATA"), "RetroArch", "chdman.exe"), aegisapi.ToolSourceKnown},
		cand{`C:\RetroArch-Win64\chdman.exe`, aegisapi.ToolSourceKnown},
		cand{`C:\Program Files\MAME\chdman.exe`, aegisapi.ToolSourceKnown},
		cand{`C:\MAME\chdman.exe`, aegisapi.ToolSourceKnown},
	)
	for _, c := range candidates {
		if c.path != "" {
			if st, err := os.Stat(c.path); err == nil && !st.IsDir() {
				return c.path, c.src
			}
		}
	}
	if p, err := exec.LookPath("chdman.exe"); err == nil {
		return p, aegisapi.ToolSourcePath
	}
	return "", ""
}

func chdmanStatusMap() map[string]any {
	p, src := findChdmanWithSource()
	return aegisapi.ToolStatus(getAegisToolsDir(), p, src)
}

func promptSelectChdmanExecutable() (string, error) {
	chosen, err := promptSelectExeOrFile("Укажите файл chdman.exe (из MAME или RetroArch)", "chdman.exe|chdman.exe|Исполняемые файлы (*.exe)|*.exe")
	if err != nil || chosen == "" {
		return "", err
	}
	if st, err := os.Stat(chosen); err != nil || st.IsDir() {
		return "", fmt.Errorf("выбранный файл не найден: %s", chosen)
	}
	toolsDir := getAegisToolsDir()
	dstExe := filepath.Join(toolsDir, "chdman.exe")
	if !strings.EqualFold(filepath.Clean(chosen), filepath.Clean(dstExe)) {
		if srcF, err := os.Open(chosen); err == nil {
			if dstF, err := os.Create(dstExe); err == nil {
				_, _ = io.Copy(dstF, srcF)
				_ = dstF.Close()
				chosen = dstExe
			}
			_ = srcF.Close()
		}
	}
	_ = os.WriteFile(filepath.Join(toolsDir, "chdman_path.txt"), []byte(chosen), 0644)
	return chosen, nil
}

type EmulatorConfigFile struct {
	CustomPaths      map[string]string `json:"customPaths"`
	StarredByConsole map[string]string `json:"starredByConsole"`
}

func loadEmulatorConfig(appDir string) EmulatorConfigFile {
	cfg := EmulatorConfigFile{
		CustomPaths:      map[string]string{},
		StarredByConsole: map[string]string{},
	}
	raw, err := os.ReadFile(filepath.Join(appDir, "emulators_config.json"))
	if err == nil {
		_ = json.Unmarshal(raw, &cfg)
		if cfg.CustomPaths == nil {
			cfg.CustomPaths = map[string]string{}
		}
		if cfg.StarredByConsole == nil {
			cfg.StarredByConsole = map[string]string{}
		}
	}
	return cfg
}

func saveEmulatorConfig(appDir string, cfg EmulatorConfigFile) error {
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(appDir, "emulators_config.json"), data, 0644)
}

func firstExistingFile(paths []string) string {
	for _, p := range paths {
		if p == "" {
			continue
		}
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	return ""
}

func detectInstalledEmulators(customPaths map[string]string) (map[string]string, []string) {
	localApp := os.Getenv("LOCALAPPDATA")
	appData := os.Getenv("APPDATA")
	progFiles := os.Getenv("ProgramFiles")
	progFiles86 := os.Getenv("ProgramFiles(x86)")
	userProf := os.Getenv("USERPROFILE")

	candidateMap := map[string][]string{
		"retroarch": {
			`C:\RetroArch-Win64\retroarch.exe`,
			`D:\RetroArch-Win64\retroarch.exe`,
			filepath.Join(appData, "RetroArch", "retroarch.exe"),
			filepath.Join(localApp, "Programs", "RetroArch", "retroarch.exe"),
			filepath.Join(progFiles, "RetroArch", "retroarch.exe"),
			filepath.Join(userProf, "RetroArch-Win64", "retroarch.exe"),
		},
		"duckstation_standalone": {
			`C:\Emulators\DuckStation\duckstation-qt-x64-ReleaseLTCG.exe`,
			`C:\Emulators\DuckStation\duckstation-nogui-x64-ReleaseLTCG.exe`,
			filepath.Join(localApp, "DuckStation", "duckstation-qt-x64-ReleaseLTCG.exe"),
			filepath.Join(progFiles, "DuckStation", "duckstation-qt-x64-ReleaseLTCG.exe"),
			filepath.Join(userProf, "DuckStation", "duckstation-qt-x64-ReleaseLTCG.exe"),
		},
		"pcsx2_standalone": {
			`C:\Emulators\PCSX2\pcsx2-qt.exe`,
			filepath.Join(localApp, "Programs", "PCSX2", "pcsx2-qt.exe"),
			filepath.Join(progFiles, "PCSX2", "pcsx2-qt.exe"),
		},
		"mgba_standalone": {
			`C:\Emulators\mGBA\mGBA.exe`,
			filepath.Join(progFiles, "mGBA", "mGBA.exe"),
			filepath.Join(progFiles86, "mGBA", "mGBA.exe"),
		},
		"melonds_standalone": {
			`C:\Emulators\melonDS\melonDS.exe`,
			filepath.Join(progFiles, "melonDS", "melonDS.exe"),
		},
		"ppsspp_standalone": {
			`C:\Emulators\PPSSPP\PPSSPPWindows64.exe`,
			`C:\Emulators\PPSSPP\PPSSPPWindows.exe`,
			filepath.Join(progFiles, "PPSSPP", "PPSSPPWindows64.exe"),
		},
		"dolphin_standalone": {
			`C:\Emulators\Dolphin\Dolphin.exe`,
			filepath.Join(progFiles, "Dolphin", "Dolphin.exe"),
		},
		"rpcs3_standalone": {
			`C:\Emulators\RPCS3\rpcs3.exe`,
			`D:\Emulators\RPCS3\rpcs3.exe`,
		},
		"ryujinx_standalone": {
			`C:\Emulators\Ryujinx\Ryujinx.exe`,
			filepath.Join(localApp, "Programs", "Ryujinx", "Ryujinx.exe"),
		},
		"xemu_standalone": {
			`C:\Emulators\Xemu\xemu.exe`,
			filepath.Join(progFiles, "xemu", "xemu.exe"),
		},
		// Движки портов PortMaster на ПК (aegisapi/portlaunch.go). / PortMaster port engines on a PC.
		"portmaster_love2d": {
			filepath.Join(progFiles, "LOVE", "love.exe"),
			filepath.Join(progFiles86, "LOVE", "love.exe"),
		},
		"portmaster_godot": {
			`C:\Emulators\Godot\Godot.exe`,
		},
	}

	detected := map[string]string{}
	for key, paths := range candidateMap {
		if customVal, ok := customPaths[key]; ok && customVal != "" {
			if st, err := os.Stat(customVal); err == nil && !st.IsDir() {
				detected[key] = customVal
				continue
			}
		}
		if hit := firstExistingFile(paths); hit != "" {
			detected[key] = hit
		}
	}
	// Also validate any RetroArch-specific or custom emulator IDs saved directly in customPaths
	for k, v := range customPaths {
		if v == "" {
			continue
		}
		if st, err := os.Stat(v); err == nil && !st.IsDir() {
			detected[k] = v
		}
	}

	installedCores := []string{}
	if raExe := detected["retroarch"]; raExe != "" {
		coresDir := filepath.Join(filepath.Dir(raExe), "cores")
		if entries, err := os.ReadDir(coresDir); err == nil {
			for _, ent := range entries {
				if !ent.IsDir() && strings.HasSuffix(strings.ToLower(ent.Name()), ".dll") {
					installedCores = append(installedCores, ent.Name())
				}
			}
		}
	}

	return detected, installedCores
}

func promptSelectExeOrFile(title, filter string) (string, error) {
	fileBuf := make([]uint16, 1024)
	winFilter := strings.ReplaceAll(filter, "|", "\x00") + "\x00\x00"
	filterUTF16 := utf16.Encode([]rune(winFilter))
	var ret uintptr
	// Поверх приложения: владелец — временное окно поверх всех (dialog_foreground_windows.go).
	// On top of the app: the owner is a temporary topmost window (dialog_foreground_windows.go).
	withForegroundDialogOwner(func(owner uintptr) {
		ofn := OPENFILENAMEW{
			LStructSize:  uint32(unsafe.Sizeof(OPENFILENAMEW{})),
			HwndOwner:    owner,
			LpstrFilter:  &filterUTF16[0],
			NFilterIndex: 1,
			LpstrFile:    &fileBuf[0],
			NMaxFile:     uint32(len(fileBuf)),
			LpstrTitle:   utf16Ptr(title),
			Flags:        OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR | OFN_EXPLORER,
		}
		ret, _, _ = procGetOpenFileNameW.Call(uintptr(unsafe.Pointer(&ofn)))
	})
	if ret == 0 {
		return "", nil
	}
	return strings.TrimSpace(syscall.UTF16ToString(fileBuf)), nil
}

// Starts the hybrid React 19 + Tailwind CSS UI server and opens a standalone frameless desktop window.
func runHybridModernDesktopApp() bool {
	// Verify embedded index.html exists
	indexBytes, err := embeddedWebDist.ReadFile("webdist/index.html")
	if err != nil || len(indexBytes) == 0 {
		return false
	}

	appDir := getAegisAppDataDir()
	// Своё окно или Edge (native_window.go). / Native window or Edge (native_window.go).
	wantNativeWindow := decideNativeWindow(appDir)
	shutdownCh := make(chan struct{}, 1)
	var lastHeartbeatUnix int64 = time.Now().Unix()
	touch := func() { atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix()) }
	webAssets, err := fs.Sub(embeddedWebDist, "webdist")
	if err != nil {
		return false
	}

	// If an older instance is still listening on 127.0.0.1:38470, tell it to shut down so we serve the newest build
	// The running instance only accepts the request with its session token, which it saved to appDir.
	// Порт: 38470, у отдельного профиля и портабельной версии — свой постоянный (см. ниже).
	// Port: 38470; a separate profile and the portable build use their own stable one (see below).
	firstAddr := "127.0.0.1:38470"
	if pp := winsetup.ProfilePort(winsetup.DataDirOverride()); pp != 0 {
		firstAddr = fmt.Sprintf("127.0.0.1:%d", pp)
	}
	client := &http.Client{Timeout: 300 * time.Millisecond}
	if shutdownReq, err := http.NewRequest(http.MethodPost, "http://"+firstAddr+"/api/native/shutdown", nil); err == nil {
		if prevToken := aegisapi.ReadTokenFile(appDir); prevToken != "" {
			shutdownReq.Header.Set(aegisapi.TokenHeader, prevToken)
		}
		if resp, err := client.Do(shutdownReq); err == nil {
			_ = resp.Body.Close()
			time.Sleep(150 * time.Millisecond)
		}
	}

	// Per-launch session token protecting the local API (see local_api_guard.go).
	apiToken, err := aegisapi.NewToken()
	if err != nil {
		return false
	}

	mux := http.NewServeMux()

	// 1. Native Desktop Host Status
	mux.HandleFunc("/api/native/status", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"nativeDesktop": true,
			"version":       AEGIS_APP_VERSION,
			"architecture":  "Hybrid Go + React 19 + Tailwind CSS v0.5 Beta WebView",
			"appDir":        appDir,
			// Где лежат данные: installed (%APPDATA%), portable (рядом с exe), custom (--data-dir).
			// Where data lives: installed (%APPDATA%), portable (next to the exe), custom (--data-dir).
			"dataMode": winsetup.DataDirMode(),
		})
	})

	// 2. Heartbeat & Shutdown endpoints
	mux.HandleFunc("/api/native/heartbeat", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	// Разовый перенос настроек из профиля Edge (см. native_window.go).
	// One-time settings move out of the Edge profile (see native_window.go).
	storageMigratedCh := make(chan struct{})
	var storageMigratedOnce sync.Once
	mux.HandleFunc("/api/native/storage-migrated", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write([]byte(`{"ok":true}`))
		storageMigratedOnce.Do(func() { close(storageMigratedCh) })
	})

	mux.HandleFunc("/api/native/shutdown", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = w.Write([]byte(`{"ok":true}`))
		select {
		case shutdownCh <- struct{}{}:
		default:
		}
	})

	// 3. Native Windows Installer (Program Files default, Folder Picker, Version Check, Uninstall)
	mux.HandleFunc("/api/native/installer/status", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		info := getInstalledAppInfo()
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":                true,
			"isInstalled":       info.IsInstalled,
			"installedDir":      info.InstalledDir,
			"installedVersion":  info.InstalledVersion,
			"currentVersion":    info.CurrentVersion,
			"defaultInstallDir": info.DefaultDir,
			"isUpToDate":        info.IsUpToDate,
			"canUpgrade":        info.CanUpgrade,
			"installations":     info.Installations,
		})
	})

	mux.HandleFunc("/api/native/installer/pick-folder", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var body struct {
			InitialDir string `json:"initialDir"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		chosen, err := promptSelectFolderDialog("Выберите папку установки AegisROM", body.InitialDir)
		if chosen != "" && !strings.EqualFold(filepath.Base(chosen), "AegisROM") {
			chosen = filepath.Join(chosen, "AegisROM")
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":    err == nil && chosen != "",
			"path":  chosen,
			"error": "",
		})
	})

	mux.HandleFunc("/api/native/installer/uninstall", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var body struct {
			InstallDir string `json:"installDir"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		err := uninstallFromDirectory(body.InstallDir)
		errMsg := ""
		if err != nil {
			errMsg = err.Error()
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":    err == nil,
			"error": errMsg,
		})
	})

	mux.HandleFunc("/api/native/install-desktop", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var body struct {
			InstallDir string `json:"installDir"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		targetDir := strings.TrimSpace(body.InstallDir)
		if targetDir == "" {
			targetDir = defaultProgramFilesInstallDir()
		}
		exePath, err := installToCustomDirectory(targetDir)
		errMsg := ""
		if err != nil {
			errMsg = err.Error()
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":          err == nil,
			"installPath": targetDir,
			"exePath":     exePath,
			"version":     AEGIS_APP_VERSION,
			"error":       errMsg,
		})
	})

	// 3a. Native Filesystem Folder Picker & Zero-Prompt Local Media Hydration for Opened DB Files
	mux.HandleFunc("/api/native/fs/pick-dir", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var body struct {
			Title      string `json:"title"`
			InitialDir string `json:"initialDir"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		title := body.Title
		if title == "" {
			title = "Выберите папку библиотеки AegisROM"
		}
		chosen, err := promptSelectFolderDialog(title, body.InitialDir)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":   err == nil && chosen != "",
			"path": chosen,
		})
	})

	// Медиа по видам (боксарт, скриншот, титул, баннер) из папки библиотеки: нужно своему окну,
	// где нет handle'ов браузера. Правила как у Библиотеки (aegisapi/localmedia.go).
	// Media by kind from the library folder, for the native window without browser handles.
	mux.HandleFunc("/api/native/fs/resolve-media", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var req struct {
			LibraryPath string                      `json:"libraryPath"`
			MediaRoots  []string                    `json:"mediaRoots"`
			Items       []aegisapi.ResolveMediaItem `json:"items"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"ok": false, "results": []interface{}{}})
			return
		}
		results := aegisapi.ResolveLocalMedia(req.LibraryPath, req.Items, "/api/native/fs/media?path=", req.MediaRoots...)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{"ok": true, "results": results})
	})

	mux.HandleFunc("/api/native/fs/media", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		filePath := r.URL.Query().Get("path")
		ext := strings.ToLower(filepath.Ext(filePath))
		if filePath == "" || !filepath.IsAbs(filePath) || (ext != ".png" && ext != ".jpg" && ext != ".jpeg" && ext != ".webp" && ext != ".bmp" && ext != ".mp4" && ext != ".webm") {
			http.Error(w, "Invalid media path", http.StatusBadRequest)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		http.ServeFile(w, r, filePath)
	})

	// Быстрый тест: файл рома для встроенного WASM-эмулятора (aegisapi/quicktest.go).
	aegisapi.RegisterQuickTestRoutes(mux, touch)
	// Сохранения встроенного запуска рядом с ромом (aegisapi/saves.go).
	aegisapi.RegisterSaveRoutes(mux, touch)

	// 3b. Native Disc Converter Status & chdman.exe Execution (Multi-track BIN+CUE / ISO <-> CHD)
	mux.HandleFunc("/api/native/converter/status", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(chdmanStatusMap())
	})
	// Папка tools единой папки или указанная вручную. / Single-folder tools/ or a folder set by hand.
	aegisapi.RegisterToolsRoutes(mux, getAegisToolsDir(), touch, chdmanStatusMap)

	mux.HandleFunc("/api/native/converter/select-chdman", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		chosen, err := promptSelectChdmanExecutable()
		errMsg := ""
		if err != nil {
			errMsg = err.Error()
		}
		res := chdmanStatusMap()
		res["ok"] = err == nil && chosen != ""
		res["error"] = errMsg
		_ = json.NewEncoder(w).Encode(res)
	})

	// Проверка готового CHD (заголовок, дорожки, chdman verify). / Checking a finished CHD (header, tracks, chdman verify).
	mux.HandleFunc("/api/native/converter/verify", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		aegisapi.HandleChdVerify(w, r, findChdmanExecutable(), func(c *exec.Cmd) {
			c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		})
	})

	// Действия «Проверки ромов»: показать в папке, в корзину, пересобрать CHD (aegisapi/romcheck_actions.go).
	// ROM check actions: show in folder, Recycle Bin, rebuild CHD (aegisapi/romcheck_actions.go).
	aegisapi.RegisterRomCheckRoutes(mux, touch, aegisapi.RomCheckOptions{
		Chdman: findChdmanExecutable,
		Prep: func(c *exec.Cmd) {
			c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		},
	})

	// Запуск порта PortMaster на ПК: Godot/LÖVE или ответ «только приставка» (aegisapi/portlaunch.go).
	// Launching a PortMaster port on a PC: Godot/LÖVE or a "handheld only" answer.
	aegisapi.RegisterPortLaunchRoutes(mux, touch, aegisapi.PortLaunchOptions{
		Emulators: func() map[string]string {
			detected, _ := detectInstalledEmulators(loadEmulatorConfig(appDir).CustomPaths)
			return detected
		},
	})

	mux.HandleFunc("/api/native/converter/chd", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		chdmanExe := findChdmanExecutable()
		if chdmanExe == "" {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.WriteHeader(http.StatusPreconditionFailed)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"ok":    false,
				"error": aegisapi.ChdmanMissingError(getAegisToolsDir()),
			})
			return
		}

		if err := r.ParseMultipartForm(64 << 20); err != nil {
			http.Error(w, "Ошибка разбора входных файлов: "+err.Error(), http.StatusBadRequest)
			return
		}
		defer func() {
			if r.MultipartForm != nil {
				_ = r.MultipartForm.RemoveAll()
			}
		}()

		targetExt := strings.ToLower(strings.TrimSpace(r.FormValue("targetExt")))
		// outDir: результат сразу в папку сборки. / outDir: output straight into the build folder.
		outDir, err := aegisapi.ConverterOutDir(r)
		if err != nil {
			http.Error(w, "outDir: "+err.Error(), http.StatusForbidden)
			return
		}
		baseName := filepath.Base(strings.ReplaceAll(strings.TrimSpace(r.FormValue("baseName")), `\`, `/`))
		if baseName == "" || baseName == "." || baseName == "/" {
			baseName = "Converted_Game"
		}

		tmpDir, err := os.MkdirTemp("", "aegisrom_chd_*")
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		defer os.RemoveAll(tmpDir)

		saveFormFile := func(src io.Reader, filename string) (string, error) {
			safeBase := filepath.Base(strings.ReplaceAll(filename, `\`, `/`))
			dstPath := filepath.Join(tmpDir, safeBase)
			// Большие файлы из окна с файлами через Go приходят ссылкой на путь (aegisapi.VFSUploadMarker).
			// Large files from the Go-files window arrive as a path reference (aegisapi.VFSUploadMarker).
			head := make([]byte, 8193)
			n, _ := io.ReadFull(src, head)
			if handled, err := aegisapi.MaterializeVFSUpload(head[:n], dstPath); handled {
				return dstPath, err
			}
			src = io.MultiReader(bytes.NewReader(head[:n]), src)
			outF, err := os.Create(dstPath)
			if err != nil {
				return "", err
			}
			_, copyErr := io.Copy(outF, src)
			closeErr := outF.Close()
			if copyErr != nil {
				return "", copyErr
			}
			return dstPath, closeErr
		}

		entryFH, entryHeader, err := r.FormFile("entryFile")
		if err != nil {
			http.Error(w, "Не передан entryFile: "+err.Error(), http.StatusBadRequest)
			return
		}
		entryPath, err := saveFormFile(entryFH, entryHeader.Filename)
		_ = entryFH.Close()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		if r.MultipartForm != nil && r.MultipartForm.File["companionFiles"] != nil {
			for _, cfHdr := range r.MultipartForm.File["companionFiles"] {
				cf, err := cfHdr.Open()
				if err != nil {
					continue
				}
				_, _ = saveFormFile(cf, cfHdr.Filename)
				_ = cf.Close()
			}
		}

		if targetExt == ".chd" {
			// Вход готовит aegiscore.PrepareCDInput (.bin/.img/.ccd/.mdf/ISO 2048 для PS1), результат проверяется.
			// aegiscore.PrepareCDInput prepares the input (.bin/.img/.ccd/.mdf/PS1 ISO 2048); the output is checked.
			outChd, notes, cErr := aegisapi.CreateCDCHD(r.Context(), chdmanExe, entryPath, tmpDir, baseName,
				r.FormValue("console"), func(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} })
			if cErr != nil {
				http.Error(w, cErr.Error(), http.StatusInternalServerError)
				return
			}
			aegisapi.SetConverterNotes(w, notes)
			if outDir != "" {
				aegisapi.SendConverterOutputs(w, tmpDir, outDir, []string{baseName + ".chd"})
				return
			}
			outF, err := os.Open(outChd)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			defer outF.Close()
			w.Header().Set("Content-Type", "application/octet-stream")
			w.Header().Set("X-Output-Mode", "single")
			w.Header().Set("X-Output-Filename", url.PathEscape(baseName+".chd"))
			_, _ = io.Copy(w, outF)
			return
		}

		if targetExt == ".iso" {
			tmpCue := filepath.Join(tmpDir, baseName+"_tmp.cue")
			tmpBin := filepath.Join(tmpDir, baseName+"_tmp.bin")
			outIso := filepath.Join(tmpDir, baseName+".iso")

			cmd := exec.CommandContext(r.Context(), chdmanExe, "extractcd", "-f", "-i", entryPath, "-o", tmpCue, "-ob", tmpBin)
			cmd.Dir = tmpDir
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
			cmdOut, runErr := cmd.CombinedOutput()
			if runErr != nil {
				http.Error(w, "chdman extractcd error: "+runErr.Error()+"\n"+string(cmdOut), http.StatusInternalServerError)
				return
			}
			if err := aegiscore.StripBin2352ToISO(tmpBin, outIso); err != nil {
				http.Error(w, "strip bin->iso error: "+err.Error(), http.StatusInternalServerError)
				return
			}
			if outDir != "" {
				aegisapi.SendConverterOutputs(w, tmpDir, outDir, []string{baseName + ".iso"})
				return
			}
			outF, err := os.Open(outIso)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			defer outF.Close()
			w.Header().Set("Content-Type", "application/octet-stream")
			w.Header().Set("X-Output-Mode", "single")
			w.Header().Set("X-Output-Filename", url.PathEscape(baseName+".iso"))
			_, _ = io.Copy(w, outF)
			return
		}

		if targetExt == ".bin+.cue" {
			outCue := filepath.Join(tmpDir, baseName+".cue")
			outBin := filepath.Join(tmpDir, baseName+".bin")
			cmd := exec.CommandContext(r.Context(), chdmanExe, "extractcd", "-f", "-i", entryPath, "-o", outCue, "-ob", outBin)
			cmd.Dir = tmpDir
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
			cmdOut, runErr := cmd.CombinedOutput()
			if runErr != nil {
				http.Error(w, "chdman extractcd error: "+runErr.Error()+"\n"+string(cmdOut), http.StatusInternalServerError)
				return
			}
			if outDir != "" {
				aegisapi.SendConverterOutputs(w, tmpDir, outDir, []string{baseName + ".bin", baseName + ".cue"})
				return
			}

			w.Header().Set("Content-Type", "application/zip")
			w.Header().Set("X-Output-Mode", "zip-store")
			zw := zip.NewWriter(w)
			for _, fName := range []string{baseName + ".cue", baseName + ".bin"} {
				fullP := filepath.Join(tmpDir, fName)
				if st, err := os.Stat(fullP); err == nil && !st.IsDir() {
					hdr, _ := zip.FileInfoHeader(st)
					hdr.Name = fName
					hdr.Method = zip.Store
					entryW, err := zw.CreateHeader(hdr)
					if err == nil {
						if rf, err := os.Open(fullP); err == nil {
							_, _ = io.Copy(entryW, rf)
							_ = rf.Close()
						}
					}
				}
			}
			_ = zw.Close()
			return
		}

		http.Error(w, "Неподдерживаемый целевой формат для chdman: "+targetExt, http.StatusBadRequest)
	})

	// 3c. Native PC Emulator Detection, Exe Browser, Config Sync & Real Game Launcher ("4. Среда")
	mux.HandleFunc("/api/native/emulators/status", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		cfg := loadEmulatorConfig(appDir)
		detected, cores := detectInstalledEmulators(cfg.CustomPaths)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":               true,
			"detectedPaths":    detected,
			"customPaths":      cfg.CustomPaths,
			"installedCores":   cores,
			"starredByConsole": cfg.StarredByConsole,
		})
	})

	mux.HandleFunc("/api/native/emulators/browse", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var req struct {
			EmulatorID   string `json:"emulatorId"`
			EmulatorName string `json:"emulatorName"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		chosen, err := promptSelectExeOrFile(
			"Укажите EXE эмулятора: "+req.EmulatorName,
			"Исполняемые файлы (*.exe)|*.exe|Все файлы (*.*)|*.*",
		)
		if err != nil || chosen == "" {
			errMsg := ""
			if err != nil {
				errMsg = err.Error()
			}
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"ok":    false,
				"error": errMsg,
			})
			return
		}
		cfg := loadEmulatorConfig(appDir)
		if req.EmulatorID != "" {
			cfg.CustomPaths[req.EmulatorID] = chosen
			_ = saveEmulatorConfig(appDir, cfg)
		}
		detected, cores := detectInstalledEmulators(cfg.CustomPaths)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":             true,
			"emulatorId":     req.EmulatorID,
			"exePath":        chosen,
			"detectedPaths":  detected,
			"customPaths":    cfg.CustomPaths,
			"installedCores": cores,
		})
	})

	mux.HandleFunc("/api/native/emulators/save-config", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var req EmulatorConfigFile
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if req.CustomPaths == nil {
			req.CustomPaths = map[string]string{}
		}
		if req.StarredByConsole == nil {
			req.StarredByConsole = map[string]string{}
		}
		_ = saveEmulatorConfig(appDir, req)
		detected, cores := detectInstalledEmulators(req.CustomPaths)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":               true,
			"detectedPaths":    detected,
			"customPaths":      req.CustomPaths,
			"installedCores":   cores,
			"starredByConsole": req.StarredByConsole,
		})
	})

	mux.HandleFunc("/api/native/emulators/launch", func(w http.ResponseWriter, r *http.Request) {
		atomic.StoreInt64(&lastHeartbeatUnix, time.Now().Unix())
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		var req struct {
			ConsoleCode  string `json:"consoleCode"`
			EmulatorID   string `json:"emulatorId"`
			ExePath      string `json:"exePath"`
			CoreFile     string `json:"coreFile"`
			RomFileName  string `json:"romFileName"`
			RelativePath string `json:"relativePath"`
			LibraryPath  string `json:"libraryPath"`
			SdCardPath   string `json:"sdCardPath"`
			IsRetroArch  bool   `json:"isRetroArch"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		cfg := loadEmulatorConfig(appDir)
		detected, _ := detectInstalledEmulators(cfg.CustomPaths)

		resolvedExe := req.ExePath
		if resolvedExe == "" || func() bool { st, e := os.Stat(resolvedExe); return e != nil || st.IsDir() }() {
			if req.EmulatorID != "" && detected[req.EmulatorID] != "" {
				resolvedExe = detected[req.EmulatorID]
			} else if req.IsRetroArch && detected["retroarch"] != "" {
				resolvedExe = detected["retroarch"]
			}
		}
		if resolvedExe == "" || func() bool { st, e := os.Stat(resolvedExe); return e != nil || st.IsDir() }() {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"ok":    false,
				"error": "EXE эмулятора не найден на этом ПК. Укажите путь к эмулятору во вкладке «4. Среда».",
			})
			return
		}

		// Try to locate the real ROM file on local filesystem
		candidates := aegisapi.RomPathCandidates(req.ConsoleCode, req.RomFileName, req.RelativePath, req.LibraryPath, req.SdCardPath)
		resolvedRom := firstExistingFile(candidates)
		if resolvedRom == "" {
			// Prompt user once to pick the ROM file on disk if it wasn't resolved automatically
			pickedRom, _ := promptSelectExeOrFile(
				"Укажите файл игры для запуска: "+req.RomFileName,
				"Образы игр и ROM (*.chd;*.cue;*.iso;*.img;*.bin;*.nes;*.sfc;*.smc;*.md;*.gba;*.z64;*.zip)|*.chd;*.cue;*.iso;*.img;*.bin;*.nes;*.sfc;*.smc;*.md;*.gba;*.z64;*.zip|Все файлы (*.*)|*.*",
			)
			resolvedRom = pickedRom
		}
		if resolvedRom == "" {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"ok":    false,
				"error": "Файл игры не выбран или не найден на диске для прямого запуска.",
			})
			return
		}

		var args []string
		exeLow := strings.ToLower(filepath.Base(resolvedExe))
		if req.IsRetroArch || strings.Contains(exeLow, "retroarch") {
			corePath := req.CoreFile
			if corePath != "" && !filepath.IsAbs(corePath) {
				corePath = filepath.Join(filepath.Dir(resolvedExe), "cores", req.CoreFile)
			}
			if corePath != "" {
				if st, err := os.Stat(corePath); err == nil && !st.IsDir() {
					args = append(args, "-L", corePath)
				}
			}
			args = append(args, resolvedRom)
		} else if strings.Contains(exeLow, "duckstation") {
			args = []string{"-batch", "-fullscreen", "--", resolvedRom}
		} else if strings.Contains(exeLow, "pcsx2") {
			args = []string{"-fullscreen", "-batch", "--", resolvedRom}
		} else if strings.Contains(exeLow, "dolphin") {
			args = []string{"-b", "-e", resolvedRom}
		} else if strings.Contains(exeLow, "rpcs3") {
			args = []string{"--no-gui", resolvedRom}
		} else if strings.Contains(exeLow, "xemu") {
			args = []string{"-full-screen", "-dvd_path", resolvedRom}
		} else if strings.Contains(exeLow, "mgba") || strings.Contains(exeLow, "ryujinx") {
			args = []string{"-f", resolvedRom}
		} else {
			args = []string{resolvedRom}
		}

		cmd := exec.Command(resolvedExe, args...)
		cmd.Dir = filepath.Dir(resolvedExe)
		if err := cmd.Start(); err != nil {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"ok":    false,
				"error": "Не удалось запустить процесс: " + err.Error(),
			})
			return
		}
		go func() { _ = cmd.Wait() }()

		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":          true,
			"pid":         cmd.Process.Pid,
			"exePath":     resolvedExe,
			"romPath":     resolvedRom,
			"commandLine": fmt.Sprintf("\"%s\" %s", resolvedExe, strings.Join(args, " ")),
		})
	})

	// 4–5. Библиотека, сборки, PortMaster и скрапер: общие для всех оболочек (aegisapi).
	aegisapi.RegisterLibraryRoutes(mux, appDir, touch)
	aegisapi.RegisterStorageRoutes(mux, appDir, touch)
	aegisapi.RegisterSystemLangRoute(mux)
	aegisapi.RegisterVFSRoutes(mux, appDir, touch, aegisapi.VFSOptions{
		PickFolder: func(title string) (string, error) { return promptSelectFolderDialog(title, "") },
		// Всегда, и в своём окне, и в Edge: с API браузера Edge на каждый .xml (gamelist.xml и др.),
		// записанный без клика, показывал «Сохранить файл? Этот тип может быть опасным», и
		// длинные операции стояли, пока не нажмёшь. Через Go таких вопросов нет.
		// Always, in the native window and in Edge: with the browser API Edge asked "Save file? This
		// type may be dangerous" for every .xml (gamelist.xml etc.) written without a click, and long
		// operations stalled until answered. Through Go there are no such prompts.
		PreferNative: true,
	})
	registerWindowModeRoutes(mux, appDir)
	// Заливка сборки по Wi-Fi (SFTP, SMB), пароли в Windows Credential Manager.
	// Wi-Fi build upload (SFTP, SMB), passwords in Windows Credential Manager.
	aegisapi.RegisterTransferRoutes(mux, appDir, touch, aegisapi.TransferOptions{})

	// 6. Serve Embedded React 19 + Tailwind CSS SPA directly from memory with explicit anti-cache MIME headers
	mux.Handle("/", aegisapi.SPAHandler(webAssets, indexBytes, touch))

	// Bind local port (try 38470 first, or any free port if busy)
	// Отдельный профиль слушает свой постоянный порт, чтобы не делить адрес с основным окном.
	// A separate profile listens on its own stable port so it never shares the main window's origin.
	ln, err := net.Listen("tcp", firstAddr)
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return false
		}
	}
	appURL := fmt.Sprintf("http://%s/?v=%s", ln.Addr().String(), AEGIS_APP_VERSION)

	_, listenPort, err := net.SplitHostPort(ln.Addr().String())
	if err != nil {
		_ = ln.Close()
		return false
	}
	aegisapi.WriteTokenFile(appDir, apiToken)

	srv := &http.Server{Handler: aegisapi.NewGuard(mux, apiToken, listenPort)}
	go func() {
		_ = srv.Serve(ln)
	}()

	// Wait until our HTTP server is 100% live and responding 200 OK before opening the window!
	readyClient := &http.Client{Timeout: 200 * time.Millisecond}
	for i := 0; i < 40; i++ {
		readyReq, reqErr := http.NewRequest(http.MethodGet, fmt.Sprintf("http://%s/api/native/status", ln.Addr().String()), nil)
		if reqErr != nil {
			break
		}
		readyReq.Header.Set(aegisapi.TokenHeader, apiToken)
		if resp, err := readyClient.Do(readyReq); err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == 200 {
				break
			}
		}
		time.Sleep(25 * time.Millisecond)
	}

	// Своё окно Wails по умолчанию; если оно не загрузило страницу, ниже откроется Edge.
	// The native Wails window by default; if it never loaded the page, Edge opens below.
	if wantNativeWindow {
		if needsLegacyStorageMigration(appDir) {
			migrateLegacyBrowserStorage(appDir, appURL, storageMigratedCh)
		}
		if loaded, _ := runNativeWindow(mux, appDir, shutdownCh); loaded {
			_ = srv.Close()
			return true
		}
	}

	// Open standalone frameless desktop application window (--app=...)
	launchedWindow := false
	browserExe := findAppBrowserExecutable()
	if browserExe != "" {
		profileDir := filepath.Join(appDir, appBrowserProfileDirName)
		_ = os.MkdirAll(profileDir, 0755)
		prepareAppBrowserProfile(profileDir)

		cmd := exec.Command(browserExe, appBrowserArgs(appURL, profileDir)...)
		if err := cmd.Start(); err == nil {
			launchedWindow = true
			go func() {
				_ = cmd.Wait()
			}()
		}
	}

	if !launchedWindow {
		procShellExecuteW.Call(
			0,
			uintptr(unsafe.Pointer(utf16Ptr("open"))),
			uintptr(unsafe.Pointer(utf16Ptr(appURL))),
			0,
			0,
			SW_SHOWNORMAL,
		)
	}

	// Keep the local server alive while the user works in the app window.
	// Automatically shuts down if /api/native/shutdown is called (e.g. by a newer launch)
	// or after 2 hours of complete inactivity.
	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-shutdownCh:
			_ = ln.Close()
			return true
		case <-ticker.C:
			idleSec := time.Now().Unix() - atomic.LoadInt64(&lastHeartbeatUnix)
			if idleSec > 7200 {
				_ = ln.Close()
				return true
			}
		}
	}
}
