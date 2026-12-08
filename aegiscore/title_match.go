package aegiscore

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"
)

// Нормализация названий для поиска медиа (Libretro, архив видео).
//
// Раньше поиск по словам терял цифры из одной буквы и не знал римских номеров: «Final Fantasy 7 Disc 1»
// находил «Final Fantasy V», «Crash Bandicoot 2» — первую часть. Номер диска без скобок («- Disc 1»,
// «CD1») попадал в ключ сравнения, и точное совпадение не срабатывало.
//
// Title normalization for media search (Libretro, video archive).
//
// Word search used to drop one-character digits and ignore Roman numerals: "Final Fantasy 7 Disc 1"
// matched "Final Fantasy V", "Crash Bandicoot 2" matched the first game. A disc number without
// brackets ("- Disc 1", "CD1") stayed in the comparison key, so the exact match failed.

var discWordRegex = regexp.MustCompile(`^(disc|disk|cd|диск)\d{1,2}$`)

// stripDiscWords убирает «disc 1», «cd 2», «disc1» из слов названия (если после этого что-то остаётся).
// stripDiscWords drops "disc 1", "cd 2", "disc1" from title words (if anything is left).
func stripDiscWords(words []string) []string {
	out := make([]string, 0, len(words))
	for i := 0; i < len(words); i++ {
		w := words[i]
		if discWordRegex.MatchString(w) {
			continue
		}
		if (w == "disc" || w == "disk" || w == "cd" || w == "диск") && i+1 < len(words) && isSmallNumber(words[i+1]) {
			i++
			continue
		}
		out = append(out, w)
	}
	if len(out) == 0 {
		return words
	}
	return out
}

func isSmallNumber(w string) bool {
	if w == "" || len(w) > 2 {
		return false
	}
	for _, r := range w {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func titleWords(s string) []string {
	return strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
}

// matchTokens — слова для нечёткого поиска медиа: римские II–XX → цифры, цифры из одной буквы
// сохраняются, номер диска и служебные слова убраны.
// matchTokens: words for fuzzy media search: Roman II–XX → digits, single digits kept, disc number
// and filler words removed.
func matchTokens(s string) map[string]bool {
	words := titleWords(s)
	for i, w := range words {
		if d, ok := romanKeyNumbers[w]; ok {
			words[i] = d
		}
	}
	words = stripDiscWords(words)
	res := make(map[string]bool, len(words))
	for _, w := range words {
		if w == "the" || w == "and" || w == "version" || w == "of" || w == "a" {
			continue
		}
		if len([]rune(w)) < 2 && !isSmallNumber(w) {
			continue
		}
		res[w] = true
	}
	return res
}

// titleNumbers — номера частей в словах («2», «7», «99»). / Part numbers among the words.
func titleNumbers(tokens map[string]bool) map[string]bool {
	out := map[string]bool{}
	for t := range tokens {
		if t[0] >= '0' && t[0] <= '9' {
			allDigits := true
			for _, r := range t {
				if r < '0' || r > '9' {
					allDigits = false
					break
				}
			}
			if allDigits {
				out[t] = true
			}
		}
	}
	return out
}

// sameNumbers: номера частей должны совпасть, иначе это другая игра серии («Tekken 2» ≠ «Tekken 3»).
// sameNumbers: part numbers must match, otherwise it is another game of the series.
func sameNumbers(a, b map[string]bool) bool {
	if len(a) != len(b) {
		return false
	}
	for k := range a {
		if !b[k] {
			return false
		}
	}
	return true
}

// Не основная игра: демо, пробник, бета. Такие картинки берём, только если другой нет.
// Not the main game: demo, sampler, beta. Their images are used only when nothing else fits.
var sideReleaseRegex = regexp.MustCompile(`(?i)\((?:[^)]*\b)?(demo|sampler|preview|previews|beta|proto|prototype|kiosk|trial|taikenban|sample)\b[^)]*\)`)

func isSideRelease(name string) bool {
	return sideReleaseRegex.MatchString(name)
}

var discTagRegex = regexp.MustCompile(`(?i)\b(?:disc|disk|cd)\s*(\d{1,2})\b`)

// discNumber — номер диска из имени файла рома («(Disc 2)», «CD2»), 0 — не указан.
// discNumber: the disc number in a ROM file name ("(Disc 2)", "CD2"); 0 when absent.
func discNumber(name string) string {
	m := discTagRegex.FindStringSubmatch(name)
	if len(m) < 2 {
		return ""
	}
	return strings.TrimLeft(m[1], "0")
}

// Сокращения серий — копия src/utils/titleAliases.ts (держать в паре). Нужна, когда название пришло
// из скана Go («FF7», «FFVII»): клиент раскрывает их сам, а Go-скан — нет.
// Series abbreviations, a copy of src/utils/titleAliases.ts (keep in sync). Used when the title comes
// from the Go scan ("FF7", "FFVII"): the client expands them itself, the Go scan does not.
type titleAlias struct {
	abbr, full  string
	roman, bare bool
}

var titleAliases = []titleAlias{
	{abbr: "fft", full: "Final Fantasy Tactics", bare: true},
	{abbr: "ff", full: "Final Fantasy", roman: true},
	{abbr: "dq", full: "Dragon Quest", roman: true},
	{abbr: "mgs", full: "Metal Gear Solid", bare: true},
	{abbr: "smb", full: "Super Mario Bros."},
	{abbr: "sf", full: "Street Fighter", roman: true},
	{abbr: "re", full: "Resident Evil"},
	{abbr: "gta", full: "Grand Theft Auto", bare: true},
	{abbr: "mk", full: "Mortal Kombat"},
	{abbr: "ctr", full: "Crash Team Racing", bare: true},
	{abbr: "sotn", full: "Castlevania: Symphony of the Night", bare: true},
	{abbr: "loz", full: "The Legend of Zelda", bare: true},
	{abbr: "tmnt", full: "Teenage Mutant Ninja Turtles", bare: true},
}

var romanOf = []string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"}

var (
	aliasHeadRegex  = regexp.MustCompile(`^(\s*)([A-Za-z]{2,4})[\s_.-]*(\d{1,2}|[IVXivx]{1,5})?($|[\s_.,:;()\[\]-].*$)`)
	aliasGluedRegex = regexp.MustCompile(`^(\s*)([A-Za-z]{2,3}?)([IVXivx]{1,5})($|[\s_.,:;()\[\]-].*$)`)
)

func partNumberOf(raw string) int {
	if isSmallNumber(raw) {
		n := 0
		for _, r := range raw {
			n = n*10 + int(r-'0')
		}
		if n >= 1 && n <= 20 {
			return n
		}
		return 0
	}
	switch strings.ToLower(raw) {
	case "i":
		return 1
	case "v":
		return 5
	case "x":
		return 10
	}
	if d, ok := romanKeyNumbers[strings.ToLower(raw)]; ok {
		return partNumberOf(d)
	}
	return 0
}

func findAlias(abbr string) *titleAlias {
	for i := range titleAliases {
		if titleAliases[i].abbr == strings.ToLower(abbr) {
			return &titleAliases[i]
		}
	}
	return nil
}

// ExpandTitleAbbreviations: «FFVII» → «Final Fantasy VII», «FF 7» → «Final Fantasy VII», «MGS» → «Metal Gear Solid».
func ExpandTitleAbbreviations(title string) string {
	m := aliasHeadRegex.FindStringSubmatch(title)
	if m != nil {
		lead, word, numRaw, rest := m[1], m[2], m[3], m[4]
		if a := findAlias(word); a != nil {
			if numRaw == "" {
				if a.bare {
					return lead + a.full + title[len(lead)+len(word):]
				}
				return title
			}
			n := partNumberOf(numRaw)
			if n == 0 {
				return title
			}
			num := fmt.Sprint(n)
			if a.roman {
				num = romanOf[n]
			}
			return lead + a.full + " " + num + rest
		}
	}
	g := aliasGluedRegex.FindStringSubmatch(title)
	if g == nil {
		return title
	}
	a := findAlias(g[2])
	n := partNumberOf(g[3])
	if a == nil || !a.roman || a.abbr == "sf" || n == 0 {
		return title
	}
	return g[1] + a.full + " " + romanOf[n] + g[4]
}
