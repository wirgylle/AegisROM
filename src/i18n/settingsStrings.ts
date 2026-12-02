// Тексты окна «Настройки». Подписи вариантов берутся из уже переведённых ключей разделов.
// Settings window strings. Option labels reuse the already translated section keys.
// Пока EN и RU; остальные языки показывают английский текст.
// EN and RU for now; other languages fall back to English.

type Dict = Record<string, string>;

const EN: Dict = {
  'settings.button': 'Settings',
  'settings.title': 'Settings',
  'settings.intro':
    'Defaults the app uses every time it opens. Switches inside a section still change only the current session.',
  'settings.tab.general': 'General',
  'settings.tab.rename': 'Sorting and renaming',
  'settings.tab.scraper': 'Scraper',
  'settings.tab.delete': 'Deletion',
  'settings.tab.combine': 'New ROMs and SD card',
  'settings.window': 'App window',
  'settings.window.native': 'AegisROM window',
  'settings.window.edge': 'Microsoft Edge',
  'settings.window.hint': 'Applies from the next start. Edge is the fallback if the AegisROM window does not open.',
  'settings.window.restart': 'Restart AegisROM to apply.',
  'settings.window.autoFallback': 'The AegisROM window did not open last time, so Edge was switched on.',
  'settings.window.noWebview2': 'WebView2 Runtime is not installed, so Edge is used.',
  'settings.window.flag': 'Edge is forced by --legacy-window.',
  'settings.theme': 'Theme',
  'settings.theme.system': 'Same as system',
  'settings.theme.light': 'Light',
  'settings.theme.dark': 'Dark',
  'settings.language': 'Language',
  'settings.startSection': 'Section on start',
  'settings.libraryView': 'Library view on start',
  'settings.librarySort': 'Library sorting',
  'settings.sidebarGroup': 'Sidebar categories',
  'settings.renameHint': 'The file name template itself is set in the Tools section, in Naming rules.',
  'settings.scraperHint':
    'Your ScreenScraper login is entered in the Tools section.',
  'settings.deleteHint':
    'When on, duplicates and bad dumps go to the _Duplicates_1G1R and _BadDumps_Junk folders, so you can bring them back. When off, they are deleted permanently.',
  'settings.combineTitle': 'Add new ROMs (buffer folder)',
  'settings.sdTitle': 'SD card',
  'settings.sdFirmware': 'Device and firmware',
  'settings.reset': 'Reset to defaults',
  'settings.cancel': 'Cancel',
  'settings.save': 'Save',
  'settings.savedLog': '⚙ Settings saved. They apply now and on every start.',
};

const RU: Dict = {
  'settings.button': 'Настройки',
  'settings.title': 'Настройки',
  'settings.intro':
    'Значения, с которыми приложение открывается каждый раз. Переключатели внутри разделов по-прежнему меняют только текущий сеанс.',
  'settings.tab.general': 'Общие',
  'settings.tab.rename': 'Сортировка и переименование',
  'settings.tab.scraper': 'Скраппер',
  'settings.tab.delete': 'Удаление',
  'settings.tab.combine': 'Новые ромы и флешка',
  'settings.window': 'Окно приложения',
  'settings.window.native': 'Окно AegisROM',
  'settings.window.edge': 'Microsoft Edge',
  'settings.window.hint': 'Действует со следующего запуска. Если окно AegisROM не откроется, включится Edge.',
  'settings.window.restart': 'Перезапустите AegisROM, чтобы применить.',
  'settings.window.autoFallback': 'В прошлый раз окно AegisROM не открылось, поэтому включён Edge.',
  'settings.window.noWebview2': 'WebView2 Runtime не установлен, поэтому используется Edge.',
  'settings.window.flag': 'Edge включён ключом --legacy-window.',
  'settings.theme': 'Тема',
  'settings.theme.system': 'Как в системе',
  'settings.theme.light': 'Светлая',
  'settings.theme.dark': 'Тёмная',
  'settings.language': 'Язык',
  'settings.startSection': 'Раздел при открытии',
  'settings.libraryView': 'Вид библиотеки при открытии',
  'settings.librarySort': 'Сортировка библиотеки',
  'settings.sidebarGroup': 'Категории в боковой панели',
  'settings.renameHint': 'Сам шаблон имени файла задаётся в разделе «Инструменты», в «Правилах имён».',
  'settings.scraperHint':
    'Логин ScreenScraper вводится в разделе «Инструменты».',
  'settings.deleteHint':
    'Если включено, дубли и плохие дампы уходят в папки _Duplicates_1G1R и _BadDumps_Junk, и их можно вернуть. Если выключено, они удаляются безвозвратно.',
  'settings.combineTitle': 'Добавить новые ромы (буферная папка)',
  'settings.sdTitle': 'Флешка',
  'settings.sdFirmware': 'Устройство и прошивка',
  'settings.reset': 'Сбросить к стандартным',
  'settings.cancel': 'Отмена',
  'settings.save': 'Сохранить',
  'settings.savedLog': '⚙ Настройки сохранены. Действуют сейчас и при каждом запуске.',
};

export const SETTINGS_STRINGS: Record<string, Dict> = { en: EN, ru: RU };
