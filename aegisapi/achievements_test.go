package aegisapi

import (
	"archive/zip"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func md5s(b []byte) string {
	s := md5.Sum(b)
	return hex.EncodeToString(s[:])
}

func TestRAHashBytesHeaders(t *testing.T) {
	body := []byte(strings.Repeat("A", 32))
	nes := append([]byte("NES\x1a"), make([]byte, 12)...)
	nes = append(nes, body...)
	if got := RAHashBytes("nes", nes); got != md5s(body) {
		t.Fatalf("nes header not skipped: %s", got)
	}
	if got := RAHashBytes("nes", body); got != md5s(body) {
		t.Fatalf("headerless nes: %s", got)
	}
	snes := make([]byte, 0x2000+512)
	for i := range snes {
		snes[i] = byte(i)
	}
	if got := RAHashBytes("snes", snes); got != md5s(snes[512:]) {
		t.Fatal("snes copier header not skipped")
	}
	if got := RAHashBytes("snes", snes[512:]); got != md5s(snes[512:]) {
		t.Fatal("headerless snes changed")
	}
	lynx := append([]byte("LYNX\x00"), make([]byte, 59)...)
	lynx = append(lynx, body...)
	if got := RAHashBytes("lynx", lynx); got != md5s(body) {
		t.Fatal("lynx header not skipped")
	}
	a78 := make([]byte, 128)
	copy(a78[1:], "ATARI7800")
	a78 = append(a78, body...)
	if got := RAHashBytes("7800", a78); got != md5s(body) {
		t.Fatal("7800 header not skipped")
	}
	if RAHashBytes("", body) != "" {
		t.Fatal("unknown kind must not hash")
	}
}

func TestRAHashBytesN64Endianness(t *testing.T) {
	z64 := []byte{0x80, 0x37, 0x12, 0x40, 1, 2, 3, 4}
	v64 := []byte{0x37, 0x80, 0x40, 0x12, 2, 1, 4, 3}
	n64 := []byte{0x40, 0x12, 0x37, 0x80, 4, 3, 2, 1}
	want := md5s(z64)
	for name, b := range map[string][]byte{"z64": z64, "v64": v64, "n64": n64} {
		if got := RAHashBytes("n64", b); got != want {
			t.Fatalf("%s: %s != %s", name, got, want)
		}
	}
	if RAHashBytes("n64", []byte{1, 2, 3, 4}) != "" {
		t.Fatal("not an N64 ROM must not hash")
	}
}

func TestRAHashArcadeAndZip(t *testing.T) {
	if RAHashArcade(`C:\roms\arcade\sf2.zip`) != md5s([]byte("sf2")) {
		t.Fatal("arcade hash is the set name")
	}
	dir := t.TempDir()
	zp := filepath.Join(dir, "Game (USA).zip")
	f, _ := os.Create(zp)
	zw := zip.NewWriter(f)
	w, _ := zw.Create("Game (USA).gb")
	_, _ = w.Write([]byte("gameboy rom"))
	_ = zw.Close()
	_ = f.Close()
	h, err := RAHashFile(zp, "gb")
	if err != nil || h != md5s([]byte("gameboy rom")) {
		t.Fatalf("zip hash: %q %v", h, err)
	}
	if h, _ := RAHashFile(zp, "psx"); h != "" {
		t.Fatal("disc systems have no file hash")
	}
}

func TestDecodeRAGameID(t *testing.T) {
	cases := map[int64][2]any{
		0:                       {int64(0), AchNone},
		1446:                    {int64(1446), AchSupported},
		raIncompatibleBase + 7:  {int64(7), AchIncompatible},
		raUntestedBase + 7:      {int64(7), AchUntested},
		raPatchRequiredBase + 7: {int64(7), AchPatchRequired},
	}
	for in, want := range cases {
		id, st := decodeRAGameID(in)
		if id != want[0].(int64) || st != want[1].(string) {
			t.Fatalf("%d → %d %s", in, id, st)
		}
	}
}

// fakeAchievementServers отвечает как RetroAchievements и Hasheous (по их исходникам: RAWeb
// GetGameIdFromHashAction, API_GetGameInfoAndUserProgress; Hasheous LookupController).
func fakeAchievementServers(t *testing.T) *int {
	t.Helper()
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		q := r.URL.Query()
		if r.Header.Get("User-Agent") == "" {
			w.WriteHeader(403)
			return
		}
		switch {
		case r.URL.Path == "/dorequest.php":
			id := 0
			switch q.Get("m") {
			case md5s([]byte("good rom")):
				id = 1446
			case md5s([]byte("translated rom")):
				id = raPatchRequiredBase + 1446
			}
			_, _ = w.Write([]byte(`{"Success":true,"GameID":` + itoa(id) + `}`))
		case strings.HasPrefix(r.URL.Path, "/hasheous/Lookup/ByHash/crc/"):
			switch strings.TrimPrefix(r.URL.Path, "/hasheous/Lookup/ByHash/crc/") {
			case "12ec7f82":
				_, _ = w.Write([]byte(`{"id":5,"name":"Super Mario Bros.","metadata":[{"id":"1234","source":"IGDB"},{"id":"1446","source":"RetroAchievements"}]}`))
			case "aaaaaaaa":
				_, _ = w.Write([]byte(`{"id":6,"name":"Obscure","metadata":[{"id":"99","source":2}]}`))
			default:
				w.WriteHeader(404)
			}
		case strings.HasPrefix(r.URL.Path, "/hasheous/"):
			w.WriteHeader(404)
		case r.URL.Path == "/API/API_GetUserProfile.php":
			if q.Get("y") != "key" {
				w.WriteHeader(401)
				return
			}
			_, _ = w.Write([]byte(`{"User":"val"}`))
		case r.URL.Path == "/API/API_GetGameInfoAndUserProgress.php":
			if q.Get("y") != "key" {
				w.WriteHeader(401)
				return
			}
			_, _ = w.Write([]byte(`{"ID":1446,"Title":"Super Mario Bros.","ConsoleName":"NES/Famicom","ImageIcon":"/Images/000001.png",
			"NumAchievements":2,"NumAwardedToUser":1,"NumAwardedToUserHardcore":0,"UserCompletion":"50.00%",
			"Achievements":{"2":{"ID":2,"Title":"B","Description":"second","Points":10,"BadgeName":"00002","Type":null,"DisplayOrder":2},
			"1":{"ID":1,"Title":"A","Description":"first","Points":5,"BadgeName":"00001","Type":"progression","DisplayOrder":1,"DateEarned":"2026-01-01 10:00:00"}}}`))
		default:
			w.WriteHeader(404)
		}
	}))
	oldSite, oldMedia, oldH := raSiteBase, raMediaBase, hasheousBase
	raSiteBase, raMediaBase, hasheousBase = srv.URL, srv.URL+"/media", srv.URL+"/hasheous"
	t.Cleanup(func() { srv.Close(); raSiteBase, raMediaBase, hasheousBase = oldSite, oldMedia, oldH })
	return &calls
}

func itoa(n int) string { b, _ := json.Marshal(n); return string(b) }

func TestAchievementCheck(t *testing.T) {
	calls := fakeAchievementServers(t)
	a := newAchievements(t.TempDir(), nil)

	r := a.Check(AchCheckRequest{ConsoleCode: "nes", MD5: md5s([]byte("good rom"))})
	if r.Status != AchSupported || r.GameID != 1446 || r.Method != "ra-hash" {
		t.Fatalf("supported: %+v", r)
	}
	before := *calls
	if r2 := a.Check(AchCheckRequest{ConsoleCode: "nes", MD5: md5s([]byte("good rom"))}); r2.Status != AchSupported || *calls != before {
		t.Fatalf("second check must come from cache: %+v calls %d→%d", r2, before, *calls)
	}

	r = a.Check(AchCheckRequest{ConsoleCode: "nes", MD5: md5s([]byte("translated rom"))})
	if r.Status != AchPatchRequired || r.GameID != 1446 {
		t.Fatalf("patch required: %+v", r)
	}

	// Хеш RA неизвестен, а игра по CRC имеет набор → другая версия файла.
	r = a.Check(AchCheckRequest{ConsoleCode: "nes", MD5: md5s([]byte("other dump")), CRC: "12EC7F82"})
	if r.Status != AchOtherVersion || r.GameID != 1446 || r.Method != "hasheous-crc" || r.Title != "Super Mario Bros." {
		t.Fatalf("other version: %+v", r)
	}

	// Диск: хеша нет, только CRC. / Disc: no hash, CRC only.
	r = a.Check(AchCheckRequest{ConsoleCode: "psx", CRC: "12ec7f82"})
	if r.Status != AchGameHasSet || r.GameID != 1446 {
		t.Fatalf("game has set: %+v", r)
	}

	r = a.Check(AchCheckRequest{ConsoleCode: "psx", CRC: "aaaaaaaa"})
	if r.Status != AchNone || r.GameID != 0 || r.Title != "Obscure" {
		t.Fatalf("no RA metadata: %+v", r)
	}

	if r = a.Check(AchCheckRequest{ConsoleCode: "psx"}); r.Status != AchUnknown {
		t.Fatalf("nothing to check: %+v", r)
	}
}

func TestAchievementCheckHashesFileOnDisk(t *testing.T) {
	fakeAchievementServers(t)
	dir := t.TempDir()
	rom := filepath.Join(dir, "nes", "Game.nes")
	_ = os.MkdirAll(filepath.Dir(rom), 0o755)
	_ = os.WriteFile(rom, append(append([]byte("NES\x1a"), make([]byte, 12)...), []byte("good rom")...), 0o644)
	a := newAchievements(t.TempDir(), nil)
	r := a.Check(AchCheckRequest{ConsoleCode: "nes", RomFileName: "Game.nes", LibraryPath: dir})
	if r.Status != AchSupported || r.Hash != md5s([]byte("good rom")) {
		t.Fatalf("disk hash: %+v", r)
	}
}

func TestAchievementRoutes(t *testing.T) {
	fakeAchievementServers(t)
	dir := t.TempDir()
	mux := http.NewServeMux()
	RegisterAchievementRoutes(mux, dir, nil, nil)
	do := func(method, path, body string) map[string]any {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
		var out map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatalf("%s %s: %v (%s)", method, path, err, rec.Body.String())
		}
		return out
	}

	if out := do("GET", "/api/achievements/game?id=1446", ""); out["ok"] != false || out["error"] != "not-configured" {
		t.Fatalf("game without key: %v", out)
	}
	if out := do("POST", "/api/achievements/config", `{"user":"val","apiKey":"wrong"}`); out["ok"] != false || out["error"] != "bad-key" {
		t.Fatalf("bad key: %v", out)
	}
	if out := do("POST", "/api/achievements/config", `{"user":"val","apiKey":"key"}`); out["ok"] != true {
		t.Fatalf("save key: %v", out)
	}
	if st, err := os.Stat(filepath.Join(dir, "retroachievements.json")); err != nil || (st.Mode().Perm()&0o077 != 0 && os.PathSeparator == '/') {
		t.Fatalf("credentials file: %v %v", st, err)
	}
	cfg := do("GET", "/api/achievements/config", "")
	if cfg["configured"] != true || cfg["user"] != "val" || cfg["apiKey"] != nil {
		t.Fatalf("config must not leak the key: %v", cfg)
	}
	// Пустой ключ с тем же логином оставляет сохранённый. / An empty key with the same name keeps the stored one.
	if out := do("POST", "/api/achievements/config", `{"user":"val","apiKey":""}`); out["ok"] != true {
		t.Fatalf("keep key: %v", out)
	}

	out := do("GET", "/api/achievements/game?id=1446", "")
	g, _ := out["game"].(map[string]any)
	if out["ok"] != true || g["title"] != "Super Mario Bros." || g["earnedPoints"] != float64(5) || g["points"] != float64(15) {
		t.Fatalf("game: %v", out)
	}
	list := g["achievements"].([]any)
	first := list[0].(map[string]any)
	if len(list) != 2 || first["title"] != "A" || first["earned"] != true || !strings.HasSuffix(first["badgeUrl"].(string), "/media/Badge/00001.png") {
		t.Fatalf("achievements order/fields: %v", list)
	}

	chk := do("POST", "/api/achievements/check", `{"items":[{"consoleCode":"nes","md5":"`+md5s([]byte("good rom"))+`"},{"consoleCode":"psx","crc":"zzzz"}]}`)
	res := chk["results"].([]any)
	if len(res) != 2 || res[0].(map[string]any)["status"] != AchSupported || res[1].(map[string]any)["status"] != AchUnknown {
		t.Fatalf("check route: %v", chk)
	}

	if out := do("DELETE", "/api/achievements/config", ""); out["configured"] != false {
		t.Fatalf("delete: %v", out)
	}
}
