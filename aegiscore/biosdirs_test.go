package aegiscore

import "testing"

func TestIsBiosDirName(t *testing.T) {
	yes := []string{"bios", "BIOS", "_bios", "bioses", "PSX BIOS", "bios (ps1)", "bios-psx", "Bios"}
	no := []string{"Biosphere", "Symbiosis", "psx", "roms", "biosx", ""}
	for _, n := range yes {
		if !IsBiosDirName(n) {
			t.Errorf("%q should be a BIOS folder", n)
		}
	}
	for _, n := range no {
		if IsBiosDirName(n) {
			t.Errorf("%q should not be a BIOS folder", n)
		}
	}
}
