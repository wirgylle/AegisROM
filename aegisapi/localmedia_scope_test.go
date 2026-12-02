package aegisapi

import (
	"net/url"
	"path/filepath"
	"strings"
	"testing"
)

// Медиа по иерархии папок: своя консоль, подпапка, единая папка roms/ + media/, ES-DE.
// Media by folder hierarchy: own console, subfolder, single folder roms/ + media/, ES-DE.

func TestResolveLocalMediaPicksOwnConsole(t *testing.T) {
	root := t.TempDir()
	writePNG(t, filepath.Join(root, "nes", "images", "Tetris (World)-image.png"), 300, 400)
	writePNG(t, filepath.Join(root, "gb", "images", "Tetris (World)-image.png"), 300, 400)
	res := ResolveLocalMedia(root, []ResolveMediaItem{
		{ID: "nes", Title: "Tetris", OldFile: "Tetris (World).nes", RelativePath: "nes/Tetris (World).nes"},
		{ID: "gb", Title: "Tetris", OldFile: "Tetris (World).gb", RelativePath: "gb/Tetris (World).gb"},
	}, "")
	if !strings.Contains(un(res[0].BoxArtURL), "/nes/images/") {
		t.Errorf("nes: %s", res[0].BoxArtURL)
	}
	if !strings.Contains(un(res[1].BoxArtURL), "/gb/images/") {
		t.Errorf("gb: %s", res[1].BoxArtURL)
	}
}

func TestResolveLocalMediaEveryRomGetsOwnImage(t *testing.T) {
	root := t.TempDir()
	games := []string{"Metroid (USA)", "Mega Man 2 (USA)", "Contra (USA)"}
	items := []ResolveMediaItem{}
	for _, g := range games {
		writePNG(t, filepath.Join(root, "nes", "images", g+"-image.png"), 300, 400)
		items = append(items, ResolveMediaItem{ID: g, Title: g, OldFile: g + ".nes", RelativePath: "nes/" + g + ".nes"})
	}
	for i, r := range ResolveLocalMedia(root, items, "") {
		if !strings.Contains(un(r.BoxArtURL), games[i]) {
			t.Errorf("%s got %q", games[i], r.BoxArtURL)
		}
	}
}

func TestResolveLocalMediaSingleFolderMirror(t *testing.T) {
	base := t.TempDir()
	roms := filepath.Join(base, "roms")
	writePNG(t, filepath.Join(base, "media", "16bit", "snes", "images", "EarthBound (USA)-image.png"), 300, 400)
	writePNG(t, filepath.Join(base, "media", "16bit", "genesis", "images", "EarthBound (USA)-image.png"), 300, 400)
	writePNG(t, filepath.Join(roms, "16bit", "snes", "placeholder.png"), 1, 1)
	res := ResolveLocalMedia(roms, []ResolveMediaItem{{ID: "1", Title: "EarthBound", OldFile: "EarthBound (USA).sfc", RelativePath: "16bit/snes/EarthBound (USA).sfc"}}, "")
	if !strings.Contains(un(res[0].BoxArtURL), "/media/16bit/snes/images/") {
		t.Errorf("mirror: %s", res[0].BoxArtURL)
	}
}

func TestResolveLocalMediaESDE(t *testing.T) {
	base := t.TempDir()
	writePNG(t, filepath.Join(base, "downloaded_media", "snes", "covers", "Super Metroid (USA).png"), 300, 400)
	res := ResolveLocalMedia(base, []ResolveMediaItem{{ID: "1", Title: "Super Metroid", OldFile: "Super Metroid (USA).sfc", RelativePath: "ROMs/snes/Super Metroid (USA).sfc"}}, "")
	if !strings.Contains(un(res[0].BoxArtURL), "downloaded_media/snes/covers") {
		t.Errorf("es-de: %s", res[0].BoxArtURL)
	}
}

func TestMediaScopeOf(t *testing.T) {
	cases := map[string]string{
		"nes/images/x-image.png":             "nes",
		"snes/media/box2dfront/x.png":        "snes",
		"16bit/snes/images/x.png":            "16bit/snes",
		"downloaded_media/snes/covers/x.png": "snes",
		"images/x.png":                       "",
	}
	for in, want := range cases {
		if got := strings.Join(mediaScopeOf(in), "/"); got != want {
			t.Errorf("%s: %q want %q", in, got, want)
		}
	}
}

func un(s string) string {
	u, err := url.QueryUnescape(s)
	if err != nil {
		return s
	}
	return filepath.ToSlash(u)
}
