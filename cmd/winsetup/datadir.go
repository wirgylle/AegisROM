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

// DataDirOverride is the custom data folder for this process, or "".
func DataDirOverride() string {
	return ParseDataDirOverride(os.Args[1:], os.Getenv(DataDirEnv))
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
