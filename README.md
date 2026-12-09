<div align="center">

**English** · [Русский](README.ru.md)

<img src="public/aegisrom-icon.png" alt="AegisROM" width="128" />

# AegisROM

**ROM manager for retro consoles and handhelds.**
Tidies up your collection, removes duplicates, downloads box art and builds a ready-to-use SD card for your console.

[Download](https://github.com/wirgylle/AegisROM/releases) · [User guide](docs/guide.md) · [Features](#features) · [Installation](#installation) · [macOS](#running-on-macos) · [Quick start](#quick-start) · [FAQ](#faq) · [Roadmap](#roadmap)

![Version](https://img.shields.io/badge/version-0.7.4_beta-orange)
![Platform](https://img.shields.io/badge/Windows_11-x64-blue)
![macOS](https://img.shields.io/badge/macOS-beta-lightgrey)
![Languages](https://img.shields.io/badge/UI_languages-9-green)

[![Buy the developer a coffee](https://img.shields.io/badge/☕_Buy_the_developer_a_coffee-USDT-orange?style=for-the-badge)](#support-the-developer)

</div>

---

## What is it

AegisROM is for anyone with a retro game collection that is hard to make sense of: ROMs for emulators on a PC, a handheld (**Anbernic, Miyoo, Retroid, TrimUI, R36S and others**), a Steam Deck or a frontend like ES-DE. It is not tied to one device: pick your console or firmware and the app lays the files out for it.

The app scans your collection and identifies games by checksums and disc serial numbers, checking them against online databases or a prepared XML file (`gamelist.xml`). It then keeps one best version of each game, renames files, downloads box art and video previews, and finally builds an SD card of the size and folder layout you need.

<p align="center"><img src="docs/screenshots/library.png" alt="AegisROM library: showcase with box art" width="900" /></p>

| Light theme | Dark theme |
|---|---|
| <img src="docs/screenshots/theme-light-en.png" alt="Library in the light theme" /> | <img src="docs/screenshots/theme-dark-en.png" alt="Library in the dark theme" /> |

## User guide

**[The AegisROM user guide](docs/guide.md)** explains every section and tool in plain words: what to do, what you get, and a **Cautions** section on what can lead to permanent data loss (deleting without the Recycle Bin, 1G1R without a backup, save sync conflicts, replacing ROMs from the buffer and more). Read it before your first file operation.

## What's new in 0.7.4

- **One storage layout for every tool**: "Single folder" (`media/<bitness>/<console>/<kind>/`) or "Separate folders" (`<console>/media/<kind>/`). Media no longer lands next to ROMs.
- **A plan before every file action** (move or copy, name clashes, Split only on a chosen group) and **Undo** from an on-disk journal, even after a restart.
- **Card and foreign folder scans** go into a separate database and never touch your main library. **"Clean up leftovers"** removes only media duplicates, into the Recycle Bin.
- **gamelist.xml** is written only by builds; **Save as…**, edits in the database file win, duplicates stay marked, no demo data.
- **Builds as box art**, media layout choice in the export window, **save sync with a card**, Skraper folder first in the scraper.
- Fast scan of big folders, the WebView2 blob_storage leak fixed, the UI translated into all 9 languages.

Full notes: [docs/releases/v0.7.4.md](docs/releases/v0.7.4.md).

## Features

### 📚 Library
- Three view modes: **Tiles** (box art gallery), **List** (dense list) and **Editor** ("before → after" comparison with checkboxes for bulk actions).
- Grouping by console, generation (8-bit, 16-bit, 32/64-bit, 128-bit+), genre and year.
- **Multi-disc games** (Final Fantasy VII, Metal Gear Solid, etc.) are shown as one game: discs go into a shared folder and an `.m3u` playlist is created.
- Game card with box art and video preview.
- **Full game view** `0.7.1`: double-click a game in Tiles or List and everything about it opens in the middle of the window: box art and all media (screenshots, videos, maps, manuals), collections and series, hacks and patches, where it runs (built-in player, your emulator, BIOS it needs, handhelds and firmware), saves, achievements and soundtrack, file details. `Esc` takes you back to the same place in the list. The right panel now keeps only the essentials: box art, title, Play, Add to Build and "Show everything about the game".
- **ROM actions in the game view** `0.7.1`: edit the title, description and details; rename the file on disk (tracks of a `.cue`, media, saves and copies follow it); move it to a folder, show it in Explorer, check or delete it; make a copy for a device in advance (for example `.iso` → `.chd` for R36S with chdman) so the build copies it instead of converting; list, add, delete and check the game's media files.
- **Achievements** `0.7.1` `beta`: "Check RetroAchievements" tells whether this exact file supports achievements, the same way emulators check it (by the ROM hash; Hasheous by CRC for discs). A translation or a different revision with its own hash is reported as "needs another version of the file". With your RetroAchievements name and Web API key the list of achievements with your progress is shown.
- **Soundtrack** `0.7.1` `beta`: a mini player for music files you keep next to the ROM (`music/`, `ost/`, `soundtrack/` folders). Nothing is downloaded.
- **Delete games** `0.7.3`: remove a game from the library only (default) or delete it for good with its files: the window lists the files and sizes and asks for a checkbox; on Windows files go to the Recycle Bin.
- **A plan before changes** `0.7.3`: "Find duplicates (1G1R)" and "Sort my ROM folder" first show what will be moved, renamed or deleted; nothing on disk changes until you confirm. "Keep a backup of deleted files" is on by default.
- Add a game to a build with a single `+` button.
- Save and open the library database so you don't have to rescan your drives.
- **Collections**: one game released on several consoles is shown as one group; the game card shows a description from Wikidata.
- **Groups and media**: show only collections, only series or no single games, in any mix and inside one console; pick the picture the cards show (box art, screenshot, title screen, banner), all cards the same size, thumbnails in the list.
- **Opening without a full scan**: when a database already exists, picking the folder only grants access to it. 1G1R, renaming, the scraper and moves take ROMs from the database and don't read every file again.
- **Play** `beta`: the built-in emulator (EmulatorJS) runs a game right in the app window, no emulator install needed. Sega CD and PC Engine CD take their BIOS from the BIOS section.
- **Saves** `beta`: games from Play save as files next to the ROM (`.srm`, `.state`, named like RetroArch). The game card shows the saves, a history of the last 10 versions with restore, and saves found in emulator folders. When a ROM is renamed, moved or removed as a 1G1R duplicate, its saves follow it.
- **Your own collections and series**: group games by hand, take a game out of an automatic group, and accept or reject suggestions the app makes after a scan ("Suggestions" button). Suggestions tell series (different games of one line) from collections (one game on several consoles), show a collection inside its series, and let you rename, switch the type and untick games before accepting.
- **"Add to a collection or series" button** on a ROM card (tiles, list, editor, inspector): search groups by name, pick one or create a new one right from the search, see where the game already is, undo.
- **Game data in CSV / XML**: export titles, genre, year, developer, publisher, players, rating and description to a spreadsheet, edit them and load them back with a preview of every change. `gamelist.xml` from ES, ES-DE and Skraper is read too.

| List | Editor |
|---|---|
| <img src="docs/screenshots/compact.png" alt="List mode" /> | <img src="docs/screenshots/editor.png" alt="Editor mode" /> |

| Card media | Groups |
|---|---|
| <img src="docs/screenshots/library-media.png" alt="Choosing the picture on cards" /> | <img src="docs/screenshots/library-groups.png" alt="Groups: collections and series" /> |

<p align="center"><img src="docs/screenshots/game-detail-en.png" alt="Full game view" width="900" /></p>

<p align="center"><img src="docs/screenshots/rom-actions-en.png" alt="ROM actions in the full game view" width="900" /></p>

<p align="center"><img src="docs/screenshots/manual-groups.png" alt="Your own collections and series: suggestions" width="900" /></p>

> Features marked `beta` are already in the app but still in development: they may not always work, or may not work as expected. If something is wrong, please report it in [Issues](https://github.com/wirgylle/AegisROM/issues).

### 🛠 Tools
Since `0.7.1` the Tools section looks like the Library: the **Library**, **Flash drive / Folder** and **File work** sections are stacked, each with a row of portrait box-art cards. Similar tools share one card (Database, Media, Checks & titles, Order & cleanup; in File work also Buffer, Converter, Batch actions and Hacks & patches). Hover shows what is inside; a click opens a centered window with a tab for each tool of the group.

- **Scanning** with identification by CRC32 (including headerless ROMs) and disc serial codes (`SLUS`, `SCES`, `SLPS`). BIOS folders (`bios`, `PSX BIOS`…) and known BIOS files are skipped, so they no longer show up as unknown games; a badge in the Library removes such entries left from older scans.
- **1G1R (one game, one ROM):** out of all versions of a game, the best one by your region priority is kept, for example `Russia → USA → Europe → Japan`.
- **Box art and video scraper**: Libretro (the libretro-thumbnails catalog on GitHub, cached for 14 days), ScreenScraper (with a screenscraper.fr account), Archive.org and ready-made media from another program (a Skraper, ES-DE, Batocera or RetroBat folder with `gamelist.xml`: nothing is downloaded and there are no limits). Before a run you pick the sources and their order; if a source finds nothing, has no login or hits its limit, the next one is used. In the same window you choose what to download: box art, screenshot, logo/banner, video. Games that had no media last time are skipped by default, and the summary shows why games were missed. Empty placeholder images are re-downloaded, good files are left alone, and cleanup no longer deletes media of multi-disc games or files referenced by `gamelist.xml`.
- **"What to run on" window** for 1G1R, online rename and the scraper: consoles, bitness, folders, single games, collections and series, "only without media", "only new".
- **Names by hash**: matching against No-Intro (cartridges) and Redump (discs) DAT files by CRC32 / SHA1, and by serial number for PBP and large images. A name found this way takes priority over online search, and its source is shown in the game card. How to add a DAT: [docs/dat.md](docs/dat.md).
- **Renaming**: by hash from a DAT, online search, `gamelist.xml` and ROM headers. Understands numbered files like `000001.chd`, as found on stock R36S cards.
- **File name builder**: title, region, language, translation author, disc number, extension case, `[T+Rus]` / `[Hack]` status tag.
- **Hacks and translations** `beta`: detected by name tags (`[T+Rus]`, `[h1]`, `(Hack)`), by DAT hash and by patches in `patch/`. 1G1R doesn't delete them as duplicates but offers to move them to `hackroms/`. The game card shows how a ROM differs from the original. Status filter and sort, "Russian translations only" and "No hacks" builds.
- **ROM patcher** `beta`: IPS, UPS, BPS and xdelta. Adds a `[T+Rus]` or `[Hack]` tag, puts the result in `hackroms/` and the patch in `patch/`. Details: [docs/hacks.en.md](docs/hacks.en.md) · [Русский](docs/hacks.md).
- **Clean up leftovers** `0.7.4`: removes only media duplicates (exact copies of files already in the library media folder) and empty media folders next to ROMs, into the Recycle Bin.
- **SD card repair** for your firmware: checks the folders the firmware needs (BIOS, themes, Tools, saves, music…) and the console folders, shows a plan and creates only what is missing. Nothing is deleted or overwritten. Warns when firmware parts are gone (for example ThemeMaster on dArkOS, `.tmp_update` on Onion) and links to where to get them. Profiles: **ArkOS, dArkOS, muOS, KNULLI, Batocera, ROCKNIX, AmberELEC, EmuELEC, Onion OS, spruceOS, CrossMix OS, MinUI**. Themes can be downloaded right there: the ThemeMaster gallery for ArkOS/dArkOS (filtered for the R36S screen) the official Onion theme repository and the spruceOS gallery, each theme into its own new folder. Details: [docs/sd-repair.md](docs/sd-repair.md).
- **File work**: drop new ROMs into a buffer folder, and the app identifies, renames and sorts them into console folders by itself.
- **Undo** `0.7.4`: moves and renames are written to a journal next to the database (`aegisrom_undo.json`), and "Undo last operation" brings ROMs, media and saves back, even after a restart.

<p align="center"><img src="docs/screenshots/tools.png" alt="Tools as cards" width="900" /></p>

<p align="center"><img src="docs/screenshots/scope-scraper.png" alt="Scraper: scope, sources and media types" width="900" /></p>

| Repair plan | Download themes |
|---|---|
| <img src="docs/screenshots/sd-repair-plan-en.png" alt="SD card repair: plan for dArkOS" /> | <img src="docs/screenshots/sd-repair-themes-en.png" alt="Downloading themes for ArkOS / dArkOS" /> |


### 📦 Builds
- Ready-made themed collections: by age (6+, 10+, 14+, 18+), by mood, by genre and bitness. Or your own build via filters.
- Fitting to SD card size: 16, 32, 64, 128, 256 GB, leaving room for firmware and BIOS.
- **Updating a written build** `beta`: "Update from library" compares the card with the library and shows a plan before writing: new ROMs, other editions, missing files, changed media and descriptions. Only the ticked items are written, no full re-export. Details: [docs/build-update.md](docs/build-update.md).
- **Fast export**: several ROMs are copied at once and files already there with the same size are skipped, so a repeated export only copies what's new. Media (box art, image, banner, video) and a `gamelist.xml` with titles and descriptions go with the build, laid out for your device. Copying and disc conversion run side by side, a stuck file is skipped after a time limit and listed in the report, and an export can be stopped and resumed into the same folder.
- **Upload over Wi-Fi** `beta`: SFTP, SMB or WebDAV straight to the handheld, no need to take the card out. Only new and changed files are sent, an interrupted upload resumes. Ready-made profiles for ArkOS, muOS, Knulli, Batocera, Onion, TrimUI and Steam Deck; passwords are kept in the system password store. Saves are synced with the handheld during upload. Details: [docs/wifi-transfer.md](docs/wifi-transfer.md).
- **Saves with the build**: when exporting to a folder or SD card, saves can go along and newer saves from the card come back.
- **Image converter**: `.cue/.bin`, `.iso`, `.gdi` → `.chd` (via `chdman`), plus `.pbp` and `.cso`.
- **PortMaster catalog** `beta`: list of ports with a "ready to run" / "needs files from Steam or GOG" filter and automatic placement into `ports/`.

<p align="center"><img src="docs/screenshots/builds.png" alt="Builds" width="900" /></p>

### 🎮 Emulators & BIOS
- Choose an emulator per platform: RetroArch cores, DuckStation, PCSX2, RPCS3, PPSSPP, mGBA, melonDS, Ryujinx, Xemu.
- Auto-detection of emulators installed on the PC and launching a game right from its card `beta`.
- Checking PortMaster ports on the PC before copying them to the console `beta`.
- **BIOS**: a beginner guide to what each console needs, MD5 check against the libretro database and copying BIOS files into a build.
- **Themes & tools** `beta` (0.6.4): put together a kit for your firmware and copy it to the card with one button, no scripts. Themes come from the same catalogs as in SD card repair (ArkOS/dArkOS, Onion, spruceOS). Tools and apps with a stable download (ThemeMaster, Background Music Player, Onion Speed Test and Time Quick Fix, MinUI Terminal, Syncthing and Grout) are downloaded into the app first and then laid out into the right firmware folders (`tools/`, `App/`, `Tools/<device>/`…). Everything else (PortMaster, Onion community apps, Batocera/KNULLI and muOS themes) comes as a step-by-step instruction with a link to the source. Nothing on the card is overwritten. Details: [docs/extras.md](docs/extras.md).

<p align="center"><img src="docs/screenshots/environment.png" alt="Emulator environment" width="900" /></p>

<p align="center"><img src="docs/screenshots/bios.png" alt="BIOS section" width="900" /></p>

<p align="center"><img src="docs/screenshots/extras-kit-en.png" alt="Themes & tools: a kit for ArkOS" width="900" /></p>

| Themes for the kit | Copied to the card |
|---|---|
| <img src="docs/screenshots/extras-themes-en.png" alt="Choosing themes for the kit" /> | <img src="docs/screenshots/extras-upload-en.png" alt="Kit copied to the card" /> |

### ⚙️ Settings
The Settings button in the header: theme (light, dark or same as system), language, start section and library view, sorting, 1G1R priority, rename on sort, scraper, duplicate deletion, combine and SD card. These values apply on every start; switches inside sections change only the current session.

**Storage** `0.7.1` `beta`: choose how your files are kept. **Separate folders** works as before: you pick the library file, ROM folder, BIOS and the rest one by one. **Single folder**: you pick one root and AegisROM lays it out itself: `roms/`, `media/` (same tree as `roms/`), `bios/`, `emuls/`, `base/` (library file), `data/` (DAT files), `export/` (builds), `themes/`. The same choice is on the second step of the setup wizard. Moving an existing library into a single folder is not done yet. Details: [docs/storage-layout.md](docs/storage-layout.md).

| Settings | Storage |
|---|---|
| <img src="docs/screenshots/settings.png" alt="Settings window" /> | <img src="docs/screenshots/settings-storage-en.png" alt="Storage: separate folders or a single folder" /> |

### 🌍 9 UI languages
Русский, English, Deutsch, Español, Français, Italiano, 日本語, Srpski (Latin), 简体中文. The language is detected automatically, with a switcher in the header.

## System requirements

| | |
|---|---|
| OS | Windows 11 x64; macOS 11 or newer `beta` |
| Browser (Windows) | Microsoft Edge or Google Chrome (the app window opens through it) |
| For `.chd` conversion | `chdman` from the MAME package |
| Internet | only needed for the box art scraper and the PortMaster catalog |

The macOS version (one `.dmg` for Intel and Apple Silicon) is new in 0.6.0. It starts and opens on a real Mac; the other features there are still being tested. It isn't signed by Apple, so macOS blocks the first start; see [Running on macOS](#running-on-macos). There is no Linux version yet.

## Installation

1. Open the [Releases](https://github.com/wirgylle/AegisROM/releases) page and pick the top (newest) release.
2. Download one of the files:

| File | What it is |
|---|---|
| `AegisROM-Setup-vX.Y.Z-Win11-x64.exe` | **Installer.** Recommended. Installs to `C:\Program Files\AegisROM`, creates shortcuts, removes old copies, migrates settings. |
| `AegisROM-Portable-Win11-x64.exe` | **Portable version** in a single file, no installation. |
| `AegisROM-vX.Y.Z-Win11-x64.zip` | Full archive with all components. |
| `AegisROM-vX.Y.Z-macOS-universal.dmg` | **macOS** `beta`, Intel and Apple Silicon. Drag AegisROM to Applications. |

3. Run the installer and follow the wizard.

> Windows SmartScreen may warn about an unknown publisher: the files are not signed yet. Click "More info" → "Run anyway".

You can uninstall the app via "Settings → Apps" or the uninstaller in the installation folder.

## Running on macOS

AegisROM is not signed with an Apple certificate (there is no Apple Developer account), so macOS puts the downloaded app in quarantine and refuses to open it. To start it:

1. Open the `.dmg` and drag **AegisROM** to **Applications**.
2. Open **Terminal** and run:

```sh
xattr -dr com.apple.quarantine /Applications/AegisROM.app
open /Applications/AegisROM.app
```

This only removes the quarantine flag from AegisROM; it is needed once after each new download.

If macOS still says the app is damaged or can't be opened, clear all attributes and re-sign the app locally, then start it again:

```sh
xattr -cr /Applications/AegisROM.app
codesign --force --deep -s - /Applications/AegisROM.app
open /Applications/AegisROM.app
```

Details, what works differently on a Mac and what is not checked yet: [docs/macos.md](docs/macos.md).

## Quick start

1. **Choose your ROM folder.** "Tools" → "Library" tab → the "Folder & scan" card → pick the folder and start the scan.
2. **Set your region priority** and run **1G1R** to remove duplicates.
3. **Rename files** with the file name builder if you want consistent naming.
4. **Run the scraper** to download box art and videos.
5. **Build your SD card.** "Builds" → create a build for your card size, add games with the `+` button in the library and export to the SD card.
6. If the console lost themes, the Tools menu or settings, or doesn't see your games, run **"SD card repair"** with your firmware's profile.

## FAQ

**Where do I get ROMs?**
AegisROM does not download or distribute games. Use copies of games you own.

**Does the app delete files?**
By default, duplicates found by 1G1R are moved to the `_Duplicates_1G1R` quarantine folder, not deleted. Permanent deletion is enabled by a separate checkbox.

**My card has files named `000001.chd`, `000002.chd`… (as on stock cards of some handhelds, e.g. R36S). Is that supported?**
Yes. Renaming by `gamelist.xml` and headers parses these numbered files and gives them proper names back.

**Where do I get DAT files for hash matching?**
Press "Download DATs for my consoles" in "Tools": AegisROM fetches No-Intro and Redump DATs from libretro-database for the consoles in your library. Online rename does this by itself when a DAT is missing. You can also download DATs from [datomatic.no-intro.org](https://datomatic.no-intro.org) (cartridges) and [redump.org](http://redump.org/downloads/) (discs) and add them with "Add DAT". More in [docs/dat.md](docs/dat.md).

**Where do I get box art, videos and hash data?**
See [Useful projects](#useful-projects).

**Do I need internet?**
Only for downloading box art, videos and the PortMaster catalog. Scanning, 1G1R, renaming and builds work offline.

**Is there a Linux / macOS / Steam Deck version?**
macOS: yes, since 0.6.0, as a `beta`: it starts on a real Mac, see [Running on macOS](#running-on-macos). Linux and Steam Deck are planned.

**I found a bug or have an idea.**
Open an [Issue](https://github.com/wirgylle/AegisROM/issues) and describe what you did and what happened. A screenshot helps a lot.

## Useful projects

AegisROM does not host media or game databases itself. It uses these open projects; you can also browse them directly.

**Box art, screenshots, videos**

| Project | What you get |
|---|---|
| [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails) | Box art, title screens and in-game snaps for most consoles, named by No-Intro / Redump titles. AegisROM's Libretro source downloads from here. Also browsable at [thumbnails.libretro.com](https://thumbnails.libretro.com/). |
| [ScreenScraper](https://www.screenscraper.fr/) | Large database of media and game info: box art, 3D boxes, logos, videos, descriptions. Needs a free account; daily request limits depend on the account level. |
| [Skraper](https://www.skraper.net/) | Desktop scraper built on ScreenScraper. Scrape with it, then point AegisROM at its output folder (`gamelist.xml` + media): nothing is downloaded again. |

**Hashes, DAT files and BIOS**

| Project | What you get |
|---|---|
| [libretro-database](https://github.com/libretro/libretro-database) | DAT files with checksums: No-Intro (`metadat/no-intro`), Redump (`metadat/redump`) and the BIOS list with MD5 (`dat/System.dat`). AegisROM's "Download DATs for my consoles" and the BIOS check use it. |
| [No-Intro DAT-o-MATIC](https://datomatic.no-intro.org) | Original No-Intro DATs for cartridge consoles. |
| [Redump](http://redump.org/downloads/) | Original Redump DATs for disc consoles. |

## Roadmap

| Version | What's coming |
|---|---|
| **0.7.4** (released) | One storage layout for every tool, a plan before every file action, Undo from a journal on disk. Card scans in a separate database, "Clean up leftovers" only for duplicates, gamelist.xml only in builds, Save as. Builds as box art, save sync with a card, fast big-folder scan, blob_storage leak fixed. UI in all 9 languages, user guide with cautions. |
| **0.7.3** (released) | Fixes from the tester's report: a plan before 1G1R and folder sorting, "Keep a backup of deleted files", deleting games from the library or for good. Folder dialogs on top of the window, tasks that don't conflict run alongside a scan. List and Editor columns on narrow windows. Network only on demand (PortMaster catalog from cache). Wizard: one layout for `roms/` and `media/`, choose what to carry. Media for every game after a scan. Unknown genre and age instead of guesses. "Environment" renamed to "Emulators & BIOS", clearer names (Combine is now Add new ROMs, Naming rules, Batch actions). `--data-dir` test profile. Tools open as a page; extra files sorting (media, manuals, saves, patches) from any old folder; the wizard no longer fails on large libraries; `tools/` folder for chdman. |
| **0.7.1** (released) | Full game view on double click with all information about the game and every action on the ROM (edit, rename and move the file, device copies, media); a lighter right panel. Tools as picture cards in groups. Achievements (RetroAchievements + Hasheous) and soundtrack player in the game view; PDF manuals and maps in the media gallery. "Single folder" storage mode. "Update from library" for a build already written to the card. The scan skips BIOS folders and files. Studio filter removed. Hacks & patches moved to Combine; full buffer list with a keep / replace / keep both choice. The setup wizard no longer hangs at 90 % and carries media, BIOS, themes and emulators. The Windows installer in 9 languages, the own window follows the system language. |
| **0.7.5** (next, in `dev`) | Moving an existing library into the single folder (plan before applying). Achievements check for the whole library with a badge and filter. Cheats in the game view. Checking achievements, the single folder and build update on real devices. |
| **0.6.4** (released) | Themes & tools: a kit of themes and apps for your firmware, copied to the card with one button `beta`. SD card repair creates the system folders of 12 firmwares, with a plan shown before applying. Collection and series badges across the library. All Skraper media folders, background "Tidy media", a media gallery and filter. Games launch without asking for the file path. One "Install" button for PortMaster, ROM check can fix, delete and show in folder. Sharp own window on high-DPI screens. |
| **0.6.2** (released) | WebDAV upload and save sync over Wi-Fi. The app's own window by default on Windows (Edge as the fallback). ROM check and CHD for handhelds (PCSX ReARMed), "Find media in folders" and "Tidy media" for Skraper folders, image versions with a default pick. Compressed xdelta patches and patches for ROMs over 16 MB. Builds take media from the same sources as the Library. PortMaster catalog fixed. |
| **0.6.0** (released) | Saves next to the ROM with history, saves follow renames and go with builds. Upload over Wi-Fi (SFTP / SMB). macOS version `beta`. Your own collections and series with suggestions, game data in CSV / XML. Scraper source choice (Libretro, ScreenScraper, Skraper / ES-DE folder), settings window and system theme, faster build export with media and `gamelist.xml`. |
| **0.5.6** (released) | Hacks and patches module with an IPS/UPS/BPS/xdelta patcher, BIOS section with MD5 check, playing games in the app window, first-run setup wizard and tour, library collections and series, Editor view, settings stored on disk. |
| **later** | Checking macOS and Wi-Fi upload on real devices. PortMaster on Windows through a Linux environment (WSL). Linux version. |
| **after 1.0** | After the move to a server + client setup: streaming to local media servers such as Plex and Kodi, play in the browser, and an optional ready-made hosted server by subscription. |

Details in [docs/ROADMAP.md](docs/ROADMAP.md) (in Russian). Plans may change.

## Support the developer

AegisROM is free. If it saves you time, you can buy the developer a coffee: the ☕ button in the app header opens a window with the addresses and QR codes. You can also send USDT directly:

| Network | USDT address |
|---|---|
| Tron (TRC-20) | `TJZJ6wqa3DSmN4JT4ndqYx2MGpqdsVxTE1` |
| Solana (SPL) | `DFV4HD6SCkFTEvtf5xU1mB7DTE5cKMBBHGftpLFWPG1s` |
| Arbitrum One, Avalanche C-Chain, Ethereum (ERC-20) | `0x2a959B2f486e7F1d033016A7c94796cF42e1eF0f` |

Send only USDT, and pick the same network in your wallet or exchange as in this table. Coins sent on another network are lost.
<!-- Addresses: src/data/donate.ts is the source; src/data/donate.test.ts checks this table matches it. -->

## For developers

Building from source, architecture and contribution rules are described in [docs/](docs/) and [CONTRIBUTING.md](CONTRIBUTING.md) (in Russian).

## License

No license has been chosen yet. Until then, all rights to the code belong to the author.
