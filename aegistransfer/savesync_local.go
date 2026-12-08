package aegistransfer

// Синхронизация сохранений с флешкой или папкой устройства отдельно от выгрузки сборки.
// Сначала строится план (что куда поедет и где конфликт), пользователь его смотрит и при
// желании меняет выбор по конфликтам, затем план применяется. Правила те же, что у выгрузки
// и Wi-Fi: есть с одной стороны — копируется на другую; отличаются с обеих — по умолчанию
// побеждает более новое по времени; прежние версии библиотеки и перезаписанные с устройства
// уходят в историю библиотеки (.aegis-saves), снимки состояний (.state*) не ездят.
// Кроме сохранений рядом с ромом, можно указать папку сохранений прошивки (muOS, Batocera,
// Onion и т. п. хранят их отдельно по ядрам или системам).
//
// Save sync with a flash card or device folder, separate from a build export. First a plan is
// built (what goes where, which ones conflict); the user reviews it and may change the conflict
// choices; then the plan is applied. Same rules as the export and Wi-Fi: one side only — copied
// over; different on both — by default the newer by time wins; replaced library versions and
// overwritten device versions go to the library history; save states stay home. Besides saves
// next to the ROM, a firmware saves folder can be given (muOS, Batocera, Onion keep them apart).

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"aegisgui/aegiscore"
)

// Действия плана / plan actions.
const (
	SyncToDevice   = "toDevice"
	SyncFromDevice = "fromDevice"
	SyncConflict   = "conflict"
)

// Выбор пользователя по пункту / the user's choice for an item.
const (
	ChoiceNewer   = "newer"
	ChoiceLibrary = "library"
	ChoiceDevice  = "device"
	ChoiceSkip    = "skip"
)

// savesDirDepth — глубина поиска в папке сохранений прошивки (saves/<система>/<ядро>/файл).
// How deep to look inside the firmware saves folder.
const savesDirDepth = 3

// SavePlanItem — один файл сохранения в плане / one save file in the plan.
type SavePlanItem struct {
	ID      string `json:"id"`
	Rom     string `json:"rom"`    // путь рома от выбранной папки / ROM path from the picked folder
	Suffix  string `json:"suffix"` // .srm, .sav, ...
	Action  string `json:"action"`
	Newer   string `json:"newer,omitempty"` // library | device (для конфликта / for a conflict)
	LibPath string `json:"libPath"`
	DevPath string `json:"devPath"`
	// DevInSavesDir: файл устройства лежит в папке сохранений прошивки, а не рядом с ромом.
	DevInSavesDir bool  `json:"devInSavesDir,omitempty"`
	LibTime       int64 `json:"libTime,omitempty"` // мс / ms
	DevTime       int64 `json:"devTime,omitempty"`
	LibSize       int64 `json:"libSize"`
	DevSize       int64 `json:"devSize"`
	// ClockSuspect: время на устройстве похоже на сбитые часы (нет RTC) — «новее» ненадёжно.
	// ClockSuspect: the device time looks like a reset clock (no RTC); "newer" is unreliable.
	ClockSuspect bool `json:"clockSuspect,omitempty"`

	libDir, libBase string
	libMod, devMod  time.Time
}

// SavePlan — план сверки / the sync plan.
type SavePlan struct {
	Root     string         `json:"root"`
	MapDir   string         `json:"mapDir"`
	SavesDir string         `json:"savesDir,omitempty"`
	Links    int            `json:"links"`   // связей в файле / links in the file
	Roms     int            `json:"roms"`    // ромов найдено на устройстве / ROMs found on the device
	Missing  int            `json:"missing"` // ромов нет на устройстве / ROMs not on the device
	Same     int            `json:"same"`    // одинаковые с обеих сторон / identical on both sides
	Items    []SavePlanItem `json:"items"`
}

// SaveApplyResult — итог применения / the apply result.
type SaveApplyResult struct {
	ToDevice   int         `json:"toDevice"`
	FromDevice int         `json:"fromDevice"`
	Skipped    int         `json:"skipped"`
	Changed    int         `json:"changed"` // файл изменился после плана / changed after the plan
	Failed     int         `json:"failed"`
	Errors     []FileError `json:"errors,omitempty"`
}

// ErrNoSaveMap — в папке нет файла связей / no links file around the folder.
var ErrNoSaveMap = errors.New("no " + SaveMapFile + " found")

// FindSaveMapAround ищет файл связей в папке, выше (как FindSaveMap) и в подпапках на два
// уровня вниз: пользователь мог выбрать корень флешки, а сборка лежит в EASYROMS.
// FindSaveMapAround looks in the folder, above it and two levels below it.
func FindSaveMapAround(root string) ([]SaveMapEntry, string) {
	if e, dir := FindSaveMap(root); dir != "" {
		return e, dir
	}
	level := []string{filepath.Clean(root)}
	for depth := 0; depth < 2; depth++ {
		var next []string
		for _, d := range level {
			ents, err := os.ReadDir(d)
			if err != nil {
				continue
			}
			for _, e := range ents {
				if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
					continue
				}
				sub := filepath.Join(d, e.Name())
				if _, err := os.Stat(filepath.Join(sub, SaveMapFile)); err == nil {
					if entries, dir := FindSaveMap(sub); dir == sub {
						return entries, dir
					}
				}
				next = append(next, sub)
			}
		}
		level = next
	}
	return nil, ""
}

// relocateRom находит ром записи в mapDir. Путь в файле абсолютный на момент выгрузки, а у
// флешки могла смениться буква диска или точка монтирования: тогда ищем самый длинный хвост
// пути, который есть внутри mapDir.
// relocateRom finds the entry's ROM inside mapDir. The path in the file is absolute as of the
// export; the card may now have another drive letter or mount point, so the longest tail of the
// path that exists under mapDir is used.
func relocateRom(mapDir, rom string) string {
	clean := filepath.Clean(rom)
	if rel, err := filepath.Rel(mapDir, clean); err == nil && !strings.HasPrefix(rel, "..") && !filepath.IsAbs(rel) {
		if st, err := os.Stat(clean); err == nil && st.Mode().IsRegular() {
			return clean
		}
	}
	parts := strings.FieldsFunc(rom, func(r rune) bool { return r == '/' || r == '\\' })
	for i := 1; i < len(parts); i++ {
		cand := filepath.Join(append([]string{mapDir}, parts[i:]...)...)
		if st, err := os.Stat(cand); err == nil && st.Mode().IsRegular() {
			return cand
		}
	}
	return ""
}

// savesIndex — файлы сохранений в папке прошивки: имя в нижнем регистре → пути.
type savesIndex map[string][]string

func indexSavesDir(dir string) savesIndex {
	idx := savesIndex{}
	if dir == "" {
		return idx
	}
	base := filepath.Clean(dir)
	_ = filepath.WalkDir(base, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if p != base && (strings.HasPrefix(d.Name(), ".") || strings.Count(strings.TrimPrefix(p, base), string(filepath.Separator)) > savesDirDepth) {
				return filepath.SkipDir
			}
			return nil
		}
		if isSaveLike(d.Name()) {
			k := strings.ToLower(d.Name())
			idx[k] = append(idx[k], p)
		}
		return nil
	})
	return idx
}

// newestOf — самый новый из путей / the newest of the paths.
func newestOf(paths []string) (string, os.FileInfo) {
	var best string
	var bestSt os.FileInfo
	for _, p := range paths {
		st, err := os.Stat(p)
		if err != nil || !st.Mode().IsRegular() {
			continue
		}
		if bestSt == nil || st.ModTime().After(bestSt.ModTime()) {
			best, bestSt = p, st
		}
	}
	return best, bestSt
}

// clockSuspect — время до 2012 года или больше чем на сутки в будущем.
func clockSuspect(t, now time.Time) bool {
	return t.Year() < 2012 || t.After(now.Add(24*time.Hour))
}

// PlanLocalSaveSync строит план сверки для папки устройства root (флешка, папка сборки).
// savesDir — папка сохранений прошивки или "". resolve проверяет папки библиотеки (в API —
// только выбранные пользователем); nil — без проверки.
// PlanLocalSaveSync builds the sync plan for the device folder root. savesDir is the firmware
// saves folder or "". resolve checks the library folders; nil means no check.
func PlanLocalSaveSync(root, savesDir string, resolve func(string) (string, error), now time.Time) (SavePlan, error) {
	plan := SavePlan{Root: root, SavesDir: savesDir, Items: []SavePlanItem{}}
	entries, mapDir := FindSaveMapAround(root)
	if mapDir == "" {
		return plan, ErrNoSaveMap
	}
	plan.MapDir = mapDir
	plan.Links = len(entries)
	idx := indexSavesDir(savesDir)
	// Папку сохранений могли выбрать выше библиотеки: её собственные файлы не считаются
	// устройством. / The saves folder may contain the library: its files are not the device's.
	if len(idx) > 0 {
		libDirs := map[string]bool{}
		for _, e := range entries {
			if e.LibDir != "" {
				libDirs[strings.ToLower(filepath.Clean(e.LibDir))] = true
			}
		}
		for k, paths := range idx {
			kept := paths[:0]
			for _, p := range paths {
				if !libDirs[strings.ToLower(filepath.Dir(p))] {
					kept = append(kept, p)
				}
			}
			idx[k] = kept
		}
	}
	suffixes := aegiscore.DeviceSyncSuffixes()

	type linked struct {
		rom, libDir, libBase string
	}
	var roms []linked
	seen := map[string]bool{}
	// Куда сохранения прошивки кладутся для ромов этой папки (по уже найденным соседям).
	// Where the firmware keeps saves for ROMs of this folder (learned from siblings).
	siblingDirs := map[string]map[string]int{}
	for _, e := range entries {
		if e.Rom == "" || e.LibDir == "" || e.LibBase == "" || strings.ContainsAny(e.LibBase, `/\`) {
			continue
		}
		rom := relocateRom(mapDir, e.Rom)
		if rom == "" {
			plan.Missing++
			continue
		}
		if seen[strings.ToLower(rom)] {
			continue
		}
		seen[strings.ToLower(rom)] = true
		lib := filepath.Clean(e.LibDir)
		if resolve != nil {
			var err error
			if lib, err = resolve(lib); err != nil {
				continue
			}
		}
		roms = append(roms, linked{rom: rom, libDir: lib, libBase: e.LibBase})
		stem := stemOf(filepath.Base(rom))
		for _, sfx := range suffixes {
			if p, _ := newestOf(idx[strings.ToLower(stem+sfx)]); p != "" {
				d := filepath.Dir(rom)
				if siblingDirs[d] == nil {
					siblingDirs[d] = map[string]int{}
				}
				siblingDirs[d][filepath.Dir(p)]++
			}
		}
	}
	plan.Roms = len(roms)

	listings := map[string]map[string]string{}
	listDir := func(d string) map[string]string {
		if m, ok := listings[d]; ok {
			return m
		}
		m := map[string]string{}
		if ents, err := os.ReadDir(d); err == nil {
			for _, e := range ents {
				if !e.IsDir() {
					m[strings.ToLower(e.Name())] = e.Name()
				}
			}
		}
		listings[d] = m
		return m
	}
	// Папка прошивки для новых сохранений: самая частая у соседей. / The siblings' usual folder.
	targetDir := func(romDir string) string {
		best, bestN := "", 0
		for d, n := range siblingDirs[romDir] {
			if n > bestN || (n == bestN && d < best) {
				best, bestN = d, n
			}
		}
		return best
	}

	n := 0
	for _, l := range roms {
		romDir := filepath.Dir(l.rom)
		stem := stemOf(filepath.Base(l.rom))
		rel, _ := filepath.Rel(root, l.rom)
		if rel == "" || strings.HasPrefix(rel, "..") {
			rel, _ = filepath.Rel(mapDir, l.rom)
		}
		rel = filepath.ToSlash(rel)
		names := listDir(romDir)
		for _, sfx := range suffixes {
			it := SavePlanItem{Rom: rel, Suffix: sfx, libDir: l.libDir, libBase: l.libBase}
			it.LibPath = filepath.Join(l.libDir, l.libBase+sfx)
			libSt, err := os.Stat(it.LibPath)
			hasLib := err == nil && libSt.Mode().IsRegular()

			var devSt os.FileInfo
			if real, ok := names[strings.ToLower(stem+sfx)]; ok {
				it.DevPath = filepath.Join(romDir, real)
				devSt, _ = os.Stat(it.DevPath)
			}
			if devSt == nil {
				if p, st := newestOf(idx[strings.ToLower(stem+sfx)]); p != "" {
					it.DevPath, devSt, it.DevInSavesDir = p, st, true
				}
			}
			hasDev := devSt != nil && devSt.Mode().IsRegular()
			if !hasLib && !hasDev {
				continue
			}
			if hasLib && libSt.Size() > maxSaveBytes || hasDev && devSt.Size() > maxSaveBytes {
				continue
			}
			if hasLib {
				it.libMod, it.LibTime, it.LibSize = libSt.ModTime(), libSt.ModTime().UnixMilli(), libSt.Size()
			}
			if hasDev {
				it.devMod, it.DevTime, it.DevSize = devSt.ModTime(), devSt.ModTime().UnixMilli(), devSt.Size()
				it.ClockSuspect = clockSuspect(devSt.ModTime(), now)
			}
			switch {
			case hasLib && !hasDev:
				it.Action = SyncToDevice
				if d := targetDir(romDir); d != "" {
					it.DevPath, it.DevInSavesDir = filepath.Join(d, stem+sfx), true
				} else {
					it.DevPath = filepath.Join(romDir, stem+sfx)
				}
			case hasDev && !hasLib:
				it.Action = SyncFromDevice
			default:
				if libSt.Size() == devSt.Size() && sameBytes(it.LibPath, it.DevPath) {
					plan.Same++
					continue
				}
				it.Action = SyncConflict
				if devSt.ModTime().After(libSt.ModTime()) {
					it.Newer = "device"
				} else {
					it.Newer = "library"
				}
			}
			n++
			it.ID = strconv.Itoa(n)
			plan.Items = append(plan.Items, it)
		}
	}
	sort.SliceStable(plan.Items, func(i, j int) bool {
		ri, rj := rankAction(plan.Items[i].Action), rankAction(plan.Items[j].Action)
		if ri != rj {
			return ri < rj
		}
		return strings.ToLower(plan.Items[i].Rom) < strings.ToLower(plan.Items[j].Rom)
	})
	return plan, nil
}

func rankAction(a string) int {
	switch a {
	case SyncConflict:
		return 0
	case SyncFromDevice:
		return 1
	}
	return 2
}

func sameBytes(a, b string) bool {
	x, err := os.ReadFile(a)
	if err != nil {
		return false
	}
	y, err := os.ReadFile(b)
	return err == nil && bytes.Equal(x, y)
}

// unchanged — файл такой же, как при построении плана / the file is as it was at plan time.
func unchanged(p string, size int64, mod time.Time, existed bool) bool {
	st, err := os.Stat(p)
	if !existed {
		return err != nil
	}
	return err == nil && st.Size() == size && st.ModTime().Equal(mod)
}

// ApplyLocalSavePlan применяет план. choices — выбор по ID пункта (по умолчанию ChoiceNewer для
// конфликтов и копирование для односторонних). Файл, изменившийся после плана, пропускается.
// ApplyLocalSavePlan applies the plan. choices maps item IDs to a choice (default: newer for
// conflicts, copy for one-sided items). A file changed after the plan is skipped.
func ApplyLocalSavePlan(plan SavePlan, choices map[string]string, now time.Time) SaveApplyResult {
	var res SaveApplyResult
	fail := func(it SavePlanItem, err error) {
		res.Failed++
		if len(res.Errors) < maxListedErrors {
			res.Errors = append(res.Errors, FileError{Path: it.Rom + " (" + it.Suffix + ")", Code: Classify(err), Message: err.Error()})
		}
	}
	for _, it := range plan.Items {
		choice := choices[it.ID]
		if choice == "" {
			choice = ChoiceNewer
		}
		if choice == ChoiceSkip {
			res.Skipped++
			continue
		}
		hasLib, hasDev := it.Action != SyncFromDevice, it.Action != SyncToDevice
		if !unchanged(it.LibPath, it.LibSize, it.libMod, hasLib) || !unchanged(it.DevPath, it.DevSize, it.devMod, hasDev) {
			res.Changed++
			continue
		}
		take := ""
		switch it.Action {
		case SyncToDevice:
			take = ChoiceLibrary
		case SyncFromDevice:
			take = ChoiceDevice
		default:
			switch choice {
			case ChoiceLibrary, ChoiceDevice:
				take = choice
			default:
				if it.Newer == "device" {
					take = ChoiceDevice
				} else {
					take = ChoiceLibrary
				}
			}
		}
		// Односторонний пункт с выбором «другой стороны» — нечего брать. / Nothing to take.
		if (it.Action == SyncToDevice && choice == ChoiceDevice) || (it.Action == SyncFromDevice && choice == ChoiceLibrary) {
			res.Skipped++
			continue
		}
		var err error
		if take == ChoiceLibrary {
			err = libToDevice(it, hasDev, now)
			if err == nil {
				res.ToDevice++
			}
		} else {
			err = deviceToLib(it, now)
			if err == nil {
				res.FromDevice++
			}
		}
		if err != nil {
			fail(it, err)
		}
	}
	return res
}

func libToDevice(it SavePlanItem, hasDev bool, now time.Time) error {
	data, err := os.ReadFile(it.LibPath)
	if err != nil {
		return err
	}
	if hasDev {
		// Версия с устройства уходит в историю библиотеки. / The device version goes to history.
		old, err := os.ReadFile(it.DevPath)
		if err != nil {
			return err
		}
		if _, err := aegiscore.BackupBytesToHistory(it.libDir, it.libBase, it.Suffix, old, it.devMod, now); err != nil {
			return err
		}
	}
	if err := os.MkdirAll(filepath.Dir(it.DevPath), 0o755); err != nil {
		return err
	}
	return writeLocal(it.DevPath, data, it.libMod)
}

func deviceToLib(it SavePlanItem, now time.Time) error {
	data, err := os.ReadFile(it.DevPath)
	if err != nil {
		return err
	}
	if _, _, err := aegiscore.WriteSaveBytes(it.libDir, it.libBase, it.Suffix, data, now); err != nil {
		return err
	}
	if !it.devMod.IsZero() {
		_ = os.Chtimes(it.LibPath, it.devMod, it.devMod)
	}
	return nil
}

// PlanSummary — короткая строка для журнала / a short line for the log.
func (p SavePlan) PlanSummary() string {
	var to, from, conf int
	for _, it := range p.Items {
		switch it.Action {
		case SyncToDevice:
			to++
		case SyncFromDevice:
			from++
		default:
			conf++
		}
	}
	return fmt.Sprintf("to device %d, to library %d, conflicts %d, same %d", to, from, conf, p.Same)
}
