//go:build windows

package main

// RU: DPI по потокам. Процесс AegisROM.exe объявлен в манифесте как PerMonitorV2 (cmd/gen-rsrc),
// чтобы своё окно (Wails + WebView2) было чётким на 125–200%. Мастер установки и классическое
// Win32-окно нарисованы в пикселях, поэтому их поток переключается в UNAWARE_GDISCALED:
// Windows растягивает их как раньше и ничего не становится мелким.
// EN: Per-thread DPI. AegisROM.exe is PerMonitorV2 in its manifest (cmd/gen-rsrc) so the native
// window (Wails + WebView2) is sharp at 125–200%. The installer wizard and the classic Win32
// window are laid out in pixels, so their thread switches to UNAWARE_GDISCALED: Windows stretches
// them as before and nothing turns tiny.

import "syscall"

// Значения DPI_AWARENESS_CONTEXT из windef.h. / DPI_AWARENESS_CONTEXT values from windef.h.
const (
	dpiContextUnaware           = ^uintptr(0)     // -1
	dpiContextPerMonitorAwareV2 = ^uintptr(4 - 1) // -4
	dpiContextUnawareGDIScaled  = ^uintptr(5 - 1) // -5
)

var procSetThreadDpiAwarenessContext = syscall.NewLazyDLL("user32.dll").NewProc("SetThreadDpiAwarenessContext")

func setThreadDPIContext(ctx uintptr) bool {
	if procSetThreadDpiAwarenessContext.Find() != nil {
		return false
	}
	prev, _, _ := procSetThreadDpiAwarenessContext.Call(ctx)
	return prev != 0
}

// useClassicThreadDPI: окна в пикселях (мастер, классическое окно, MessageBox) растягивает Windows.
// useClassicThreadDPI: pixel-sized windows (wizard, classic window, MessageBox) are stretched by Windows.
func useClassicThreadDPI() {
	if !setThreadDPIContext(dpiContextUnawareGDIScaled) {
		// До Windows 10 1809 GDISCALED нет. / GDISCALED is missing before Windows 10 1809.
		setThreadDPIContext(dpiContextUnaware)
	}
}

// useNativeWindowThreadDPI: своё окно рисуется в реальном DPI монитора.
// useNativeWindowThreadDPI: the native window renders at the monitor's real DPI.
func useNativeWindowThreadDPI() {
	setThreadDPIContext(dpiContextPerMonitorAwareV2)
}
