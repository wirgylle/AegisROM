package aegistransfer

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func lsWrite(t *testing.T, p, data string, mod time.Time) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(data), 0o644); err != nil {
		t.Fatal(err)
	}
	if !mod.IsZero() {
		if err := os.Chtimes(p, mod, mod); err != nil {
			t.Fatal(err)
		}
	}
}

func lsRead(t *testing.T, p string) string {
	t.Helper()
	b, err := os.ReadFile(p)
	if err != nil {
		t.Fatalf("read %s: %v", p, err)
	}
	return string(b)
}

// Карта записана, когда флешка была в другом месте (буква диска сменилась).
// The map was written when the card was mounted elsewhere.
func setupSync(t *testing.T) (lib, card string) {
	tmp := t.TempDir()
	lib = filepath.Join(tmp, "lib", "snes")
	card = filepath.Join(tmp, "card")
	build := filepath.Join(card, "EASYROMS")
	old := filepath.Join("/old-mount", "EASYROMS")
	var entries []SaveMapEntry
	for _, g := range []string{"A", "B", "C", "D", "E"} {
		lsWrite(t, filepath.Join(lib, g+".sfc"), "rom", time.Time{})
		lsWrite(t, filepath.Join(build, "snes", g+".sfc"), "rom", time.Time{})
		entries = append(entries, SaveMapEntry{Rom: filepath.Join(old, "snes", g+".sfc"), LibDir: lib, LibBase: g})
	}
	entries = append(entries, SaveMapEntry{Rom: filepath.Join(old, "snes", "Gone.sfc"), LibDir: lib, LibBase: "Gone"})
	raw, _ := json.Marshal(saveMap{Version: 1, Entries: entries})
	lsWrite(t, filepath.Join(build, SaveMapFile), string(raw), time.Time{})
	return lib, card
}

func TestLocalSavePlanAndApply(t *testing.T) {
	lib, card := setupSync(t)
	dev := filepath.Join(card, "EASYROMS", "snes")
	t1 := time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)
	t2 := time.Date(2026, 11, 5, 10, 0, 0, 0, time.UTC)
	now := time.Date(2026, 12, 8, 4, 0, 0, 0, time.UTC)
	lsWrite(t, filepath.Join(lib, "A.srm"), "libA", t1) // только в библиотеке
	lsWrite(t, filepath.Join(dev, "B.srm"), "devB", t1) // только на устройстве
	lsWrite(t, filepath.Join(lib, "C.srm"), "libC", t1) // конфликт, устройство новее
	lsWrite(t, filepath.Join(dev, "C.srm"), "devC", t2) //
	lsWrite(t, filepath.Join(lib, "D.srm"), "libD", t2) // конфликт, библиотека новее
	lsWrite(t, filepath.Join(dev, "D.srm"), "devD", t1) //
	lsWrite(t, filepath.Join(lib, "E.srm"), "same", t1) // одинаковые
	lsWrite(t, filepath.Join(dev, "E.srm"), "same", t2) //

	plan, err := PlanLocalSaveSync(card, "", nil, now)
	if err != nil {
		t.Fatal(err)
	}
	if plan.Roms != 5 || plan.Missing != 1 || plan.Same != 1 || len(plan.Items) != 4 {
		t.Fatalf("plan: roms %d missing %d same %d items %d", plan.Roms, plan.Missing, plan.Same, len(plan.Items))
	}
	by := map[string]SavePlanItem{}
	for _, it := range plan.Items {
		by[filepath.Base(it.Rom)] = it
	}
	if by["A.sfc"].Action != SyncToDevice || by["B.sfc"].Action != SyncFromDevice {
		t.Fatalf("one-sided: %+v %+v", by["A.sfc"], by["B.sfc"])
	}
	if by["C.sfc"].Newer != "device" || by["D.sfc"].Newer != "library" {
		t.Fatalf("conflicts: %+v %+v", by["C.sfc"], by["D.sfc"])
	}
	if plan.Items[0].Action != SyncConflict {
		t.Fatalf("conflicts should come first: %+v", plan.Items[0])
	}

	// D: пользователь берёт версию с устройства вопреки времени. / D: user picks the device.
	res := ApplyLocalSavePlan(plan, map[string]string{by["D.sfc"].ID: ChoiceDevice}, now)
	if res.ToDevice != 1 || res.FromDevice != 3 || res.Failed != 0 || res.Changed != 0 {
		t.Fatalf("apply: %+v", res)
	}
	if lsRead(t, filepath.Join(dev, "A.srm")) != "libA" || lsRead(t, filepath.Join(lib, "B.srm")) != "devB" {
		t.Fatal("one-sided copies wrong")
	}
	if lsRead(t, filepath.Join(lib, "C.srm")) != "devC" || lsRead(t, filepath.Join(lib, "D.srm")) != "devD" {
		t.Fatal("conflict resolution wrong")
	}
	// Прежние версии библиотеки — в истории. / Previous library versions are in history.
	for _, g := range []string{"C", "D"} {
		ents, _ := os.ReadDir(filepath.Join(lib, ".aegis-saves", g))
		if len(ents) != 1 {
			t.Fatalf("%s history: %d", g, len(ents))
		}
	}
	// Повторный план пуст. / A second plan is empty.
	again, _ := PlanLocalSaveSync(card, "", nil, now)
	if len(again.Items) != 0 {
		t.Fatalf("second plan: %+v", again.Items)
	}
}

func TestLocalSavePlanChangedAfterPlan(t *testing.T) {
	lib, card := setupSync(t)
	dev := filepath.Join(card, "EASYROMS", "snes")
	now := time.Date(2026, 12, 8, 4, 0, 0, 0, time.UTC)
	lsWrite(t, filepath.Join(lib, "A.srm"), "libA", time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC))
	plan, _ := PlanLocalSaveSync(card, "", nil, now)
	// На устройстве появилось своё сохранение — не затираем. / The device got its own save.
	lsWrite(t, filepath.Join(dev, "A.srm"), "devA", time.Time{})
	res := ApplyLocalSavePlan(plan, nil, now)
	if res.Changed != 1 || lsRead(t, filepath.Join(dev, "A.srm")) != "devA" {
		t.Fatalf("changed: %+v", res)
	}
}

func TestLocalSavePlanFirmwareSavesDir(t *testing.T) {
	lib, card := setupSync(t)
	saves := filepath.Join(card, "saves", "snes9x")
	now := time.Date(2026, 12, 8, 4, 0, 0, 0, time.UTC)
	lsWrite(t, filepath.Join(saves, "B.srm"), "devB", time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC))
	lsWrite(t, filepath.Join(lib, "A.srm"), "libA", time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC))
	// Корень флешки, а не папка сборки: файл связей ищется ниже. / Card root: map found below.
	plan, err := PlanLocalSaveSync(card, filepath.Join(card, "saves"), nil, now)
	if err != nil {
		t.Fatal(err)
	}
	by := map[string]SavePlanItem{}
	for _, it := range plan.Items {
		by[filepath.Base(it.Rom)] = it
	}
	if !by["B.sfc"].DevInSavesDir || by["B.sfc"].Action != SyncFromDevice {
		t.Fatalf("B: %+v", by["B.sfc"])
	}
	// Новое сохранение для A ложится к соседу в папку прошивки. / A goes next to its sibling.
	if by["A.sfc"].DevPath != filepath.Join(saves, "A.srm") {
		t.Fatalf("A target: %s", by["A.sfc"].DevPath)
	}
	res := ApplyLocalSavePlan(plan, nil, now)
	if res.Failed != 0 || lsRead(t, filepath.Join(saves, "A.srm")) != "libA" || lsRead(t, filepath.Join(lib, "B.srm")) != "devB" {
		t.Fatalf("apply: %+v", res)
	}
}

func TestLocalSavePlanNoMap(t *testing.T) {
	if _, err := PlanLocalSaveSync(t.TempDir(), "", nil, time.Now()); err != ErrNoSaveMap {
		t.Fatalf("err: %v", err)
	}
}

func TestClockSuspect(t *testing.T) {
	now := time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)
	if !clockSuspect(time.Date(2000, 1, 1, 0, 0, 0, 0, time.UTC), now) || clockSuspect(now, now) {
		t.Fatal("clockSuspect")
	}
}

// Папка сохранений выбрана выше библиотеки — сохранения библиотеки не считаются чужими.
// The saves folder contains the library: library saves are not taken for device ones.
func TestLocalSavePlanSavesDirAboveLibrary(t *testing.T) {
	lib, card := setupSync(t)
	now := time.Date(2026, 12, 8, 4, 0, 0, 0, time.UTC)
	lsWrite(t, filepath.Join(lib, "A.srm"), "libA", time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC))
	plan, err := PlanLocalSaveSync(card, filepath.Dir(filepath.Dir(lib)), nil, now)
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Items) != 1 || plan.Items[0].Action != SyncToDevice || plan.Items[0].DevInSavesDir {
		t.Fatalf("items: %+v", plan.Items)
	}
}
