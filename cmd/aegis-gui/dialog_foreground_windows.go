//go:build windows

package main

// Системные диалоги (папка, файл) поверх приложения.
//
// Диалоги вызываются из обработчиков HTTP, то есть из фонового потока без окон. Окна-владельца
// у них не было (owner = 0), а Windows не отдаёт передний план процессу или потоку, который не
// получал ввод: пользователь кликал в своём окне (WebView2) или в Edge. Поэтому диалог
// открывался за приложением, и его было видно только в панели задач.
//
// Теперь диалог открывается от временного невидимого окна-владельца: оно поверх всех
// (WS_EX_TOPMOST), стоит по центру активного окна и забирает передний план через
// AttachThreadInput к потоку текущего активного окна. Окна, которыми владеет topmost-окно,
// тоже идут поверх всех, поэтому диалог не уходит за приложение. Поток закреплён
// (LockOSThread), на нём инициализирован COM: SHBrowseForFolder в новом стиле без него
// работает нестабильно.
//
// System dialogs (folder, file) on top of the app.
//
// Dialogs are opened from HTTP handlers, i.e. from a background thread with no windows. They had no
// owner window (owner = 0), and Windows does not hand the foreground to a process or thread that has
// not received input: the user clicked in the native window (WebView2) or in Edge. So the dialog
// opened behind the app and could only be found in the taskbar.
//
// Now the dialog is opened from a temporary invisible owner window: it is topmost (WS_EX_TOPMOST),
// centred on the active window, and takes the foreground by attaching its input to the active
// window's thread (AttachThreadInput). Windows owned by a topmost window are topmost too, so the
// dialog cannot fall behind the app. The thread is locked (LockOSThread) and COM is initialised on it:
// the new-style SHBrowseForFolder is unreliable without it.

import (
	"runtime"
	"sync"
	"syscall"
	"unsafe"
)

var (
	procGetForegroundWindow      = user32.NewProc("GetForegroundWindow")
	procSetForegroundWindow      = user32.NewProc("SetForegroundWindow")
	procBringWindowToTop         = user32.NewProc("BringWindowToTop")
	procGetWindowThreadProcessId = user32.NewProc("GetWindowThreadProcessId")
	procAttachThreadInput        = user32.NewProc("AttachThreadInput")
	procAllowSetForegroundWindow = user32.NewProc("AllowSetForegroundWindow")
	procGetWindowRect            = user32.NewProc("GetWindowRect")
	procSetWindowPos             = user32.NewProc("SetWindowPos")
	procGetCurrentThreadId       = kernel32.NewProc("GetCurrentThreadId")
	procCoUninitialize           = ole32.NewProc("CoUninitialize")
)

const (
	dlgWsExToolWindow       = 0x00000080
	dlgWsExTopmost          = 0x00000008
	dlgWsPopup              = 0x80000000
	dlgSwShowNA             = 8
	dlgAsfwAny              = 0xFFFFFFFF
	dlgCoinitApartment      = 0x2
	dlgCoinitDisableOle1DDE = 0x4
	dlgHwndTopmost          = ^uintptr(0) // (HWND)-1
	dlgSwpNoSize            = 0x0001
	dlgSwpNoMove            = 0x0002
	dlgBffmInitialized      = 1
	dlgBffmSetSelectionW    = 0x0400 + 103 // WM_USER + 103
	dlgBifReturnOnlyFsDirs  = 0x00000001
	dlgBifEditBox           = 0x00000010
	dlgBifNewDialogStyle    = 0x00000040
)

type dlgRect struct{ Left, Top, Right, Bottom int32 }

// withForegroundDialogOwner выполняет fn на закреплённом потоке с COM и временным окном-владельцем
// поверх всех. fn получает HWND владельца для поля owner диалога.
// withForegroundDialogOwner runs fn on a locked thread with COM and a temporary topmost owner window.
// fn gets the owner HWND for the dialog's owner field.
func withForegroundDialogOwner(fn func(owner uintptr)) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	if hr, _, _ := procCoInitializeEx.Call(0, dlgCoinitApartment|dlgCoinitDisableOle1DDE); hr == 0 || hr == 1 { // S_OK, S_FALSE
		defer procCoUninitialize.Call()
	}

	// По центру активного окна (наше окно или Edge), иначе в центре основного экрана.
	// Centred on the active window (ours or Edge), otherwise on the primary screen.
	fg, _, _ := procGetForegroundWindow.Call()
	x, y := int32(200), int32(200)
	if fg != 0 {
		var r dlgRect
		if ok, _, _ := procGetWindowRect.Call(fg, uintptr(unsafe.Pointer(&r))); ok != 0 {
			x = r.Left + (r.Right-r.Left)/2
			y = r.Top + (r.Bottom-r.Top)/3
		}
	}

	hInst, _, _ := procGetModuleHandleW.Call(0)
	owner, _, _ := procCreateWindowExW.Call(
		dlgWsExToolWindow|dlgWsExTopmost,
		uintptr(unsafe.Pointer(utf16Ptr("STATIC"))),
		uintptr(unsafe.Pointer(utf16Ptr("AegisROM"))),
		dlgWsPopup,
		uintptr(x), uintptr(y), 0, 0,
		0, 0, hInst, 0,
	)
	if owner == 0 {
		fn(0)
		return
	}
	defer procDestroyWindow.Call(owner)

	procShowWindow.Call(owner, dlgSwShowNA)
	bringToForeground(owner, fg)
	fn(owner)
}

// bringToForeground выводит h на передний план, временно подключаясь к очереди ввода потока,
// которому принадлежит активное окно fg (обход блокировки переднего плана Windows).
// bringToForeground brings h to the front, briefly attaching to the input queue of the thread that
// owns the active window fg (works around the Windows foreground lock).
func bringToForeground(h, fg uintptr) {
	cur, _, _ := procGetCurrentThreadId.Call()
	var fgThread uintptr
	if fg != 0 {
		fgThread, _, _ = procGetWindowThreadProcessId.Call(fg, 0)
	}
	attached := false
	if fgThread != 0 && fgThread != cur {
		if ok, _, _ := procAttachThreadInput.Call(cur, fgThread, 1); ok != 0 {
			attached = true
		}
	}
	procAllowSetForegroundWindow.Call(dlgAsfwAny)
	procSetWindowPos.Call(h, dlgHwndTopmost, 0, 0, 0, 0, dlgSwpNoMove|dlgSwpNoSize)
	procBringWindowToTop.Call(h)
	procSetForegroundWindow.Call(h)
	if attached {
		procAttachThreadInput.Call(cur, fgThread, 0)
	}
}

var (
	browseCallbackOnce sync.Once
	browseCallbackPtr  uintptr
)

// browseCallback: при открытии диалога выводит его вперёд и выбирает стартовую папку (lpData).
// browseCallback: when the dialog opens, brings it to the front and selects the start folder (lpData).
func browseCallback(hwnd, msg, lParam, lpData uintptr) uintptr {
	if msg == dlgBffmInitialized {
		if lpData != 0 {
			procSendMessageW.Call(hwnd, dlgBffmSetSelectionW, 1, lpData)
		}
		procSetWindowPos.Call(hwnd, dlgHwndTopmost, 0, 0, 0, 0, dlgSwpNoMove|dlgSwpNoSize)
		procBringWindowToTop.Call(hwnd)
		procSetForegroundWindow.Call(hwnd)
	}
	return 0
}

// browseForFolderOnTop: диалог выбора папки поверх приложения. initialDir может быть пустым.
// browseForFolderOnTop: folder dialog on top of the app. initialDir may be empty.
func browseForFolderOnTop(title, initialDir string) string {
	browseCallbackOnce.Do(func() { browseCallbackPtr = syscall.NewCallback(browseCallback) })
	chosen := ""
	withForegroundDialogOwner(func(owner uintptr) {
		var disp [260]uint16
		var initPtr *uint16
		if initialDir != "" {
			initPtr = utf16Ptr(initialDir)
		}
		bi := BROWSEINFOW{
			HwndOwner:      owner,
			PszDisplayName: &disp[0],
			LpszTitle:      utf16Ptr(title),
			UlFlags:        dlgBifReturnOnlyFsDirs | dlgBifNewDialogStyle | dlgBifEditBox,
			Lpfn:           browseCallbackPtr,
			LParam:         uintptr(unsafe.Pointer(initPtr)),
		}
		pidl, _, _ := procSHBrowseForFolderW.Call(uintptr(unsafe.Pointer(&bi)))
		runtime.KeepAlive(initPtr)
		if pidl == 0 {
			return
		}
		defer procCoTaskMemFree.Call(pidl)
		var out [32768]uint16
		if ok, _, _ := procSHGetPathFromIDListW.Call(pidl, uintptr(unsafe.Pointer(&out[0]))); ok != 0 {
			chosen = syscall.UTF16ToString(out[:])
		}
	})
	return chosen
}
