package aegisapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os/exec"
	"path/filepath"
	"strconv"
	"testing"
	"time"
)

// Связка «установка → запуск»: порт ставится в roms/ports единой папки, а окно знает только имя папки
// библиотеки (как было в dev-build-168). Запуск должен найти скрипт по пути, записанному при установке,
// и по корню единой папки; без них — not-found со списком проверенных путей.
// Install → launch: the port goes into the single folder's roms/ports while the window only knows the
// library folder name (as in dev-build-168). The launch must find the script by the path saved at install
// and by the single-folder root; without them, not-found with the checked paths.
func TestPortInstallThenLaunch(t *testing.T) {
	zipBytes := makePortZip(t, map[string]string{
		"2048 Plus.sh":            "#!/bin/bash\nGAMEDIR=\"/$directory/ports/2048plus\"\n",
		"2048plus/gamedata/g.pck": "pck-data",
	})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", strconv.Itoa(len(zipBytes)))
		_, _ = w.Write(zipBytes)
	}))
	defer srv.Close()
	target, _ := url.Parse(srv.URL)

	mux, root := newVFSTestMux(t)
	if rec := vfsDo(mux, http.MethodPost, "/api/native/vfs/pick", ""); rec.Code != http.StatusOK {
		t.Fatalf("pick: %d %s", rec.Code, rec.Body.String())
	}
	RegisterPortMasterInstallRoutes(mux, nil, &http.Client{Transport: rewriteTransport{target}})
	emus := map[string]string{PortEngineGodotID: "/opt/godot"}
	var started *exec.Cmd
	RegisterPortLaunchRoutes(mux, nil, PortLaunchOptions{
		Emulators: func() map[string]string { return emus },
		Start:     func(c *exec.Cmd) error { started = c; return nil },
	})

	portsDir := filepath.Join(root, "roms", "ports")
	body, _ := json.Marshal(map[string]string{
		"url":  "https://github.com/PortsMaster/PortMaster-New/releases/download/x/2048plus.zip",
		"dest": portsDir,
		"slug": "2048plus",
	})
	rec := vfsDo(mux, http.MethodPost, "/api/portmaster/install", string(body))
	if rec.Code != http.StatusOK {
		t.Fatalf("install: %d %s", rec.Code, rec.Body.String())
	}
	var start struct{ ID string }
	_ = json.Unmarshal(rec.Body.Bytes(), &start)
	var st struct{ Phase, Launcher, Error string }
	for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		rec = vfsDo(mux, http.MethodGet, "/api/portmaster/install/status?id="+start.ID, "")
		_ = json.Unmarshal(rec.Body.Bytes(), &st)
		if st.Phase == "done" || st.Phase == "error" {
			break
		}
	}
	if st.Phase != "done" || st.Launcher != "2048 Plus.sh" {
		t.Fatalf("install: %+v", st)
	}

	launch := func(req map[string]any) map[string]any {
		b, _ := json.Marshal(req)
		r := httptest.NewRecorder()
		mux.ServeHTTP(r, httptest.NewRequest(http.MethodPost, "/api/native/ports/launch", bytes.NewReader(b)))
		var out map[string]any
		_ = json.Unmarshal(r.Body.Bytes(), &out)
		return out
	}
	rel := "ports/" + st.Launcher

	// Как было: только имя папки — скрипта не найти, но ответ говорит, где искали.
	// As before: only the folder name — not found, but the answer lists where it looked.
	out := launch(map[string]any{"relativePath": rel, "romFileName": st.Launcher, "libraryPath": "Library"})
	if out["code"] != "not-found" {
		t.Fatalf("name only: %v", out)
	}

	// Путь, записанный при установке (scriptPath), при том же имени папки. / The path saved at install.
	started = nil
	out = launch(map[string]any{
		"relativePath": rel, "romFileName": st.Launcher, "libraryPath": "Library",
		"paths": []string{filepath.Join(portsDir, st.Launcher)},
	})
	if out["ok"] != true || started == nil || filepath.Base(started.Args[len(started.Args)-1]) != "g.pck" {
		t.Fatalf("saved path: %v %v", out, started)
	}

	// Корень единой папки без roms/ в пути базы. / The single-folder root without roms/ in the DB path.
	out = launch(map[string]any{"relativePath": rel, "romFileName": st.Launcher, "libraryPath": root})
	if out["ok"] != true || out["scriptPath"] != filepath.Join(portsDir, st.Launcher) {
		t.Fatalf("unified root: %v", out)
	}

	// Корень ромов (roms/) — как у ромов. / The ROM root, as for ROMs.
	out = launch(map[string]any{"relativePath": rel, "libraryPath": filepath.Join(root, "roms")})
	if out["ok"] != true {
		t.Fatalf("roms root: %v", out)
	}
}
