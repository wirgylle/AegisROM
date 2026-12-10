**English** · [Русский](guide.ru.md)

# AegisROM user guide

This guide is for users: what each section and tool does, what to click and what you get. At the end there is a [Cautions](#cautions) section. Read it before you first work with files.

Version: 0.7.4. Screenshots were taken in the browser build with a sample library; the AegisROM window looks the same.

## Contents

- [Before you start](#before-you-start)
- [Library](#library)
- [Tools](#tools)
  - [Library: Database](#library-database)
  - [Library: Media](#library-media)
  - [Library: Checks & titles](#library-checks--titles)
  - [Library: Order & cleanup](#library-order--cleanup)
  - [Flash drive / Folder](#flash-drive--folder)
  - [File work](#file-work)
  - [Undo last operation](#undo-last-operation)
- [Builds](#builds)
- [Game saves](#game-saves)
- [Emulators & BIOS](#emulators--bios)
- [Settings](#settings)
- [Cautions](#cautions)

## Before you start

**Where the library lives.** Your game list is kept in `aegisrom_db.json`. This is the main copy: everything you change in the app (titles, genres, groups) is written to it. The portable version keeps app data next to the exe in `AegisROM-data`; the installed version keeps it in the user profile. The Library header and Settings → Storage show which database is open.

**How files are stored.** Settings → Storage has two modes:

- **Single folder** (recommended). You pick one root folder and AegisROM creates `roms`, `media`, `bios`, `emuls`, `base`, `data`, `export`, `themes`, `tools` in it. Media is kept apart from ROMs: `media/<bitness>/<console>/<kind>/`. The database is `base/aegisrom_db.json`.
- **Separate folders**. ROMs stay where they already are. Each console's media goes to `<console>/media/<kind>/`.

In both modes AegisROM does not put images or videos next to ROMs. If the layout has no place for a file, it is not written and the journal says so.

**A plan before changes.** Anything that moves, renames or deletes files first shows a plan: which files and where. Nothing on disk changes until you press the confirm button.

**Journal.** The bottom bar shows the status and a "Journal" button with everything the app did, and errors separately.

**AegisROM window or browser.** On Windows AegisROM opens in its own window. If that window does not open, the app runs in Microsoft Edge. In a browser window some things are limited: for example, deleted files do not go to the Recycle Bin (see [Cautions](#cautions)).

## Library

![Library, light theme](screenshots/theme-light-en.png)

![Library, dark theme](screenshots/theme-dark-en.png)

**What is here.** All games of the open database. On the left: consoles and categories (by console, bitness, genre, age). On the right: the selected game.

**What you can do:**

- **Tiles / List / Editor**: three views. In the Editor you change title, genre, year, region and other fields right in the table. Your edits win: a rescan or the scraper does not overwrite them.
- **Search, sorting, filters**: "Status" (originals, hacks, translations, 1G1R duplicates, bad dumps) and "Media" (no cover and so on).
- **Groups**: collections (versions of one game) and series (parts of one series). **Suggestions**: the app finds what can be grouped; you accept or edit.
- **Media**: what a tile shows: box art, screenshot, logo.
- **Click a game**: the panel on the right with Play, Add to Build, Edit, Delete…. **Double click** or "Show everything about the game": the full view with all data, media and saves.

![Full game view](screenshots/game-detail-en.png)

**Database** (the block above the tiles):

- **Open DB (.json)**: open another database file. A database opened this way is separate: your main library does not change.
- **Save DB File (.json)**: download a copy of the database.
- **Save as…**: write the open database as `aegisrom_db.json` into a folder you pick. If a file was already there, it is kept with a `.bak` extension.

**Deleting a game** ("Delete…" in the panel) has two options.

- **Remove from the library only**: the record leaves the list, files stay on disk. The next scan adds the game again.
- **Delete for good**: the ROM, its discs and tracks, media, manuals, saves with their history and patches are deleted, then the record. The window lists the files and their size and asks you to tick "I understand". Files another ROM needs are kept. In the AegisROM window on Windows files go to the Recycle Bin.

## Tools

![Tools](screenshots/tools.png)

Tools are in three sections: **Library** (your main collection), **Flash drive / Folder** (a card or a console folder) and **File work** (new ROMs, converter, batch actions, patches). Click a card to open its tools. Almost every tool first asks **what to run on**: the whole library or chosen consoles, bitness, folders, games, collections, series. You can also take only games without media or only new ones.

![The "What to run on" window of the scraper](screenshots/scope-scraper.png)

### Library: Database

**Folder & scan.**
- What to do: pick the ROM folder and press "Full Scan". A separate button adds one more folder without clearing the library.
- What you get: a database with all games, consoles, sizes and checksums. BIOS files are not listed as games.
- If a database already exists, picking the folder does not start a new scan: games come from the database and files are found by their paths.
- A scan of a flash drive or another folder goes into a separate database and does not touch the main one.

**Game data.**
- What to do: export a table (CSV or XML), fix titles, genres, years and descriptions, for example in Excel, and load it back.
- What you get: the list of all changes before they apply, then the changes in the database. The whole import is undone in one step.

### Library: Media

**Covers & videos (scraper).**
- What to do: choose what to run on, which kinds to download (box art, screenshot, logo, video) and the order of sources.
- Sources, top to bottom: a ready folder of another program (Skraper, ES-DE, Batocera, RetroBat), Libretro (free, no account, no video), ScreenScraper (without login with the guest daily limit, or with a screenscraper.fr login and your account limit). If a source finds nothing, the next one is tried.
- What you get: files in the media folder of your storage layout and a summary: how many were written, how many had nothing new, where writing failed and why.
- If a source does not answer, the log gives the reason ("no connection" with the detail: timeout, DNS, certificate, GitHub quota of 60 requests per hour, "the AegisROM core did not answer") and checks the hosts from this PC: api.github.com, raw.githubusercontent.com, thumbnails.libretro.com, api.screenscraper.fr. "Not in the database" means the connection worked but the source has no such game. Until the Libretro list loads, ROMs named by DAT (Redump/No-Intro) are looked up by exact file name directly on GitHub.

**Media in folders.**
- Finds covers, videos and manuals already on disk (next to ROMs, in Skraper folders) without a new scan.
- "Library media order…" opens "Sort and tidy files" in "Library order" mode.

**Sort and tidy files.** Two modes.
- **From another folder.** What to do: point it to any folder (an old library, a Skraper or ES-DE folder). What you get: every file sorted by kind (media, saves, cheats, patches, hacks, BIOS) with counts and sizes, linked to library ROMs, plus a list of what could not be linked. After a preview, the chosen kinds are copied or moved into the library layout.
- **Library order.** Only the library itself, no folder to pick. Files merged earlier into `images/`, `marquees/`, `videos/` with a suffix go back to their kind folders under the ROM name; Skraper media next to the ROMs moves into the library media folder. A file in its place is never touched. Media duplicates are below; identical copies are deleted only when ticked and go to the Recycle Bin. It runs in the background.

**ScreenScraper.** Enter your screenscraper.fr login and password here. The scraper asks it when a game is missing in Libretro.
- Modes: **without login** (guest: the daily limit is lower than with an account, and under load ScreenScraper closes the API to guests; the run then stops and the next source takes over), **with login and password**, and **own developer key** (devid/devpassword).
- The ScreenScraper API needs a software key (devid) in every mode, also without login. Handhelds (R36S with EmulationStation) work without login because the key is built into their software. If this build has no key, the window says so: enter your own or use the Skraper folder and Libretro.

### Library: Checks & titles

**ROM check.** Checks that files are in place and not truncated, that `.cue` and `.m3u` point to existing files, that archives open, CHDs are whole and the BIOS is present. You get a list of problems per game.

**DAT files.** No-Intro and Redump reference lists: games get exact titles by checksum. Download DATs for your consoles or add your own.

**Online rename.** Looks up official titles online and renames files with the Naming rules. Shows a plan first.

**Rename via XML.** The same, with titles from your XML. You can download an XML template in the window.

**Naming rules.** What a file name is made of: title, year, region, bitness, console. Renaming and sorting into folders use them.

### Library: Order & cleanup

**1G1R duplicates** ("one game, one ROM").
- What to do: choose the region priority and press "Find duplicates".
- What you get: a plan showing which version stays, which count as duplicates and which files are bad dumps. Nothing changes until you confirm.
- Where duplicates go: while "Keep a backup of deleted files" is ticked (in the plan and in Settings → Deletion, on by default), duplicates and bad dumps are moved to `_Duplicates_1G1R` and `_BadDumps_Junk`, where you can get them back. If you untick it, they are deleted for good.

**Multi-disc games.** Puts the discs of one game into their own folder and creates an `.m3u` playlist. Plan first.

**Sort into folders.** Sorts the library into console folders by the chosen scheme: catalog mode, region priority, renaming and scraping after sorting. Shows what will change first.

**Clean up leftovers.** Removes only **media duplicates**: files that exactly match a file in the library media folder but lie elsewhere (for example an old `images` folder next to ROMs), and empty media folders next to ROMs. Kind folders inside `media/` are never touched. Files without a copy stay; move them with "Organize media". Removed files go to the Recycle Bin.

**Media duplicates** (Tools → Media → "Organize media and duplicates"). One copy of every media kind stays per game: the one at its place. Identical copies (same bytes) go into the plan. **Similar videos**: videos of one game with different names (`mario.mp4` and `mario-video.mp4`) whose bytes differ but whose duration differs by at most the set number of seconds (3 by default, 0 turns it off). Duration is read from the file header for MP4, M4V, MOV and AVI; WebM and MKV are compared only as exact copies. The copy at its place stays, otherwise the longest one; every similar video can be unticked in the plan. Removed files go to the Recycle Bin.

### Flash drive / Folder

**Card & scan.** Pick a flash drive or a console folder, scan it and compare it with the library. A card scan goes into a separate database. In the comparison, "add to library" copies files from the card into the library by its layout.

**Card repair.** Choose the firmware (ArkOS / dArkOS, muOS, ROCKNIX, Batocera, Knulli, AmberELEC, Onion, spruceOS, MinUI and others). The app checks the system folders (BIOS, themes, tools, saves, music) and the console folders and shows a plan. Only empty missing folders are created; existing files are not deleted or overwritten. If a file with real content is needed (the firmware itself or a theme), the app tells you where to get it. You can also download a `.cmd` that creates the folders on Windows.

**Card media, titles and cleanup**: the same tools as for the library, on the card.

### File work

**Sort the buffer.** For new, not yet sorted ROMs.
- What to do: set the buffer folder and the mode (move into the library and empty the buffer, or copy and keep the originals), the naming rules, then check the plan.
- What you get: ROMs renamed, extra versions dropped by 1G1R, the rest placed in the library.
- If a game is already in the library, by default the old one stays. You can choose "replace" (the new file is written first, the old one is deleted only after that) or "keep both".

**Converter.** Converts disc images into other formats (for example CHD with chdman). Set where chdman is in Settings → Storage → tools folder.

**Batch actions.** Delete, move or split into folders a whole group of ROMs (by console, region, year…) together with their media. "Split" works only on a chosen group, not the whole database. Moves go only inside the database and by its layout; to take games outside, make a build.

**Hacks & patches → Patcher.** Applies an IPS, UPS, BPS or xdelta patch to a clean ROM. The result is a new file in `hackroms/`, the patch goes to `patch/`, the original ROM is not changed.

### Undo last operation

"Undo last operation" in Tools returns ROMs to their old places and names, together with media and saves. The journal is kept next to the database (`aegisrom_undo.json`), so it works after a restart. The last 20 move and rename operations are kept. This button does not bring back deleted files and does not revert multi-disc grouping.

## Builds

![Builds](screenshots/builds.png)

**What it is.** A build is a set of games for a specific device and card size.

**What to do:**

1. Choose the device and memory card size. The app counts the space that is really available.
2. Take a ready-made build (by age, mood, genre, bitness, status) or press "+" and make your own with filters. You can rename your own build and give it a picture.
3. Open the build with a double click and export it to the card.

**When exporting you choose:**

- **Media layout on the device**: EmulationStation (`images/`, `marquees/`, `videos/` + `gamelist.xml`), `covers/` next to ROMs, one picture in `Imgs/`, or no media. This is the layout on the card; it does not change your library.
- **gamelist.xml**: titles, descriptions and media paths for EmulationStation. Entries of other games in the file are kept.
- **Skip files already in the build folder**: exporting again copies only what is new or changed.
- **Saves travel with the build**: game saves (`.srm`, `.sav`, memory cards) are copied to the device, and on the next export newer ones come back to the library.
- Images the device cannot read are converted (by default to `.iso` where that fits).

**What you get:** a build folder on the card that the firmware sees.

**Update from library.** Pick the build folder on the card: the app compares it with the library and shows a plan (new ROMs, other versions, media, gamelist.xml). Nothing is written before "Apply". An old ROM version is deleted only after the new one is written.

**Upload over Wi-Fi.** SFTP, SMB or WebDAV to the handheld without taking the card out. Only new and changed files are sent; after a dropped connection the upload resumes where it stopped. The password is kept in the system password store. Firmware templates come from their documentation and were not checked on real devices.

**Sync saves.** Compares the saves of a build on the card with the library both ways and shows a plan. For conflicts you choose: keep newer, take the library version or the device version.

## Game saves

The full game view has a saves panel. Files sit next to the ROM, named like RetroArch. Every overwrite keeps the previous version in the history (`base/saves-history` in the single folder), up to 10 versions of each type. You can restore any version from the history or import a save from emulator folders.

## Emulators & BIOS

![Emulators & BIOS](screenshots/environment.png)

- **Emulators & priorities**: emulator paths and which core to run for each console (★ marks the chosen one).
- **BIOS**: checks BIOS files against libretro checksums: present, missing, wrong checksum. Found BIOS files can be copied into a build.
- **Themes & tools**: a catalog of EmulationStation, Onion and spruceOS themes and useful tools. The kit is downloaded into the app first, then laid out on the card with one button. Each theme goes into its own new folder; nothing existing is overwritten.
- **PortMaster** (button at the bottom left of the Library): a catalog of ports for handhelds.

## Settings

![Settings → Storage](screenshots/settings-storage-en.png)

- **General**: theme (light, dark, same as system), language, section on start, library view, app window (AegisROM window or Edge).
- **Sorting and renaming**, **Scraper**: defaults for these tools.
- **Deletion**: where duplicates and bad dumps go.
- **New ROMs and SD card**: buffer folder, move mode, what to do with games already in the library; card device and firmware.
- **Storage**: where the database is, storage mode, root folder, console folder names, tools folder (chdman).

## Cautions

Read this before you first work with files. It lists what can lead to permanent data loss.

**Back up your library before the first file operation.** The app is in beta and has not been tested on every system. The Windows build of this release has not been tested on real Windows.

### What deletes files permanently

- **"Delete for good" in a browser window.** A browser (and Edge, if the AegisROM window did not open) has no Recycle Bin: files are deleted at once. The window warns about it and asks you to tick "I understand: … files will be deleted for good". The same happens on systems where the app cannot use the Recycle Bin and for files without a path on disk. To delete into the Recycle Bin, run AegisROM in its own window on Windows.
- **1G1R with "Keep a backup of deleted files" unticked** (in the plan or in Settings → Deletion). Duplicates and bad dumps are deleted and cannot be brought back. By default it is ticked and they go to `_Duplicates_1G1R` and `_BadDumps_Junk`; keep it that way until you are sure the plan is right.
- **"Clean up leftovers" in a browser window.** Removes media duplicates without a Recycle Bin. A copy of the file stays in `media/`, but the removed duplicate itself cannot be restored.
- **Batch delete** of a group of ROMs deletes their media too. Check the filter before confirming: with an empty filter the group holds more games than you expect.
- **Undo does not bring back deleted files.** It reverts only moves and renames (not multi-disc grouping).

### What can overwrite data

- **Save sync and Wi-Fi.** If a save changed both in the library and on the device, the newer one by time wins by default. If the device has no clock battery, its date may be wrong and "newer" may be the older save. The app warns about this; check the choice for conflicts. The replaced version stays in the save history (up to 10 per game), but anything older than the tenth is gone.
- **Saves in the game panel.** "Take" copies a file next to the ROM; the current one goes to the history first. The history holds 10 versions of each type: the oldest drop out.
- **Buffer sorting in "replace" mode.** The old ROM in the library is deleted after the new one is written. If the new version is worse, the old one is gone. The default is "keep old".
- **Buffer sorting in "move" mode** (the default) empties the buffer: originals leave the buffer folder for the library.
- **"Save as…"** replaces `aegisrom_db.json` in the chosen folder. The previous file stays as `.bak`, but only the last one: saving again overwrites it too.
- **Updating a build from the library** deletes old ROM versions on the card after writing new ones. Pick exactly the folder the build was written to: if it is the wrong folder, the app warns that it would write everything again.

### What not to do

- **Do not edit `aegisrom_db.json` by hand while the app is running.** The app writes changes to it; your edits may be lost or break the file.
- **Do not open the same database in two copies of the app at once** (for example the installed and the portable one). The last one to save overwrites the other's changes.
- **Do not move or rename ROMs by hand** while an operation is running. If you moved them, run "Full Scan", or library records will point to the old places.
- **Do not pull the card or switch off the handheld during a build export or a Wi-Fi upload.** Wi-Fi can resume, but a card removed while writing may get damaged files.
- **Do not format or wipe the card** before copying the saves off it. Save sync works only with builds exported from AegisROM with "Saves travel with the build" on.
- **Do not confirm a plan without looking.** The plan lists every file. If it says "deleted" or "permanently", read the list.
- **Do not turn on the old card repair steps without need.** "Move ROMs out of service folders and remove those folders" and "Remove Windows junk" are off by default. They delete folders on the card.
- **Do not point the single-folder root at another folder with ROMs** without reading the hint: existing folders are not moved automatically. Moving an old library into the new structure is a separate step.

### If something went wrong

1. Stop the operation with "⏹ STOP": it aborts the task at once.
2. Open "Journal" → "Errors" to see which files were not processed.
3. For moves and renames, press "Undo last operation".
4. Files deleted in the AegisROM window on Windows are in the Recycle Bin; 1G1R duplicates are in `_Duplicates_1G1R` and `_BadDumps_Junk`; old saves are in the save history.
