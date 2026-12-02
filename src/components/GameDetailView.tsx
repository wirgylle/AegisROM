import React, { useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cpu,
  FileText,
  Gamepad2,
  HardDrive,
  Images,
  Layers,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react';
import { localizeGenre, useI18n } from '../i18n/translations';
import { localizeSizeUnits } from '../i18n/format';
import type { UnifiedGameRow } from './FigmaConceptStudio';
import { DEVICE_EXPORT_PROFILES, EMULATOR_CATALOG, EXTENDED_CONSOLE_CATALOG } from '../data/consoleSteamCatalog';
import { normalizeConsoleKeyForEmulator } from './EnvironmentEmulatorsTab';

// Полный вид игры в средней колонке Библиотеки (двойной щелчок по рому или «Подробнее» в правой панели).
// Здесь всё, что приложение знает об игре: медиа, коллекции и серии, описание, хаки, где запускается,
// файлы и сохранения. Чего в данных нет (читы), показано как место под будущее, без выдуманных данных.
//
// The full game view in the Library's middle column (double click a ROM, or "Details" in the right panel).
// Everything the app knows about the game; what has no data yet (cheats) is a placeholder, nothing made up.

const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    back: 'Back to library',
    library: 'Library',
    crumbs: 'Where you are',
    backHint: 'Esc',
    groups: 'Collections and series',
    groupsHint: 'Other versions of this game, the same series in your library and the description from Wikidata.',
    desc: 'Description',
    descNone: 'No description in the database yet. Fill it in the Editor or import gamelist.xml.',
    mod: 'Hacks and patches',
    modOriginal: 'Original: no hack, translation or patch found.',
    modUnknown: 'Not checked yet. A rescan of the folder tells hacks and patches apart.',
    modLang: 'Language',
    media: 'Media',
    mediaHint: 'Covers, screenshots, videos, maps, cartridge and other files Skraper downloaded.',
    run: 'Where it runs',
    runCore: 'Built-in player',
    runCoreNone: 'No built-in core for this console. Use an external emulator.',
    runPriority: 'Your emulator',
    runPath: 'Path',
    runAll: 'Emulators for {console}',
    runAllNone: 'No emulators for this console in the catalog.',
    runSetup: 'Set up in Emulators & BIOS',
    runBios: 'BIOS needed',
    runBiosNone: 'No BIOS needed.',
    runDevices: 'Handhelds and firmware',
    runDevicesNone: 'No device profile lists this console.',
    files: 'Files',
    fOld: 'Source file',
    fClean: 'Clean name',
    fFolder: 'Multi-disc folder',
    fPath: 'Path',
    fSize: 'Size',
    fCrc: 'CRC32',
    fSerial: 'Serial',
    fTitleSrc: 'Title source',
    fTitleNote: 'Title note',
    saves: 'Saves',
    soon: 'Coming later',
    cheats: 'Cheats',
    cheatsHint: 'Cheat codes for this game will appear here. The app has no cheat data yet.',
    developer: 'Developer',
    publisher: 'Publisher',
    players: 'Players',
    rating: 'Rating',
    region: 'Region',
  },
  ru: {
    back: 'Назад к библиотеке',
    library: 'Библиотека',
    crumbs: 'Где вы',
    backHint: 'Esc',
    groups: 'Коллекции и серии',
    groupsHint: 'Другие версии этой игры, та же серия в библиотеке и описание из Wikidata.',
    desc: 'Описание',
    descNone: 'Описания в базе пока нет. Его можно заполнить в Редакторе или импортом gamelist.xml.',
    mod: 'Хаки и патчи',
    modOriginal: 'Оригинал: хаков, переводов и патчей не найдено.',
    modUnknown: 'Ещё не проверялось. Повторный скан папки отличит хаки и патчи.',
    modLang: 'Язык',
    media: 'Медиа',
    mediaHint: 'Обложки, скриншоты, видео, карты, картридж и другие файлы, которые скачал Skraper.',
    run: 'Где запускается',
    runCore: 'Встроенный запуск',
    runCoreNone: 'Встроенного ядра для этой консоли нет. Запуск через внешний эмулятор.',
    runPriority: 'Ваш эмулятор',
    runPath: 'Путь',
    runAll: 'Эмуляторы для {console}',
    runAllNone: 'В каталоге нет эмуляторов для этой консоли.',
    runSetup: 'Настроить в «Эмуляторы и BIOS»',
    runBios: 'Нужен BIOS',
    runBiosNone: 'BIOS не нужен.',
    runDevices: 'Консоли и прошивки',
    runDevicesNone: 'Ни один профиль устройства не поддерживает эту консоль.',
    files: 'Файлы',
    fOld: 'Исходный файл',
    fClean: 'Чистое имя',
    fFolder: 'Папка дисков',
    fPath: 'Путь',
    fSize: 'Размер',
    fCrc: 'CRC32',
    fSerial: 'Серийный номер',
    fTitleSrc: 'Откуда название',
    fTitleNote: 'Про название',
    saves: 'Сохранения',
    soon: 'Позже',
    cheats: 'Читы',
    cheatsHint: 'Здесь появятся чит-коды для этой игры. Данных о читах в приложении пока нет.',
    developer: 'Разработчик',
    publisher: 'Издатель',
    players: 'Игроков',
    rating: 'Рейтинг',
    region: 'Регион',
  },
};

export interface GameDetailViewProps {
  game: UnifiedGameRow;
  onBack: () => void;
  /** Обложка с видео по наведению. / Cover with hover video. */
  cover: React.ReactNode;
  /** Версии обложки (V1, V2…). / Cover versions. */
  mediaVersions?: React.ReactNode;
  /** Все медиа игры. / Every media file of the game. */
  gallery: React.ReactNode;
  /** Кнопки коллекции, серии и «В коллекцию». / Collection, series and "Add to group" buttons. */
  groupButtons: React.ReactNode;
  /** Версии, серия и описание из Wikidata. / Versions, series and the Wikidata description. */
  relations: React.ReactNode;
  /** «Играть», «В сборку», мануал, внешний эмулятор. / Play, add to build, manual, external emulator. */
  actions: React.ReactNode;
  /** Переключатель дисков. / Disc switcher. */
  discs?: React.ReactNode;
  saves: React.ReactNode;
  /** Блок PortMaster для портов. / PortMaster block for ports. */
  portExtra?: React.ReactNode;
  /** Действия с ромом: правка, файл, копии, медиа. / ROM actions: edit, file, copies, media. */
  romActions?: React.ReactNode;
  /** Встроенное ядро («Играть» в окне), если есть. / Built-in core label, if any. */
  builtInCore?: string | null;
  priorityEmulatorId: string;
  priorityEmulatorName: string;
  exePath: string;
  onOpenEnv: () => void;
}

export const GameDetailView: React.FC<GameDetailViewProps> = ({
  game,
  onBack,
  cover,
  mediaVersions,
  gallery,
  groupButtons,
  relations,
  actions,
  discs,
  saves,
  portExtra,
  romActions,
  builtInCore,
  priorityEmulatorId,
  priorityEmulatorName,
  exePath,
  onOpenEnv,
}) => {
  const { t, lang } = useI18n();
  const s = STR[lang === 'ru' ? 'ru' : 'en'];

  // Esc — назад, если не открыто окно поверх. / Esc goes back unless a dialog is on top.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], .fixed.inset-0')) return;
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const cKey = normalizeConsoleKeyForEmulator(game.consoleShort);
  const consoleMeta = EXTENDED_CONSOLE_CATALOG[cKey];
  const emulators = EMULATOR_CATALOG.filter((e) => e.supportedConsoles.includes(cKey));
  const devices = DEVICE_EXPORT_PROFILES.filter((d) => d.supportedConsoles.includes(cKey));
  const bios = (consoleMeta?.requiredBios || []).filter(Boolean);

  const isMod = Boolean(game.modKind && game.modKind !== 'original');
  const hasMulti = Boolean(game.discs && game.discs.length > 1);

  const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 min-w-0';
  const h = 'text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2';
  const hint = 'text-xs text-slate-500 dark:text-slate-400';
  const row = 'flex justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-xs';
  const k = 'text-slate-500 dark:text-slate-400 shrink-0';
  const chip = 'px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200';

  const metaLine = [
    game.year ? `${game.year}${t('lib.yearSuffix')}` : '',
    game.genre ? localizeGenre(game.genre, t) : '',
    game.region,
    localizeSizeUnits(game.size, t),
  ]
    .filter(Boolean)
    .join(' · ');
  const extraFacts: Array<[string, string | undefined]> = [
    [s.developer, game.developer],
    [s.publisher, game.publisher],
    [s.players, game.players],
    [s.rating, game.rating],
  ];

  return (
    <div className="space-y-4" data-testid="game-detail">
      {/* Кнопка «Назад» заметная, а крошки «Библиотека › консоль › игра» тоже ведут к списку.
          A visible Back button; the "Library › console › game" crumbs lead back to the list too. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onBack}
          data-testid="game-detail-back"
          className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{s.back}</span>
          <kbd className="ml-1 text-[10px] font-mono text-slate-400 border border-slate-300 dark:border-slate-700 rounded px-1">{s.backHint}</kbd>
        </button>
        <nav aria-label={s.crumbs} className="min-w-0 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={onBack}
            data-testid="game-detail-crumb-library"
            className="font-semibold text-accent dark:text-accent-dark hover:underline cursor-pointer shrink-0"
          >
            {s.library}
          </button>
          <span aria-hidden="true">›</span>
          <span className="shrink-0">{game.consoleShort}</span>
          <span aria-hidden="true">›</span>
          <span className="truncate text-slate-700 dark:text-slate-200" aria-current="page">{game.title}</span>
        </nav>
      </div>

      {/* Шапка: обложка и главное. / Header: cover and the essentials. */}
      <div className="grid gap-5 md:grid-cols-[minmax(200px,280px)_1fr] items-start">
        <div className="space-y-3 min-w-0">
          {cover}
          {mediaVersions}
        </div>
        <div className="space-y-4 min-w-0">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md px-2 py-0.5">
                {game.consoleShort} · {game.bitness}
              </span>
              {isMod && (
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 rounded-md px-2 py-0.5">
                  {t(`hack.kind.${game.modKind}`, game.modKind || '')}
                  {game.modTag ? ` [${game.modTag}]` : ''}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-semibold leading-tight text-slate-900 dark:text-slate-100 break-words">{game.title}</h2>
            <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {metaLine}
            </div>
            {extraFacts.some(([, v]) => v) && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {extraFacts
                  .filter(([, v]) => v)
                  .map(([label, v]) => (
                    <span key={label} className={chip}>
                      <span className="text-slate-500 dark:text-slate-400">{label}:</span> {v}
                    </span>
                  ))}
              </div>
            )}
          </div>

          {actions}
          {groupButtons}

          {/* Описание из базы (gamelist.xml / Редактор). / Description from the database. */}
          <div className="space-y-1.5">
            <div className={h}>
              <BookOpen className="w-4 h-4 text-slate-400" />
              {s.desc}
            </div>
            {game.desc ? (
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">{game.desc}</p>
            ) : (
              <p className={hint}>{s.descNone}</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2 items-start">
        {romActions}

        {/* Коллекции и серии + Wikidata. / Collections and series + Wikidata. */}
        <section className={card}>
          <div className={h}>
            <Layers className="w-4 h-4 text-slate-400" />
            {s.groups}
          </div>
          <p className={hint}>{s.groupsHint}</p>
          {relations}
        </section>

        {/* Хаки и патчи. / Hacks and patches. */}
        <section className={card}>
          <div className={h}>
            <Wand2 className="w-4 h-4 text-slate-400" />
            {s.mod}
          </div>
          {isMod ? (
            <div className="text-sm space-y-1">
              <div className="font-semibold text-violet-700 dark:text-violet-300">
                {t(`hack.kind.${game.modKind}`, game.modKind || '')}
                {game.modTag ? ` [${game.modTag}]` : ''}
              </div>
              {game.modLang && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {s.modLang}: {game.modLang}
                </div>
              )}
              {game.modNote && <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">{game.modNote}</p>}
            </div>
          ) : game.modKind === 'original' ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-400">{game.modNote || s.modOriginal}</p>
          ) : (
            <p className={hint}>{s.modUnknown}</p>
          )}
        </section>

        {/* Медиа. / Media. */}
        <section className={`${card} xl:col-span-2`}>
          <div className={h}>
            <Images className="w-4 h-4 text-slate-400" />
            {s.media}
          </div>
          <p className={hint}>{s.mediaHint}</p>
          {gallery}
        </section>

        {/* Где запускается. / Where it runs. */}
        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <div className={h}>
              <Gamepad2 className="w-4 h-4 text-slate-400" />
              {s.run}
            </div>
            <button
              type="button"
              onClick={onOpenEnv}
              className="h-7 px-2.5 rounded-md text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {s.runSetup}
            </button>
          </div>
          <div>
            <div className={row}>
              <span className={k}>{s.runCore}</span>
              <span className={`text-right ${builtInCore ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {builtInCore || s.runCoreNone}
              </span>
            </div>
            <div className={row}>
              <span className={k}>{s.runPriority}</span>
              <span className="font-semibold text-accent truncate">{priorityEmulatorName}</span>
            </div>
            <div className={row}>
              <span className={k}>{s.runPath}</span>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate" title={exePath}>
                {exePath}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              {s.runAll.replace('{console}', game.consoleShort)}
            </div>
            {emulators.length ? (
              <ul className="space-y-1">
                {emulators.map((e) => (
                  <li key={e.id} className="text-xs flex items-start gap-1.5" title={e.description}>
                    {e.id === priorityEmulatorId ? (
                      <Star className="w-3.5 h-3.5 mt-px shrink-0 fill-amber-400 text-amber-400" />
                    ) : (
                      <span className="w-3.5 shrink-0" />
                    )}
                    <span className="text-slate-800 dark:text-slate-200">{e.name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={hint}>{s.runAllNone}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{s.runBios}</div>
            {bios.length ? (
              <div className="flex flex-wrap gap-1">
                {bios.map((b) => (
                  <span key={b} className={`${chip} font-mono text-[11px]`}>
                    {b}
                  </span>
                ))}
              </div>
            ) : (
              <p className={hint}>{s.runBiosNone}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5" />
              {s.runDevices}
            </div>
            {devices.length ? (
              <div className="flex flex-wrap gap-1">
                {devices.map((d) => (
                  <span key={d.id} className={chip} title={d.name}>
                    {d.shortBadge}
                  </span>
                ))}
              </div>
            ) : (
              <p className={hint}>{s.runDevicesNone}</p>
            )}
          </div>
          {portExtra}
        </section>

        {/* Файлы. / Files. */}
        <section className={card}>
          <div className={h}>
            <FileText className="w-4 h-4 text-slate-400" />
            {s.files}
          </div>
          <div>
            <div className={row}>
              <span className={k}>{s.fOld}</span>
              <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate" title={game.oldFile}>
                {game.oldFile}
              </span>
            </div>
            <div className={row}>
              <span className={k}>{hasMulti ? s.fFolder : s.fClean}</span>
              <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate" title={game.cleanFile}>
                {hasMulti && game.multiDiscFolderName ? game.multiDiscFolderName : game.cleanFile}
              </span>
            </div>
            {game.relativePath && (
              <div className={row}>
                <span className={k}>{s.fPath}</span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate" title={game.relativePath}>
                  {game.relativePath}
                </span>
              </div>
            )}
            {game.size && (
              <div className={row}>
                <span className={k}>{s.fSize}</span>
                <span className="tabular-nums text-slate-800 dark:text-slate-200">{localizeSizeUnits(game.size, t)}</span>
              </div>
            )}
            {game.crc32 && (
              <div className={row}>
                <span className={k}>{s.fCrc}</span>
                <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200">{game.crc32}</span>
              </div>
            )}
            {game.serial && (
              <div className={row}>
                <span className={k}>{s.fSerial}</span>
                <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200">{game.serial}</span>
              </div>
            )}
            {game.titleSource && (
              <div className={row}>
                <span className={k}>{s.fTitleSrc}</span>
                <span className="text-slate-800 dark:text-slate-200">{t(`title.src.${game.titleSource}`, game.titleSource)}</span>
              </div>
            )}
            {game.titleNote && (
              <div className={row}>
                <span className={k}>{s.fTitleNote}</span>
                <span className="text-amber-600 dark:text-amber-400 text-right">{game.titleNote}</span>
              </div>
            )}
          </div>
          {discs}
        </section>

        {/* Сохранения. / Saves. */}
        <section className="min-w-0">{saves}</section>

        {/* Места под будущее. / Placeholders for later. */}
        <section className={`${card} border-dashed`}>
          <div className="flex items-center justify-between gap-2">
            <div className={h}>
              <Sparkles className="w-4 h-4 text-slate-400" />
              {s.cheats}
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{s.soon}</span>
          </div>
          <p className={hint}>{s.cheatsHint}</p>
        </section>
      </div>
    </div>
  );
};
