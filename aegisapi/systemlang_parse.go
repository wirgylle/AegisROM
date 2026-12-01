package aegisapi

import "strings"

// parseAppleLanguages reads the old-style plist array printed by `defaults read -g AppleLanguages`:
//
//	(
//	    "ru-RU",
//	    "en-US"
//	)
func parseAppleLanguages(s string) []string {
	var out []string
	for _, line := range strings.Split(s, "\n") {
		v := strings.TrimSpace(line)
		v = strings.TrimSuffix(v, ",")
		v = strings.Trim(v, `"`)
		if v == "" || v == "(" || v == ")" {
			continue
		}
		out = append(out, v)
	}
	return out
}
