package aegiscore

import "regexp"

// biosDirRe: папка BIOS — слово bios отдельно («bios», «_bios», «PSX BIOS», «bios (ps1)»), но не «Biosphere».
// biosDirRe: a BIOS folder has "bios" as a separate word ("bios", "_bios", "PSX BIOS"), not "Biosphere".
var biosDirRe = regexp.MustCompile(`(?i)(^|[\s_\-.()\[\]])bios(es)?($|[\s_\-.()\[\]])`)

// IsBiosDirName сообщает, что папка хранит BIOS, а не игры: скан ромов в неё не заходит.
// IsBiosDirName reports a folder that holds BIOS files, not games: the ROM scan skips it.
func IsBiosDirName(name string) bool {
	return biosDirRe.MatchString(name)
}
