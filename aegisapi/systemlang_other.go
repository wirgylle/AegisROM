//go:build !windows && !darwin

package aegisapi

func platformSystemLanguages() []string { return nil }
