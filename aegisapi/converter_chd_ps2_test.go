package aegisapi

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"aegisgui/aegiscore"
)

// ISO PS2 (2048) → DVD-CHD через createdvd; ISO PS1 по-прежнему CD-CHD с сырой дорожкой.
// A PS2 ISO (2048) → DVD CHD via createdvd; a PS1 ISO is still a CD CHD with a raw track.
func TestCreateCHDPicksDVDForPS2ISO(t *testing.T) {
	chdman, err := exec.LookPath("chdman")
	if err != nil {
		t.Skip("chdman not installed")
	}
	mkISO := func(dir, system string) string {
		iso := make([]byte, 2048*64)
		pvd := iso[16*2048:]
		pvd[0] = 1
		copy(pvd[1:], "CD001")
		pvd[6] = 1
		copy(pvd[8:], system)
		p := filepath.Join(dir, "game.iso")
		if err := os.WriteFile(p, iso, 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	cases := []struct {
		console, system, kind string
	}{
		{"ps2", "PLAYSTATION                     ", "dvd"},
		{"psp", "PSP GAME                        ", "dvd"},
		{"psx", "PLAYSTATION                     ", "cd"},
	}
	for _, c := range cases {
		dir := t.TempDir()
		entry := mkISO(dir, c.system)
		out, notes, err := CreateCDCHD(context.Background(), chdman, entry, dir, "Game", c.console, nil)
		if err != nil {
			t.Fatalf("%s: %v (%v)", c.console, err, notes)
		}
		info, err := aegiscore.InspectCHD(out)
		if err != nil {
			t.Fatal(err)
		}
		if info.Kind != c.kind {
			t.Fatalf("%s: kind %s, want %s", c.console, info.Kind, c.kind)
		}
		for _, is := range aegiscore.CheckCHDForConsole(info, c.console) {
			t.Fatalf("%s: unexpected issue %+v", c.console, is)
		}
	}
}

// CD-игра PS2 (.cue) остаётся createcd. / A PS2 CD game (.cue) stays createcd.
func TestUseCreateDVDKeepsCueAsCD(t *testing.T) {
	dir := t.TempDir()
	cue := filepath.Join(dir, "g.cue")
	_ = os.WriteFile(cue, []byte("FILE \"g.bin\" BINARY\r\n"), 0o644)
	if aegiscore.UseCreateDVD(cue, "ps2") {
		t.Fatal(".cue must stay a CD")
	}
	iso := filepath.Join(dir, "g.iso")
	_ = os.WriteFile(iso, make([]byte, 2048*64), 0o644)
	if !aegiscore.UseCreateDVD(iso, "PS2") || aegiscore.UseCreateDVD(iso, "psx") {
		t.Fatal("ISO: dvd for ps2 only")
	}
}

// Старый CD-CHD из ISO PS2 (MODE1) получает предупреждение и пересобирается в DVD-CHD.
// An old CD CHD made from a PS2 ISO (MODE1) gets a warning and is rebuilt as a DVD CHD.
func TestRebuildPS2CDCHDBecomesDVD(t *testing.T) {
	chdman, err := exec.LookPath("chdman")
	if err != nil {
		t.Skip("chdman not installed")
	}
	dir := t.TempDir()
	iso := filepath.Join(dir, "g.iso")
	_ = os.WriteFile(iso, make([]byte, 2048*64), 0o644)
	chd := filepath.Join(dir, "G.chd")
	if b, err := exec.Command(chdman, "createcd", "-f", "-i", iso, "-o", chd).CombinedOutput(); err != nil {
		t.Fatalf("chdman: %v %s", err, b)
	}
	before, _ := aegiscore.InspectCHD(chd)
	issues := aegiscore.CheckCHDForConsole(before, "ps2")
	if len(issues) != 1 || issues[0].Code != "chd_ps2_iso_as_cd" {
		t.Fatalf("issues: %+v", issues)
	}
	if _, err := RebuildCDCHD(context.Background(), chdman, chd, "ps2", nil); err != nil {
		t.Fatal(err)
	}
	after, err := aegiscore.InspectCHD(chd)
	if err != nil || after.Kind != "dvd" {
		t.Fatalf("after: %+v %v", after, err)
	}
}
