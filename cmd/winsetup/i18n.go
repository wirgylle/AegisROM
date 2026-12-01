package winsetup

// Тексты установщика Windows. Язык по умолчанию: язык интерфейса Windows,
// если такого нет в приложении — английский. Пользователь может сменить язык
// в окне установщика, выбор передаётся приложению (storage/aegisrom_setup_lang.json).
// Windows installer texts. Default language: the Windows display language, or
// English when the app has no such language. The user can switch it in the
// installer window; the choice is handed to the app (storage/aegisrom_setup_lang.json).

import (
	"fmt"
	"strings"
)

// SetupLanguage is one installer/app language (same codes as src/i18n/translations.tsx).
type SetupLanguage struct {
	Code  string
	Label string
}

// SetupLanguages keeps the order of SUPPORTED_LANGUAGES in the app.
var SetupLanguages = []SetupLanguage{
	{"ru", "Русский"},
	{"en", "English"},
	{"de", "Deutsch"},
	{"es", "Español"},
	{"ja", "日本語"},
	{"zh", "中文"},
	{"sr", "Srpski (latinica)"},
	{"fr", "Français"},
	{"it", "Italiano"},
}

var currentLang = "en"

// CurrentLang returns the active installer language code.
func CurrentLang() string { return currentLang }

// SetLang switches installer texts; unknown codes fall back to English.
func SetLang(code string) {
	if IsSupportedLang(code) {
		currentLang = code
	} else {
		currentLang = "en"
	}
}

// IsSupportedLang reports whether code is one of SetupLanguages.
func IsSupportedLang(code string) bool {
	for _, l := range SetupLanguages {
		if l.Code == code {
			return true
		}
	}
	return false
}

// PickLang returns the first supported language among BCP 47 tags ("ru-RU", "sr-Latn-RS"), else "en".
func PickLang(tags []string) string {
	for _, t := range tags {
		base := strings.ToLower(strings.TrimSpace(t))
		if i := strings.IndexAny(base, "-_"); i >= 0 {
			base = base[:i]
		}
		if IsSupportedLang(base) {
			return base
		}
	}
	return "en"
}

// T returns the text for key in the current language (English, then the key itself as fallback).
func T(key string) string {
	if m, ok := setupTexts[currentLang]; ok {
		if s, ok := m[key]; ok {
			return s
		}
	}
	if s, ok := setupTexts["en"][key]; ok {
		return s
	}
	return key
}

// Tf is T with fmt.Sprintf arguments.
func Tf(key string, args ...any) string {
	return fmt.Sprintf(T(key), args...)
}
