package aegisapi

import (
	"os"
	"path/filepath"
	"testing"
)

// Чистка blob_storage не трогает IndexedDB и настройки. / Clearing blob_storage keeps IndexedDB and prefs.
func TestClearWebViewBlobStorage(t *testing.T) {
	root := t.TempDir()
	mk := func(rel string, size int) string {
		p := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, make([]byte, size), 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	mk("EBWebView/Default/blob_storage/abc/0", 100)
	mk("EBWebView/Default/blob_storage/abc/1", 50)
	keepIDB := mk("EBWebView/Default/IndexedDB/http_localhost_0.indexeddb.leveldb/000003.log", 10)
	keepPrefs := mk("EBWebView/Default/Preferences", 5)
	mk("Default/blob_storage/x/2", 25)

	if got := ClearWebViewBlobStorage(root); got != 175 {
		t.Fatalf("freed %d, want 175", got)
	}
	for _, p := range []string{"EBWebView/Default/blob_storage", "Default/blob_storage"} {
		if _, err := os.Stat(filepath.Join(root, p)); !os.IsNotExist(err) {
			t.Fatalf("%s must be gone: %v", p, err)
		}
	}
	for _, p := range []string{keepIDB, keepPrefs} {
		if _, err := os.Stat(p); err != nil {
			t.Fatalf("%s must stay: %v", p, err)
		}
	}
	// Свободный lockfile (окно закрыто) не мешает. / A free lockfile (window closed) does not block.
	mk("EBWebView/lockfile", 0)
	mk("EBWebView/Default/blob_storage/y/3", 7)
	if got := ClearWebViewBlobStorage(root); got != 7 {
		t.Fatalf("with a free lockfile freed %d, want 7", got)
	}
	if ClearWebViewBlobStorage(root) != 0 || ClearWebViewBlobStorage("") != 0 {
		t.Fatal("second run frees nothing")
	}
}
