# Запуск во внешнем эмуляторе / External emulator launch

**RU.** Кнопка «Запуск» в десктопе запускает игру сразу в эмуляторе, отмеченном ★ для консоли в «Эмуляторы и BIOS». Окна «Укажите файл игры» больше нет: файл берётся по пути из базы (`romLocate.ts` → абсолютный путь из Go VFS), в своём окне и в Edge одинаково. Если для консоли есть и встроенное ядро, а ★-эмулятор назначен, главная кнопка — «Играть в …», встроенное ядро — ссылка «Или играть прямо в окне».

**EN.** On desktop, Play starts the game straight in the emulator marked ★ for the console in Emulators & BIOS. The "Select the game file" dialog is gone: the file comes from the database path (`romLocate.ts` → the absolute path from the Go VFS), the same in the native window and in Edge. When a console has a built-in core and a ★ emulator, the main button is "Play in …" and the built-in core becomes the "Or play right in the AegisROM window" link.

Код / Code: `aegisapi/emulaunch.go` (`RunGameLaunch`), `src/utils/emulatorLaunch.ts`, `src/components/GameLaunchIssueDialog.tsx`.

## Команды / Command lines

| Консоль / Console | Эмулятор / Emulator | Команда / Command | BIOS | Источник / Source |
|---|---|---|---|---|
| PS2 | PCSX2 (pcsx2-qt) | `pcsx2-qt -batch -fullscreen -- <rom>` | нужен / required | `pcsx2-qt -help` |
| PS1 | DuckStation | `duckstation-qt -batch -fullscreen -- <rom или .m3u>` | нужен / required | `duckstation-qt -help` |
| PS1, NES, SNES, MD, GB/GBA, N64, DC, PCE, Saturn, аркады | RetroArch + ядро | `retroarch -L <cores/ядро> <rom или .m3u>` | по ядру / per core | `retroarch --help` |
| GC / Wii | Dolphin | `Dolphin -b -e <rom>` | не нужен / optional | Dolphin `--help` |
| PS3 | RPCS3 | `rpcs3 --no-gui <eboot/iso>` | прошивка ставится в RPCS3 / firmware installed in RPCS3 | rpcs3 `--help` |
| Xbox | xemu | `xemu -full-screen -dvd_path <iso>` | в настройках xemu / in xemu settings | xemu docs |
| GBA | mGBA | `mGBA -f <rom>` | необязателен / optional | mGBA `--help` |
| Switch | Ryujinx | `Ryujinx -f <rom>` | ключи в Ryujinx / keys in Ryujinx | Ryujinx `--help` |
| PSP | PPSSPP | `PPSSPPWindows64 <rom>` | не нужен / none | ppsspp.org CLI |
| NDS | melonDS | `melonDS <rom>` | необязателен / optional | — |

Многодисковые / Multi-disc: без выбранного диска эмулятору уходит первый диск; RetroArch и DuckStation получают `.m3u`, если он лежит рядом с дисками. PCSX2 и Dolphin `.m3u` не читают. CHD, CUE, ISO отдаются как есть.
With no disc picked the first disc goes to the emulator; RetroArch and DuckStation get the `.m3u` when it lies next to the discs. PCSX2 and Dolphin do not read `.m3u`. CHD, CUE, ISO are passed as is.

## BIOS

Нужен ли BIOS — по справочнику BIOS (`biosGuide.ts`: запись эмулятора, иначе нужда системы). Где эмулятор ищет BIOS:
Whether a BIOS is needed comes from the BIOS guide (the emulator entry, otherwise the system's need). Where the emulator looks:

- PCSX2: `portable.ini`/`portable.txt` рядом с exe → `<exe>/bios`, иначе `Документы\PCSX2\bios`; переопределение `[Folders] Bios` в `inis/PCSX2.ini`.
- DuckStation: `portable.txt` или `settings.ini` рядом с exe → `<exe>/bios`, иначе `Документы\DuckStation\bios` (если папка есть), иначе `%LOCALAPPDATA%\DuckStation\bios`; переопределение `[BIOS] SearchDirectory`.
- RetroArch: `system_directory` в `retroarch.cfg`, по умолчанию `<RetroArch>/system`; PS2 (LRPS2) — `system/pcsx2/bios/`.

Если в папке эмулятора BIOS нет, а в разделе «BIOS» AegisROM есть проверенный по MD5 файл, он копируется туда (без замены существующих). Если нет нигде — окно «Игра не запустилась» с кнопками «Открыть BIOS» и «Запустить всё равно».
If the emulator folder has no BIOS and the AegisROM BIOS section has an MD5-verified file, it is copied there (never replacing). If there is none anywhere, the "Could not start the game" window offers "Open BIOS" and "Start anyway".

## Ответы / Answers

`emu_missing` — нет эмулятора → «Открыть "Эмуляторы и BIOS"». `rom_missing` — файла нет по пути из базы → список проверенных путей и «Указать файл…» (только по кнопке). `bios_missing` — см. выше. `start_failed` — ошибка процесса.
