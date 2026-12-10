// Каталог инструментов и приложений для прошивок (Среда → Темы и тулзы).
// Каждая запись взята со страницы автора или из документации прошивки (ссылка в `source`).
// Если файл можно скачать по постоянному адресу, у записи есть `download`: приложение
// скачает его в набор и само разложит на флешке. Если постоянного адреса нет (имя файла
// в релизе меняется, нужна настройка на устройстве, есть риск), остаётся инструкция
// со ссылкой. Ничего не придумываем: что не подтвердилось, сюда не попало.
//
// Tool and app catalog per firmware (Environment → Themes & tools).
// Every entry comes from the author's page or the firmware docs (link in `source`).
// When a file has a stable address, the entry has `download`: the app adds it to the kit
// and lays it out on the card itself. Without a stable address (release file name changes,
// setup on the device, risk), the entry is an instruction with a link. Nothing is made up:
// whatever could not be confirmed is left out.

import type { SdRepairFirmwareId } from './sdLayout.ts';

export interface Bi {
  en: string;
  ru: string;
}
export interface BiList {
  en: string[];
  ru: string[];
}

// Что из скачанного куда скопировать. from — путь в архиве (после снятия обёртки
// «repo-HEAD/» у архива репозитория; '' — всё содержимое), to — путь внутри папки dest.
// unwrap: если архив целиком лежит в одной папке с именем to, эту папку снимаем.
// What to copy where. from: path inside the archive (after the "repo-HEAD/" wrapper of a
// repository archive is removed; '' = everything), to: path inside the dest folder.
// unwrap: if the whole archive sits in one folder named like `to`, that folder is dropped.
export interface ExtraCopy {
  from: string;
  to: string;
  unwrap?: boolean;
}

export interface ExtraDownload {
  url: string;
  // repo — архив репозитория GitHub (codeload …/zip/HEAD), zip — обычный zip, file — один файл.
  // repo: a GitHub repository archive, zip: a plain zip, file: a single file.
  archive: 'repo' | 'zip' | 'file';
  // Папка назначения от корня карты для каждой прошивки; {platform} — папка устройства MinUI.
  // Destination folder from the card root per firmware; {platform}: the MinUI device folder.
  dest: Partial<Record<SdRepairFirmwareId, string>>;
  copy: ExtraCopy[];
  // Пустые папки, которые нужны инструменту (от корня карты). / Empty folders the tool needs.
  mkdirs?: string[];
}

export type ExtraCategory = 'tools' | 'apps' | 'ports' | 'themes';

export interface ExtraItem {
  id: string;
  name: string;
  author: string;
  category: ExtraCategory;
  firmwares: SdRepairFirmwareId[];
  desc: Bi;
  // Шаги вручную (показываются всегда, у скачиваемых — как пояснение).
  // Manual steps (always shown; for downloadable items they explain what the app does).
  steps: BiList;
  // Страница, где это написано. / The page these facts come from.
  source: string;
  download?: ExtraDownload;
  // Папки устройства MinUI, которые поддерживает пак (из README автора).
  // MinUI device folders the pak supports (from the author's README).
  platforms?: string[];
  warn?: Bi;
}

// Папки устройств MinUI/NextUI, названные в README паков ниже.
// MinUI/NextUI device folders named in the README of the paks below.
export const MINUI_PLATFORMS = ['miyoomini', 'my282', 'my355', 'rg35xxplus', 'tg5040', 'tg5050'] as const;

const ARK: SdRepairFirmwareId[] = ['r36s_arkos', 'r36s_darkos', 'r36s_arkos4clone'];

export const EXTRAS_CATALOG: ExtraItem[] = [
  // ---------- ArkOS / dArkOS / ROCKNIX ----------
  {
    id: 'thememaster',
    name: 'ThemeMaster',
    author: 'JohnIrvine1433',
    category: 'tools',
    firmwares: ['r36s_arkos', 'r36s_darkos', 'r36s_arkos4clone', 'rocknix'],
    desc: {
      en: 'EmulationStation theme manager on the device: browse, download and remove themes over Wi-Fi.',
      ru: 'Менеджер тем EmulationStation прямо на консоли: смотреть, скачивать и удалять темы по Wi-Fi.',
    },
    steps: {
      en: [
        'Download the repository archive and take ThemeMaster.sh and the ThemeMaster folder from it.',
        'ArkOS / dArkOS: put both into tools on EASYROMS; run it from Options → Tools.',
        'ROCKNIX: put both into roms/ports; run it from Ports.',
      ],
      ru: [
        'Скачать архив репозитория и взять из него ThemeMaster.sh и папку ThemeMaster.',
        'ArkOS / dArkOS: положить оба в tools на EASYROMS, запускать из Options → Tools.',
        'ROCKNIX: положить оба в roms/ports, запускать из Ports.',
      ],
    },
    source: 'https://johnirvine1433.github.io/ThemeMaster/',
    download: {
      url: 'https://codeload.github.com/JohnIrvine1433/ThemeMaster/zip/HEAD',
      archive: 'repo',
      dest: { r36s_arkos: 'tools', r36s_darkos: 'tools', r36s_arkos4clone: 'tools', rocknix: 'roms/ports' },
      copy: [
        { from: 'ThemeMaster.sh', to: 'ThemeMaster.sh' },
        { from: 'ThemeMaster', to: 'ThemeMaster' },
      ],
    },
  },
  {
    id: 'r36s-bgm',
    name: 'Background Music Player',
    author: 'SjslTech',
    category: 'tools',
    firmwares: ARK,
    desc: {
      en: 'Plays your own music in the background from the Tools menu. Game sound is muted while it plays.',
      ru: 'Играет свою музыку в фоне из меню Tools. Пока играет, звук игр выключен.',
    },
    steps: {
      en: [
        'Copy Background_Music_Player.sh into tools on EASYROMS.',
        'Create a music folder on EASYROMS and put MP3, FLAC or OGG files into it.',
        'On the console: Options → Tools → Background Music Player.',
      ],
      ru: [
        'Скопировать Background_Music_Player.sh в tools на EASYROMS.',
        'Создать на EASYROMS папку music и положить туда MP3, FLAC или OGG.',
        'На консоли: Options → Tools → Background Music Player.',
      ],
    },
    source: 'https://github.com/SjslTech/R36S-Background-Music-Player',
    download: {
      url: 'https://raw.githubusercontent.com/SjslTech/R36S-Background-Music-Player/HEAD/Background_Music_Player.sh',
      archive: 'file',
      dest: { r36s_arkos: 'tools', r36s_darkos: 'tools', r36s_arkos4clone: 'tools' },
      copy: [{ from: '', to: 'Background_Music_Player.sh' }],
      mkdirs: ['music'],
    },
  },
  {
    id: 'portmaster',
    name: 'PortMaster',
    author: 'PortsMaster',
    category: 'ports',
    firmwares: ['r36s_arkos', 'r36s_darkos', 'r36s_arkos4clone', 'rocknix', 'anbernic_muos', 'anbernic_knulli', 'amberelec'],
    desc: {
      en: 'Installer of PC game ports. Most firmwares ship it already; the ports themselves are in Emulators & BIOS → PortMaster.',
      ru: 'Установщик портов PC-игр. В большинстве прошивок уже есть; сами порты ставятся в «Эмуляторы и BIOS» → PortMaster.',
    },
    steps: {
      en: [
        'First look for it on the console: ArkOS and ROCKNIX — Tools; muOS — Applications; most others — Ports.',
        'KNULLI: Ports → "Install PortMaster", run it once.',
        'If it is missing: download Install.PortMaster.sh from the releases page and put it into the ports folder (AmberELEC and ROCKNIX: roms/ports, muOS: ROMS/Ports, KNULLI: roms/ports on SHARE, ArkOS: ports). Then run "Install PortMaster" from Ports. Wi-Fi is needed.',
      ],
      ru: [
        'Сначала поискать на консоли: ArkOS и ROCKNIX — Tools; muOS — Applications; в остальных обычно Ports.',
        'KNULLI: Ports → «Install PortMaster», запустить один раз.',
        'Если его нет: скачать Install.PortMaster.sh со страницы релизов и положить в папку портов (AmberELEC и ROCKNIX: roms/ports, muOS: ROMS/Ports, KNULLI: roms/ports на SHARE, ArkOS: ports). Затем запустить «Install PortMaster» из Ports. Нужен Wi-Fi.',
      ],
    },
    source: 'https://portmaster.games/installation/installing-portmaster/',
  },

  // ---------- MinUI ----------
  {
    id: 'minui-terminal',
    name: 'Terminal',
    author: 'josegonzalez',
    category: 'tools',
    firmwares: ['minui'],
    platforms: ['my355', 'rg35xxplus', 'tg5040', 'tg5050'],
    desc: {
      en: 'Terminal emulator (TermSP) with an on-screen keyboard: Tools → Terminal.',
      ru: 'Терминал (TermSP) с экранной клавиатурой: Tools → Terminal.',
    },
    steps: {
      en: ['Download Terminal.pak.zip from the latest release.', 'Unpack it into Tools/<device>/ so that Tools/<device>/Terminal.pak/launch.sh exists.'],
      ru: ['Скачать Terminal.pak.zip из последнего релиза.', 'Распаковать в Tools/<устройство>/, чтобы был файл Tools/<устройство>/Terminal.pak/launch.sh.'],
    },
    source: 'https://github.com/josegonzalez/minui-terminal-pak',
    download: {
      url: 'https://github.com/josegonzalez/minui-terminal-pak/releases/latest/download/Terminal.pak.zip',
      archive: 'zip',
      dest: { minui: 'Tools/{platform}' },
      copy: [{ from: '', to: 'Terminal.pak', unwrap: true }],
    },
  },
  {
    id: 'minui-syncthing',
    name: 'Syncthing',
    author: 'josegonzalez',
    category: 'tools',
    firmwares: ['minui'],
    platforms: ['miyoomini', 'my282', 'my355', 'rg35xxplus', 'tg5040', 'tg5050'],
    desc: {
      en: 'Syncs folders (for example saves) with your PC over Wi-Fi. Web UI on port 8384, login minui:minui.',
      ru: 'Синхронизирует папки (например, сохранения) с ПК по Wi-Fi. Веб-интерфейс на порту 8384, вход minui:minui.',
    },
    steps: {
      en: ['Download Syncthing.pak.zip from the latest release.', 'Unpack it into Tools/<device>/ so that Tools/<device>/Syncthing.pak/launch.sh exists.'],
      ru: ['Скачать Syncthing.pak.zip из последнего релиза.', 'Распаковать в Tools/<устройство>/, чтобы был файл Tools/<устройство>/Syncthing.pak/launch.sh.'],
    },
    source: 'https://github.com/josegonzalez/minui-syncthing-pak',
    download: {
      url: 'https://github.com/josegonzalez/minui-syncthing-pak/releases/latest/download/Syncthing.pak.zip',
      archive: 'zip',
      dest: { minui: 'Tools/{platform}' },
      copy: [{ from: '', to: 'Syncthing.pak', unwrap: true }],
    },
    warn: {
      en: 'Miyoo Mini Plus only, not the plain Miyoo Mini (no Wi-Fi).',
      ru: 'Только Miyoo Mini Plus, не обычный Miyoo Mini (нет Wi-Fi).',
    },
  },
  {
    id: 'minui-grout',
    name: 'Grout (RomM)',
    author: 'rommapp',
    category: 'apps',
    firmwares: ['minui'],
    platforms: [...MINUI_PLATFORMS],
    desc: {
      en: 'Client for a RomM server: download games from your own RomM library over Wi-Fi.',
      ru: 'Клиент сервера RomM: качать игры из своей библиотеки RomM по Wi-Fi.',
    },
    steps: {
      en: ['Download Grout-MinUI.zip from the latest release.', 'Put the Grout.pak folder into Tools/<device>/ and start it from Tools.'],
      ru: ['Скачать Grout-MinUI.zip из последнего релиза.', 'Положить папку Grout.pak в Tools/<устройство>/ и запускать из Tools.'],
    },
    source: 'https://grout.romm.app/getting-started/install-minui/',
    download: {
      url: 'https://github.com/rommapp/grout/releases/latest/download/Grout-MinUI.zip',
      archive: 'zip',
      dest: { minui: 'Tools/{platform}' },
      copy: [{ from: '', to: 'Grout.pak', unwrap: true }],
    },
  },
  {
    id: 'minui-portmaster',
    name: 'PortMaster for MinUI',
    author: 'ben16w',
    category: 'ports',
    firmwares: ['minui'],
    desc: {
      en: 'PortMaster as an Emu pak for MinUI. Made and tested for TrimUI (tg5040) only.',
      ru: 'PortMaster как Emu-пак для MinUI. Сделан и проверен только для TrimUI (tg5040).',
    },
    steps: {
      en: [
        'Download PORTS.pak.zip (not the .pakz file) from the releases page.',
        'Unpack it into Emus/tg5040/ so that Emus/tg5040/PORTS.pak/launch.sh exists.',
        'Create the folder "Roms/Ports (PORTS)" and an empty file Portmaster.sh inside it.',
      ],
      ru: [
        'Скачать PORTS.pak.zip (не .pakz) со страницы релизов.',
        'Распаковать в Emus/tg5040/, чтобы был файл Emus/tg5040/PORTS.pak/launch.sh.',
        'Создать папку «Roms/Ports (PORTS)» и в ней пустой файл Portmaster.sh.',
      ],
    },
    source: 'https://github.com/ben16w/minui-portmaster',
  },

  // ---------- Onion OS ----------
  {
    id: 'onion-speedtest',
    name: 'Speed Test',
    author: 'josegonzalez',
    category: 'apps',
    firmwares: ['miyoo_onion'],
    desc: { en: 'Internet speed test on the Miyoo Mini Plus.', ru: 'Проверка скорости интернета на Miyoo Mini Plus.' },
    steps: {
      en: ['Copy the SpeedTest folder from the repository into App on the card.', 'Check that App/SpeedTest/config.json exists.'],
      ru: ['Скопировать папку SpeedTest из репозитория в App на карте.', 'Проверить, что есть App/SpeedTest/config.json.'],
    },
    source: 'https://github.com/josegonzalez/miyoo-speedtest',
    download: {
      url: 'https://codeload.github.com/josegonzalez/miyoo-speedtest/zip/HEAD',
      archive: 'repo',
      dest: { miyoo_onion: 'App' },
      copy: [{ from: 'SpeedTest', to: 'SpeedTest' }],
    },
    warn: { en: 'Needs Wi-Fi: Miyoo Mini Plus only.', ru: 'Нужен Wi-Fi: только Miyoo Mini Plus.' },
  },
  {
    id: 'onion-timefix',
    name: 'Time Quick Fix',
    author: 'hotcereal',
    category: 'apps',
    firmwares: ['miyoo_onion'],
    desc: {
      en: 'Sets the clock over the internet (NTP and Cloudflare).',
      ru: 'Ставит часы по интернету (NTP и Cloudflare).',
    },
    steps: {
      en: [
        'Copy App/TimeQuickFix from the repository into App on the card.',
        'The time zone is UTC-0 by default: change export TZ=UTC-0 in App/TimeQuickFix/launch.sh to your offset.',
      ],
      ru: [
        'Скопировать App/TimeQuickFix из репозитория в App на карте.',
        'По умолчанию пояс UTC-0: поменять export TZ=UTC-0 в App/TimeQuickFix/launch.sh на свой.',
      ],
    },
    source: 'https://github.com/hotcereal/time-quick-fix',
    download: {
      url: 'https://codeload.github.com/hotcereal/time-quick-fix/zip/HEAD',
      archive: 'repo',
      dest: { miyoo_onion: 'App' },
      copy: [{ from: 'App/TimeQuickFix', to: 'TimeQuickFix' }],
    },
    warn: { en: 'Needs Onion 4.2 or newer and Wi-Fi (Miyoo Mini Plus).', ru: 'Нужен Onion 4.2 или новее и Wi-Fi (Miyoo Mini Plus).' },
  },
  {
    id: 'onion-wthr',
    name: 'Wthr',
    author: 'trashplusplus',
    category: 'apps',
    firmwares: ['miyoo_onion'],
    desc: { en: 'Weather forecast app.', ru: 'Прогноз погоды.' },
    steps: {
      en: ['Download the latest release archive.', 'Copy the Wthr folder from it into App on the card.'],
      ru: ['Скачать архив последнего релиза.', 'Скопировать из него папку Wthr в App на карте.'],
    },
    source: 'https://github.com/trashplusplus/wthr',
  },
  {
    id: 'onion-ffplay',
    name: 'Video player (ffplay)',
    author: 'BoboTraX',
    category: 'apps',
    firmwares: ['miyoo_onion'],
    desc: { en: 'Video player. Videos go into Media/Videos.', ru: 'Видеоплеер. Видео кладутся в Media/Videos.' },
    steps: {
      en: ['Download the latest release.', 'Unpack the archive into the root of the card.', 'Put videos into Media/Videos (one level of subfolders).'],
      ru: ['Скачать последний релиз.', 'Распаковать архив в корень карты.', 'Видео положить в Media/Videos (подпапки только на один уровень).'],
    },
    source: 'https://onionui.github.io/docs/4.1/third-party',
  },
  {
    id: 'onion-logotweak',
    name: 'Easy Logotweak',
    author: 'Schmurtz',
    category: 'tools',
    firmwares: ['miyoo_onion'],
    desc: { en: 'Changes the Miyoo Mini boot logo.', ru: 'Меняет загрузочный логотип Miyoo Mini.' },
    steps: {
      en: ['Download the latest release.', 'Unpack the archive into the root of the card and start it from Apps.'],
      ru: ['Скачать последний релиз.', 'Распаковать архив в корень карты и запустить из Apps.'],
    },
    source: 'https://github.com/schmurtzm/Miyoo-Mini-easy-logotweak',
    warn: {
      en: 'Writes to the firmware. The author says the risk of bricking is very low but not zero; charge the battery first.',
      ru: 'Пишет в прошивку. Автор говорит, что риск «окирпичить» очень мал, но есть; сначала зарядить батарею.',
    },
  },
  ...(
    [
      ['onion-cloudsaves', 'Cloud Saves', 'hotcereal', 'cloud-saves', 'Uploads and downloads saves with rclone.', 'Загружает и скачивает сохранения через rclone.'],
      ['onion-screencap', 'Screen Capture Toolkit', 'XK9274', 'screen-capture-toolkit', 'Screen capture: Twitch, VNC, RTMP or a file.', 'Захват экрана: Twitch, VNC, RTMP или файл.'],
      ['onion-spotify', 'Spotify Client', 'XK9274', 'spotify-client', 'Spotify client (ncspot).', 'Клиент Spotify (ncspot).'],
      ['onion-syncthing', 'Syncthing', 'XK9274', 'syncthing', 'Syncs folders with your PC over Wi-Fi.', 'Синхронизирует папки с ПК по Wi-Fi.'],
      ['onion-flipclock', 'Flip Clock', 'Onion community', 'flip-clock', 'Flip clock.', 'Перекидные часы.'],
    ] as const
  ).map(
    ([id, name, author, page, en, ru]): ExtraItem => ({
      id,
      name,
      author,
      category: 'apps',
      firmwares: ['miyoo_onion'],
      desc: { en, ru },
      steps: {
        en: ['Open the app page in the Onion docs and follow its install steps.'],
        ru: ['Открыть страницу приложения в документации Onion и поставить по её шагам.'],
      },
      source: `https://onionui.github.io/docs/apps/${page}`,
    })
  ),

  // ---------- Темы прошивок без каталога в приложении / firmware themes without an in-app catalog ----------
  {
    id: 'batocera-themes',
    name: 'Batocera / KNULLI themes',
    author: 'Batocera',
    category: 'themes',
    firmwares: ['batocera', 'anbernic_knulli'],
    desc: {
      en: 'Themes are installed by the firmware itself, with previews.',
      ru: 'Темы ставит сама прошивка, с превью.',
    },
    steps: {
      en: ['On the console: UPDATES & DOWNLOADS → THEMES.', 'The same list on the web: batocera.org/themes.php.'],
      ru: ['На консоли: UPDATES & DOWNLOADS → THEMES.', 'Тот же список на сайте: batocera.org/themes.php.'],
    },
    source: 'https://wiki.batocera.org/themes',
  },
  {
    id: 'muos-themes',
    name: 'muOS themes',
    author: 'muOS',
    category: 'themes',
    firmwares: ['anbernic_muos'],
    desc: {
      en: 'muOS downloads themes on the device from its own online catalogue.',
      ru: 'muOS качает темы на самой консоли из своего онлайн-каталога.',
    },
    steps: {
      en: ['On the console open Theme Download, pick a theme and download it; no PC needed.'],
      ru: ['На консоли открыть Theme Download, выбрать тему и скачать; ПК не нужен.'],
    },
    source: 'https://muos.dev/tour/modules/muxthemedown',
  },
];

export function extrasForFirmware(fw: SdRepairFirmwareId): ExtraItem[] {
  return EXTRAS_CATALOG.filter((x) => x.firmwares.includes(fw));
}

export function biText(v: Bi, lang: string): string {
  return lang === 'ru' ? v.ru : v.en;
}
export function biList(v: BiList, lang: string): string[] {
  return lang === 'ru' ? v.ru : v.en;
}

// Папка назначения на карте или null, если для прошивки инструмент не скачивается.
// The destination folder on the card, or null when the tool is not downloadable there.
export function extraDestFor(item: ExtraItem, fw: SdRepairFirmwareId, platform?: string): string | null {
  const d = item.download?.dest[fw];
  if (d === undefined) return null;
  if (d.includes('{platform}')) {
    if (!platform || !item.platforms?.includes(platform)) return null;
    return d.replace('{platform}', platform);
  }
  return d;
}
