package aegisapi

// CRC32 рома для скана / ROM CRC32 for the scan.
//
// RU: Раньше скан читал до 16 МБ каждого рома в окно (HTTP Range) и считал CRC32 в JS по одному
// файлу. На большой базе (десятки тысяч ромов, образы дисков) это гигабайты через окно и минуты
// без видимого прогресса: программа выглядит зависшей. Здесь Go считает CRC прямо с диска,
// в окно уходит только ответ на 100 байт. Результат кешируется по пути, размеру и времени
// изменения в dataDir/crc-cache.json: повторный скан той же папки не читает ромы вообще.
//
// EN: The scan used to read up to 16 MB of every ROM into the window (HTTP Range) and compute
// CRC32 in JS one file at a time. On a large library (tens of thousands of ROMs, disc images)
// that is gigabytes through the window and minutes without visible progress: the app looks
// frozen. Here Go hashes straight from disk and the window gets a 100-byte answer. Results are
// cached by path, size and mtime in dataDir/crc-cache.json: rescanning the same folder reads
// no ROM bytes at all.

import (
	"encoding/json"
	"hash/crc32"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// ScanCRCLimit — сколько байт от начала файла входит в CRC скана (как во фронтенде).
// ScanCRCLimit: how many bytes from the start of a file go into the scan CRC (as in the frontend).
const ScanCRCLimit = 16 * 1024 * 1024

// maxCRCCacheEntries: больше — кеш начинается заново. / Beyond this the cache starts over.
const maxCRCCacheEntries = 400000

type romCRC struct {
	CRC        string `json:"crc"`
	Headerless string `json:"headerless"`
}

type crcCache struct {
	mu      sync.Mutex
	file    string
	entries map[string]romCRC
	dirty   bool
	timer   *time.Timer
}

func loadCRCCache(dataDir string) *crcCache {
	c := &crcCache{entries: map[string]romCRC{}}
	if dataDir == "" {
		return c
	}
	c.file = filepath.Join(dataDir, "crc-cache.json")
	if raw, err := os.ReadFile(c.file); err == nil {
		var m map[string]romCRC
		if json.Unmarshal(raw, &m) == nil && m != nil {
			c.entries = m
		}
	}
	return c
}

func (c *crcCache) get(key string) (romCRC, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.entries[key]
	return v, ok
}

func (c *crcCache) put(key string, v romCRC) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.entries) >= maxCRCCacheEntries {
		c.entries = map[string]romCRC{}
	}
	c.entries[key] = v
	c.dirty = true
	if c.file == "" {
		return
	}
	// Запись на диск пачкой через 3 с тишины. / Written to disk in one go after 3 s of quiet.
	if c.timer != nil {
		c.timer.Stop()
	}
	c.timer = time.AfterFunc(3*time.Second, c.flush)
}

func (c *crcCache) flush() {
	c.mu.Lock()
	if !c.dirty || c.file == "" {
		c.mu.Unlock()
		return
	}
	raw, err := json.Marshal(c.entries)
	c.dirty = false
	c.mu.Unlock()
	if err != nil {
		return
	}
	tmp := c.file + ".tmp"
	if os.WriteFile(tmp, raw, 0o644) == nil {
		_ = os.Rename(tmp, c.file)
	}
}

func crcCacheKey(path string, info os.FileInfo, limit int64, kind string) string {
	return strings.Join([]string{
		path,
		strconv.FormatInt(info.Size(), 10),
		strconv.FormatInt(info.ModTime().UnixNano(), 10),
		strconv.FormatInt(limit, 10),
		kind,
	}, "|")
}

// hexCRC: 8 знаков в верхнем регистре, как computeCRC32Hex во фронтенде.
// hexCRC: 8 upper-case digits, like computeCRC32Hex in the frontend.
func hexCRC(v uint32) string {
	s := strings.ToUpper(strconv.FormatUint(uint64(v), 16))
	return strings.Repeat("0", 8-len(s)) + s
}

// ScanFileCRC считает CRC32 первых limit байт файла и CRC без заголовка.
// kind "nes": заголовок iNES (16 байт, если файл начинается с NES\x1a);
// kind "snes": копирский заголовок 512 байт, если прочитанная длина даёт 512 по модулю 1024.
// ScanFileCRC returns the CRC32 of the first limit bytes and the headerless CRC.
// kind "nes": the iNES header (16 bytes when the file starts with NES\x1a);
// kind "snes": a 512-byte copier header when the read length is 512 modulo 1024.
func ScanFileCRC(path string, limit int64, kind string) (romCRC, error) {
	f, err := os.Open(path)
	if err != nil {
		return romCRC{}, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return romCRC{}, err
	}
	n := info.Size()
	if limit > 0 && n > limit {
		n = limit
	}
	var skip int64
	head := make([]byte, 16)
	hn, _ := io.ReadFull(f, head[:min64(16, n)])
	head = head[:hn]
	switch kind {
	case "nes":
		if n >= 16 && hn >= 4 && head[0] == 0x4e && head[1] == 0x45 && head[2] == 0x53 && head[3] == 0x1a {
			skip = 16
		}
	case "snes":
		if n > 512 && n%1024 == 512 {
			skip = 512
		}
	}
	full := crc32.NewIEEE()
	tail := crc32.NewIEEE()
	full.Write(head)
	if skip > 0 && skip < int64(len(head)) {
		tail.Write(head[skip:])
	} else if skip == 0 {
		tail.Write(head)
	}
	rest := n - int64(len(head))
	if rest > 0 {
		var w io.Writer = full
		if skip == 0 {
			w = io.MultiWriter(full, tail)
		} else if skip > int64(len(head)) {
			// Первые skip-16 байт после head — только в полный CRC. / The bytes up to skip go to the full CRC only.
			pre := skip - int64(len(head))
			if _, err := io.CopyN(full, f, pre); err != nil {
				return romCRC{}, err
			}
			rest -= pre
			w = io.MultiWriter(full, tail)
		} else {
			w = io.MultiWriter(full, tail)
		}
		if _, err := io.CopyN(w, f, rest); err != nil {
			return romCRC{}, err
		}
	}
	out := romCRC{CRC: hexCRC(full.Sum32())}
	if skip > 0 {
		out.Headerless = hexCRC(tail.Sum32())
	} else {
		out.Headerless = out.CRC
	}
	return out, nil
}

func min64(a, b int64) int64 {
	if a < b {
		return a
	}
	return b
}

func registerVFSCRCRoute(mux *http.ServeMux, dataDir string, touch func(), resolve func(http.ResponseWriter, *http.Request, string) (string, bool)) {
	cache := loadCRCCache(dataDir)
	// Не больше 4 файлов с диска одновременно: на HDD больше только мешает.
	// At most 4 files from disk at once: on an HDD more only gets in the way.
	sem := make(chan struct{}, 4)
	mux.HandleFunc("/api/native/vfs/crc", func(w http.ResponseWriter, r *http.Request) {
		touch()
		p, ok := resolve(w, r, "path")
		if !ok {
			return
		}
		q := r.URL.Query()
		limit := int64(ScanCRCLimit)
		if v, err := strconv.ParseInt(q.Get("limit"), 10, 64); err == nil && v > 0 && v <= ScanCRCLimit {
			limit = v
		}
		kind := q.Get("kind")
		if kind != "nes" && kind != "snes" {
			kind = ""
		}
		info, err := os.Stat(p)
		if err != nil {
			vfsFSError(w, err)
			return
		}
		if info.IsDir() {
			vfsError(w, http.StatusBadRequest, "TypeMismatchError", nil)
			return
		}
		key := crcCacheKey(p, info, limit, kind)
		if v, ok := cache.get(key); ok {
			writeJSONOK(w, map[string]any{"crc": v.CRC, "headerless": v.Headerless, "cached": true})
			return
		}
		select {
		case sem <- struct{}{}:
		case <-r.Context().Done():
			return
		}
		v, err := ScanFileCRC(p, limit, kind)
		<-sem
		if err != nil {
			vfsFSError(w, err)
			return
		}
		cache.put(key, v)
		writeJSONOK(w, map[string]any{"crc": v.CRC, "headerless": v.Headerless})
	})
}
