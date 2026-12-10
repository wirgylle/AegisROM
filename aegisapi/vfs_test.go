package aegisapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func newVFSTestMux(t *testing.T) (*http.ServeMux, string) {
	t.Helper()
	root := filepath.Join(t.TempDir(), "Library")
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	RegisterVFSRoutes(mux, t.TempDir(), nil, VFSOptions{
		PickFolder: func(string) (string, error) { return root, nil },
	})
	return mux, root
}

func vfsDo(mux *http.ServeMux, method, target, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, target, strings.NewReader(body)))
	return rec
}

func q(p string) string { return url.QueryEscape(p) }

func TestVFSDeniesPathsOutsidePickedFolders(t *testing.T) {
	mux, root := newVFSTestMux(t)
	// Nothing picked yet: everything is denied.
	if rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/list?path="+q(root), ""); rec.Code != http.StatusForbidden {
		t.Fatalf("before pick: got %d, want 403", rec.Code)
	}
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`); rec.Code != http.StatusOK {
		t.Fatalf("pick: got %d", rec.Code)
	}
	outside := filepath.Dir(root)
	for _, p := range []string{outside, filepath.Join(root, "..", "x"), root + "-sibling", "relative/path", ""} {
		if rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/stat?path="+q(p), ""); rec.Code != http.StatusForbidden {
			t.Errorf("%q: got %d, want 403", p, rec.Code)
		}
	}
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/remove?recursive=1&path="+q(root), ""); rec.Code != http.StatusForbidden {
		t.Errorf("removing the root itself: got %d, want 403", rec.Code)
	}
}

func TestVFSFileOperations(t *testing.T) {
	mux, root := newVFSTestMux(t)
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`)

	dir := filepath.Join(root, "snes")
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/mkdir?path="+q(dir), ""); rec.Code != http.StatusOK {
		t.Fatalf("mkdir: %d", rec.Code)
	}
	file := filepath.Join(dir, "Game (USA).sfc")
	if rec := vfsDo(mux, http.MethodPut, "/api/native/vfs/write?path="+q(file), "ROMDATA"); rec.Code != http.StatusOK {
		t.Fatalf("write: %d %s", rec.Code, rec.Body)
	}

	var list struct {
		Entries []vfsEntry `json:"entries"`
	}
	_ = json.Unmarshal(vfsDo(mux, http.MethodGet, "/api/native/vfs/list?path="+q(dir), "").Body.Bytes(), &list)
	if len(list.Entries) != 1 || list.Entries[0].Kind != "file" || list.Entries[0].Size != 7 {
		t.Fatalf("list: %+v", list.Entries)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/native/vfs/read?path="+q(file), nil)
	req.Header.Set("Range", "bytes=3-5")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Body.String() != "DAT" {
		t.Fatalf("range read: %d %q", rec.Code, rec.Body.String())
	}

	moved := filepath.Join(root, "Game (Europe).sfc")
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/move?from="+q(file)+"&to="+q(moved), ""); rec.Code != http.StatusOK {
		t.Fatalf("move: %d", rec.Code)
	}
	if rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/stat?path="+q(file), ""); rec.Code != http.StatusNotFound {
		t.Fatalf("old path after move: %d, want 404", rec.Code)
	}

	head := []byte(VFSUploadMarker + moved)
	dst := filepath.Join(t.TempDir(), "upload.sfc")
	handled, err := MaterializeVFSUpload(head, dst)
	if !handled || err != nil {
		t.Fatalf("materialize: %v %v", handled, err)
	}
	if raw, _ := os.ReadFile(dst); string(raw) != "ROMDATA" {
		t.Fatalf("materialized content: %q", raw)
	}
	if handled, err := MaterializeVFSUpload([]byte(VFSUploadMarker+"/etc/passwd"), dst); !handled || err == nil {
		t.Fatal("materialize outside roots must fail")
	}

	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/remove?path="+q(dir), ""); rec.Code != http.StatusOK {
		t.Fatalf("remove empty dir: %d", rec.Code)
	}
}

// Копирование для сборки: создаёт папки и пропускает файл того же размера.
// Build copy: creates folders and skips a same-size file.
func TestVFSCopyCreatesFoldersAndSkipsSameSize(t *testing.T) {
	mux, root := newVFSTestMux(t)
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`)

	src := filepath.Join(root, "nes", "1942 (USA).nes")
	if err := os.MkdirAll(filepath.Dir(src), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src, []byte("NESDATA"), 0o644); err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(root, "Build", "EASYROMS", "nes", "1942 (USA).nes")
	copyURL := "/api/native/vfs/copy?skipSame=1&from=" + q(src) + "&to=" + q(dst)

	rec := vfsDo(mux, http.MethodPost, copyURL, "")
	if rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), "skipped") {
		t.Fatalf("first copy: %d %s", rec.Code, rec.Body)
	}
	if got, _ := os.ReadFile(dst); string(got) != "NESDATA" {
		t.Fatalf("copied content: %q", got)
	}

	rec = vfsDo(mux, http.MethodPost, copyURL, "")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"skipped":true`) {
		t.Fatalf("second copy should be skipped: %d %s", rec.Code, rec.Body)
	}

	// Другой размер: копируем заново. / Different size: copied again.
	if err := os.WriteFile(src, []byte("NESDATA-V2"), 0o644); err != nil {
		t.Fatal(err)
	}
	rec = vfsDo(mux, http.MethodPost, copyURL, "")
	if rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), "skipped") {
		t.Fatalf("changed file: %d %s", rec.Code, rec.Body)
	}
	if got, _ := os.ReadFile(dst); string(got) != "NESDATA-V2" {
		t.Fatalf("recopied content: %q", got)
	}
}

// Запись частями: повтор куска безопасен, файл появляется только после last=1.
// Chunked write: resending a piece is safe, the file appears only after last=1.
func TestVFSChunkedWrite(t *testing.T) {
	mux, root := newVFSTestMux(t)
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`)
	file := filepath.Join(root, "aegisrom_db.json")
	base := "/api/native/vfs/write?path=" + q(file) + "&upload=abc-1"
	steps := []struct{ off, body, last string }{
		{"0", "HELLO-", ""},
		{"6", "WORLD", ""},
		{"6", "WORLD", ""}, // повтор после обрыва / resend after a lost reply
		{"11", "!", "1"},
	}
	for i, s := range steps {
		target := base + "&offset=" + s.off
		if s.last != "" {
			target += "&last=1"
		}
		if rec := vfsDo(mux, http.MethodPut, target, s.body); rec.Code != http.StatusOK {
			t.Fatalf("step %d: %d %s", i, rec.Code, rec.Body)
		}
		if i < len(steps)-1 {
			if _, err := os.Stat(file); err == nil {
				t.Fatalf("step %d: file must not exist before last=1", i)
			}
		}
	}
	if raw, _ := os.ReadFile(file); string(raw) != "HELLO-WORLD!" {
		t.Fatalf("content: %q", raw)
	}
	if left, _ := filepath.Glob(filepath.Join(root, ".aegis-upload-*")); len(left) != 0 {
		t.Fatalf("temp left: %v", left)
	}
	// Кусок с дырой и плохой id отклоняются. / A piece with a gap and a bad id are refused.
	if rec := vfsDo(mux, http.MethodPut, base+"&offset=50", "x"); rec.Code == http.StatusOK {
		t.Fatal("gap must fail")
	}
	if rec := vfsDo(mux, http.MethodPut, "/api/native/vfs/write?path="+q(file)+"&upload=../x&offset=0", "x"); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad id: %d", rec.Code)
	}
}

// Сравнение файлов на диске без чтения в окно. / On-disk file comparison without reading into the window.
func TestVFSSameComparesBytes(t *testing.T) {
	mux, root := newVFSTestMux(t)
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`)
	write := func(name string, data []byte) string {
		p := filepath.Join(root, name)
		if err := os.WriteFile(p, data, 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	big := bytes.Repeat([]byte("A"), copyBufSize+17)
	other := append([]byte(nil), big...)
	other[len(other)-1] = 'B'
	a := write("a.png", big)
	b := write("b.png", append([]byte(nil), big...))
	c := write("c.png", other)
	d := write("d.png", []byte("short"))
	cases := []struct {
		x, y string
		want string
	}{
		{a, b, `"same":true`},
		{a, c, `"same":false`},
		{a, d, `"same":false`},
	}
	for _, tc := range cases {
		rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/same?a="+q(tc.x)+"&b="+q(tc.y), "")
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), tc.want) {
			t.Fatalf("%s vs %s: %d %s", tc.x, tc.y, rec.Code, rec.Body)
		}
	}
	if rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/same?a="+q(a)+"&b="+q("/etc/passwd"), ""); rec.Code != http.StatusForbidden {
		t.Fatalf("outside roots must be refused: %d", rec.Code)
	}
}

// Копия файла в него же (другое написание пути) не проходит, а «same» отвечает identical, а не same:
// иначе «Упорядочить медиа» удаляло единственный экземпляр как дубль.
// Copying a file onto itself fails and "same" answers identical rather than same.
func TestVFSSameFileIsNotADuplicate(t *testing.T) {
	root := t.TempDir()
	mux := http.NewServeMux()
	RegisterVFSRoutes(mux, t.TempDir(), nil, VFSOptions{PickFolder: func(string) (string, error) { return root, nil }})
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", `{}`)
	dir := filepath.Join(root, "media", "ps2", "boxes")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(dir, "God of War (USA).png")
	if err := os.WriteFile(p, []byte("COVER"), 0o644); err != nil {
		t.Fatal(err)
	}
	alt := filepath.Join(root, "media", "ps2", ".", "boxes", "God of War (USA).png")
	rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/same?a="+q(p)+"&b="+q(alt), "")
	if !strings.Contains(rec.Body.String(), `"identical":true`) || strings.Contains(rec.Body.String(), `"same":true`) {
		t.Fatalf("same file: %d %s", rec.Code, rec.Body)
	}
	rec = vfsDo(mux, http.MethodGet, "/api/native/vfs/identical?a="+q(filepath.Join(root, "media", "ps2"))+"&b="+q(filepath.Join(root, "media", "ps2", "boxes", "..")), "")
	if !strings.Contains(rec.Body.String(), `"identical":true`) {
		t.Fatalf("same folder: %d %s", rec.Code, rec.Body)
	}
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/copy?from="+q(p)+"&to="+q(alt), ""); rec.Code == http.StatusOK {
		t.Fatalf("copy onto itself must fail: %d %s", rec.Code, rec.Body)
	}
	if b, err := os.ReadFile(p); err != nil || string(b) != "COVER" {
		t.Fatalf("file damaged: %q %v", b, err)
	}
}
