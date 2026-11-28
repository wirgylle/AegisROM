# Темы и тулзы / Themes & tools (0.6.4)

**RU** · [EN](#en)

Раздел **Среда → Темы и тулзы**. Отдельно от «Починки флешки»: сначала собираете набор, потом загружаете его на флешку одной кнопкой. Никаких `.cmd` и скриптов, всё делает приложение.

1. Выберите прошивку (для MinUI ещё папку устройства: `tg5040`, `rg35xxplus` и т.д.).
2. **Темы**: «Выбрать темы» открывает каталог (ArkOS/dArkOS — галерея ThemeMaster, Onion — OnionUI/Themes, spruceOS — spruceUI/PyUI-Themes), кнопка «В набор».
3. **Инструменты и приложения**: «В набор» у тех, что можно скачать по постоянной ссылке; у остальных «Как поставить вручную» с шагами и ссылкой на источник.
4. Всё из набора сразу качается в кэш приложения (`<папка данных>/cache/extras`), ход виден в карточке набора.
5. **Загрузить на флешку**: выбираете корень карты (подсказка под кнопкой), приложение раскладывает файлы по папкам прошивки. Если папка или файл уже есть, пункт пропускается и попадает в итог как «уже есть».

Набор хранится в окне (localStorage), скачанные файлы — в кэше приложения. Убрать пункт из набора — удалить и файл из кэша.

## Каталог

Каждая запись взята со страницы автора или из документации прошивки (`source` в `src/utils/extrasCatalog.ts`). Что не подтвердилось, не добавлено.

| Что | Прошивки | Как ставится | Куда | Источник |
|---|---|---|---|---|
| ThemeMaster | ArkOS, dArkOS, ROCKNIX | скачивается (архив репозитория) | `tools/` (ROCKNIX: `roms/ports/`) | [ThemeMaster](https://johnirvine1433.github.io/ThemeMaster/) |
| Background Music Player | ArkOS, dArkOS | скачивается (один `.sh`) + папка `music` | `tools/` | [SjslTech](https://github.com/SjslTech/R36S-Background-Music-Player) |
| PortMaster | ArkOS, dArkOS, ROCKNIX, muOS, KNULLI, AmberELEC | инструкция (обычно уже есть в прошивке) | папка портов | [portmaster.games](https://portmaster.games/installation/installing-portmaster/) |
| Terminal | MinUI (`my355`, `rg35xxplus`, `tg5040`, `tg5050`) | скачивается (`Terminal.pak.zip`) | `Tools/<устройство>/Terminal.pak` | [minui-terminal-pak](https://github.com/josegonzalez/minui-terminal-pak) |
| Syncthing | MinUI (`miyoomini` = Mini Plus, `my282`, `my355`, `rg35xxplus`, `tg5040`, `tg5050`) | скачивается (`Syncthing.pak.zip`) | `Tools/<устройство>/Syncthing.pak` | [minui-syncthing-pak](https://github.com/josegonzalez/minui-syncthing-pak) |
| Grout (клиент RomM) | MinUI | скачивается (`Grout-MinUI.zip`) | `Tools/<устройство>/Grout.pak` | [grout.romm.app](https://grout.romm.app/getting-started/install-minui/) |
| PortMaster для MinUI | MinUI (только TrimUI `tg5040`) | инструкция | `Emus/tg5040/PORTS.pak` | [minui-portmaster](https://github.com/ben16w/minui-portmaster) |
| Speed Test | Onion (Mini Plus) | скачивается (архив репозитория) | `App/SpeedTest` | [miyoo-speedtest](https://github.com/josegonzalez/miyoo-speedtest) |
| Time Quick Fix | Onion 4.2+ (Mini Plus) | скачивается (архив репозитория) | `App/TimeQuickFix` | [time-quick-fix](https://github.com/hotcereal/time-quick-fix) |
| Wthr, ffplay, Easy Logotweak | Onion | инструкция (имя файла в релизе меняется; Logotweak пишет в прошивку) | см. шаги | ссылки в карточках |
| Cloud Saves, Screen Capture Toolkit, Spotify Client, Syncthing, Flip Clock | Onion | инструкция | см. страницу приложения | [Onion: Community apps](https://onionui.github.io/docs/community-apps) |
| Темы Batocera / KNULLI | Batocera, KNULLI | инструкция: UPDATES & DOWNLOADS → THEMES | — | [wiki.batocera.org/themes](https://wiki.batocera.org/themes) |
| Темы muOS | muOS | инструкция: Theme Download на консоли | — | [muos.dev](https://muos.dev/tour/modules/muxthemedown) |
| Темы spruceOS | spruceOS | скачиваются (`.7z` кладётся как есть, spruce распакует сам) | `Themes/` | [PyUI-Themes](https://github.com/spruceUI/PyUI-Themes) |

Не подтверждено и поэтому не добавлено: ручная папка тем Batocera/KNULLI, папка `ARCHIVE` и `.muxthm` для muOS (есть только сообщение на форуме), список приложений для spruceOS и CrossMix, PortMaster для Onion/spruce/CrossMix.

## Как устроено

- Go: `aegisapi/extras.go` — `POST /api/extras/fetch?key=&url=`, `GET /api/extras/status`, `GET|DELETE /api/extras/file`. Скачивает только адреса из списка: темы (как в `themes.go`) и репозитории из `extrasRepos` (архив `codeload …/zip/HEAD`, `releases/latest/download/<файл>`, `raw …/HEAD/<путь>`). Тест каталога проверяет, что каждый адрес из `extrasCatalog.ts` проходит этот список.
- Окно: `src/utils/extrasKit.ts` (набор, кэш, раскладка), `src/components/ConsoleExtrasPanel.tsx`. Папки на карте находятся без учёта регистра, недостающие создаются.
- Права на выполнение (`chmod +x`) на FAT/exFAT не ставятся; прошивки запускают `.sh` с таких разделов и так.
- Скриншоты: `npm run dev:api`, `npx vite --port 5179`, затем `node scripts/extras-screenshots.cjs docs/screenshots ru|en`.

На реальной флешке и с живым скачиванием из GitHub не проверено: в песочнице разработки GitHub-архивы закрыты, скачивание в скриншотах подменено.

---

<a id="en"></a>
**EN**

**Environment → Themes & tools**, separate from SD card repair: first build a kit, then copy it to the card with one button. No `.cmd` files or scripts; the app does it.

1. Pick the firmware (for MinUI also the device folder: `tg5040`, `rg35xxplus`, …).
2. **Themes**: "Choose themes" opens the catalog (ArkOS/dArkOS: the ThemeMaster gallery, Onion: OnionUI/Themes, spruceOS: spruceUI/PyUI-Themes), then "Add to kit".
3. **Tools and apps**: "Add to kit" for those with a stable download; the rest have "Install by hand" with steps and a source link.
4. Everything in the kit is downloaded into the app cache (`<data folder>/cache/extras`) right away; progress shows in the kit card.
5. **Copy to card**: pick the card root (hint under the button) and the app lays the files out into the firmware folders. If a folder or file is already there, the item is skipped and reported as "already on the card".

The table above lists every entry with its source. Not confirmed and therefore left out: the manual Batocera/KNULLI themes folder, muOS `ARCHIVE` / `.muxthm` (only a forum post), app lists for spruceOS and CrossMix, PortMaster for Onion/spruce/CrossMix.

Not tested on a real card or with live GitHub downloads: GitHub archives are closed in the development sandbox, so downloads are faked in the screenshots.
