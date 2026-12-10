package aegiscore

import (
	"net/http"
	"strconv"
	"sync"
	"time"
)

// Проверка связи скраппера: какие адреса отвечают с этого ПК. Нужна, чтобы отличать
// «нет связи» (интернет, прокси, антивирус, лимит GitHub) от «игры нет в базе».
// Scraper connection check: which hosts answer from this PC, to tell "no connection"
// (internet, proxy, antivirus, GitHub quota) from "game not in the database".

// HostCheck — итог проверки одного адреса. / Result for one host.
type HostCheck struct {
	ID     string `json:"id"`   // github-api | github-raw | libretro | screenscraper
	Host   string `json:"host"` // для журнала / for the log
	OK     bool   `json:"ok"`
	Status int    `json:"status,omitempty"`
	Ms     int64  `json:"ms"`
	Error  string `json:"error,omitempty"`
	// Только GitHub API: сколько запросов без входа осталось и когда сброс (локальное время).
	// GitHub API only: anonymous requests left and the reset time (local).
	Remaining *int   `json:"remaining,omitempty"`
	Reset     string `json:"reset,omitempty"`
}

type hostProbe struct {
	id, host, url string
}

// CheckScrapeHosts проверяет адреса параллельно, не дольше timeout каждый.
// ssBase — адрес API ScreenScraper (пусто — не проверять).
// CheckScrapeHosts checks hosts in parallel, each within timeout. Empty ssBase skips ScreenScraper.
func CheckScrapeHosts(ssBase string, timeout time.Duration) []HostCheck {
	probes := []hostProbe{}
	if libretroGitHubAPIBase != "" {
		// /rate_limit не тратит лимит. / /rate_limit does not use up the quota.
		probes = append(probes, hostProbe{"github-api", "api.github.com", libretroGitHubAPIBase + "/rate_limit"})
	}
	if libretroRawBase != "" {
		probes = append(probes, hostProbe{"github-raw", "raw.githubusercontent.com",
			rawThumbURL("Nintendo - Nintendo Entertainment System", ThumbBoxarts, "Contra (USA)")})
	}
	probes = append(probes, hostProbe{"libretro", "thumbnails.libretro.com", libretroThumbnailsBase + "/"})
	if ssBase != "" {
		probes = append(probes, hostProbe{"screenscraper", "api.screenscraper.fr", ssBase + "/"})
	}
	client := &http.Client{Timeout: timeout}
	out := make([]HostCheck, len(probes))
	var wg sync.WaitGroup
	for i, p := range probes {
		wg.Add(1)
		go func(i int, p hostProbe) {
			defer wg.Done()
			c := HostCheck{ID: p.id, Host: p.host}
			start := time.Now()
			req, err := http.NewRequest(http.MethodGet, p.url, nil)
			if err == nil {
				req.Header.Set("User-Agent", "AegisROM")
				req.Header.Set("Range", "bytes=0-1023")
				var resp *http.Response
				resp, err = client.Do(req)
				if err == nil {
					resp.Body.Close()
					c.Status = resp.StatusCode
					// Любой ответ сервера (даже 404) — связь есть; 5xx — сервер сломан.
					// Any server answer (even 404) means connected; 5xx means the server is broken.
					c.OK = resp.StatusCode < 500
					if p.id == "github-api" {
						if n, e := strconv.Atoi(resp.Header.Get("X-RateLimit-Remaining")); e == nil {
							c.Remaining = &n
						}
						if sec, e := strconv.ParseInt(resp.Header.Get("X-RateLimit-Reset"), 10, 64); e == nil && sec > 0 {
							c.Reset = time.Unix(sec, 0).Local().Format("15:04")
						}
					}
					if !c.OK {
						c.Error = DescribeNetError(httpStatusError{resp.StatusCode})
					}
				}
			}
			if err != nil {
				c.Error = DescribeNetError(err)
			}
			c.Ms = time.Since(start).Milliseconds()
			out[i] = c
		}(i, p)
	}
	wg.Wait()
	return out
}
