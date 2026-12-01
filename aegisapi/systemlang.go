package aegisapi

import (
	"encoding/json"
	"net/http"
	"os"
	"strings"
)

// Языки системы для окна приложения.
// System languages for the app window.
//
// RU: navigator.language в своём окне (WebView2) и в WKWebView на macOS не всегда
// совпадает с языком системы (WKWebView отдаёт язык локализации бандла). Поэтому
// Go сообщает список предпочитаемых языков ОС, а интерфейс берёт первый
// поддерживаемый, иначе английский.
// EN: navigator.language in the native window (WebView2) and in WKWebView on macOS
// does not always match the OS language (WKWebView reports the bundle localization).
// Go reports the OS preferred languages and the UI picks the first supported one,
// else English.
//
//	GET /api/native/system-langs -> {"ok":true,"langs":["ru-RU","en-US"]}

// RegisterSystemLangRoute adds /api/native/system-langs to mux.
func RegisterSystemLangRoute(mux *http.ServeMux) {
	mux.HandleFunc("/api/native/system-langs", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		langs := SystemLanguages()
		if langs == nil {
			langs = []string{}
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "langs": langs})
	})
}

// SystemLanguages returns the OS preferred UI languages as BCP 47 tags, best first.
func SystemLanguages() []string {
	out := normalizeLangTags(platformSystemLanguages())
	if len(out) == 0 {
		out = normalizeLangTags(envLanguages())
	}
	return out
}

// envLanguages reads POSIX locale variables (LANGUAGE, LC_ALL, LC_MESSAGES, LANG).
func envLanguages() []string {
	var out []string
	if v := os.Getenv("LANGUAGE"); v != "" {
		out = append(out, strings.Split(v, ":")...)
	}
	for _, k := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if v := os.Getenv(k); v != "" {
			out = append(out, v)
		}
	}
	return out
}

// normalizeLangTags turns "ru_RU.UTF-8" into "ru-RU", drops "C"/"POSIX"/empty and duplicates.
func normalizeLangTags(in []string) []string {
	seen := map[string]bool{}
	var out []string
	for _, raw := range in {
		s := strings.TrimSpace(raw)
		if i := strings.IndexAny(s, ".@"); i >= 0 {
			s = s[:i]
		}
		s = strings.ReplaceAll(s, "_", "-")
		if s == "" || strings.EqualFold(s, "C") || strings.EqualFold(s, "POSIX") {
			continue
		}
		k := strings.ToLower(s)
		if seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, s)
	}
	return out
}
