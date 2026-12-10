// Тексты запуска игры во внешнем эмуляторе. Отдельный файл, чтобы не конфликтовать с параллельными ветками.
// External emulator launch strings. Kept apart to avoid merge conflicts.

type Dict = Record<string, string>;

const EN: Dict = {
  'gl.title': 'Could not start the game',
  'gl.emuMissing': 'No emulator for {console} was found on this computer. Point to it in Emulators & BIOS and mark it ★ for this console.',
  'gl.romMissing': 'The game file is not at the database path. The file may have been moved or the library folder is on another drive.',
  'gl.romTried': 'Looked here:',
  'gl.biosMissing': '{emu} cannot start {console} games without a BIOS, and there is none: neither in the emulator folder nor in the BIOS section of AegisROM.',
  'gl.biosWhere': 'The emulator looks for it here: {dir}',
  'gl.biosHint': 'Add your BIOS dump in Emulators & BIOS → BIOS. On the next start AegisROM copies it into the emulator folder itself.',
  'gl.startFailed': 'The emulator did not start: {err}',
  'gl.openEmus': 'Open Emulators & BIOS',
  'gl.openBios': 'Open BIOS',
  'gl.runAnyway': 'Start anyway',
  'gl.pickFile': 'Point to the file…',
  'gl.close': 'Close',
  'gl.log.biosCopied': '🧩 BIOS copied into the emulator folder: {files}',
  'gl.log.issue': '⚠ Launch of “{title}”: {err}',
  'gl.externalMain': 'Play in {emu}',
  'gl.inWindow': 'Or play right in the AegisROM window',
};

const RU: Dict = {
  'gl.title': 'Игра не запустилась',
  'gl.emuMissing': 'Эмулятор для {console} не найден на этом ПК. Укажите его в «Эмуляторы и BIOS» и отметьте ★ для этой консоли.',
  'gl.romMissing': 'Файла игры нет по пути из базы. Возможно, файл перенесли или папка библиотеки на другом диске.',
  'gl.romTried': 'Где искал:',
  'gl.biosMissing': '{emu} не запускает игры {console} без BIOS, а его нет ни в папке эмулятора, ни в разделе «BIOS» AegisROM.',
  'gl.biosWhere': 'Эмулятор ищет BIOS здесь: {dir}',
  'gl.biosHint': 'Добавьте дамп BIOS в «Эмуляторы и BIOS» → «BIOS». При следующем запуске AegisROM сам скопирует его в папку эмулятора.',
  'gl.startFailed': 'Эмулятор не запустился: {err}',
  'gl.openEmus': 'Открыть «Эмуляторы и BIOS»',
  'gl.openBios': 'Открыть BIOS',
  'gl.runAnyway': 'Запустить всё равно',
  'gl.pickFile': 'Указать файл…',
  'gl.close': 'Закрыть',
  'gl.log.biosCopied': '🧩 BIOS скопирован в папку эмулятора: {files}',
  'gl.log.issue': '⚠ Запуск «{title}»: {err}',
  'gl.externalMain': 'Играть в {emu}',
  'gl.inWindow': 'Или играть прямо в окне AegisROM',
};

export const GAME_LAUNCH_STRINGS: Record<string, Dict> = { en: EN, ru: RU };
