package aegisapi

import (
	"path/filepath"
	"testing"
)

func TestDatFilePath(t *testing.T) {
	dir := filepath.Join("base", "dats")
	ok := []string{"a.dat", "sub/b.xml", "c.zip"}
	for _, n := range ok {
		got, good := datFilePath(dir, n)
		if !good || got != filepath.Join(dir, filepath.FromSlash(n)) {
			t.Fatalf("%q: got %q %v", n, got, good)
		}
	}
	bad := []string{"", "../x.dat", "/etc/x.dat", "a/../../x.dat", ".hidden.dat", "x.txt", "sub/.git/x.dat"}
	for _, n := range bad {
		if _, good := datFilePath(dir, n); good {
			t.Fatalf("%q should be rejected", n)
		}
	}
}
