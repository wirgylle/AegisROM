package winsetup

import (
	"path/filepath"
	"testing"
)

func TestParseDataDirOverride(t *testing.T) {
	abs := func(s string) string { p, _ := filepath.Abs(s); return filepath.Clean(p) }
	cases := []struct {
		args []string
		env  string
		want string
	}{
		{nil, "", ""},
		{[]string{"--no-prompt"}, "", ""},
		{[]string{"--data-dir", "/tmp/a"}, "", "/tmp/a"},
		{[]string{"--DATA-DIR=/tmp/b"}, "", "/tmp/b"},
		{[]string{"/data-dir", `"/tmp/c"`}, "", "/tmp/c"},
		{nil, "/tmp/env", "/tmp/env"},
		{[]string{"--data-dir", "/tmp/flag"}, "/tmp/env", "/tmp/flag"},
		{nil, "  ", ""},
		{[]string{"--data-dir"}, "", ""},
	}
	for _, c := range cases {
		got := ParseDataDirOverride(c.args, c.env)
		want := c.want
		if want != "" {
			want = abs(want)
		}
		if got != want {
			t.Errorf("args=%v env=%q: got %q want %q", c.args, c.env, got, want)
		}
	}
}

func TestProfilePortStable(t *testing.T) {
	if ProfilePort("") != 0 {
		t.Fatal("empty dir must give 0")
	}
	a, b := ProfilePort(`D:\AegisTest`), ProfilePort(`d:\aegistest`)
	if a != b || a < 38500 || a >= 38900 {
		t.Fatalf("port %d / %d", a, b)
	}
}

func TestPortableDataDirFor(t *testing.T) {
	dir := filepath.Join("C:", "Games", "Aegis")
	none := func(string) bool { return false }
	if got := PortableDataDirFor(filepath.Join(dir, "AegisROM.exe"), none); got != "" {
		t.Fatalf("installed exe must not be portable, got %q", got)
	}
	want := filepath.Join(dir, PortableDataDirName)
	if got := PortableDataDirFor(filepath.Join(dir, "AegisROM-Portable-Win11-x64.exe"), none); got != want {
		t.Fatalf("portable name: got %q want %q", got, want)
	}
	marker := func(p string) bool { return filepath.Base(p) == PortableMarkerName }
	if got := PortableDataDirFor(filepath.Join(dir, "AegisROM.exe"), marker); got != want {
		t.Fatalf("marker: got %q want %q", got, want)
	}
	data := func(p string) bool { return filepath.Base(p) == PortableDataDirName }
	if got := PortableDataDirFor(filepath.Join(dir, "AegisROM.exe"), data); got != want {
		t.Fatalf("existing data dir: got %q want %q", got, want)
	}
	if got := PortableDataDirFor("", none); got != "" {
		t.Fatalf("empty exe: got %q", got)
	}
}
