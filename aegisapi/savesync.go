package aegisapi

// Синхронизация сохранений с флешкой или папкой устройства без выгрузки сборки.
// План строится по .aegis-saves-map.json сборки, хранится в памяти и применяется по его id
// с выбором пользователя по конфликтам. Папки устройства и библиотеки — только выбранные
// пользователем (VFS).
//
// Save sync with a flash card or device folder, without exporting a build. The plan is built
// from the build's .aegis-saves-map.json, kept in memory and applied by its id with the user's
// conflict choices. Device and library folders must be user-picked (VFS).

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"sync"
	"time"

	"aegisgui/aegistransfer"
)

type saveSyncAPI struct {
	mu    sync.Mutex
	n     int
	id    string
	plan  aegistransfer.SavePlan
	ready bool
}

func registerSaveSyncRoutes(mux *http.ServeMux, post func(http.ResponseWriter, *http.Request) bool) {
	api := &saveSyncAPI{}

	mux.HandleFunc("/api/native/saves/sync/plan", func(w http.ResponseWriter, r *http.Request) {
		if !post(w, r) {
			return
		}
		var body struct {
			Root     string `json:"root"`
			SavesDir string `json:"savesDir"`
		}
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&body)
		root, err := ResolveVFSPath(body.Root)
		if err != nil {
			transferFail(w, http.StatusOK, aegistransfer.CodeLocalMissing, err)
			return
		}
		savesDir := ""
		if body.SavesDir != "" {
			if savesDir, err = ResolveVFSPath(body.SavesDir); err != nil {
				transferFail(w, http.StatusOK, aegistransfer.CodeLocalMissing, err)
				return
			}
		}
		plan, err := aegistransfer.PlanLocalSaveSync(root, savesDir, ResolveVFSPath, time.Now())
		if errors.Is(err, aegistransfer.ErrNoSaveMap) {
			transferFail(w, http.StatusOK, "no_save_map", err)
			return
		}
		if err != nil {
			transferErr(w, err)
			return
		}
		api.mu.Lock()
		api.n++
		api.id = strconv.Itoa(api.n)
		api.plan = plan
		api.ready = true
		id := api.id
		api.mu.Unlock()
		writeJSONOK(w, map[string]any{"planId": id, "plan": plan})
	})

	mux.HandleFunc("/api/native/saves/sync/apply", func(w http.ResponseWriter, r *http.Request) {
		if !post(w, r) {
			return
		}
		var body struct {
			PlanID  string            `json:"planId"`
			Choices map[string]string `json:"choices"`
		}
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&body)
		api.mu.Lock()
		defer api.mu.Unlock()
		if !api.ready || body.PlanID != api.id {
			transferFail(w, http.StatusOK, "plan_stale", errors.New("build the plan again"))
			return
		}
		res := aegistransfer.ApplyLocalSavePlan(api.plan, body.Choices, time.Now())
		// План одноразовый: после применения нужен новый. / A plan is applied once.
		api.ready = false
		writeJSONOK(w, map[string]any{"result": res})
	})
}
