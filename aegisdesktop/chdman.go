package aegisdesktop

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"aegisgui/aegisapi"
)

// ToolsDir is appDir/tools (created on demand).
func ToolsDir(appDir string) string {
	dir := filepath.Join(appDir, "tools")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// FindChdman returns the chdman path or "" (see FindChdmanSource).
func (p Platform) FindChdman(appDir string) string {
	c, _ := p.FindChdmanSource(appDir)
	return c
}

// FindChdmanSource looks for chdman and says where it was found: tools/ of the
// single folder, the tools folder set by hand, the path saved by the picker, the
// app's tools folder, next to the app, the platform list (Homebrew), then PATH
// plus ExtraPath.
func (p Platform) FindChdmanSource(appDir string) (string, string) {
	tools := ToolsDir(appDir)
	if c, src := aegisapi.FindInUserToolDirs(tools, "chdman"); c != "" {
		return c, src
	}
	if raw, err := os.ReadFile(filepath.Join(tools, "chdman_path.txt")); err == nil {
		if c := strings.TrimSpace(string(raw)); c != "" && isRegularFile(c) {
			return c, aegisapi.ToolSourcePicked
		}
	}
	type cand struct{ path, src string }
	cands := []cand{{filepath.Join(tools, "chdman"), aegisapi.ToolSourceApp}}
	if self, err := os.Executable(); err == nil {
		cands = append(cands, cand{filepath.Join(filepath.Dir(self), "chdman"), aegisapi.ToolSourceExeDir})
	}
	for _, c := range p.Chdman {
		cands = append(cands, cand{c, aegisapi.ToolSourceKnown})
	}
	for _, d := range p.ExtraPath {
		cands = append(cands, cand{filepath.Join(d, "chdman"), aegisapi.ToolSourceKnown})
	}
	for _, c := range cands {
		if isRegularFile(c.path) {
			return c.path, c.src
		}
	}
	if c, err := exec.LookPath("chdman"); err == nil {
		return c, aegisapi.ToolSourcePath
	}
	return "", ""
}

// SaveChdmanPath remembers a chdman picked by hand. The file is not copied:
// Homebrew's chdman needs its libraries next to it.
func SaveChdmanPath(appDir, path string) error {
	return os.WriteFile(filepath.Join(ToolsDir(appDir), "chdman_path.txt"), []byte(path), 0o644)
}
