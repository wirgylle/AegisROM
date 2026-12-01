# Обновление записанной сборки / Updating a written build

Код: `src/utils/buildUpdate.ts` (сравнение, план, слияние), `src/components/BuildUpdateModal.tsx` (окно), `scanBuildForUpdate` и `applyBuildUpdate` в `src/components/SmartBuildsAndConverterTab.tsx`. Запись идёт тем же конвейером, что и выгрузка (`handleRunBuildExportAndConversion` с параметром `update`, см. [build-export.md](build-export.md)). Тесты: `src/utils/buildUpdate.test.ts`. Скриншоты: `scripts/build-update-screenshots.cjs`.

## RU

Сценарий: сборка уже записана на флешку, потом в библиотеке что-то поменялось (скраппер добавил описания и медиа, ром заменили переводом, появились новые ромы). Раньше были только «Синхронизировать с Библиотекой» (видела лишь смену версии рома) и полная повторная выгрузка.

Сборки → «4. Мои сборки» → **«Обновить из библиотеки»**:

1. Выбрать папку сборки на флешке (ту, куда сборка записывалась). Окно читает её, ничего не пишет.
2. План по группам, у каждой строки причина:
   - **Новые в библиотеке**: игры консолей сборки, которых не было в библиотеке при записи. Галочки стоят.
   - **В библиотеке другая версия или имя**: другой регион, CRC, исходный файл или имя в сборке. Ром пишется заново; старый файл (у `.cue` вместе с дорожками, у мультидиска вся папка игры) удаляется только после записи нового, его запись из `gamelist.xml` убирается.
   - **Нет на флешке**: игра в сборке есть, файла нет. Пишется заново.
   - **Медиа и описание**: ром не трогаем. Сравниваются поля `gamelist.xml` (название, описание, рейтинг, дата, разработчик, издатель, жанр, игроки) и медиа (нет на флешке, другой размер, нет ссылки в `gamelist.xml`). Пишутся только изменившиеся файлы и запись игры.
   - **Нет в сборке**: игры, которые были в библиотеке и раньше, но в сборку не вошли. Галочек нет.
   - **Больше нет в библиотеке**: только показ, на флешке ничего не удаляется.
3. «Применить» пишет только отмеченное. Чего нет в библиотеке (поле или медиа), остаётся как было в записи на флешке. Записи чужих игр в `gamelist.xml` не трогаются. Сохранённая сборка и `aegisrom_build_manifest.json` обновляются: заменённые игры на своих местах, новые в конце.

Подробности:
- Виды медиа и `gamelist.xml` берутся из параметров выгрузки (окно «Создать иерархию…»).
- Игра сборки ищется в библиотеке по id, затем по исходному файлу, затем по названию и консоли (русская версия в приоритете).
- Новизна: при выгрузке и обновлении в сборке запоминается список игр библиотеки по её консолям (`knownLibraryIds`). У сборок, записанных до этой версии, списка нет: все не вошедшие игры идут в «Нет в сборке» без галочек. После первого обновления новые ромы определяются.
- Ром, которого нет в сеансе (база открыта без скана), записать нельзя: строка показывается без галочки с подсказкой открыть папку библиотеки. Медиа и описание для таких игр обновляются.
- Если в выбранной папке не нашлось ни одной игры сборки, окно предупреждает, что папка, скорее всего, не та.
- BIOS при обновлении не копируются (это делает обычная выгрузка).

Ограничения:
- Медиа старого имени после переименования игры остаются в папках медиа (на них больше никто не ссылается). Удалять их не стал: если у новой версии нет своей картинки, ссылка на старую сохраняется.
- Медиа сравниваются по наличию и размеру: другая картинка того же размера в байтах не заметится.
- Проверено на тестовой «флешке» в браузере (OPFS) сквозным прогоном: выгрузка → изменение библиотеки → план → применение → повторная проверка «обновлять нечего». На реальной флешке и в нативном окне не проверено.

## EN

Builds → "4. My builds" → **"Update from library"**: pick the build folder on the card; AegisROM reads it (writes nothing), compares it with the library and shows a plan: new library ROMs for the build's consoles (ticked), other edition or name (ROM rewritten, the old file and its `gamelist.xml` entry removed only after the new one is written), missing on the card (rewritten), media and description (ROM untouched, only changed media files and the game's `gamelist.xml` entry), not in the build (unticked), no longer in the library (shown only). "Apply" writes only the ticked items through the regular export pipeline. Whatever the library lacks is kept from the card's entry; other games' entries are kept. The saved build and the manifest are updated in place.

New ROMs are told apart by the list of library games stored with the build at export/update time (`knownLibraryIds`); builds written by older versions have none, so all candidates are unticked until the first update. Media kinds and `gamelist.xml` follow the export settings. Not tested on a real card or in the native window.
