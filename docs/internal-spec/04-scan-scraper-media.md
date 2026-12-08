# 4. Сканирование, скраппер, медиа

## 4.1. Сканирование (`scanDirectoryHandleRecursively`, `App.tsx`)

**Откуда:** выбранная папка; корень единой папки → `roms/` (`scanRootFor`), плюс обход `media/` единой папки.

**Обход:**
- Пропускаются: папки с точкой, папки BIOS (`isBiosDirName`: слово bios отдельно), в единой папке служебные (`media`, `base`, `bios`…), `_duplicates_1g1r`, `_baddumps_junk`, `_quarantine_1g1r_clones`, `System Volume Information`, `$RECYCLE.BIN`.
- Папки медиа (`media`, `downloaded_media`, `images`, `videos`, `marquees`, `snap`, `boxart`, фантомные и т. п.) обходятся как медиа до глубины 6.
- Файлы: ром — по расширению (`EXT_TO_DEFAULT_CONSOLE`) или `.sh` со словом `port` в пути; сохранения (`.srm`, `.sav`, `.state`…) — только счёт; патчи — только внутри `patch/`; картинки/видео — в индекс медиа; `.pdf` — мануалы. `gamelist.xml` каждой папки читается для названий.

**Разбор:** `.cue` и дорожки склеиваются (`pairDiscCueAndTrackFiles`); по 4 рома одновременно (`runPool`); CRC в своём окне считает Go с диска с кешем (`/api/native/vfs/crc`). Названия из заголовков ромов и gamelist; BIOS-файлы (по базе libretro) в игры не попадают. Медиа рома подбирается по иерархии папок (`src/utils/scanMediaIndex.ts`). Патчи из `patch/` связываются с ромами, хаки распознаются (`src/utils/romHacks.ts`).

**Дубли при скане:** `deduplicateAcrossSubfolders` по приоритету регионов помечает победителей `verified`, остальные — дубли/плохие дампы. ⚠ В базу (`syncScannedRomsIntoDb`) попадают **только `verified`**: дубли в базе не видны, пока не отключён отбор.

**Режимы:** `replace` (Полное сканирование, скан флешки, после «Отменить») — база папки заменяется; `append` (Добавить папку) — добавление; при «авто-многодиск» многодисковые игры из добавляемой папки копируются в папку библиотеки с `.m3u` и `gamelist.xml` (⚠ запись во время «скана»).

**Обогащение после скана** (`autoEnrichMediaFromBatchScraper`): для **первых 250** ромов запрос `POST /api/r36s/scrape-batch`; найденные ссылки Libretro (боксарт, скриншот, логотип, видео) записываются в строки базы как URL. Файлы не скачиваются. Если локальной картинки нет, база показывает картинку из сети. ⚠ Без сети/для остальных — ссылка-догадка `thumbnails.libretro.com/<система>/Named_Boxarts/<название>.png` в `syncScannedRomsIntoDb`.

**Жанр и год** при скане — `inferGenreAndYear` по названию; неизвестное — «неизвестно» (QA B6).

**Пишет:** только файл библиотеки (через `db_scanned_live`) и состояние. BIOS — не в базу.

## 4.2. Скраппер

Код: `handleScrapeLibraryMedia` → `handleScrapeR36SMedia` (`App.tsx`), `src/utils/scrapeOptions.ts`, `scrapeSources.ts`, `scrapePlan.ts`, `scrapeReport.ts`, `scrapeWriteStats.ts`, `localMediaIndex.ts`, `mediaVersions.ts`, `mediaPlaceholderDetector.ts`; Go `aegiscore/scraper.go`, `aegisapi/screenscraper.go`, `aegisapi/scrape_misses.go`.

**Окно запуска:** область, типы медиа (боксарт, скриншот, логотип, видео), «повторить промахи прошлого раза» (по умолчанию нет), «искать варианты лучше» (по умолчанию нет), источники и порядок.

**Источники** (по умолчанию: порядок Libretro → ScreenScraper → папка, включены Libretro и ScreenScraper, переход к следующему вкл.):
- `local` — папка Skraper/ES-DE/Batocera: gamelist.xml и медиа-папки, симлинки libretro-thumbnails проходятся до картинки. Плюс «доп. медиа» (фоны, карты, мануалы) из папки Skraper → `mediaWriteDirFor`.
- `libretro` — индекс libretro-thumbnails (кеш списков в `appDir/cache/libretro-thumbs`), точное и нечёткое совпадение названия.
- `screenscraper` — по CRC, имени и размеру; нужен логин.

**Решения по слотам:** рабочий файл не трогается (если не включено «варианты лучше»); медиа, на которое ссылается gamelist.xml, считается рабочим; заглушки (≤ 4 КБ, `MIN_REAL_IMAGE_BYTES = 4096`; одинаковая картинка у многих игр) считаются пустыми и перекачиваются; ромы без медиа в прошлый раз пропускаются (`/api/scrape/misses`).

**Куда пишет:** `mediaWriteDirFor(папка рома)`; ром вне `roms/` единой папки — пропуск с записью в журнал.
- Картинки — через версии (`offerMediaVersion`): основной файл `boxes/<имя рома>.png`, `screenshot/<имя>.png`, `wheels/<имя>.png`; версии V1…V6 (`MAX_VERSIONS = 6`) в `base/media-versions/<путь>` (единая папка) или `<консоль>/.aegis-media/` (отдельные). Замена основной — только если новая лучше на 20 баллов (`AUTO_REPLACE_MARGIN`); выбор пользователя не меняется.
- Видео — `videos/<имя рома>.mp4` напрямую.
- Отчёт: найдено / записано / почему не записано, по причинам промахов.

**Кто ещё вызывает скраппер:** «Раскладка по папкам» при «скраппер после раскладки» (по умолчанию вкл.), Редактор «Скраппер для отмеченных», «Скачать медиа» у рома. ⚠ Без окна запуска берутся старые типы и последние выбранные источники.

## 4.3. Раскладка медиа базы

- Папка = вид, имя = имя рома, как у Skraper (`KIND_DIR`, `src/utils/gameMediaKinds.ts`): `boxes`, `box3d`, `boxback`, `images` (основное/микс), `screenshot`, `titlescreens`, `wheels` (логотип), `screenmarquee`, `steamgrid`, `fanart`, `support`, `supporttexture`, `maps`, `bezels`, `videos`, `manuals`, `tipsandtricks`. Вторая карта — `maps/<ром>-map2.png`.
- Где папка медиа — 01, раздел 1.3.
- Старая раскладка (`images/<ром>-image.png`, `-thumb`, `marquees/<ром>-marquee.png`, `videos/<ром>-video.mp4`) читается; «Упорядочить медиа» возвращает её в папки видов.
- ❗ Устаревшие описания в шапках файлов: `setupCarry.ts` («имена как у скраппера: `<имя>-image.png`»), `mediaNormalize.ts` («переезжают в раскладку проекта images/<ром>-image»), `localMediaIndex.ts` («копируются в images/, marquees/, videos/ рядом с ромами»), `mediaVersions.ts` («`.aegis-media` в папке консоли» — в единой папке это `base/media-versions`). Код уже по новой схеме, комментарии нет.

## 4.4. «Упорядочить медиа» и дубли (`MediaTidyModal.tsx`)

Одно окно, две фоновые операции.

**Упорядочить** (`src/utils/mediaNormalize.ts`, `mediaTidyRun.ts`): только из выбранной папки. План: каждый файл → вид → `mediaTargetForSource` (внутри базы — её папка медиа, вне базы — папка консоли базы по схеме; консоль не понять — пропуск, список в окне). Применение копирует/переносит на диске через Go, одинаковые копии можно удалить, опустевшие `media/*` убираются. `gamelist.xml` правится, только если медиа лежит в папке ромов. Слитые раньше файлы (`images/<ром>-thumb.png`) возвращаются в папки видов.

**Дубли медиа** (`src/utils/mediaDedup.ts`, `mediaDedupRun.ts`): 1G1R для медиа. У игры на каждый вид остаётся копия «на своём месте» (`mediaMirrorDirFor` + `gameMediaTargetPath`); остальные одинаковые (размер, затем байты через `/api/native/vfs/same`) — в план. Другие версии того же вида и файлы не из базы — только по галочке. Последняя копия вида у игры без своего места остаётся. Удаление — в корзину, после подтверждения.

## 4.5. `gamelist.xml`

- Чтение: `src/utils/gamelistXml.ts` (сохраняет медиа, описание и поля чужих записей).
- Запись в библиотеке: `writeGamelistXmlToHandle` (`App.tsx`). Вызовы: раскладка, 1G1R, многодиск, буфер, мастер, перенос хаков, «Добавить папку» с авто-многодиском, Редактор. Перед первой перезаписью — `gamelist_factory_backup.xml`. Ручная правка Редактора важнее всего.
- ⚠ Поиск медиа для записи — относительно папки рома: `images/`, `downloaded_images/`, `boxart/`, `snap/`, `media/images`, `media/box2dfront`, `media/thumbnails`, `media/mixrbv2`, `media/screenshot`; логотипы `marquees/`, `media/marquee(s)`, `media/wheel(s)`; видео `videos/`, `media/video(s)`. **Нет** `media/boxes` и папки медиа единой папки (`<корень>/media/…`). По коду обложки, скачанные скраппером после PR #149, в такой `gamelist.xml` не попадут. ❗ 99-issues №4.
- Выгрузка сборки пишет свой `gamelist.xml` (05).

## 4.6. Описание игры, достижения, саундтрек

- Описание/платформы/серия: Wikidata/Wikipedia без ключа, по запросу при выборе игры, кеш localStorage (`src/utils/gameInfo.ts`).
- RetroAchievements и Hasheous, плеер саундтрека: [achievements-ost.md](../achievements-ost.md), `aegisapi/achievements.go`, `aegisapi/ost.go`.
