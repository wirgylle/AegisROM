package aegisapi

import (
	"archive/zip"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// RetroAchievements и Hasheous (роудмап 0.7.0).
//
// Проверка «поддерживает ли этот ром достижения» идёт в два шага:
//  1. Хеш рома по правилам RetroAchievements (rcheevos: rc_hash_rom.c) → dorequest.php?r=gameid.
//     Ответ точный для конкретного файла: совместим, несовместим, не проверен, нужен патч.
//     Ключ не нужен. Так проверяются русификаторы и ревизии: у переведённого рома свой хеш.
//  2. Если хеш посчитать нельзя (дисковые системы, NDS) или RA его не знает, Hasheous ищет игру
//     по CRC из DAT (No-Intro / Redump) и отдаёт id игры RetroAchievements. Это значит «у игры есть
//     набор», но не «этот файл подойдёт».
//
// Список достижений берётся из Web API RetroAchievements (API_GetGameInfoAndUserProgress). Ему
// нужны логин и ключ Web API пользователя (retroachievements.org → Settings → Keys). Они хранятся
// в <appDir>/retroachievements.json (0600) и в браузер не отдаются.
//
// RetroAchievements and Hasheous (roadmap 0.7.0).
//
// "Does this ROM support achievements" is checked in two steps:
//  1. The RetroAchievements hash of the ROM (rcheevos rules, rc_hash_rom.c) → dorequest.php?r=gameid.
//     The answer is exact for this file: compatible, incompatible, untested, patch required.
//     No key is needed. Translations and revisions have their own hash, so they are checked too.
//  2. When the hash cannot be computed (disc systems, NDS) or RA does not know it, Hasheous looks
//     the game up by its DAT CRC (No-Intro / Redump) and returns the RetroAchievements game id.
//     That means "the game has a set", not "this file will work".
//
// The achievement list comes from the RetroAchievements Web API (API_GetGameInfoAndUserProgress),
// which needs the user's name and Web API key. They live in <appDir>/retroachievements.json (0600)
// and are never sent back to the browser.

// Адреса можно подменить в тестах. / Overridable in tests.
var (
	raSiteBase   = "https://retroachievements.org"
	raMediaBase  = "https://media.retroachievements.org"
	hasheousBase = "https://hasheous.org/api/v1"
)

// raUserAgent: RetroAchievements блокирует запросы без понятного User-Agent.
// RetroAchievements blocks requests without a meaningful User-Agent.
const raUserAgent = "AegisROM/0.7 (rom manager; hash check only)"

// raMaxHashBytes: rcheevos хеширует не больше 64 МБ. / rcheevos hashes at most 64 MB.
const raMaxHashBytes = 64 << 20

// Виртуальные id RetroAchievements (RAWeb VirtualGameIdService): хеш известен, но не «совместим».
// RetroAchievements virtual ids (RAWeb VirtualGameIdService): a known hash that is not "compatible".
const (
	raIncompatibleBase  = 1_000_000_000
	raUntestedBase      = 1_100_000_000
	raPatchRequiredBase = 1_200_000_000
)

// Статусы проверки. / Check statuses.
const (
	AchSupported     = "supported"      // хеш совместим / the hash is compatible
	AchIncompatible  = "incompatible"   // хеш известен, но несовместим / known, but incompatible
	AchUntested      = "untested"       // хеш известен, не проверен / known, not tested yet
	AchPatchRequired = "patch-required" // нужен патч / needs a patch first
	AchOtherVersion  = "other-version"  // у игры есть набор, но не для этого файла / the game has a set, not for this file
	AchGameHasSet    = "game-has-set"   // хеш не считали, игра по CRC с набором / no hash, game by CRC has a set
	AchNone          = "none"           // ни RA, ни Hasheous не знают / unknown to both
	AchUnknown       = "unknown"        // сеть недоступна / network failure
)

// raHashKind: как RetroAchievements хеширует ромы этой консоли (коды aegiscore/catalog.go).
// "" — хеш по файлу не считается (диски, NDS), остаётся поиск по CRC.
// raHashKind: how RetroAchievements hashes ROMs of this console (aegiscore/catalog.go codes).
// "" means no file hash (discs, NDS); only the CRC lookup is left.
func raHashKind(consoleCode string) string {
	switch strings.ToLower(consoleCode) {
	case "nes", "famicom", "fds":
		return "nes"
	case "snes":
		return "snes"
	case "pcengine":
		return "pce"
	case "atari7800":
		return "7800"
	case "lynx":
		return "lynx"
	case "n64":
		return "n64"
	case "arcade":
		return "arcade"
	case "gb", "gbc", "gba", "genesis", "mastersystem", "gamegear", "sega32x", "atari2600":
		return "plain"
	}
	return ""
}

// RAHashBytes считает хеш RetroAchievements по содержимому рома.
// RAHashBytes computes the RetroAchievements hash of ROM contents.
func RAHashBytes(kind string, data []byte) string {
	switch kind {
	case "nes":
		if len(data) > 16 && (string(data[:4]) == "NES\x1a" || string(data[:4]) == "FDS\x1a") {
			data = data[16:]
		}
	case "snes":
		if len(data)%0x2000 == 512 {
			data = data[512:]
		}
	case "pce":
		if len(data)&512 != 0 {
			data = data[512:]
		}
	case "7800":
		if len(data) > 128 && string(data[1:10]) == "ATARI7800" {
			data = data[128:]
		}
	case "lynx":
		if len(data) > 64 && string(data[:5]) == "LYNX\x00" {
			data = data[64:]
		}
	case "n64":
		if len(data) == 0 {
			return ""
		}
		switch data[0] {
		case 0x80, 0xE8, 0x22: // z64 / ndd: как есть / as is
		case 0x37: // v64: байты в парах переставлены / byteswapped pairs
			data = append([]byte(nil), data...)
			for i := 0; i+1 < len(data); i += 2 {
				data[i], data[i+1] = data[i+1], data[i]
			}
		case 0x40: // n64: little endian по 4 байта / little endian words
			data = append([]byte(nil), data...)
			for i := 0; i+3 < len(data); i += 4 {
				data[i], data[i+1], data[i+2], data[i+3] = data[i+3], data[i+2], data[i+1], data[i]
			}
		default:
			return ""
		}
	case "plain":
	default:
		return ""
	}
	if len(data) > raMaxHashBytes {
		data = data[:raMaxHashBytes]
	}
	sum := md5.Sum(data)
	return hex.EncodeToString(sum[:])
}

// RAHashArcade: для аркад хеш — MD5 имени набора без расширения (sf2.zip → "sf2").
// RAHashArcade: for arcade the hash is the MD5 of the set name without extension.
func RAHashArcade(fileName string) string {
	base := filepath.Base(filepath.FromSlash(strings.ReplaceAll(fileName, "\\", "/")))
	base = strings.TrimSuffix(base, filepath.Ext(base))
	if base == "" {
		return ""
	}
	sum := md5.Sum([]byte(base))
	return hex.EncodeToString(sum[:])
}

// RAHashFile считает хеш файла на диске. В .zip берётся единственный файл внутри (как делает
// RetroArch перед хешированием). Пустая строка — для этой консоли хеш по файлу не считается.
// RAHashFile hashes a file on disk. Inside a .zip the single entry is used (RetroArch extracts it
// before hashing). An empty string means this console has no file hash.
func RAHashFile(path, consoleCode string) (string, error) {
	kind := raHashKind(consoleCode)
	if kind == "" {
		return "", nil
	}
	if kind == "arcade" {
		return RAHashArcade(path), nil
	}
	var data []byte
	if strings.EqualFold(filepath.Ext(path), ".zip") {
		zr, err := zip.OpenReader(path)
		if err != nil {
			return "", err
		}
		defer zr.Close()
		var only *zip.File
		for _, f := range zr.File {
			if f.FileInfo().IsDir() {
				continue
			}
			if only != nil {
				return "", errors.New("в архиве несколько файлов / the archive has several files")
			}
			only = f
		}
		if only == nil {
			return "", errors.New("пустой архив / empty archive")
		}
		rc, err := only.Open()
		if err != nil {
			return "", err
		}
		defer rc.Close()
		data, err = io.ReadAll(io.LimitReader(rc, raMaxHashBytes+512))
		if err != nil {
			return "", err
		}
	} else {
		f, err := os.Open(path)
		if err != nil {
			return "", err
		}
		defer f.Close()
		data, err = io.ReadAll(io.LimitReader(f, raMaxHashBytes+512))
		if err != nil {
			return "", err
		}
	}
	return RAHashBytes(kind, data), nil
}

// decodeRAGameID разбирает ответ r=gameid на id игры и статус.
// decodeRAGameID splits an r=gameid answer into the game id and a status.
func decodeRAGameID(v int64) (int64, string) {
	switch {
	case v <= 0:
		return 0, AchNone
	case v > raPatchRequiredBase:
		return v - raPatchRequiredBase, AchPatchRequired
	case v > raUntestedBase:
		return v - raUntestedBase, AchUntested
	case v > raIncompatibleBase:
		return v - raIncompatibleBase, AchIncompatible
	}
	return v, AchSupported
}

type raCredentials struct {
	User   string `json:"user"`
	APIKey string `json:"apiKey"`
}

func (c raCredentials) configured() bool { return c.User != "" && c.APIKey != "" }

// AchCheckRequest: что знает фронтенд о роме. md5 — хеш RA, если браузер посчитал его сам.
// AchCheckRequest: what the frontend knows about the ROM. md5 is the RA hash if the browser computed it.
type AchCheckRequest struct {
	ConsoleCode  string `json:"consoleCode"`
	CRC          string `json:"crc"`
	MD5          string `json:"md5"`
	RomFileName  string `json:"romFileName"`
	RelativePath string `json:"relativePath"`
	LibraryPath  string `json:"libraryPath"`
	SDCardPath   string `json:"sdCardPath"`
}

// AchCheckResult — ответ проверки. / A check answer.
type AchCheckResult struct {
	Status string `json:"status"`
	// GameID — id игры RetroAchievements (для списка достижений). / RetroAchievements game id.
	GameID int64 `json:"gameId,omitempty"`
	// Title — название игры у Hasheous, если оно есть. / Game title from Hasheous, when known.
	Title string `json:"title,omitempty"`
	// Hash — хеш RA, по которому проверяли. / The RA hash that was checked.
	Hash string `json:"hash,omitempty"`
	// Method: ra-hash | hasheous-crc | hasheous-md5.
	Method  string `json:"method,omitempty"`
	Error   string `json:"error,omitempty"`
	Checked string `json:"checked,omitempty"`
}

type achCacheEntry struct {
	Result AchCheckResult `json:"result"`
	At     time.Time      `json:"at"`
}

// achCacheTTL: наборы достижений появляются редко, неделя — компромисс.
// achCacheTTL: new sets appear rarely, a week is a fair compromise.
const achCacheTTL = 7 * 24 * time.Hour

type achievements struct {
	credPath  string
	cachePath string
	client    *http.Client

	mu    sync.Mutex
	creds raCredentials
	cache map[string]achCacheEntry

	gameMu    sync.Mutex
	gameCache map[string]gameCacheEntry
}

type gameCacheEntry struct {
	at   time.Time
	data map[string]any
}

func newAchievements(appDir string, client *http.Client) *achievements {
	if client == nil {
		client = &http.Client{Timeout: 20 * time.Second}
	}
	a := &achievements{
		credPath:  filepath.Join(appDir, "retroachievements.json"),
		cachePath: filepath.Join(appDir, "cache", "achievements-hash.json"),
		client:    client,
		cache:     map[string]achCacheEntry{},
		gameCache: map[string]gameCacheEntry{},
	}
	if raw, err := os.ReadFile(a.credPath); err == nil {
		_ = json.Unmarshal(raw, &a.creds)
	}
	if raw, err := os.ReadFile(a.cachePath); err == nil {
		_ = json.Unmarshal(raw, &a.cache)
	}
	return a
}

func (a *achievements) getCreds() raCredentials {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.creds
}

func (a *achievements) saveCreds(c raCredentials) error {
	raw, _ := json.MarshalIndent(c, "", "  ")
	if err := os.WriteFile(a.credPath, raw, 0o600); err != nil {
		return err
	}
	a.mu.Lock()
	a.creds = c
	a.mu.Unlock()
	return nil
}

func (a *achievements) clearCreds() {
	_ = os.Remove(a.credPath)
	a.mu.Lock()
	a.creds = raCredentials{}
	a.mu.Unlock()
	a.gameMu.Lock()
	a.gameCache = map[string]gameCacheEntry{}
	a.gameMu.Unlock()
}

func (a *achievements) cached(key string) (AchCheckResult, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	e, ok := a.cache[key]
	if !ok || time.Since(e.At) > achCacheTTL {
		return AchCheckResult{}, false
	}
	return e.Result, true
}

func (a *achievements) remember(key string, r AchCheckResult) {
	a.mu.Lock()
	a.cache[key] = achCacheEntry{Result: r, At: time.Now()}
	raw, _ := json.Marshal(a.cache)
	a.mu.Unlock()
	_ = os.MkdirAll(filepath.Dir(a.cachePath), 0o755)
	_ = os.WriteFile(a.cachePath, raw, 0o644)
}

func (a *achievements) getJSON(u string, out any) (int, error) {
	req, err := http.NewRequest(http.MethodGet, u, nil)
	if err != nil {
		return 0, err
	}
	req.Header.Set("User-Agent", raUserAgent)
	req.Header.Set("Accept", "application/json")
	resp, err := a.client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return resp.StatusCode, err
	}
	if resp.StatusCode == http.StatusNotFound {
		return resp.StatusCode, nil
	}
	if resp.StatusCode != http.StatusOK {
		return resp.StatusCode, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	if out != nil {
		if err := json.Unmarshal(body, out); err != nil {
			return resp.StatusCode, fmt.Errorf("bad json: %w", err)
		}
	}
	return resp.StatusCode, nil
}

// raGameIDByHash: dorequest.php?r=gameid&m=<md5> — тот же запрос, что делают эмуляторы, без ключа.
// raGameIDByHash: the same unauthenticated request emulators make.
func (a *achievements) raGameIDByHash(md5hex string) (int64, string, error) {
	var out struct {
		Success bool   `json:"Success"`
		GameID  int64  `json:"GameID"`
		Error   string `json:"Error"`
	}
	u := raSiteBase + "/dorequest.php?" + url.Values{"r": {"gameid"}, "m": {md5hex}}.Encode()
	if _, err := a.getJSON(u, &out); err != nil {
		return 0, "", err
	}
	if !out.Success && out.Error != "" {
		return 0, "", errors.New(out.Error)
	}
	id, st := decodeRAGameID(out.GameID)
	return id, st, nil
}

// hasheousLookup ищет игру по хешу и возвращает id RetroAchievements из её метаданных.
// hasheousLookup finds the game by hash and returns its RetroAchievements id from the metadata.
func (a *achievements) hasheousLookup(kind, hash string) (int64, string, bool, error) {
	var out struct {
		Name     string `json:"name"`
		Metadata []struct {
			ID     string          `json:"id"`
			Source json.RawMessage `json:"source"`
		} `json:"metadata"`
	}
	u := hasheousBase + "/Lookup/ByHash/" + kind + "/" + url.PathEscape(strings.ToLower(hash))
	code, err := a.getJSON(u, &out)
	if err != nil {
		return 0, "", false, err
	}
	if code == http.StatusNotFound {
		return 0, "", false, nil
	}
	for _, m := range out.Metadata {
		if !isRASource(m.Source) {
			continue
		}
		if id, err := strconv.ParseInt(strings.TrimSpace(m.ID), 10, 64); err == nil && id > 0 {
			return id, out.Name, true, nil
		}
	}
	return 0, out.Name, true, nil
}

// isRASource: источник Hasheous приходит строкой "RetroAchievements" или числом 3 (enum MetadataSources).
// isRASource: the Hasheous source is the string "RetroAchievements" or the number 3 (MetadataSources).
func isRASource(raw json.RawMessage) bool {
	s := strings.Trim(strings.TrimSpace(string(raw)), `"`)
	return strings.EqualFold(s, "RetroAchievements") || s == "3"
}

var hexOnly = func(s string, n int) bool {
	if len(s) != n {
		return false
	}
	_, err := hex.DecodeString(s)
	return err == nil
}

// Check проверяет один ром. / Check checks one ROM.
func (a *achievements) Check(in AchCheckRequest) AchCheckResult {
	md5hex := strings.ToLower(strings.TrimSpace(in.MD5))
	if !hexOnly(md5hex, 32) {
		md5hex = ""
	}
	crc := strings.ToLower(strings.TrimSpace(in.CRC))
	if !hexOnly(crc, 8) || crc == "00000000" {
		crc = ""
	}
	// Хеш с диска, если браузер его не прислал (десктоп). / Hash from disk when the browser sent none.
	if md5hex == "" && raHashKind(in.ConsoleCode) != "" {
		if raHashKind(in.ConsoleCode) == "arcade" && in.RomFileName != "" {
			md5hex = RAHashArcade(in.RomFileName)
		} else {
			for _, c := range RomPathCandidates(in.ConsoleCode, in.RomFileName, in.RelativePath, in.LibraryPath, in.SDCardPath) {
				if st, err := os.Stat(c); err == nil && !st.IsDir() {
					if h, err := RAHashFile(c, in.ConsoleCode); err == nil && h != "" {
						md5hex = h
					}
					break
				}
			}
		}
	}
	if md5hex == "" && crc == "" {
		return AchCheckResult{Status: AchUnknown, Error: "нет ни хеша, ни CRC / no hash and no CRC"}
	}
	key := strings.ToLower(in.ConsoleCode) + "|" + md5hex + "|" + crc
	if r, ok := a.cached(key); ok {
		return r
	}

	res := AchCheckResult{Status: AchNone, Hash: md5hex, Checked: time.Now().UTC().Format(time.RFC3339)}
	var netErr error
	if md5hex != "" {
		id, st, err := a.raGameIDByHash(md5hex)
		if err != nil {
			netErr = err
		} else if id > 0 {
			res.GameID, res.Status, res.Method = id, st, "ra-hash"
			if st == AchSupported {
				a.remember(key, res)
				return res
			}
		}
	}
	// Hasheous: по CRC из DAT, затем по md5 (для дисков md5 нет). / By DAT CRC, then by md5.
	if res.GameID == 0 {
		tries := [][2]string{}
		if crc != "" {
			tries = append(tries, [2]string{"crc", crc})
		}
		if md5hex != "" {
			tries = append(tries, [2]string{"md5", md5hex})
		}
		for _, t := range tries {
			id, title, found, err := a.hasheousLookup(t[0], t[1])
			if err != nil {
				netErr = err
				continue
			}
			if found && res.Title == "" {
				res.Title = title
			}
			if id > 0 {
				res.GameID, res.Method = id, "hasheous-"+t[0]
				// Хеш RA считали, и RA его не знает: у игры набор есть, но для другой версии файла.
				// The RA hash was computed and RA does not know it: the set is for another file version.
				if md5hex != "" && netErr == nil {
					res.Status = AchOtherVersion
				} else {
					res.Status = AchGameHasSet
				}
				break
			}
		}
	}
	if res.GameID == 0 && netErr != nil {
		res.Status, res.Error = AchUnknown, netErr.Error()
		return res // сетевые ошибки не кэшируем / network errors are not cached
	}
	a.remember(key, res)
	return res
}

// Game: список достижений игры с прогрессом пользователя. / The game's achievements with the user's progress.
func (a *achievements) Game(id int64) (map[string]any, error) {
	c := a.getCreds()
	if !c.configured() {
		return nil, errNotConfigured
	}
	key := strconv.FormatInt(id, 10) + "|" + strings.ToLower(c.User)
	a.gameMu.Lock()
	if e, ok := a.gameCache[key]; ok && time.Since(e.at) < 10*time.Minute {
		a.gameMu.Unlock()
		return e.data, nil
	}
	a.gameMu.Unlock()

	var raw struct {
		ID                       int64  `json:"ID"`
		Title                    string `json:"Title"`
		ConsoleName              string `json:"ConsoleName"`
		ImageIcon                string `json:"ImageIcon"`
		NumAchievements          int    `json:"NumAchievements"`
		NumAwardedToUser         int    `json:"NumAwardedToUser"`
		NumAwardedToUserHardcore int    `json:"NumAwardedToUserHardcore"`
		UserCompletion           string `json:"UserCompletion"`
		Achievements             map[string]struct {
			ID                 int64   `json:"ID"`
			Title              string  `json:"Title"`
			Description        string  `json:"Description"`
			Points             int     `json:"Points"`
			BadgeName          string  `json:"BadgeName"`
			Type               *string `json:"Type"`
			DisplayOrder       int     `json:"DisplayOrder"`
			NumAwarded         int     `json:"NumAwarded"`
			DateEarned         string  `json:"DateEarned"`
			DateEarnedHardcore string  `json:"DateEarnedHardcore"`
		} `json:"Achievements"`
	}
	q := url.Values{"g": {strconv.FormatInt(id, 10)}, "u": {c.User}, "y": {c.APIKey}}
	code, err := a.getJSON(raSiteBase+"/API/API_GetGameInfoAndUserProgress.php?"+q.Encode(), &raw)
	if err != nil {
		if code == http.StatusUnauthorized || code == http.StatusForbidden {
			return nil, errBadKey
		}
		return nil, err
	}
	if raw.ID == 0 {
		return nil, errors.New("игра не найдена на RetroAchievements / game not found on RetroAchievements")
	}
	list := make([]map[string]any, 0, len(raw.Achievements))
	points, earnedPoints := 0, 0
	for _, ach := range raw.Achievements {
		typ := ""
		if ach.Type != nil {
			typ = *ach.Type
		}
		earned := ach.DateEarned != "" || ach.DateEarnedHardcore != ""
		points += ach.Points
		if earned {
			earnedPoints += ach.Points
		}
		list = append(list, map[string]any{
			"id": ach.ID, "title": ach.Title, "description": ach.Description, "points": ach.Points,
			"badgeUrl": raMediaBase + "/Badge/" + url.PathEscape(ach.BadgeName) + ".png",
			"type":     typ, "order": ach.DisplayOrder, "earned": earned, "earnedHardcore": ach.DateEarnedHardcore != "",
			"dateEarned": firstNonEmpty(ach.DateEarnedHardcore, ach.DateEarned), "numAwarded": ach.NumAwarded,
		})
	}
	sort.SliceStable(list, func(i, j int) bool {
		oi, oj := list[i]["order"].(int), list[j]["order"].(int)
		if oi != oj {
			return oi < oj
		}
		return list[i]["id"].(int64) < list[j]["id"].(int64)
	})
	icon := ""
	if raw.ImageIcon != "" {
		icon = raMediaBase + raw.ImageIcon
	}
	out := map[string]any{
		"id": raw.ID, "title": raw.Title, "console": raw.ConsoleName, "icon": icon,
		"count": raw.NumAchievements, "earned": raw.NumAwardedToUser, "earnedHardcore": raw.NumAwardedToUserHardcore,
		"completion": raw.UserCompletion, "points": points, "earnedPoints": earnedPoints,
		"url":          raSiteBase + "/game/" + strconv.FormatInt(raw.ID, 10),
		"achievements": list,
	}
	a.gameMu.Lock()
	a.gameCache[key] = gameCacheEntry{at: time.Now(), data: out}
	a.gameMu.Unlock()
	return out, nil
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}

var (
	errNotConfigured = errors.New("not-configured")
	errBadKey        = errors.New("bad-key")
)

// verify проверяет логин и ключ одним запросом профиля. / Checks the name and key with one profile request.
func (a *achievements) verify(c raCredentials) error {
	var out map[string]any
	q := url.Values{"u": {c.User}, "y": {c.APIKey}}
	code, err := a.getJSON(raSiteBase+"/API/API_GetUserProfile.php?"+q.Encode(), &out)
	if code == http.StatusUnauthorized || code == http.StatusForbidden {
		return errBadKey
	}
	if err != nil {
		return err
	}
	if len(out) == 0 {
		return errors.New("пользователь не найден / user not found")
	}
	return nil
}

// achMaxBatch: столько ромов за один запрос /check. / ROMs per /check request.
const achMaxBatch = 50

// RegisterAchievementRoutes:
//
//	GET|POST|DELETE /api/achievements/config  логин и ключ Web API (секрет не отдаётся) / name and Web API key
//	POST /api/achievements/check {items:[AchCheckRequest]} → {results:[AchCheckResult]}
//	GET  /api/achievements/game?id=N          список достижений / achievement list
func RegisterAchievementRoutes(mux *http.ServeMux, appDir string, touch func(), client *http.Client) {
	if touch == nil {
		touch = func() {}
	}
	a := newAchievements(appDir, client)
	writeJSON := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(v)
	}

	mux.HandleFunc("/api/achievements/config", func(w http.ResponseWriter, r *http.Request) {
		touch()
		switch r.Method {
		case http.MethodGet:
			c := a.getCreds()
			writeJSON(w, map[string]any{"configured": c.configured(), "user": c.User})
		case http.MethodDelete:
			a.clearCreds()
			writeJSON(w, map[string]any{"ok": true, "configured": false})
		case http.MethodPost:
			var in raCredentials
			if err := json.NewDecoder(io.LimitReader(r.Body, 1<<14)).Decode(&in); err != nil {
				writeJSON(w, map[string]any{"ok": false, "error": "bad json"})
				return
			}
			in.User, in.APIKey = strings.TrimSpace(in.User), strings.TrimSpace(in.APIKey)
			if old := a.getCreds(); in.APIKey == "" && strings.EqualFold(in.User, old.User) {
				in.APIKey = old.APIKey
			}
			if !in.configured() {
				writeJSON(w, map[string]any{"ok": false, "error": "need-user-and-key"})
				return
			}
			if err := a.verify(in); err != nil {
				writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
				return
			}
			if err := a.saveCreds(in); err != nil {
				writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
				return
			}
			writeJSON(w, map[string]any{"ok": true, "configured": true, "user": in.User})
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	})

	mux.HandleFunc("/api/achievements/check", func(w http.ResponseWriter, r *http.Request) {
		touch()
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Items []AchCheckRequest `json:"items"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			http.Error(w, "bad json", http.StatusBadRequest)
			return
		}
		if len(req.Items) > achMaxBatch {
			req.Items = req.Items[:achMaxBatch]
		}
		results := make([]AchCheckResult, 0, len(req.Items))
		for _, it := range req.Items {
			if r.Context().Err() != nil {
				break
			}
			results = append(results, a.Check(it))
		}
		writeJSON(w, map[string]any{"results": results})
	})

	mux.HandleFunc("/api/achievements/game", func(w http.ResponseWriter, r *http.Request) {
		touch()
		id, err := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		if err != nil || id <= 0 {
			http.Error(w, "bad id", http.StatusBadRequest)
			return
		}
		g, err := a.Game(id)
		if err != nil {
			writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		writeJSON(w, map[string]any{"ok": true, "game": g})
	})
}
