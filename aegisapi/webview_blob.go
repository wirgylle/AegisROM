package aegisapi

import (
	"io/fs"
	"os"
	"path/filepath"
)

// RU: Хранилище Blob окна (WebView2 и Edge --app) — временные данные одного запуска. Если окно
// падает (Out of Memory на большой базе), папка blob_storage остаётся и с каждым запуском растёт:
// у Valentin было ~100 ГБ в %APPDATA%\AegisROM\WebView2\EBWebView\Default\blob_storage.
// Перед открытием окна её можно удалить целиком: ничего постоянного (IndexedDB, настройки,
// разрешения на папки) там нет. Занятые файлы (окно ещё открыто) пропускаются.
// EN: The window's Blob storage (WebView2 and Edge --app) holds data of one run only. When the window
// crashes (Out of Memory on a large library) the blob_storage folder stays and grows with every run
// (~100 GB seen). It is safe to delete before the window opens: nothing persistent lives there.
// Files in use (window still open) are skipped.

// blobStorageDirs: где Chromium держит blob_storage для папки данных окна.
// blobStorageDirs: where Chromium keeps blob_storage for a window data folder.
// Рядом lockfile: пока окно открыто, Chromium держит его, и удалить его нельзя (Windows).
// Next to it, the lockfile: Chromium holds it while the window is open, so it cannot be removed (Windows).
func blobStorageDirs(userDataDir string) [][2]string {
	return [][2]string{
		{filepath.Join(userDataDir, "EBWebView"), filepath.Join(userDataDir, "EBWebView", "Default", "blob_storage")}, // WebView2
		{userDataDir, filepath.Join(userDataDir, "Default", "blob_storage")},                                          // Edge/Chrome --user-data-dir
	}
}

// profileInUse: lockfile есть и не удаляется — окно с этим профилем ещё работает.
// profileInUse: the lockfile exists and cannot be removed: a window still uses this profile.
func profileInUse(profileDir string) bool {
	lock := filepath.Join(profileDir, "lockfile")
	if _, err := os.Lstat(lock); err != nil {
		return false
	}
	return os.Remove(lock) != nil
}

// ClearWebViewBlobStorage удаляет blob_storage в папке данных окна и возвращает освобождённые байты.
// ClearWebViewBlobStorage removes blob_storage in a window data folder and returns the bytes freed.
func ClearWebViewBlobStorage(userDataDir string) int64 {
	if userDataDir == "" {
		return 0
	}
	var freed int64
	for _, pair := range blobStorageDirs(userDataDir) {
		dir := pair[1]
		st, err := os.Lstat(dir)
		if err != nil || !st.IsDir() || profileInUse(pair[0]) {
			continue
		}
		// Файлы по одному: занятый файл не мешает удалить остальные.
		// File by file: one file in use does not stop the rest.
		_ = filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}
			info, ierr := d.Info()
			if ierr != nil {
				return nil
			}
			if os.Remove(p) == nil {
				freed += info.Size()
			}
			return nil
		})
		_ = os.RemoveAll(dir)
	}
	return freed
}
