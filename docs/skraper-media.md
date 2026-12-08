# Медиа Skraper / Skraper media

## RU

Skraper 1.4.x кладёт медиа в `<консоль>/media/<папка>/<ром>.<расш>`. Словарь папок и видов — `src/utils/gameMediaKinds.ts` (Go: `aegisapi/gamemedia.go`).

Раскладка базы (решение Valentin, 2026-12-08): **папка = вид, имя файла = имя рома**, как у Skraper. Ничего не сливается
в одну папку и не переименовывается суффиксами; слияние в `images/`/`marquees/` с суффиксами делает только выгрузка
сборки под устройство (`src/utils/buildMedia.ts`). Куда пишут скраппер, «Разбор доп. файлов», перенос в мастере и
«Добавить медиа» у рома — `gameMediaTargetPath` / `KIND_DIR`:

| Вид | Папка базы | Пример |
|---|---|---|
| обложка | `boxes/` | `boxes/<ром>.png` |
| основное изображение (микс) | `images/` | `images/<ром>.png` |
| скриншот / титульный экран | `screenshot/` / `titlescreens/` | `screenshot/<ром>.png` |
| логотип / маркиза | `wheels/` / `screenmarquee/` | `wheels/<ром>.png` |
| фон, Steam grid, картридж, его скан | `fanart/`, `steamgrid/`, `support/`, `supporttexture/` | `fanart/<ром>.jpg` |
| карты | `maps/` | `maps/<ром>.png`, вторая и дальше — `maps/<ром>-map2.png` |
| советы, мануал, видео | `tipsandtricks/`, `manuals/`, `videos/` | `videos/<ром>.mp4` |

Папки Skraper с другими именами (`box2dfront`, `wheel`, `covers`…) остаются как есть: «Упорядочить медиа» их не
переименовывает. Хеш Skraper « <md5>» в имени читается всеми инструментами.

«Упорядочить медиа» переносит папки видов из выбранной папки в папку медиа базы без переименования и **возвращает
файлы, слитые раньше** (до PR #149) в `images/`, `marquees/`, `videos/` с суффиксами: `images/<ром>-map.png` →
`maps/<ром>.png`, `-image` → `boxes/`, `-thumb` → `screenshot/`, `-marquee` → `wheels/` (или уже существующая `wheel/`),
`videos/<ром>-video.mp4` → `videos/<ром>.mp4`. Если в папке вида уже другой файл — конфликт, остаются оба; одинаковая
копия удаляется только по галочке. Файл при переносе никогда не затирается.

- «Упорядочить медиа» (Инструменты → Библиотека) работает в фоне: окно можно закрыть, прогресс и «Остановить» видны в плашке слева внизу. Одинаковые файлы сравниваются кусками по 1 МБ.
- Карточка игры показывает «Медиа игры»: вкладки по видам, миниатюры, просмотр картинок, видео, PDF и текста. В браузере файлы берутся через доступ к папке, в десктопе — `GET /api/native/fs/game-media`.
- Фильтр «Медиа» в Библиотеке: «Без обложки» и «Есть: <вид>». Виды фона, карт и т. п. появляются после «Найти медиа в папках» или при открытии игры.
- Фон, карты, носитель, маркиза, Steam grid и советы никогда не становятся обложкой.

## EN

Skraper 1.4.x stores media in `<console>/media/<folder>/<rom>.<ext>`. The folder → kind dictionary lives in `src/utils/gameMediaKinds.ts` (Go: `aegisapi/gamemedia.go`); the library layout is **folder = kind, file name = ROM name**, like Skraper (`KIND_DIR`, `gameMediaTargetPath`). Nothing is merged or renamed with suffixes in the library; only the build export does that for devices. "Tidy media" moves kind folders as they are and returns files merged earlier (before PR #149) into `images/`, `marquees/`, `videos/` with suffixes back to their kind folders (`images/<rom>-map.png` → `maps/<rom>.png`). A different file already there is a conflict and both stay; nothing is ever overwritten.

- "Tidy media" (Tools → Library) runs in the background: the window can be closed, progress and Stop stay in a bottom-left panel. Identical files are compared in 1 MB chunks.
- The game card shows "Game media": kind tabs, thumbnails, an image viewer, video, PDF and text. In a browser files come through folder access, on desktop through `GET /api/native/fs/game-media`.
- The Library "Media" filter: "No cover" and "Has: <kind>". Fan art, maps etc. appear after "Find media in folders" or when a game is opened.
- Fan art, maps, cartridge, marquee, Steam grid and tips never become a cover.
