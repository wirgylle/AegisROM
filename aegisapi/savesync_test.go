package aegisapi

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"testing"

	"aegisgui/aegistransfer"
)

func TestSaveSyncRoutes(t *testing.T) {
	data, top := t.TempDir(), t.TempDir()
	lib := filepath.Join(top, "lib")
	card := filepath.Join(top, "card")
	writeFile(t, filepath.Join(lib, "A.sfc"), 10)
	writeFile(t, filepath.Join(card, "snes", "A.sfc"), 10)
	if err := os.WriteFile(filepath.Join(lib, "A.srm"), []byte("libA"), 0o644); err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(map[string]any{"version": 1, "entries": []aegistransfer.SaveMapEntry{
		{Rom: filepath.Join(card, "snes", "A.sfc"), LibDir: lib, LibBase: "A"},
	}})
	if err := os.WriteFile(filepath.Join(card, aegistransfer.SaveMapFile), raw, 0o644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	RegisterVFSRoutes(mux, data, nil, VFSOptions{PickFolder: func(string) (string, error) { return top, nil }})
	RegisterTransferRoutes(mux, data, nil, TransferOptions{Secrets: &aegistransfer.MemorySecrets{}})

	// Без выбора папки — отказ. / Not picked yet: denied.
	if out := transferCall(t, mux, "POST", "/api/native/saves/sync/plan", map[string]any{"root": card}); out["ok"] != false {
		t.Fatalf("unpicked: %v", out)
	}
	transferCall(t, mux, "POST", "/api/native/vfs/pick", map[string]any{"title": "x"})
	out := transferCall(t, mux, "POST", "/api/native/saves/sync/plan", map[string]any{"root": card})
	if out["ok"] != true {
		t.Fatalf("plan: %v", out)
	}
	items := out["plan"].(map[string]any)["items"].([]any)
	if len(items) != 1 || items[0].(map[string]any)["action"] != aegistransfer.SyncToDevice {
		t.Fatalf("items: %v", items)
	}
	id := out["planId"]
	res := transferCall(t, mux, "POST", "/api/native/saves/sync/apply", map[string]any{"planId": id})
	if res["ok"] != true || res["result"].(map[string]any)["toDevice"].(float64) != 1 {
		t.Fatalf("apply: %v", res)
	}
	if b, _ := os.ReadFile(filepath.Join(card, "snes", "A.srm")); string(b) != "libA" {
		t.Fatalf("device save: %q", b)
	}
	// Второй раз тот же план не применяется. / The same plan is not applied twice.
	if again := transferCall(t, mux, "POST", "/api/native/saves/sync/apply", map[string]any{"planId": id}); again["code"] != "plan_stale" {
		t.Fatalf("again: %v", again)
	}
}
