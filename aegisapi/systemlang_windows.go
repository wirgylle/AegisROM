//go:build windows

package aegisapi

import (
	"syscall"
	"unsafe"
)

var procGetUserPreferredUILanguages = syscall.NewLazyDLL("kernel32.dll").NewProc("GetUserPreferredUILanguages")

// platformSystemLanguages: GetUserPreferredUILanguages(MUI_LANGUAGE_NAME) — язык интерфейса Windows.
// platformSystemLanguages: GetUserPreferredUILanguages(MUI_LANGUAGE_NAME), the Windows display language.
func platformSystemLanguages() []string {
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
