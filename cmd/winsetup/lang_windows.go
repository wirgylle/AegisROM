//go:build windows
// +build windows

package winsetup

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var procGetUserPreferredUILanguages = kernel32.NewProc("GetUserPreferredUILanguages")

// systemUILanguages: GetUserPreferredUILanguages(MUI_LANGUAGE_NAME), e.g. ["ru-RU","en-US"].
func systemUILanguages() []string {
	const muiLanguageName = 0x8
	var num, size uint32
	if r, _, _ := procGetUserPreferredUILanguages.Call(muiLanguageName, uintptr(unsafe.Pointer(&num)), 0, uintptr(unsafe.Pointer(&size))); r == 0 || size == 0 {
		return nil
	}
	buf := make([]uint16, size)
	if r, _, _ := procGetUserPreferredUILanguages.Call(muiLanguageName, uintptr(unsafe.Pointer(&num)), uintptr(unsafe.Pointer(&buf[0])), uintptr(unsafe.Pointer(&size))); r == 0 {
		return nil
	}
	var out []string
	start := 0
	for i, c := range buf {
		if c == 0 {
			if i > start {
				out = append(out, syscall.UTF16ToString(buf[start:i]))
			}
			start = i + 1
		}
	}
	return out
}

// appStorageFile: the app's on-disk settings mirror (aegisapi.RegisterStorageRoutes, key -> key.json).
func appStorageFile(key string) string {
	return filepath.Join(UserDataAppDir(), "storage", key+".json")
}

// InitLang picks the installer language: the one already chosen in the app
// (update/reinstall), else the Windows display language, else English.
// Язык установщика: уже выбранный в приложении (обновление), иначе язык Windows, иначе английский.
func InitLang() {
	if data, err := os.ReadFile(appStorageFile("aegisrom_lang")); err == nil {
		if code := strings.TrimSpace(string(data)); IsSupportedLang(code) {
			SetLang(code)
			return
		}
	}
	SetLang(PickLang(systemUILanguages()))
}

// SaveSetupLang hands the installer language to the app: on the first launch
// it becomes aegisrom_lang (src/utils/nativeStorage.ts, SETUP_LANG_DISK_KEY).
// Передаёт язык установщика приложению: при первом запуске он станет aegisrom_lang.
func SaveSetupLang() {
	path := appStorageFile("aegisrom_setup_lang")
	if os.MkdirAll(filepath.Dir(path), 0755) != nil {
		return
	}
	_ = os.WriteFile(path, []byte(CurrentLang()), 0644)
}
