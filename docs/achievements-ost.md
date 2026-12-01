# Достижения и саундтрек (0.7.0) / Achievements and soundtrack (0.7.0)

## RetroAchievements

Блок «Достижения» в карточке игры. Кнопка «Проверить RetroAchievements» отвечает, поддерживает ли
**этот файл** достижения. Код: `aegisapi/achievements.go`, `src/utils/achievements.ts`,
`src/components/AchievementsPanel.tsx`.

1. Хеш рома по правилам RetroAchievements (как `rcheevos`, `src/hash/rc_hash_rom.c`):
   NES/FDS без 16-байтного заголовка, SNES и PC Engine без 512-байтного, Atari 7800 и Lynx без
   своих заголовков, N64 приводится к порядку `.z64`, аркады — MD5 имени набора. GB, GBC, GBA,
   Mega Drive, Master System, Game Gear, 32X, Atari 2600 — MD5 всего файла. Больше 64 МБ не
   хешируется. В `.zip` берётся единственный файл. В десктопе хеш считает Go по пути к рому, в
   браузере — фронтенд по файлу сеанса.
2. `https://retroachievements.org/dorequest.php?r=gameid&m=<md5>` — тот же запрос, что делают
   эмуляторы, ключ не нужен. Ответ точный: совместим, несовместим, не проверен, нужен патч
   (виртуальные id RAWeb `VirtualGameIdService`).
3. Если хеш не посчитать (PS1, PSP, NDS и другие диски) или RA его не знает — Hasheous:
   `GET https://hasheous.org/api/v1/Lookup/ByHash/crc/<crc>` по CRC из DAT, id игры
   RetroAchievements из `metadata`. Тогда статус «у игры есть набор» или «нужна другая версия файла»
   (например, у русификатора свой хеш).

Результаты проверок кэшируются на неделю в `<appDir>/cache/achievements-hash.json`, сетевые ошибки
не кэшируются.

Список достижений с прогрессом: `API_GetGameInfoAndUserProgress` Web API. Нужны имя и ключ Web API
(retroachievements.org → Settings → Keys). Хранятся в `<appDir>/retroachievements.json` (0600),
в браузер не отдаются, «Забыть ключ» удаляет файл.

API: `GET|POST|DELETE /api/achievements/config`, `POST /api/achievements/check`
(`{items:[{consoleCode, crc, md5, romFileName, relativePath, libraryPath, sdCardPath}]}`, до 50 за
раз), `GET /api/achievements/game?id=N`.

Не проверено на живых серверах: из облачной песочницы retroachievements.org и hasheous.org закрыты.
Ответы сверены с исходниками RAWeb и Hasheous, тесты идут на заглушках.

## Саундтрек

Блок «Саундтрек» в карточке игры: мини-плеер для локальных файлов, из интернета ничего не
скачивается. Код: `aegisapi/ost.go`, `src/components/OstPlayer.tsx`.

В десктопе Go ищет папки `music/`, `ost/`, `soundtrack/`, `soundtracks/`, `media/music/`,
`media/ost/`, `media/soundtrack/`, `downloaded_media/music/` рядом с ромом и уровнем выше. Подходит
папка или файл с именем рома, папки многодисковой игры или названия игры; регионы, теги и слова
OST / Soundtrack не учитываются («Chrono Trigger (USA).sfc» найдёт `music/Chrono Trigger OST/`).
Внутри папки берутся подпапки дисков (до 2 уровней), треки идут в естественном порядке.
Форматы: mp3, ogg, opus, flac, wav, m4a, aac, webm.

В браузере (и если ничего не нашлось) можно выбрать файлы кнопкой «Выбрать файлы», они живут до
конца сеанса.

API: `GET /api/native/fs/ost?<ром>&title=` → `{folder, tracks:[{n,name,size}]}`,
`GET /api/native/fs/ost/track?<ром>&title=&n=` — файл трека (с Range). Трек отдаётся только по
номеру из того же поиска, путь передать нельзя.

---

**EN.** The game card gets two blocks. *Achievements* checks whether this exact file supports
RetroAchievements: the RA hash (rcheevos rules) goes to `dorequest.php?r=gameid` without a key; for
discs or unknown hashes Hasheous maps the DAT CRC to the RA game id. The list with the user's progress
uses the Web API name and key, stored in `retroachievements.json` and never sent to the browser.
*Soundtrack* plays local audio from `music/`, `ost/`, `soundtrack/` folders next to the ROM (matched by
ROM name, multi-disc folder or title), or files picked by hand. Live RA and Hasheous servers were not
reachable from the sandbox; responses follow the RAWeb and Hasheous sources.
