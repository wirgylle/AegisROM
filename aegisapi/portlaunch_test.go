package aegisapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func writePortFile(t *testing.T, p, s string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(s), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestFindPortEngine(t *testing.T) {
	ports := filepath.Join(t.TempDir(), "ports")
	writePortFile(t, filepath.Join(ports, "Celeste 64.sh"), "#!/bin/bash\nGAMEDIR=\"/$directory/ports/celeste64\"\n")
	writePortFile(t, filepath.Join(ports, "celeste64", "gamedata", "celeste64.pck"), "pck-data")
	writePortFile(t, filepath.Join(ports, "celeste64", "patch.pck"), "p")
	writePortFile(t, filepath.Join(ports, "Balatro.sh"), "GAMEDIR=/$directory/ports/balatro\n")
	writePortFile(t, filepath.Join(ports, "balatro", "Balatro.love"), "love")
	writePortFile(t, filepath.Join(ports, "Apotris.sh"), "GAMEDIR=\"/$directory/ports/apotris\"\n")
	writePortFile(t, filepath.Join(ports, "apotris", "apotris.aarch64"), "elf")
	writePortFile(t, filepath.Join(ports, "Lua Game.sh"), "echo\n")
	writePortFile(t, filepath.Join(ports, "luagame", "src", "main.lua"), "print()")

	if e := FindPortEngine(filepath.Join(ports, "Celeste 64.sh")); e.Engine != "godot" || filepath.Base(e.Target) != "celeste64.pck" {
		t.Fatalf("godot: %+v", e)
	}
	if e := FindPortEngine(filepath.Join(ports, "Balatro.sh")); e.Engine != "love" || filepath.Base(e.Target) != "Balatro.love" {
		t.Fatalf("love: %+v", e)
	}
	if e := FindPortEngine(filepath.Join(ports, "Apotris.sh")); e.Engine != "" || e.GameDir == "" {
		t.Fatalf("linux-only: %+v", e)
	}
	if e := FindPortEngine(filepath.Join(ports, "Lua Game.sh")); e.Engine != "love" || filepath.Base(e.Target) != "src" {
		t.Fatalf("main.lua by folder name: %+v", e)
	}
	if got := PortLaunchArgs("godot", "x.pck"); len(got) != 2 || got[0] != "--main-pack" {
		t.Fatalf("args: %v", got)
	}
}

func TestPortLaunchRoute(t *testing.T) {
	lib := t.TempDir()
	writePortFile(t, filepath.Join(lib, "ports", "Celeste64.sh"), "GAMEDIR=\"/$directory/ports/celeste64\"\n")
	writePortFile(t, filepath.Join(lib, "ports", "celeste64", "c.pck"), "pck")
	writePortFile(t, filepath.Join(lib, "ports", "Apotris.sh"), "GAMEDIR=\"/$directory/ports/apotris\"\n")
	emus := map[string]string{}
	var started *exec.Cmd
	mux := http.NewServeMux()
	RegisterPortLaunchRoutes(mux, nil, PortLaunchOptions{
		Emulators: func() map[string]string { return emus },
		Start:     func(c *exec.Cmd) error { started = c; return nil },
	})
	call := func(rel string) map[string]any {
		body, _ := json.Marshal(map[string]any{"relativePath": rel, "libraryPath": lib})
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/native/ports/launch", bytes.NewReader(body)))
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return out
	}
	if out := call("ports/Nope.sh"); out["code"] != "not-found" {
		t.Fatalf("not-found: %v", out)
	}
	if out := call("ports/Apotris.sh"); out["code"] != "linux-only" {
		t.Fatalf("linux-only: %v", out)
	}
	if out := call("ports/Celeste64.sh"); out["code"] != "no-engine" || out["emulatorId"] != PortEngineGodotID {
		t.Fatalf("no-engine: %v", out)
	}
	emus[PortEngineGodotID] = "/opt/godot"
	if out := call("ports/Celeste64.sh"); out["ok"] != true || started == nil || started.Args[1] != "--main-pack" {
		t.Fatalf("launch: %v %v", out, started)
	}
}
