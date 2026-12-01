//go:build darwin

package aegisapi

import (
	"os/exec"
)

// platformSystemLanguages: `defaults read -g AppleLanguages` — порядок языков из «Системных настроек».
// platformSystemLanguages: `defaults read -g AppleLanguages`, the order set in System Settings.
func platformSystemLanguages() []string {
	out, err := exec.Command("/usr/bin/defaults", "read", "-g", "AppleLanguages").Output()
	if err != nil {
		return nil
	}
	return parseAppleLanguages(string(out))
}
