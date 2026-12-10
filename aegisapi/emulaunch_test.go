package aegisapi

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func writeSized(t *testing.T, p string, size int) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, make([]byte, size), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestGameLaunchArgsFromDocs(t *testing.T) {
	cases := map[string][]string{
		"pcsx2":       {"-batch", "-fullscreen", "--", "/g.chd"},
		"duckstation": {"-batch", "-fullscreen", "--", "/g.chd"},
		"dolphin":     {"-b", "-e", "/g.chd"},
		"other":       {"/g.chd"},
	}
	for kind, want := range cases {
		if got := strings.Join(GameLaunchArgs(kind, "", "/g.chd"), " "); got != strings.Join(want, " ") {
			t.Errorf("%s: %q", kind, got)
		}
	}
	if got := GameLaunchArgs("retroarch", "/c/core.dll", "/g.cue"); strings.Join(got, " ") != "-L /c/core.dll /g.cue" {
		t.Errorf("retroarch: %q", got)
	}
	if EmulatorKind(`C:\PCSX2\pcsx2-qt.exe`, false) != "pcsx2" && runtime.GOOS == "windows" {
		t.Error("kind")
	}
	if EmulatorKind("/x/pcsx2-qt", false) != "pcsx2" || EmulatorKind("/x/whatever", true) != "retroarch" {
		t.Error("kind")
	}
}

func TestPickLaunchRomPrefersDbPathAndM3u(t *testing.T) {
	dir := t.TempDir()
	rom := filepath.Join(dir, "roms", "6_Gen", "ps2", "Game (Disc 1).chd")
	m3u := filepath.Join(dir, "roms", "6_Gen", "ps2", "Game.m3u")
	writeSized(t, rom, 10)
	writeSized(t, m3u, 10)
	req := GameLaunchRequest{RomPath: rom, M3uPath: m3u}
	if got := PickLaunchRom("pcsx2", req); got != rom {
		t.Errorf("pcsx2 must get the disc, got %q", got)
	}
	if got := PickLaunchRom("duckstation", req); got != m3u {
		t.Errorf("duckstation must get the m3u, got %q", got)
	}
	// Без абсолютного пути — по relativePath от libraryPath. / Without the absolute path: relativePath.
	req = GameLaunchRequest{RelativePath: "roms/6_Gen/ps2/Game (Disc 1).chd", LibraryPath: dir}
	if got := PickLaunchRom("pcsx2", req); got != rom {
		t.Errorf("relative: %q", got)
	}
	if got := PickLaunchRom("pcsx2", GameLaunchRequest{RomFileName: "nope.chd", LibraryPath: "ps2"}); got != "" {
		t.Errorf("missing must be empty, got %q", got)
	}
}

func TestEnsureEmulatorBiosCopiesIntoPortablePCSX2(t *testing.T) {
	emuDir := t.TempDir()
	exe := filepath.Join(emuDir, "pcsx2-qt.exe")
	writeSized(t, exe, 10)
	writeSized(t, filepath.Join(emuDir, "portable.ini"), 0)
	aegisBios := t.TempDir()
	writeSized(t, filepath.Join(aegisBios, "ps2", "scph39001.bin"), 4<<20)
	items := []BiosCopyItem{{From: "ps2/scph39001.bin", To: "ps2/scph39001.bin"}, {From: "../evil.bin", To: "x.bin"}}

	out := EnsureEmulatorBios("pcsx2", exe, "ps2", "", nil)
	if out.Present || out.Dir != filepath.Join(emuDir, "bios") {
		t.Fatalf("empty emulator must have no BIOS: %+v", out)
	}
	out = EnsureEmulatorBios("pcsx2", exe, "ps2", aegisBios, items)
	if !out.Present || len(out.Copied) != 1 {
		t.Fatalf("copy: %+v", out)
	}
	if _, err := os.Stat(filepath.Join(emuDir, "bios", "scph39001.bin")); err != nil {
		t.Fatal(err)
	}
	// Повтор ничего не копирует. / A second run copies nothing.
	if out = EnsureEmulatorBios("pcsx2", exe, "ps2", aegisBios, items); !out.Present || len(out.Copied) != 0 {
		t.Fatalf("second: %+v", out)
	}
}

func TestPCSX2IniBiosFolderAndRetroArchSystem(t *testing.T) {
	emuDir := t.TempDir()
	exe := filepath.Join(emuDir, "pcsx2-qt.exe")
	writeSized(t, filepath.Join(emuDir, "portable.txt"), 0)
	if err := os.MkdirAll(filepath.Join(emuDir, "inis"), 0o755); err != nil {
		t.Fatal(err)
	}
	custom := filepath.Join(t.TempDir(), "mybios")
	ini := "[UI]\nX = 1\n[Folders]\nBios = " + custom + "\n"
	if err := os.WriteFile(filepath.Join(emuDir, "inis", "PCSX2.ini"), []byte(ini), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := EmulatorBiosDir("pcsx2", exe); got != custom {
		t.Errorf("ini Bios: %q", got)
	}

	ra := t.TempDir()
	raExe := filepath.Join(ra, "retroarch.exe")
	if got := EmulatorBiosDir("retroarch", raExe); got != filepath.Join(ra, "system") {
		t.Errorf("ra default: %q", got)
	}
	aegisBios := t.TempDir()
	writeSized(t, filepath.Join(aegisBios, "scph39001.bin"), 4<<20)
	out := EnsureEmulatorBios("retroarch", raExe, "ps2", aegisBios, []BiosCopyItem{{From: "scph39001.bin", To: "scph39001.bin"}})
	if !out.Present {
		t.Fatalf("ra: %+v", out)
	}
	if _, err := os.Stat(filepath.Join(ra, "system", "pcsx2", "bios", "scph39001.bin")); err != nil {
		t.Fatal("LRPS2 looks in system/pcsx2/bios:", err)
	}
}

func TestRunGameLaunchCodes(t *testing.T) {
	dir := t.TempDir()
	emu := filepath.Join(dir, "pcsx2-qt")
	writeSized(t, emu, 10)
	writeSized(t, filepath.Join(dir, "portable.txt"), 0)
	rom := filepath.Join(dir, "Game.chd")
	writeSized(t, rom, 10)
	var started *exec.Cmd
	deps := GameLaunchDeps{
		Emulator: func(GameLaunchRequest) string { return emu },
		Start:    func(c *exec.Cmd) error { started = c; return nil },
		PickFile: func(string) (string, error) { t.Fatal("no file dialog without allowPick"); return "", nil },
	}
	if res := RunGameLaunch(GameLaunchRequest{}, GameLaunchDeps{Emulator: func(GameLaunchRequest) string { return "" }}); res["code"] != "emu_missing" {
		t.Errorf("emu: %v", res)
	}
	if res := RunGameLaunch(GameLaunchRequest{RomFileName: "x.chd", LibraryPath: "ps2"}, deps); res["code"] != "rom_missing" {
		t.Errorf("rom: %v", res)
	}
	if res := RunGameLaunch(GameLaunchRequest{RomPath: rom, BiosRequired: true}, deps); res["code"] != "bios_missing" {
		t.Errorf("bios: %v", res)
	}
	res := RunGameLaunch(GameLaunchRequest{RomPath: rom, BiosRequired: true, Force: true}, deps)
	if res["ok"] != true || started == nil {
		t.Fatalf("force: %v", res)
	}
	if got := strings.Join(started.Args[1:], " "); got != "-batch -fullscreen -- "+rom {
		t.Errorf("args: %q", got)
	}
}
