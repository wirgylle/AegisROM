package aegisapi

import (
	"encoding/json"
	"fmt"
	"hash/crc32"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

func TestScanFileCRC(t *testing.T) {
	dir := t.TempDir()
	data := make([]byte, 40*1024+512)
	for i := range data {
		data[i] = byte(i * 7)
	}
	copy(data, []byte{0x4e, 0x45, 0x53, 0x1a})
	p := filepath.Join(dir, "a.nes")
	if err := os.WriteFile(p, data, 0o644); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		kind  string
		limit int64
		full  []byte
		tail  []byte
	}{
		{"", 0, data, data},
		{"nes", 0, data, data[16:]},
		{"snes", 0, data, data[512:]},
		{"", 1000, data[:1000], data[:1000]},
		{"snes", 1536, data[:1536], data[512:1536]},
		{"snes", 2048, data[:2048], data[:2048]},
	}
	for _, c := range cases {
		got, err := ScanFileCRC(p, c.limit, c.kind)
		if err != nil {
			t.Fatal(err)
		}
		if got.CRC != fmt.Sprintf("%08X", crc32.ChecksumIEEE(c.full)) || got.Headerless != fmt.Sprintf("%08X", crc32.ChecksumIEEE(c.tail)) {
			t.Errorf("%s/%d: got %+v", c.kind, c.limit, got)
		}
	}
	// Не NES-заголовок: без пропуска. / No NES header: nothing skipped.
	q := filepath.Join(dir, "b.nes")
	_ = os.WriteFile(q, data[4:], 0o644)
	got, _ := ScanFileCRC(q, 0, "nes")
	if got.CRC != got.Headerless {
		t.Errorf("no header: %+v", got)
	}
}

func TestVFSCRCRouteAndCache(t *testing.T) {
	top := t.TempDir()
	dataDir := t.TempDir()
	p := filepath.Join(top, "x.bin")
	_ = os.WriteFile(p, []byte("hello world"), 0o644)
	mux := http.NewServeMux()
	RegisterVFSRoutes(mux, dataDir, nil, VFSOptions{PickFolder: func(string) (string, error) { return top, nil }})
	vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", "")
	get := func() map[string]any {
		rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/crc?path="+url.QueryEscape(p), "")
		if rec.Code != http.StatusOK {
			t.Fatalf("status %d %s", rec.Code, rec.Body.String())
		}
		var m map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &m)
		return m
	}
	m := get()
	if m["crc"] != fmt.Sprintf("%08X", crc32.ChecksumIEEE([]byte("hello world"))) || m["cached"] == true {
		t.Fatalf("first: %v", m)
	}
	if m2 := get(); m2["cached"] != true || m2["crc"] != m["crc"] {
		t.Fatalf("second: %v", m2)
	}
	// Вне корней — отказ. / Outside the roots: refused.
	if rec := vfsDo(mux, http.MethodGet, "/api/native/vfs/crc?path="+url.QueryEscape("/etc/passwd"), ""); rec.Code != http.StatusForbidden {
		t.Fatalf("outside root: %d", rec.Code)
	}
}
