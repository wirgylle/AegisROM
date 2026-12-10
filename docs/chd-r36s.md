# CHD для R36S и проверка ромов / CHD for R36S and the ROM check

## RU

### Почему CHD из конвертера не открывались на R36S

1. **ISO с секторами по 2048 байт (PS1).** `chdman createcd` пишет такой образ как дорожку `MODE1` без сырых секторов.
   PCSX ReARMed, основное ядро PS1 на R36S (ArkOS/dArkOS), читает из CHD сырые кадры по 2352 байта
   (`libpcsxcore/cdriso.c`, `cdread_chd`) и такой диск не запускает. DuckStation на ПК такой CHD читает, поэтому на компьютере всё работало.
   Подтверждено по исходникам PCSX ReARMed и по `chdman info`; на самом R36S не проверялось.
2. **.bin без .cue, .img, .ccd, .mdf.** chdman понимает только `.cue`, `.gdi`, `.toc`, `.nrg`, `.iso`. Остальное он читает
   как текстовый `.toc`, находит 0 дорожек и бесконечно крутит `Compressing, -nan%`. Воспроизведено на chdman 0.264.
   В сборке это выглядело как зависание до таймаута.

Причина именно у многодисковых игр (Final Fantasy VII, Digimon World 3) отдельно не найдена: код многодисковой выгрузки
(папка, `(Disc N).chd`, `.m3u`) выглядит правильно. Если исходники этих игр были ISO 2048 или .bin без .cue, это те же причины.
Чтобы узнать точно, прогоните «Проверку ромов» по готовым CHD: она покажет тип дорожки 1.

### Что изменено

- `aegiscore.PrepareCDInput` готовит вход для chdman: `.cue` проверяется (нет трека — понятная ошибка, пути и регистр
  исправляются), `.bin/.img/.iso` получают `.cue`, `.ccd` → `.img`, `.mds` → `.mdf`, 2448 → 2352, а ISO 2048 для PS1
  перестраивается в MODE2/2352 (Form 1, с EDC/ECC).
- Кодеки закреплены: `-c cdlz,cdzl,cdfl` (без Zstandard, который могут не знать старые ядра; это мера предосторожности).
- Готовый CHD читается обратно (`aegiscore.InspectCHD`): пустой или негодный для PS1 CHD — ошибка, а не «готово».
- Замечания конвертера приходят в заголовке `X-Converter-Notes` и пишутся в журнал.
- `POST /api/native/converter/verify` (path, console, deep=1): заголовок и дорожки CHD, `chdman verify`.

ISO 2048 у PS1 сам по себе с потерями: XA-звук и видео (Form 2) в нём не сохранились. Если игра их использует, нужен исходный `.bin/.cue`.

### Проверка ромов (Инструменты)

Файлы на месте и читаются; `.cue/.gdi/.ccd/.mds/.m3u` ссылаются на существующие файлы; размеры кратны секторам;
ZIP/7z/RAR не обрезаны; заголовки NES/GB/GBA/NDS/MD/N64; CHD: обрезан ли, версия, родитель, Zstandard, CD/DVD,
тип дорожки для PS1; многодисковые: каждый диск и нумерация; BIOS по последней проверке раздела Среда → BIOS.
Опция «Полная проверка CHD» запускает `chdman verify`. В окне AegisROM по пути файла, в окне Edge файл копируется
во временную папку (дольше). Отчёт можно сохранить в `.txt`.

Действия (0.6.3), по одной игре и по выбранным:
- **Исправить** — только то, что чинится без оригинала: `.cue` со ссылками на пропавшие файлы (регистр букв или
  переименованные дорожки, если их число однозначно совпадает), `.m3u` (собирается заново из дисков рядом, в том числе
  из подпапки), `.bin` без `.cue` (пишется `.cue` на одну дорожку), CHD старого формата / с Zstandard / PS1 без сырых
  секторов / PS1 как DVD (`chdman extractcd|extractdvd` → `createcd`, только в окне AegisROM). Обрезанные файлы, битые
  архивы и контрольные суммы не чинятся, кнопки нет.
- **Удалить** — сам файл, дорожки `.cue` и диски многодисковой игры. В окне AegisROM в корзину Windows, в окне Edge
  насовсем (браузер корзины не знает), с подтверждением.
- **Открыть в папке** — Проводник с выделенным файлом (окно AegisROM). Если файла нет, открывается ближайшая папка.

Маршруты: `POST /api/native/romcheck/reveal|trash|rebuild-chd` (`aegisapi/romcheck_actions.go`), пути только внутри
выбранных папок (`ResolveVFSPath`).

### PS2 на R36S (ArkOS4Clone 20261126)

Прошивка ArkOS4Clone 20261126 добавила PS2 на эмуляторе ARMSX2 (сборка PCSX2 для ARM). По её `es_systems.cfg`:
игры в `/roms/ps2` (`EASYROMS/ps2`), расширения `.iso .chd .bin .elf .7z .zip`; BIOS в `/roms/bios` (релиз-ноты).
ARMSX2, как PCSX2, ищет BIOS по содержимому файла, имя неважно, подпапки не смотрит. Поэтому:

- профиль R36S: PS2 по умолчанию `.chd`, можно `.iso`;
- ISO PS2 (секторы 2048) сжимается `chdman createdvd` (DVD-CHD), CD-игры PS2 (`.bin/.cue`) остаются `createcd`.
  То же для PSP. Решение в Go: `aegiscore.UseCreateDVD`, пакет `.CMD` делает так же (`chdmanVerb`);
- BIOS PS2 копируется в `bios/` плоско, даже если в своей папке BIOS он лежит в `pcsx2/bios/` (`biosDestPathForProfile`);
- «Проверка ромов»: CD-CHD из ISO PS2 даёт предупреждение `chdPs2IsoAsCd`, «Исправить» пересобирает в DVD-CHD.

На устройстве не проверено.

## EN

### Why converted CHDs did not open on the R36S

1. **2048-byte-sector ISO (PS1).** `chdman createcd` stores it as a `MODE1` track without raw sectors. PCSX ReARMed, the main
   PS1 core on R36S (ArkOS/dArkOS), reads raw 2352-byte frames from a CHD (`libpcsxcore/cdriso.c`, `cdread_chd`) and cannot
   boot it. DuckStation on PC reads it, which is why it worked on the computer. Confirmed from the PCSX ReARMed source and
   `chdman info`; not tested on an R36S itself.
2. **.bin without .cue, .img, .ccd, .mdf.** chdman only understands `.cue`, `.gdi`, `.toc`, `.nrg`, `.iso`. Anything else is read as a
   text `.toc`, yields 0 tracks and spins on `Compressing, -nan%` forever. Reproduced with chdman 0.264.

No separate multi-disc cause was found: the multi-disc export (folder, `(Disc N).chd`, `.m3u`) looks right. Run the ROM check
on the finished CHDs to see track 1's type.

### What changed

See the RU list above: `aegiscore.PrepareCDInput`, pinned codecs `cdlz,cdzl,cdfl`, read-back check of the finished CHD,
`X-Converter-Notes`, `POST /api/native/converter/verify`. A PS1 ISO 2048 is lossy by itself (no XA Form 2 audio/video).

### ROM check (Tools)

Files present and readable; `.cue/.gdi/.ccd/.mds/.m3u` targets exist; sizes match sectors; ZIP/7z/RAR not truncated;
NES/GB/GBA/NDS/MD/N64 headers; CHD truncation, version, parent, Zstandard, CD/DVD and PS1 track type; multi-disc numbering;
BIOS from the last Environment → BIOS check. "Full CHD check" runs `chdman verify`: by path in the AegisROM window, in the
Edge window the file is copied to a temp folder first (slower). Report saves as `.txt`.

Actions (0.6.3), per game and on the selected ones:
- **Fix**: only what can be fixed without the original: a `.cue` pointing to missing files (letter case, or renamed tracks
  when their count matches unambiguously), a `.m3u` (rebuilt from discs next to it, also in a subfolder), a `.bin` without
  `.cue` (a one-track `.cue` is written), an old / Zstandard / PS1 cooked / PS1-as-DVD CHD (`chdman extractcd|extractdvd`
  → `createcd`, AegisROM window only). Cut files, broken archives and checksums cannot be fixed: no button.
- **Delete**: the file, its `.cue` tracks and the discs of a multi-disc game. To the Windows Recycle Bin in the AegisROM
  window, permanently in the Edge window (the browser has no Recycle Bin), after a confirmation.
- **Show in folder**: Explorer with the file selected (AegisROM window). A missing file opens the nearest folder.

Routes: `POST /api/native/romcheck/reveal|trash|rebuild-chd` (`aegisapi/romcheck_actions.go`), paths only inside the
picked folders (`ResolveVFSPath`).

### PS2 on the R36S (ArkOS4Clone 20261126)

ArkOS4Clone 20261126 added PS2 with ARMSX2 (a PCSX2 build for ARM). Its `es_systems.cfg`: games in `/roms/ps2`
(`EASYROMS/ps2`), extensions `.iso .chd .bin .elf .7z .zip`; BIOS in `/roms/bios` (release notes). ARMSX2, like PCSX2,
finds the BIOS by content, any name, without subfolders. So: the R36S profile defaults PS2 to `.chd` (`.iso` also offered);
a PS2 ISO (2048-byte sectors) goes through `chdman createdvd`, PS2 CD games (`.bin/.cue`) stay `createcd` (same for PSP;
`aegiscore.UseCreateDVD`, `chdmanVerb` for the `.CMD` pack); the PS2 BIOS is copied flat into `bios/`
(`biosDestPathForProfile`); the ROM check warns `chdPs2IsoAsCd` for a CD CHD made from a PS2 ISO and Fix rebuilds it as DVD.
Not tested on a device.
