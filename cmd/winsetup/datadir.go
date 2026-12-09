package winsetup

// Отдельный профиль данных для тестов и второй копии приложения.
// Separate data profile for testing and for a second app copy.
//
//   AegisROM.exe --data-dir "D:\AegisTest"   (или / or --data-dir=D:\AegisTest)
//   set AEGISROM_DATA_DIR=D:\AegisTest
//
// Ключ сильнее переменной. В таком режиме приложение не закрывает уже
// запущенный AegisROM и не переносит настройки из старых установок.
// The flag wins over the variable. In this mode the app does not close a
// running AegisROM and does not migrate settings from old installs.

import (
	"hash/fnv"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// DataDirEnv names the environment variable with the data folder.
const DataDirEnv = "AEGISROM_DATA_DIR"

// ParseDataDirOverride returns the data folder from args (--data-dir X or
// --data-dir=X, also /data-dir) or, if absent, from env. Empty means default.
func ParseDataDirOverride(args []string, env string) string {
	for i := 0; i < len(args); i++ {
		a := args[i]
		low := strings.ToLower(a)
		for _, p := range []string{"--data-dir", "/data-dir", "-data-dir"} {
			if low == p && i+1 < len(args) {
				return cleanDataDir(args[i+1])
			}
			if strings.HasPrefix(low, p+"=") {
				return cleanDataDir(a[len(p)+1:])
			}
		}
	}
	return cleanDataDir(env)
}

func cleanDataDir(s string) string {
	s = strings.TrimSpace(strings.Trim(strings.TrimSpace(s), `"`))
	if s == "" {
		return ""
	}
	if abs, err := filepath.Abs(s); err == nil {
		s = abs
	}
	return filepath.Clean(s)
}

// Портабельная версия хранит всё рядом с exe, в папке AegisROM-data: базу-кеш, настройки,
// профиль окна (выданные папки). Раньше она открывала данные установленной версии из
// %APPDATA%\AegisROM и показывала чужую базу.
// Портабельной считается exe, в имени которого есть «portable», или exe, рядом с которым лежит
// portable.txt или уже есть папка AegisROM-data. Если рядом с exe писать нельзя (Program Files,
// только чтение), данные остаются в %APPDATA%.
//
// The portable build keeps everything next to the exe, in AegisROM-data: the cache database,
// settings, the window profile (granted folders). It used to open the installed version's data
// in %APPDATA%\AegisROM and show that library. An exe is portable when its name contains
// "portable", or portable.txt or an AegisROM-data folder sits next to it. When the exe folder is
// not writable, data stays in %APPDATA%.

// PortableDataDirName is the data folder next to a portable exe.
const PortableDataDirName = "AegisROM-data"

// PortableMarkerName next to any exe switches it to portable mode.
const PortableMarkerName = "portable.txt"

// PortableDataDirFor returns the portable data folder for exePath, or "" when the exe is not
// portable. exists reports whether a path exists (injected for tests).
func PortableDataDirFor(exePath string, exists func(string) bool) string {
	exePath = strings.TrimSpace(exePath)
	if exePath == "" {
		return ""
	}
	dir := filepath.Dir(exePath)
	data := filepath.Join(dir, PortableDataDirName)
	name := strings.ToLower(filepath.Base(exePath))
	if strings.Contains(name, "portable") || exists(filepath.Join(dir, PortableMarkerName)) || exists(data) {
		return data
	}
	return ""
}

func pathExists(p string) bool {
	_, err := os.Stat(p)
	return err == nil
}

// dirWritable creates dir if needed and checks that a file can be written there.
func dirWritable(dir string) bool {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return false
	}
	probe := filepath.Join(dir, ".aegis-write-test")
	if err := os.WriteFile(probe, []byte("ok"), 0644); err != nil {
		return false
	}
	_ = os.Remove(probe)
	return true
}

var (
	portableOnce sync.Once
	portableDir  string
)

// PortableDataDir is the data folder of this process when it runs as the portable build, or "".
func PortableDataDir() string {
	portableOnce.Do(func() {
		exe, err := os.Executable()
		if err != nil {
			return
		}
		if d := PortableDataDirFor(exe, pathExists); d != "" && dirWritable(d) {
			portableDir = d
		}
	})
	return portableDir
}

// DataDirOverride is the custom data folder for this process, or "": --data-dir, then
// AEGISROM_DATA_DIR, then the portable folder next to the exe.
func DataDirOverride() string {
	if d := ParseDataDirOverride(os.Args[1:], os.Getenv(DataDirEnv)); d != "" {
		return d
	}
	return PortableDataDir()
}

// DataDirMode says where this process keeps its data: "custom" (--data-dir or the variable),
// "portable" (next to the exe) or "installed" (%APPDATA%\AegisROM).
func DataDirMode() string {
	if ParseDataDirOverride(os.Args[1:], os.Getenv(DataDirEnv)) != "" {
		return "custom"
	}
	if PortableDataDir() != "" {
		return "portable"
	}
	return "installed"
}

// IsCustomDataDir reports whether the app runs on a separate data profile.
func IsCustomDataDir() bool { return DataDirOverride() != "" }

// ProfilePort is a stable local port for a custom profile, so the web origin
// (and the window's storage) stays the same between launches. 0 = default.
func ProfilePort(dir string) int {
	if dir == "" {
		return 0
	}
	h := fnv.New32a()
	_, _ = h.Write([]byte(strings.ToLower(dir)))
	return 38500 + int(h.Sum32()%400)
}
