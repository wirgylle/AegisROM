import React, { useState, useEffect, useRef, useCallback, useDeferredValue, useTransition, useMemo } from 'react';
import {
  Database,
  Wrench,
  Share2,
  Package as PackageIcon,
  Gamepad2,
  Play,
  ExternalLink,
  FileCode2,
  Search,
  HardDrive,
  OctagonX,
  Sun,
  Moon,
  Sparkles,
  FolderInput,
  FolderOpen,
  Layers,
  FolderSearch,
  Undo2,
  RefreshCw,
  ScrollText,
  X,
  Copy,
  Trash2,
  CheckCircle2,
  Download,
  Upload,
  Archive,
  GitCompare,
  Plus,
  Globe,
  Scissors,
  AlertTriangle,
  Check,
  Wand2,
  Settings as SettingsIcon,
  Coffee,
  FolderPlus,
  LibraryBig,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Pencil,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
} from 'lucide-react';
import { GameInspectorCoverVideo } from './GameInspectorCoverVideo';
import { ConsoleLogoChip } from './ConsolePlaceholder';
import { MediaVersionsPanel, type MediaVersionsView } from './MediaVersionsPanel';
import { GameMediaGallery, type GameMediaItem } from './GameMediaGallery';
import { GAME_MEDIA_KINDS, GAME_MEDIA_LABELS, type GameMediaKind } from '../utils/gameMediaKinds';
import { nativeRomQuery } from '../utils/romSaves';
import { SD_REPAIR_FIRMWARE_IDS } from '../utils/sdLayout';
import type { VersionSlot } from '../utils/mediaVersions';
import { DatFilesPanel } from './DatFilesPanel';
import { RomCheckPanel } from './RomCheckPanel';
import type { RomCheckAction, RomCheckReport } from '../utils/romCheck';
import { ScrapeReportCard, ScreenScraperPanel } from './ScreenScraperPanel';
import type { ScrapeReport } from '../utils/scrapeReport';
import { PatcherPanel } from './PatcherPanel';
import {
  APP_FULL_TITLE,
  DOWNLOAD_SETUP_URL,
  DOWNLOAD_ZIP_URL,
  SETUP_EXE_FILENAME,
  ZIP_PKG_FILENAME,
} from '../version';
import { SmartBuildsAndConverterTab, type SelectedBuildInfo } from './SmartBuildsAndConverterTab';
import { requestBuildStop } from '../utils/buildQueue';
import {
  EnvironmentEmulatorsTab,
  resolvePriorityEmulatorForConsole,
  normalizeConsoleKeyForEmulator,
} from './EnvironmentEmulatorsTab';
import {
  BUILTIN_EXTENDED_GAMES,
  enrichGameForBuild,
} from '../utils/buildsAndConverterEngine';
import { downloadXmlTemplateFile } from './XmlMappingModal';
import { SyncDiffModal } from './SyncDiffModal';
import { FilenameConstructorCard } from './FilenameConstructorCard';
import { DEFAULT_FILENAME_CONFIG } from '../utils/filenameConstructor';
import { modGroup, type RomModGroup, type RomModKind } from '../utils/romHacks';

// Порядок при сортировке по статусу. / Order when sorting by status.
const MOD_SORT_RANK: Record<RomModGroup, number> = { original: 1, translation: 2, hack: 3, patched: 4 };
import {
  isDeadOrLocalBlobUrl,
  saveMultiDbsToIndexedDB,
  loadMultiDbsFromIndexedDB,
} from '../utils/persistentHandles';
import { VirtualizedLibraryViews, type GroupBadgeKind, type LibraryGroupBadges } from './VirtualizedLibraryViews';
import { EditorToolbar, GameEditModal, useManualEditsVersion } from './LibraryEditor';
import {
  applyManualEditToRow,
  applyManualEdits,
  exportManualEdits,
  importManualEdits,
  manualEditKey,
} from '../utils/manualEdits';
import { CollectionModal } from './CollectionModal';
import { ManualGroupsModal } from './ManualGroupsModal';
import { AddToGroupModal } from './AddToGroupModal';
import { useManualGroupsVersion } from './useManualGroups';
import {
  applyManualGroups,
  exportManualGroups,
  gameKeyOf,
  getManualGroupsState,
  importManualGroups,
  removeFromManualGroup,
  setDetached,
  suggestGroups,
} from '../utils/manualGroups';
import { GameRelationsPanel } from './GameRelationsPanel';
import { GameDetailView } from './GameDetailView';
import { RomActionsPanel } from './RomActionsPanel';
import type { RomActionsApi, RomRowActionResult } from '../utils/romActions';
import type { RomDeleteApi } from '../utils/romDelete';
import { RomDeleteModal } from './RomDeleteModal';
import {
  buildCollections,
  buildSeries,
  groupMembership,
  indexCollections,
  isGroupFilterAll,
  passesGroupFilter,
  indexLibraryGroups,
  hasCollectionBadge,
  hasSeriesBadge,
  type LibraryGroupFilter,
} from '../utils/gameCollections';
import { stripBlobMedia, type MediaSet } from '../utils/mediaKinds';
import {
  LibraryGroupsControl,
  LibraryMediaControl,
  loadGroupFilter,
  loadMediaPrefs,
  saveGroupFilter,
  saveMediaPrefs,
  type LibraryMediaPrefs,
} from './LibraryViewControls';
import { OperationScopeModal } from './OperationScopeModal';
import { GameDataFormatPicker, GameDataPanel, exportGameData, loadGameDataFormat, saveGameDataFormat } from './GameDataPanel';
import { ScrapeOptionsPanel } from './ScrapeOptionsPanel';
import { ScrapeSourcesPanel } from './ScrapeSourcesPanel';
import {
  defaultScrapeOptions,
  loadScrapeOptions,
  rowHasScrapeMedia,
  saveScrapeOptions,
  type ScrapeOptions,
} from '../utils/scrapeOptions';
import { describeScope, type ScopeOperation } from '../utils/operationScope';
import { markProcessed } from '../utils/operationScopeStore';
import { PortLaunchDialog, type PortLaunchTarget } from './PortLaunchDialog';
import { GameLaunchIssueDialog, type GameLaunchIssue } from './GameLaunchIssueDialog';
import { PortsTidyModal, type PortsTidyApi } from './PortsTidyModal';
import {
  SUPPORTED_LANGUAGES,
  useI18n,
  localizeGenre,
  localizeDbName,
  tStatic,
  tfStatic,
  type SupportedLanguage,
} from '../i18n/translations';
import { formatCount, localizeSizeUnits } from '../i18n/format';
import {
  buildSyncComparisonKey,
  loadSavedBuildsLocal,
  syncSavedBuildsWithServer,
} from '../utils/syncAndBuildsStorage';
import type {
  BufferRomPreviewItem,
  FilenameConstructorConfig,
  PortMasterGame,
  PortMasterSourceConfig,
  SavedBuildItem,
  SavedBuildRecord,
  SyncDiffEntry,
} from '../types/aegis';
import { PortMasterTab, type InstalledPortInfo } from './PortMasterTab';
import type { PortInstallResult } from '../utils/portMasterInstall';

export type FigmaConceptId = 'concept_a_sidebar' | 'concept_b_split' | 'concept_c_workbench';

const SHORT_COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

import {
  collapseMultiDiscUnifiedRows,
} from '../utils/multiDiscEngine';
import { WorkbenchContextPanel, type HoveredTool } from './WorkbenchContextPanel';
import { HUB_MODE_ICONS, HubNavContext, ToolSections, ToolWindow, hubGroups, hubTool, hubToolCount, type HubMode, type HubModeId, type HubSection } from './ToolsHub';
import { QuickTestModal, type QuickTestRequest } from './QuickTestModal';
import { DonateModal } from './DonateModal';
import { RomSavesPanel } from './RomSavesPanel';
import { ManualButton } from './ManualViewer';
import { AchievementsPanel } from './AchievementsPanel';
import { OstPlayer } from './OstPlayer';
import { MediaTidyModal, MediaTidyRunPanel } from './MediaTidyModal';
import { DataLocationInfo } from './DataLocationInfo';
import { DEMO_DB_IDS, LAST_ACTIVE_DB_KEY, pickStartDb } from '../core/dataLocation';
import { buildLibraryFile, readLibraryFile, writeLibraryFile } from '../core/libraryFile';
import { ExtrasSortPanel, type ExtrasSortHost } from './ExtrasSortPanel';
import { BiosCleanupBadge } from './BiosCleanupBadge';
import { isBiosRow } from '../utils/biosFilter';
import { SettingsModal } from './SettingsModal';
import { loadAppSettings, subscribeAppSettings } from '../utils/appSettings';
import { resolveQuickTestCore, pickCueDataTrack, pickBiosForRegion, fileExt } from '../utils/quickTest';
import type { LocatedRom } from '../utils/romLocate';
import { nativePathOf } from '../utils/nativeFs';
import { portLaunchCandidates } from '../utils/portsFolder';
import { nativeDirPath as nativeFolderPath } from '../utils/romLocate';
import { layoutDir } from '../core/storage';
import { loadDirectoryHandleRecord } from '../utils/persistentHandles';
import { getVerifiedBiosFiles, getBiosLaunchInfo } from '../utils/biosScan';
import { biosNeedForLaunch, type LaunchIssueCode } from '../utils/emulatorLaunch';
import { BufferPreviewList, BufferRunButton } from './BufferPreviewList';
import type { BufferActionKind, BufferExistingPolicy } from '../utils/bufferConflicts';
import { logLevelOf } from '../utils/logLevel';
import { AUTO_HIDE_THRESHOLD, nextHeaderHidden } from '../utils/autoHideHeader';

export interface MultiDiscEntry {
  id: string;
  discNumber: number;
  title: string;
  oldFile: string;
  cleanFile: string;
  relativePath?: string;
  size: string;
  totalBytes?: number;
  crc32: string;
  sourceExt?: string;
  fileObj?: File;
  companionFiles?: File[];
  cueText?: string;
  // Папка диска (handle) для поиска медиа при сборке; не сохраняется.
  // The disc's folder (handle) for finding media in builds; not stored.
  parentHandle?: any;
}

function sanitizeDatabasesForStorage<T extends { rows: UnifiedGameRow[] }>(dbs: T[]): T[] {
  return dbs.map((u) => ({
    ...u,
    rows: Array.isArray(u.rows)
      ? u.rows.map((r) => ({
          ...r,
          fileObj: undefined,
          manualFile: undefined,
          companionFiles: undefined,
          parentHandle: undefined,
          discs: Array.isArray(r.discs)
            ? r.discs.map((d) => ({
                ...d,
                fileObj: undefined,
                companionFiles: undefined,
                parentHandle: undefined,
              }))
            : undefined,
          boxArtUrl: isDeadOrLocalBlobUrl(r.boxArtUrl) ? undefined : r.boxArtUrl,
          videoUrl: isDeadOrLocalBlobUrl(r.videoUrl) ? undefined : r.videoUrl,
          media: stripBlobMedia(r.media),
        }))
      : [],
  }));
}

function persistDatabasesSafely<T extends { rows: UnifiedGameRow[] }>(dbs: T[]): void {
  const clean = sanitizeDatabasesForStorage(dbs);
  // Always persist asynchronously to IndexedDB (handles large libraries without UI lag or the 5MB localStorage limit)
  void saveMultiDbsToIndexedDB(clean);

  // Only mirror compact libraries to localStorage to avoid synchronous JSON.stringify blocking on large libraries
  const totalRows = clean.reduce((sum, d) => sum + (d.rows?.length || 0), 0);
  if (totalRows <= 400) {
    try {
      localStorage.setItem('aegisrom_v0_5_multi_dbs', JSON.stringify(clean));
    } catch {}
  }
}

export interface UnifiedGameRow {
  id: string;
  // Откуда взято название: gamelist | factory | header | filename | index-strip | libretro-exact | libretro-fuzzy.
  titleSource?: string;
  // Почему настоящее название не найдено (пусто, если найдено).
  titleNote?: string;
  // Хак / перевод / патч: вид, тег, язык перевода и описание отличий (utils/romHacks.ts).
  // Hack / translation / patch: kind, tag, translation language and what differs (utils/romHacks.ts).
  modKind?: string;
  /** Дубль 1G1R или плохой дамп: в базе с пометкой (решение №15). / A 1G1R duplicate or bad dump, kept marked. */
  dupStatus?: 'dup' | 'junk';
  modTag?: string;
  modLang?: string;
  modNote?: string;
  // Сколько видов сохранений нашёл скан рядом с ромом. / Save kinds found next to the ROM by the scan.
  saveCount?: number;
  title: string;
  oldFile: string;
  cleanFile: string;
  console: string;
  consoleShort: string;
  bitness: string;
  region: string;
  genre: string;
  year: number;
  size: string;
  crc32: string;
  serial: string;
  emulator: string;
  status: string;
  boxArtUrl?: string;
  videoUrl?: string;
  fileObj?: File;
  companionFiles?: File[];
  // Папка рома (handle): там сборка ищет gamelist.xml и медиа; не сохраняется.
  // The ROM's folder (handle): builds look for gamelist.xml and media there; not stored.
  parentHandle?: any;
  cueText?: string;
  totalBytes?: number;
  trackCount?: number;
  sourceExt?: string;
  relativePath?: string;
  portMasterSlug?: string;
  portMasterDataPath?: string;
  // Порт установлен в <библиотека>/ports/ (время установки и имя папки библиотеки).
  // The port is installed into <library>/ports/ (install time and library folder name).
  portMasterInstalledAt?: string;
  portMasterRootName?: string;
  // Абсолютный путь скрипта порта на диске после установки (своё окно/Edge). / Absolute script path after install.
  portMasterScriptPath?: string;
  discNumber?: number;
  discCount?: number;
  isMultiDisc?: boolean;
  multiDiscFolderName?: string;
  m3uFileName?: string;
  discs?: MultiDiscEntry[];
  // Ручные правки редактора (utils/manualEdits.ts) и поля gamelist.xml, которые они задают.
  // Editor manual edits (utils/manualEdits.ts) and the gamelist.xml fields they set.
  developer?: string;
  publisher?: string;
  // Ручные коллекции/серии (utils/manualGroups.ts), только при показе. / Manual groups, display only.
  manualCollection?: string;
  manualCollectionLabel?: string;
  manualSeries?: string;
  manualSeriesLabel?: string;
  players?: string;
  rating?: string;
  desc?: string;
  manualFields?: string[];
  manualMedia?: Partial<Record<'image' | 'thumbnail' | 'marquee' | 'video', string>>;
  // Картинки по видам: боксарт, скриншот, титульный экран, баннер (utils/mediaKinds.ts).
  // Images by kind: box art, screenshot, title screen, banner (utils/mediaKinds.ts).
  media?: MediaSet;
  // Мануал (PDF): файл сеанса (не сохраняется) и путь от папки скана.
  // Manual (PDF): the session file (not stored) and its path from the scan folder.
  manualFile?: File;
  manualRel?: string;
  // Какие виды медиа нашлись у игры (utils/gameMediaKinds.ts): обложка, фон, карты, носитель…
  // Заполняет «Найти медиа в папках»; нужно фильтру «Медиа».
  // Which media kinds the game has (utils/gameMediaKinds.ts); filled by "Find media in folders".
  mediaKinds?: string[];
}

interface FigmaConceptStudioProps {
  /** Tour / setup wizard: switch to a section (and Tools sub-tab) when nonce changes. */
  navigateRequest?: {
    target: { tab: 'library' | 'tools' | 'builds' | 'env'; toolsMode?: 'library' | 'sd_folder' | 'combine' };
    nonce: number;
  } | null;
  /** Opens the first-run setup wizard again (top bar wand button). */
  onOpenSetupWizard?: () => void;
  /** Called after the Settings window saved new defaults (for the log). */
  onSettingsSaved?: () => void;
  selectedConcept: FigmaConceptId;
  onSelectConcept: (id: FigmaConceptId) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenXmlModal: () => void;
  // Real operations & state from App.tsx
  selectedFolderName?: string;
  libraryPath?: string;
  onSelectLibraryPath?: () => void;
  onImportLibrary?: () => void;
  /** Сверка: скопировать файлы источника в библиотеку по схеме. / Comparison: copy source files into the library. */
  onCopyExternalRowsToLibrary?: (ids: string[]) => Promise<Record<string, { relativePath: string; fileName: string }>>;
  onExportLibrary?: () => void;
  romsCount?: number;
  scannedRows?: UnifiedGameRow[];
  /** Ромы сеанса взяты из этой базы без скана (ids — её записи на тот момент). */
  /** Session ROMs were taken from this database without a scan (ids: its records at that time). */
  sessionSource?: { dbId: string; ids: Set<string> } | null;
  /** Сообщает App, какая база открыта. / Tells App which database is open. */
  onActiveDbChange?: (id: string, rows: UnifiedGameRow[], builtin: boolean) => void;
  /**
   * Библиотека из файла в папке пользователя (ядро: src/core/libraryFile.ts). Новый nonce —
   * заменить ею базу папки (db_scanned_live) и открыть её.
   * The library from the file in the user's folder. A new nonce replaces the folder database
   * (db_scanned_live) with it and opens it.
   */
  folderDatabase?: { payload: any; pathHint: string; folderName: string; nonce: number } | null;
  isAnyProcessRunning?: boolean;
  progressPct?: number;
  currentActionText?: string;
  pendingRestoreHandles?: Array<{ key: string; folderName: string }>;
  onRestoreSavedPermissions?: () => void;
  /** Bumped by App when a library/scan folder becomes readable; re-resolves local media. */
  mediaAccessVersion?: number;
  /** True when App holds a granted library or scan folder handle. */
  hasMediaFolderAccess?: boolean;
  onResolveMediaForDbRows?: (
    rows: UnifiedGameRow[],
    libraryPathHint?: string,
    interactive?: boolean
  ) => Promise<UnifiedGameRow[]>;
  /**
   * Все медиа рома через handle'ы папки (галерея «Медиа игры»); null — папка недоступна.
   * Every media file of the ROM via folder handles (the "Game media" gallery); null: no folder access.
   */
  onLoadGameMedia?: (row: UnifiedGameRow) => Promise<GameMediaItem[] | null>;
  /** Версии медиа рома (V1, V2…) для карточки. / A ROM's media versions for the game card. */
  onLoadMediaVersions?: (row: UnifiedGameRow) => Promise<MediaVersionsView | null>;
  /** Выбор версии по умолчанию; вернёт новую ссылку на картинку. / Picks the default version; returns the new image URL. */
  onSelectMediaVersion?: (row: UnifiedGameRow, slot: VersionSlot, id: string | null) => Promise<string | null>;
  logs?: string[];
  onClearLogs?: () => void;
  onEmergencyStop?: () => void;
  onSelectAndScanFolder?: () => void;
  onAddFolderToLibrary?: () => void;
  onScanExternalSourceForDiff?: () => Promise<{
    sourceName: string;
    rows: UnifiedGameRow[];
  } | null>;
  lastScanMode?: 'append' | 'replace';
  /** Скан флешки или чужой папки: своя база вместо базы папки (решение №1). / A separate base for a foreign scan. */
  scanTargetDb?: { id: string; name: string } | null;
  scanRevision?: number;
  onOrganizeCatalog?: (ids?: string[]) => void;
  onGroupMultiDiscFolders?: () => void;
  autoGroupMultiDisc?: boolean;
  onChangeAutoGroupMultiDisc?: (val: boolean) => void;
  onScrapeMedia?: (ids?: string[], opts?: ScrapeOptions) => void;
  onOnlineRename?: (ids?: string[]) => void;
  // Итог последнего скраппера (null — ещё не запускали). / Last scraper run (null: not run yet).
  scrapeReport?: ScrapeReport | null;
  // Системы Libretro из библиотеки (для автозагрузки DAT). / Libretro systems in the library (DAT auto-download).
  datSystems?: string[];
  // Проверка ромов (инструмент). / ROM check (tool).
  onCheckRoms?: (ids?: string[], deepChd?: boolean) => void;
  // «Разбор доп. файлов»: ромы библиотеки и куда класть файлы. / Extras sort: library ROMs and targets.
  extrasSortHost?: ExtrasSortHost | null;
  onStopRomCheck?: () => void;
  romCheckReport?: RomCheckReport | null;
  romCheckRunning?: boolean;
  romCheckProgress?: string;
  onRomCheckAction?: (action: RomCheckAction, ids: string[]) => Promise<void> | void;
  romCheckActionBusy?: boolean;
  onScanPhantomFolders?: () => void;
  onRepairSdCard?: (firmwareId?: string) => void;
  sdTargetFolderName?: string;
  onSelectSdFolder?: () => void;
  onScanSdFolder?: () => void;
  sdFirmwareId?: string;
  onChangeSdFirmwareId?: (firmwareId: string) => void;
  onMassDeleteRoms?: (targetIds: string[]) => void;
  onMassMoveRoms?: (targetIds: string[]) => void;
  /** Действия над одним ромом в полном виде игры. / Single-ROM actions in the full game view. */
  romActions?: RomActionsApi;
  /** Удаление игр: из базы или насовсем с файлами. / Deleting games: from the database or for good with files. */
  romDelete?: RomDeleteApi;
  /** «Порядок в папке портов». / "Tidy the ports folder". */
  portsTidy?: PortsTidyApi;
  /** Редактор: записать gamelist.xml в папках этих ромов. / Editor: write gamelist.xml in these ROMs' folders. */
  onEditorWriteGamelist?: (targetIds: string[]) => void;
  /** Редактор: скраппер только для этих ромов. / Editor: run the scraper for these ROMs only. */
  onEditorScrapeMedia?: (targetIds: string[]) => void;
  onMassSplitRoms?: (
    splitMode: 'by_console' | 'alphabetical' | 'disc_vs_cartridge' | 'multidisc_subfolders',
    targetIds?: string[]
  ) => void;
  onUndo?: () => void;
  canUndo?: boolean;
  catalogMode?: 'gen_then_console' | 'r36s_gen_direct' | 'r36s_flat_console';
  onChangeCatalogMode?: (mode: 'gen_then_console' | 'r36s_gen_direct' | 'r36s_flat_console') => void;
  priorityPreset?: string;
  onChangePriorityPreset?: (preset: string) => void;
  autoScrapeAfterSort?: boolean;
  onChangeAutoScrape?: (val: boolean) => void;
  scrapeShortVideos?: boolean;
  onChangeScrapeShortVideos?: (val: boolean) => void;
  deleteJunkPermanently?: boolean;
  onChangeDeleteJunk?: (val: boolean) => void;
  filenameConfig?: FilenameConstructorConfig;
  onChangeFilenameConfig?: (cfg: FilenameConstructorConfig) => void;
  sortTargetFolderName?: string;
  onSelectSortTargetFolder?: () => void;
  onApplySortRulesInFolder?: (renameUsingConstructor: boolean) => void;
  bufferFolderName?: string;
  onSelectBufferFolder?: () => void;
  combineTargetFolderName?: string;
  onSelectCombineTargetFolder?: () => void;
  combineMoveMode?: 'move' | 'copy';
  onChangeCombineMoveMode?: (mode: 'move' | 'copy') => void;
  combineDedup1G1R?: boolean;
  onChangeCombineDedup1G1R?: (val: boolean) => void;
  combineSortFolders?: boolean;
  onChangeCombineSortFolders?: (val: boolean) => void;
  combineAddToLibrary?: boolean;
  onChangeCombineAddToLibrary?: (val: boolean) => void;
  bufferPreviewItems?: BufferRomPreviewItem[];
  bufferActionTotals?: Partial<Record<BufferActionKind, number>>;
  combineExistingPolicy?: BufferExistingPolicy;
  onChangeCombineExistingPolicy?: (p: BufferExistingPolicy) => void;
  onChangeBufferItemPolicy?: (id: string, p: BufferExistingPolicy) => void;
  onRunBufferAutoProcess?: () => void;
  onDownloadBufferCmdScript?: () => void;
  isNativeDesktopHost?: boolean;
  /** Файл рома по записи базы (без скана): папка рома или папка библиотеки. */
  /** The ROM file for a database record (no scan): the ROM's folder or the library folder. */
  onResolveRomForLaunch?: (req: {
    relativePath?: string;
    altNames?: string[];
    parentHandle?: any;
  }) => Promise<LocatedRom | null>;
  /** Абсолютный путь папки библиотеки в своём окне (нативная прослойка), иначе ''. */
  /** Absolute library folder path in the native window (native layer), else ''. */
  libraryDiskPath?: string;
  onDownloadExe?: () => void;
  onDownloadZip?: () => void;
  onAddLog?: (msg: string) => void;
  emulatorCustomPaths?: Record<string, string>;
  starredEmulatorsByConsole?: Record<string, string>;
  onUpdateEmulatorConfig?: (
    customPaths: Record<string, string>,
    starredMap: Record<string, string>
  ) => void;
}

const EMPTY_ROWS: UnifiedGameRow[] = [];

/** Строка базы — порт PortMaster. / A library row is a PortMaster port. */
function isPortRow(g: { consoleShort?: string; portMasterSlug?: string }): boolean {
  const c = String(g.consoleShort || '').toUpperCase();
  return c === 'PORTS' || c === 'PORTMASTER' || Boolean(g.portMasterSlug);
}

export const FigmaConceptStudio: React.FC<FigmaConceptStudioProps> = ({
  navigateRequest,
  onOpenSetupWizard,
  onSettingsSaved,
  selectedConcept,
  onSelectConcept,
  isDarkMode,
  onToggleDarkMode,
  onOpenXmlModal,
  selectedFolderName = '',
  libraryPath = 'D:/AegisROM_MasterLibrary',
  onSelectLibraryPath,
  onImportLibrary,
  onCopyExternalRowsToLibrary,
  onExportLibrary,
  scannedRows = [],
  sessionSource = null,
  onActiveDbChange,
  folderDatabase = null,
  isAnyProcessRunning = false,
  progressPct = 0,
  currentActionText = '',
  pendingRestoreHandles = [],
  onRestoreSavedPermissions,
  mediaAccessVersion = 0,
  hasMediaFolderAccess = false,
  onResolveMediaForDbRows,
  onLoadMediaVersions,
  onLoadGameMedia,
  onSelectMediaVersion,
  logs = [],
  onClearLogs,
  onEmergencyStop,
  onSelectAndScanFolder,
  onAddFolderToLibrary,
  onScanExternalSourceForDiff,
  lastScanMode = 'append',
  scanTargetDb = null,
  scanRevision = 0,
  onOrganizeCatalog,
  onGroupMultiDiscFolders,
  autoGroupMultiDisc = true,
  onChangeAutoGroupMultiDisc,
  onScrapeMedia,
  onOnlineRename,
  scrapeReport = null,
  datSystems,
  onCheckRoms,
  extrasSortHost,
  onStopRomCheck,
  romCheckReport = null,
  romCheckRunning = false,
  romCheckProgress = '',
  onRomCheckAction,
  romCheckActionBusy = false,
  onScanPhantomFolders,
  onRepairSdCard,
  sdTargetFolderName = '',
  onSelectSdFolder,
  onScanSdFolder,
  sdFirmwareId = 'r36s_arkos',
  onChangeSdFirmwareId,
  onMassDeleteRoms,
  onMassMoveRoms,
  romActions,
  romDelete,
  portsTidy,
  onEditorWriteGamelist,
  onEditorScrapeMedia,
  onMassSplitRoms,
  onUndo,
  canUndo = false,
  catalogMode = 'r36s_flat_console',
  onChangeCatalogMode,
  priorityPreset = 'rus_first',
  onChangePriorityPreset,
  autoScrapeAfterSort = true,
  onChangeAutoScrape,
  scrapeShortVideos = true,
  onChangeScrapeShortVideos,
  deleteJunkPermanently = false,
  onChangeDeleteJunk,
  filenameConfig = DEFAULT_FILENAME_CONFIG,
  onChangeFilenameConfig,
  sortTargetFolderName = '',
  onSelectSortTargetFolder,
  onApplySortRulesInFolder,
  bufferFolderName = '',
  onSelectBufferFolder,
  combineTargetFolderName = '',
  onSelectCombineTargetFolder,
  combineMoveMode = 'move',
  onChangeCombineMoveMode,
  combineDedup1G1R = true,
  onChangeCombineDedup1G1R,
  combineSortFolders = true,
  onChangeCombineSortFolders,
  combineAddToLibrary = true,
  onChangeCombineAddToLibrary,
  bufferPreviewItems = [],
  bufferActionTotals = {},
  combineExistingPolicy = 'keep_old',
  onChangeCombineExistingPolicy,
  onChangeBufferItemPolicy,
  onRunBufferAutoProcess,
  onDownloadBufferCmdScript,
  isNativeDesktopHost = false,
  onResolveRomForLaunch,
  libraryDiskPath = '',
  onDownloadExe,
  onDownloadZip,
  onAddLog,
  emulatorCustomPaths = {},
  starredEmulatorsByConsole = {},
  onUpdateEmulatorConfig,
}) => {
  const { lang, setLang, locale, t, tf } = useI18n();
  const activeCollator = useMemo(
    () => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }),
    [locale]
  );
  const [previewTab, setPreviewTab] = useState<'library' | 'tools' | 'builds' | 'env'>(
    () => loadAppSettings().startSection
  );
  const [toolsMode, setToolsMode] = useState<'library' | 'sd_folder' | 'combine'>('library');
  // Открытый инструмент (страница в средней колонке). / The open tool (a page in the middle column).
  const [openTool, setOpenTool] = useState<string | null>(null);
  const closeTool = useCallback(() => setOpenTool(null), []);
  // Шаг мастера «Разбор буфера»: 0 папки, 1 правила имён, 2 предпросмотр. / Buffer wizard step.
  const [bufferStep, setBufferStep] = useState<number>(0);
  useEffect(() => {
    if (openTool === 'buffer') setBufferStep(0);
  }, [openTool]);
  useEffect(() => {
    if (!navigateRequest) return;
    setPreviewTab(navigateRequest.target.tab);
    setOpenTool(null);
    if (navigateRequest.target.toolsMode) setToolsMode(navigateRequest.target.toolsMode);
  }, [navigateRequest?.nonce]);
  const [renameOnSortRules, setRenameOnSortRules] = useState<boolean>(() => loadAppSettings().renameOnSort);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [librarySyncModalOpen, setLibrarySyncModalOpen] = useState<boolean>(false);
  const [selectedDiscIndex, setSelectedDiscIndex] = useState<number | null>(null);
  const [quickTestReq, setQuickTestReq] = useState<QuickTestRequest | null>(null);
  const [donateOpen, setDonateOpen] = useState<boolean>(false);
  const [envInitialSubTab, setEnvInitialSubTab] = useState<'emulators' | 'bios'>('emulators');
  // Подвкладка «BIOS» открывается один раз по ссылке из быстрого теста, дальше снова «Эмуляторы».
  useEffect(() => {
    if (previewTab !== 'env') setEnvInitialSubTab('emulators');
  }, [previewTab]);

  // Shared Saved Builds state across Library (+ button Modal) and Builds tab
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildRecord[]>(() => loadSavedBuildsLocal());
  const [addToBuildGame, setAddToBuildGame] = useState<UnifiedGameRow | null>(null);
  const [newBuildNameInput, setNewBuildNameInput] = useState<string>('');

  // Mass Operations state in Combine tab
  const [massFilter, setMassFilter] = useState<
    'checked' | 'duplicates_1g1r' | 'region_jpn' | 'bad_dumps' | 'console_active'
  >('checked');
  const [massSplitMode, setMassSplitMode] = useState<
    'by_console' | 'alphabetical' | 'disc_vs_cartridge' | 'multidisc_subfolders'
  >('by_console');
  const [confirmMassDelete, setConfirmMassDelete] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    void syncSavedBuildsWithServer().then((serverList) => {
      if (active && serverList.length > 0) {
        setSavedBuilds(serverList);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSavedBuildsChanged = useCallback((next: SavedBuildRecord[]) => {
    setSavedBuilds(next);
    void syncSavedBuildsWithServer(next);
  }, []);

  const buildItemFromGame = (game: UnifiedGameRow): SavedBuildItem => {
    const consoleFolder = (game.consoleShort || 'psx').toLowerCase();
    const ext =
      game.sourceExt ||
      (game.cleanFile.includes('.')
        ? game.cleanFile.slice(game.cleanFile.lastIndexOf('.')).toLowerCase()
        : '.rom');
    const cleanFileName = (game.cleanFile || game.oldFile || `${game.title}${ext}`)
      .split(/[\\/]/)
      .pop()!
      .replace(/\s*\(\d+\s+диск[^)]*\)$/i, '')
      .trim();
    const isMulti = Boolean(game.isMultiDisc && game.multiDiscFolderName && game.m3uFileName);
    const targetPath = isMulti
      ? `${consoleFolder}/${game.multiDiscFolderName}/${game.m3uFileName}`
      : `${consoleFolder}/${cleanFileName}`;
    return {
      gameId: game.id,
      title: game.title,
      consoleShort: game.consoleShort.toUpperCase(),
      cleanFile: cleanFileName,
      oldFile: game.oldFile,
      region: game.region || 'USA',
      crc32: game.crc32 || 'A1B2C3D4',
      sourceExt: ext,
      targetExt: ext,
      folderPath: consoleFolder,
      targetPath,
      discCount: game.discCount || game.discs?.length,
      m3uFileName: game.m3uFileName,
    };
  };

  const handleAddGameToBuild = (
    game: UnifiedGameRow,
    existingBuildId: string | null,
    customNewName?: string
  ) => {
    const newItem = buildItemFromGame(game);
    const nowIso = new Date().toISOString();

    if (existingBuildId) {
      const nextBuilds = savedBuilds.map((b) => {
        if (b.id !== existingBuildId) return b;
        const already = b.items.some(
          (it) =>
            it.gameId === game.id ||
            (it.consoleShort === newItem.consoleShort &&
              buildSyncComparisonKey(it.title, it.cleanFile) ===
                buildSyncComparisonKey(game.title, game.cleanFile))
        );
        if (already) return b;
        return {
          ...b,
          updatedAt: nowIso,
          items: [...b.items, newItem],
        };
      });
      handleSavedBuildsChanged(nextBuilds);
      const targetName =
        savedBuilds.find((b) => b.id === existingBuildId)?.name || t('builds.saved.defaultName');
      onAddLog?.(
        tf('lib.addToBuildSuccessLog', {
          title: game.title,
          console: game.consoleShort,
          build: targetName,
        })
      );
      setAddToBuildGame(null);
      return;
    }

    const trimmedName = (customNewName || '').trim();
    if (!trimmedName) return;
    const createdBuild: SavedBuildRecord = {
      id: `build_${Date.now()}`,
      name: trimmedName,
      targetProfileId: 'r36s_arkos',
      targetProfileName: 'R36S (ArkOS / DarkOS)',
      flashCapacityTier: 64,
      formatOverrides: {},
      createdAt: nowIso,
      updatedAt: nowIso,
      items: [newItem],
      portMasterSlugs: [],
    };
    handleSavedBuildsChanged([createdBuild, ...savedBuilds]);
    onAddLog?.(
      tf('lib.newBuildAndAddLog', {
        build: trimmedName,
        title: game.title,
        console: game.consoleShort,
      })
    );
    setNewBuildNameInput('');
    setAddToBuildGame(null);
  };

  // Shared PortMaster state across Environment (tab 4) and Builds (tab 3)
  const [portMasterCatalog, setPortMasterCatalog] = useState<PortMasterGame[]>([]);
  const [portMasterBuildSlugs, setPortMasterBuildSlugs] = useState<string[]>([]);
  const [portMasterSourceConfigs, setPortMasterSourceConfigs] = useState<
    Record<string, PortMasterSourceConfig>
  >({});

  const handleTogglePortMasterBuild = (port: PortMasterGame) => {
    setPortMasterBuildSlugs((prev) => {
      const exists = prev.includes(port.slug);
      const next = exists ? prev.filter((s) => s !== port.slug) : [...prev, port.slug];
      onAddLog?.(
        exists
          ? tf('lib.pmRemovedFromBuildLog', { title: port.title })
          : tf('lib.pmAddedToBuildLog', { title: port.title, path: port.requiredDataTargetPath })
      );
      return next;
    });
  };

  // Dynamic Sidebar Grouping Mode: 'console' | 'bitness' | 'genre' | 'age'
  const [sidebarGroupBy, setSidebarGroupBy] = useState<
    'console' | 'bitness' | 'genre' | 'age'
  >(() => loadAppSettings().sidebarGroupBy);
  const [activeSidebarFilterKey, setActiveSidebarFilterKey] = useState<string>('ALL');

  // Library Main Sorting Mode: 'title' | 'console' | 'bitness' | 'genre' | 'age' | 'size'
  const [librarySortBy, setLibrarySortBy] = useState<
    'title' | 'console' | 'bitness' | 'genre' | 'age' | 'size' | 'status'
  >(() => loadAppSettings().librarySortBy);
  // Сохранили «Настройки» — применяем значения по умолчанию к текущему сеансу (раздел при открытии не трогаем).
  // Settings saved — apply the defaults to this session (the start section is left alone).
  useEffect(
    () =>
      subscribeAppSettings(() => {
        const s = loadAppSettings();
        setRenameOnSortRules(s.renameOnSort);
        setLibrarySortBy(s.librarySortBy);
        setSidebarGroupBy(s.sidebarGroupBy);
        setActiveSidebarFilterKey('ALL');
      }),
    []
  );
  // Фильтр по статусу: оригиналы, переводы, хаки, прочие патчи. / Status filter: originals, translations, hacks, other patches.
  const [libraryModFilter, setLibraryModFilter] = useState<'all' | 'modded' | 'dup' | 'junk' | RomModGroup>('all');
  // Фильтр «Медиа»: игры с видом медиа (фон, карты, картридж…) или без обложки.
  // "Media" filter: games with a media kind (fan art, maps, cartridge…) or without a cover.
  const [libraryMediaFilter, setLibraryMediaFilter] = useState<'all' | 'noCover' | GameMediaKind>('all');
  // Коллекции: в «Все» одна карточка на игру, версии с других консолей под кнопкой.
  // Collections: in "All" one card per game, versions from other consoles behind a button.
  // Серии: одна карточка на всю линейку (Final Fantasy I–XII, Tactics). Режимы взаимоисключающие.
  // Series: one card per whole game line. The two modes are mutually exclusive.
  const [libraryGrouping, setLibraryGrouping] = useState<'none' | 'collections' | 'series'>(() => {
    try {
      const v = localStorage.getItem('aegis.lib.grouping');
      if (v === 'none' || v === 'collections' || v === 'series') return v;
      return localStorage.getItem('aegis.lib.collections') === '0' ? 'none' : 'collections';
    } catch {
      return 'collections';
    }
  });
  const changeLibraryGrouping = (next: 'none' | 'collections' | 'series') => {
    setLibraryGrouping(next);
    try {
      localStorage.setItem('aegis.lib.grouping', next);
    } catch {
      // ignore
    }
  };
  // Фильтр групп: игры из коллекций, из серий, одиночные (несколько пунктов сразу).
  // Group filter: games from collections, from series, single games (any mix).
  const [libraryGroupFilter, setLibraryGroupFilter] = useState<LibraryGroupFilter>(() => loadGroupFilter());
  const changeLibraryGroupFilter = (f: LibraryGroupFilter) => {
    setLibraryGroupFilter(f);
    saveGroupFilter(f);
  };
  // Какое медиа показывать на карточках. / Which media the cards show.
  const [libraryMediaPrefs, setLibraryMediaPrefs] = useState<LibraryMediaPrefs>(() => loadMediaPrefs());
  const changeLibraryMediaPrefs = (p: LibraryMediaPrefs) => {
    setLibraryMediaPrefs(p);
    saveMediaPrefs(p);
  };
  const [groupModal, setGroupModal] = useState<{ id: string; kind: GroupBadgeKind } | null>(null);
  const openGroupModal = useCallback((id: string, kind: GroupBadgeKind) => setGroupModal({ id, kind }), []);
  // «В коллекцию или серию…»: id ромов, которые добавляем. / ROM ids being added to a group.
  const [addToGroupIds, setAddToGroupIds] = useState<string[] | null>(null);
  const [manualGroupsTab, setManualGroupsTab] = useState<null | 'groups' | 'suggest' | 'detached'>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedGameId, setSelectedGameId] = useState<string>('g1');
  // Пусто при старте: раньше здесь были демо-галочки g1..g8, и «Массовые операции» показывали
  // «Отмеченные (6)» при нуле отмеченных (QA B3). / Empty at start: demo ticks g1..g8 used to show
  // "Checked (6)" in Bulk operations with nothing ticked (QA B3).
  const [checkedGameIds, setCheckedGameIds] = useState<Record<string, boolean>>({});

  // ==========================================================================
  // MULTI-DATABASE SWITCHER & OPEN DB BY FILE WITHOUT RE-SCANNING
  // ==========================================================================
  interface NamedDatabaseEntry {
    id: string;
    name: string;
    pathHint: string;
    updatedAt: string;
    rows: UnifiedGameRow[];
  }

  // Демо-базы с выдуманными играми убраны (решение №16): без своей библиотеки список баз пуст.
  // Demo bases with made-up games are removed: without an own library the list is empty.
  const [savedDatabases, setSavedDatabases] = useState<NamedDatabaseEntry[]>(() => {
    try {
      const raw =
        localStorage.getItem('aegisrom_v0_5_multi_dbs') ||
        localStorage.getItem('aegisrom_v5_multi_dbs');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sanitizeDatabasesForStorage(parsed.filter((d: any) => d && !DEMO_DB_IDS.includes(d.id)));
        }
      }
    } catch {}
    return [];
  });

  // При запуске открывается последняя открытая база, иначе своя, а демо — только если своих нет.
  // On start the last opened database opens, else an own one; demo only when there is none.
  const [activeDbId, setActiveDbId] = useState<string>(() => {
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST_ACTIVE_DB_KEY);
    } catch {}
    return pickStartDb(savedDatabases, last) || 'db_scanned_live';
  });
  useEffect(() => {
    try {
      localStorage.setItem(LAST_ACTIVE_DB_KEY, activeDbId);
    } catch {}
  }, [activeDbId]);
  const openDbFileInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  // Шапка Библиотеки прячется при прокрутке вниз и выезжает вверх (utils/autoHideHeader.ts).
  // The Library header hides on scroll down and slides back on scroll up (utils/autoHideHeader.ts).
  const libToolbarRef = useRef<HTMLDivElement | null>(null);
  const libToolbarSentinelRef = useRef<HTMLDivElement | null>(null);
  const librarySearchRef = useRef<HTMLInputElement | null>(null);
  const [libToolbarHidden, setLibToolbarHiddenState] = useState(false);
  const libToolbarHiddenRef = useRef(false);
  const setLibToolbarHidden = useCallback((v: boolean) => {
    libToolbarHiddenRef.current = v;
    setLibToolbarHiddenState(v);
  }, []);
  const hydratedDbIdsRef = useRef<Set<string>>(new Set());
  /** «базa::игра», уже искавшиеся в папках в этом сеансе. / "db::game" already looked up in folders this session. */
  const mediaTriedRef = useRef<Set<string>>(new Set());
  const forgetMediaTried = (dbId: string) => {
    for (const k of Array.from(mediaTriedRef.current)) if (k.startsWith(`${dbId}::`)) mediaTriedRef.current.delete(k);
  };
  const [, startUiTransition] = useTransition();
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Asynchronously restore large databases from IndexedDB without blocking first paint
  useEffect(() => {
    let alive = true;
    loadMultiDbsFromIndexedDB().then((idbDbs) => {
      if (!alive || !idbDbs || idbDbs.length === 0) return;
      // Библиотека уже пришла из файла папки: кеш её не перекрывает. / The folder file already gave the library.
      if (lastFolderDbNonceRef.current > 0) return;
      const sanitized = sanitizeDatabasesForStorage(idbDbs as NamedDatabaseEntry[]);
      setSavedDatabases((prev) => {
        const prevMax = prev.reduce((m, d) => Math.max(m, d.rows?.length || 0), 0);
        const idbMax = sanitized.reduce((m, d) => Math.max(m, d.rows?.length || 0), 0);
        // Only adopt IDB state if current live state hasn't scanned something larger yet
        if (prevMax <= 50 && idbMax >= prevMax) {
          let last: string | null = null;
          try {
            last = localStorage.getItem(LAST_ACTIVE_DB_KEY);
          } catch {}
          const startId = pickStartDb(sanitized, last);
          const start = sanitized.find((d) => d.id === startId);
          if (start) {
            setActiveDbId(start.id);
            if (start.rows?.[0]) setSelectedGameId(start.rows[0].id);
          }
          return sanitized;
        }
        return prev;
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  const libraryPortSlugs = React.useMemo(() => {
    const slugs: string[] = [];
    const db = savedDatabases.find((d) => d.id === activeDbId) || savedDatabases[0];
    for (const r of db?.rows || []) {
      if (r.portMasterSlug) slugs.push(r.portMasterSlug);
    }
    return slugs;
  }, [savedDatabases, activeDbId]);

  const installedPorts = React.useMemo(() => {
    const out: Record<string, InstalledPortInfo> = {};
    const db = savedDatabases.find((d) => d.id === activeDbId) || savedDatabases[0];
    for (const r of db?.rows || []) {
      if (r.portMasterSlug && r.portMasterInstalledAt) {
        out[r.portMasterSlug] = {
          at: r.portMasterInstalledAt,
          relativePath: r.relativePath || '',
          rootName: r.portMasterRootName,
          scriptPath: r.portMasterScriptPath,
        };
      }
    }
    return out;
  }, [savedDatabases, activeDbId]);

  const buildPortMasterRow = (port: PortMasterGame): UnifiedGameRow => ({
    id: `pm_lib_${port.slug}`,
    title: port.title,
    oldFile: `${port.slug}.sh`,
    cleanFile: `${port.title}.sh`,
    console: t('cat.portmasterName'),
    consoleShort: 'PORTS',
    bitness: '64-bit',
    region: 'PORT',
    genre: port.genres?.[0] || t('app.port.genreFallback'),
    year: 2022,
    size: port.readyToRun ? t('app.port.rtrSize') : t('app.port.dataSize'),
    crc32: port.md5 ? port.md5.slice(0, 8).toUpperCase() : 'PORTMAST',
    serial: `PM-${port.slug.toUpperCase().slice(0, 12)}`,
    emulator: 'PortMaster ★',
    status: port.readyToRun ? t('app.port.rtrStatus') : t('app.port.needsDataStatus'),
    boxArtUrl: port.coverUrl,
    sourceExt: '.sh',
    relativePath: `ports/${port.slug}.sh`,
    portMasterSlug: port.slug,
    portMasterDataPath: port.requiredDataTargetPath,
  });

  // Порт установлен: запись в библиотеке с настоящим путём к скрипту запуска (добавить или обновить).
  // Port installed: a library record with the real launch script path (add or update).
  const handlePortMasterInstalled = (
    port: PortMasterGame,
    res: PortInstallResult,
    rootName: string
  ) => {
    const base = buildPortMasterRow(port);
    const launcherFile = res.launcher.split('/').pop() || base.oldFile;
    setSavedDatabases((prev) => {
      const updated = prev.map((db, idx) => {
        if (db.id !== activeDbId && !(activeDbId === '' && idx === 0)) return db;
        const existing = db.rows.find((r) => r.portMasterSlug === port.slug || r.id === base.id);
        const row: UnifiedGameRow = {
          ...(existing || base),
          oldFile: launcherFile,
          cleanFile: launcherFile,
          relativePath: res.relativePath,
          portMasterDataPath: port.requiredDataTargetPath,
          portMasterInstalledAt: new Date().toISOString(),
          portMasterRootName: rootName,
          portMasterScriptPath: res.scriptPath || undefined,
          status: t('pm.install.installedStatus'),
        };
        const rows = existing
          ? db.rows.map((r) => (r === existing ? row : r))
          : [row, ...db.rows];
        return {
          ...db,
          updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
          rows,
        };
      });
      persistDatabasesSafely(updated);
      return updated;
    });
  };

  const handleAddPortMasterToLibrary = (port: PortMasterGame) => {
    const newRow: UnifiedGameRow = buildPortMasterRow(port);
    let nextActionMsg = '';
    setSavedDatabases((prev) => {
      const updated = prev.map((db, idx) => {
        if (db.id !== activeDbId && !(activeDbId === '' && idx === 0)) return db;
        const existsIdx = db.rows.findIndex(
          (r) => r.portMasterSlug === port.slug || r.id === newRow.id
        );
        let nextRows: UnifiedGameRow[];
        if (existsIdx >= 0) {
          nextRows = db.rows.filter((_, i) => i !== existsIdx);
          nextActionMsg = tf('lib.portRemovedLog', { title: port.title });
        } else {
          nextRows = [newRow, ...db.rows];
          nextActionMsg = tf('lib.portAddedLog', { title: port.title });
        }
        return {
          ...db,
          updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
          rows: nextRows,
        };
      });
      persistDatabasesSafely(updated);
      return updated;
    });
    if (nextActionMsg) {
      onAddLog?.(nextActionMsg);
    }
  };

  // Новая основная картинка после выбора версии: меняем ссылки строки в открытой базе.
  // A new main image after picking a version: update the row's URLs in the open database.
  const [mediaVersionsRev, setMediaVersionsRev] = useState(0);
  const patchRowMedia = (rowId: string, slot: VersionSlot, url: string) => {
    setSavedDatabases((prev) =>
      prev.map((db) => {
        if (!db.rows.some((r) => r.id === rowId)) return db;
        return {
          ...db,
          rows: db.rows.map((r) => {
            if (r.id !== rowId) return r;
            const media: MediaSet = { ...(r.media || {}) };
            if (slot === 'image') {
              media.boxart = url;
              if (media.image) media.image = url;
              return { ...r, media, boxArtUrl: url };
            }
            if (slot === 'thumb') media.snap = url;
            else media.marquee = url;
            return { ...r, media };
          }),
        };
      })
    );
    setMediaVersionsRev((n) => n + 1);
  };

  // Итог действия над ромом в полном виде: поправить строку (новое имя, путь) или убрать её из базы.
  // A ROM action outcome in the full view: patch the row (new name, path) or remove it from the database.
  const applyRomRowResult = (rowId: string, res: RomRowActionResult) => {
    if (!res.ok || (!res.rowPatch && !res.removed)) return;
    setSavedDatabases((prev) => {
      let changed = false;
      const next = prev.map((db) => {
        if (!db.rows.some((r) => r.id === rowId)) return db;
        changed = true;
        return {
          ...db,
          rows: res.removed
            ? db.rows.filter((r) => r.id !== rowId)
            : db.rows.map((r) => (r.id === rowId ? { ...r, ...res.rowPatch } : r)),
        };
      });
      if (!changed) return prev;
      persistDatabasesSafely(next);
      return next;
    });
  };

  // Галерея нашла виды медиа: запоминаем у строки для фильтра «Медиа». / Gallery found media kinds: keep them for the filter.
  const [gameMediaRev, setGameMediaRev] = useState(0);
  const patchRowMediaKinds = (rowId: string, kinds: GameMediaKind[]) => {
    setSavedDatabases((prev) => {
      let changed = false;
      const next = prev.map((db) => {
        if (!db.rows.some((r) => r.id === rowId)) return db;
        return {
          ...db,
          rows: db.rows.map((r) => {
            if (r.id !== rowId) return r;
            const merged = GAME_MEDIA_KINDS.filter((k) => kinds.includes(k) || (r.mediaKinds || []).includes(k));
            if (merged.length === (r.mediaKinds || []).length) return r;
            changed = true;
            return { ...r, mediaKinds: merged };
          }),
        };
      });
      return changed ? next : prev;
    });
  };

  const hydrateDbRowsMedia = async (
    targetDbId: string,
    rows: UnifiedGameRow[],
    pathHint?: string
  ) => {
    if (!onResolveMediaForDbRows || rows.length === 0) return;
    // Догадка libretro (её ставит база, если локальной обложки не было) не мешает искать свою картинку в папках.
    // A libretro guess (the database sets it when no local cover was known) must not block the folder lookup.
    // Каждую игру ищем в папках один раз за сеанс (до нового доступа к папкам): раньше обход всей
    // библиотеки повторялся при каждом переключении базы и после операций — для игр без медиа.
    // Each game is looked up in the folders once per session (until new folder access): the whole
    // library walk used to repeat on every database switch and after operations, for games without media.
    const tried = mediaTriedRef.current;
    const need = rows.filter(
      (r) =>
        !tried.has(`${targetDbId}::${r.id}`) &&
        (!r.boxArtUrl ||
          isDeadOrLocalBlobUrl(r.boxArtUrl) ||
          isDeadOrLocalBlobUrl(r.videoUrl) ||
          r.boxArtUrl.startsWith('https://thumbnails.libretro.com/'))
    );
    if (need.length === 0) return;
    for (const r of need) tried.add(`${targetDbId}::${r.id}`);
    const hydrated = await onResolveMediaForDbRows(need, pathHint);
    const byId = new Map(hydrated.map((r) => [r.id, r]));
    setSavedDatabases((prev) => {
      const updated = prev.map((db) =>
        db.id === targetDbId ? { ...db, rows: db.rows.map((r) => byId.get(r.id) || r) } : db
      );
      persistDatabasesSafely(updated);
      return updated;
    });
  };

  // Sync scannedRows from App.tsx into savedDatabases WITHOUT wiping existing DB in append mode!
  useEffect(() => {
    if (!scannedRows || scannedRows.length === 0) return;

    const nowTime = new Date().toLocaleTimeString(locale, { hour12: false });

    // Ромы сеанса взяты из открытой базы без скана: результаты операций пишем в ту же базу.
    // Записи, которых не было среди ромов (файл не найден на диске), остаются как есть.
    // Session ROMs came from the open database without a scan: operation results go into that
    // same database. Records that were not among the ROMs (file not found on disk) stay as they are.
    if (sessionSource && savedDatabases.some((d) => d.id === sessionSource.dbId)) {
      setSavedDatabases((prev) => {
        const target = prev.find((d) => d.id === sessionSource.dbId);
        if (!target) return prev;
        const live = new Map(scannedRows.map((r) => [r.id, r]));
        const kept: UnifiedGameRow[] = [];
        for (const r of target.rows) {
          const next = live.get(r.id);
          if (next) {
            kept.push(next);
            live.delete(r.id);
          } else if (!sessionSource.ids.has(r.id)) {
            // Не был ромом сеанса (файл не найден): не трогаем. / Was not a session ROM (file not found): untouched.
            kept.push(r);
          }
        }
        // Новые id (операция поменяла id рома) добавляются в конец.
        // New ids (an operation changed a ROM id) go at the end.
        const nextRows = [...kept, ...live.values()];
        const updated = prev.map((d) =>
          d.id === target.id ? { ...d, rows: nextRows, updatedAt: nowTime } : d
        );
        persistDatabasesSafely(updated);
        return updated;
      });
      return;
    }

    // Флешка и чужая папка — своя база, база папки (db_scanned_live) и её файл не меняются.
    // SD card and foreign folders: their own base; the folder base and its file stay untouched.
    const foreignDb = scanTargetDb;
    setSavedDatabases((prev) => {
      const targetId = foreignDb
        ? foreignDb.id
        : lastScanMode === 'append' && prev.some((d) => d.id === activeDbId && d.id !== 'db_master_full' && d.id !== 'db_portable_retro' && !d.id.startsWith('db_scan_'))
          ? activeDbId
          : 'db_scanned_live';

      const existingTarget = prev.find((d) => d.id === targetId);
      let nextRows: UnifiedGameRow[] = scannedRows;

      if (lastScanMode === 'append' && existingTarget) {
        const mapByKey = new Map<string, UnifiedGameRow>();
        for (const r of existingTarget.rows) {
          const k = `${r.consoleShort.toUpperCase()}::${r.id}`;
          mapByKey.set(k, r);
        }
        for (const r of scannedRows) {
          const k = `${r.consoleShort.toUpperCase()}::${r.id}`;
          mapByKey.set(k, r);
        }
        nextRows = Array.from(mapByKey.values());
      }

      const scanDbName = foreignDb
        ? foreignDb.name
        : targetId === 'db_scanned_live'
          ? tf('lib.scannedDbTitle', {
              folder: selectedFolderName || t('app.defaultFolderLabel'),
            })
          : t('lib.combinedDbTitle');

      const nextEntry: NamedDatabaseEntry = {
        id: targetId,
        name: scanDbName,
        pathHint: foreignDb
          ? foreignDb.name
          : existingTarget?.pathHint || `${selectedFolderName || libraryPath}/aegisrom_db.json`,
        updatedAt: nowTime,
        rows: nextRows,
      };

      const others = prev.filter((d) => d.id !== targetId);
      const nextList = [nextEntry, ...others];
      persistDatabasesSafely(nextList);
      return nextList;
    });

    if (foreignDb) {
      if (activeDbId !== foreignDb.id) setActiveDbId(foreignDb.id);
    } else if (
      lastScanMode === 'replace' ||
      activeDbId === 'db_master_full' ||
      activeDbId === 'db_portable_retro'
    ) {
      setActiveDbId('db_scanned_live');
    }
    setActiveSidebarFilterKey('ALL');
  }, [scannedRows, scanRevision, lastScanMode, selectedFolderName, libraryPath, scanTargetDb]);

  // Apply selective sync diff changes (from SyncDiffModal) into active DB cleanly
  // Сверка с флешкой/папкой (решение №12): «добавить» сначала копирует файлы в библиотеку по схеме (план),
  // меняется только активная база; игра без скопированного файла в базу не попадает.
  // Comparison: "add" first copies files into the library (plan); only the active base changes.
  const handleApplyLibrarySyncEntries = async (
    entriesToApply: SyncDiffEntry[],
    sourceName: string
  ) => {
    const needFiles = entriesToApply.filter((e) => e.externalRow && (e.action === 'add' || e.action === 'keep_both' || e.action === 'replace_library'));
    const copied = onCopyExternalRowsToLibrary
      ? await onCopyExternalRowsToLibrary(needFiles.map((e) => e.externalRow!.id))
      : {};
    const withPath = (row: UnifiedGameRow): UnifiedGameRow | null => {
      const c = copied[row.id];
      return c ? ({ ...row, relativePath: c.relativePath, oldFile: c.fileName } as UnifiedGameRow) : null;
    };
    setSavedDatabases((prev) => {
      const next = prev.map((db) => {
        if (db.id !== activeDbId) return db;
        const nextRows = [...db.rows];
        let added = 0;
        let replaced = 0;
        let keptBoth = 0;

        for (const ent of entriesToApply) {
          if (!ent.externalRow) continue;
          const row = withPath(ent.externalRow);
          if (!row) continue;
          if (ent.action === 'add') {
            nextRows.push({
              ...row,
              status: tf('lib.addedFromSyncStatus', { source: sourceName }),
            });
            added++;
          } else if (ent.action === 'replace_library' && ent.libraryRow) {
            const idx = nextRows.findIndex((r) => r.id === ent.libraryRow!.id);
            const replacement = {
              ...row,
              status: tf('lib.replacedFromSyncStatus', {
                label: ent.externalEditionLabel || ent.externalRow.region,
              }),
            };
            if (idx >= 0) nextRows[idx] = replacement;
            else nextRows.push(replacement);
            replaced++;
          } else if (ent.action === 'keep_both') {
            nextRows.push({
              ...row,
              id: `${ent.externalRow.id}_ed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              status: tf('lib.extraEditionStatus', {
                label: ent.externalEditionLabel || ent.externalRow.region,
              }),
            });
            keptBoth++;
          }
        }

        onAddLog?.(
          tf('lib.syncAppliedLog', {
            source: sourceName,
            added,
            replaced,
            kept: keptBoth,
          })
        );

        return {
          ...db,
          updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
          rows: nextRows,
        };
      });
      persistDatabasesSafely(next);
      return next;
    });
  };

  // Строки базы из содержимого файла (выгрузка «Сохранить базу», файл библиотеки в папке, старые records).
  // Ручные правки и группы из файла применяются сразу.
  // Database rows from a file payload ("Save database" export, the folder library file, old records).
  // Manual edits and groups from the file are applied right away.
  const rowsFromDatabasePayload = (parsed: any): UnifiedGameRow[] => {
      let loadedRows: UnifiedGameRow[] = [];

      if (parsed && !Array.isArray(parsed) && parsed.manualEdits) {
        const n = importManualEdits(parsed.manualEdits);
        if (n > 0) onAddLog?.(tf('ed.importedLog', { count: n }));
      }
      if (parsed && !Array.isArray(parsed) && parsed.manualGroups) importManualGroups(parsed.manualGroups);
      if (Array.isArray(parsed)) {
        loadedRows = parsed;
      } else if (parsed && Array.isArray(parsed.rows)) {
        loadedRows = parsed.rows;
      } else if (parsed && Array.isArray(parsed.records)) {
        loadedRows = parsed.records.map((rec: any, idx: number) => ({
          id: rec.id || `dbfile_${idx}`,
          title: rec.title || rec.cleanTitle || rec.fileName || `Game #${idx + 1}`,
          oldFile: rec.sdCardFileName || rec.fileName || 'rom.chd',
          cleanFile: rec.fileName || rec.canonicalName || 'rom.chd',
          console: rec.console || (rec.consoleCode ? rec.consoleCode.toUpperCase() : 'PlayStation 1'),
          consoleShort: (rec.consoleShort || rec.consoleCode || 'PSX').toUpperCase(),
          bitness: rec.bitness || rec.generationShort || '32-bit',
          region: rec.region || (rec.isRussian ? 'RUS' : 'USA'),
          genre: rec.genre || '',
          year: Number(rec.year) || 1998,
          size:
            rec.size ||
            (rec.fileSize
              ? `${(rec.fileSize / (1024 * 1024)).toFixed(1)} ${t('size.mb')}`
              : `350 ${t('size.mb')}`),
          crc32: rec.crc32 || 'A1B2C3D4',
          serial: rec.serial || rec.crc32 || 'SLUS-00001',
          emulator: rec.emulator || 'RetroArch ★',
          status: t('lib.loadedFromFileStatus'),
          boxArtUrl: rec.boxArtUrl || rec.scrapedBoxArtUrl,
          videoUrl: rec.videoUrl || rec.scrapedVideoUrl,
        }));
      }
      return loadedRows;
  };

  // Библиотека из файла в папке: заменяет базу папки и открывается. / The folder library file replaces the folder database.
  const lastFolderDbNonceRef = useRef(0);
  useEffect(() => {
    const fd = folderDatabase;
    if (!fd || fd.nonce === lastFolderDbNonceRef.current) return;
    lastFolderDbNonceRef.current = fd.nonce;
    const loadedRows = rowsFromDatabasePayload(fd.payload);
    if (loadedRows.length === 0) return;
    const rows = collapseMultiDiscUnifiedRows(loadedRows).map((r) => ({
      ...r,
      boxArtUrl: isDeadOrLocalBlobUrl(r.boxArtUrl) ? undefined : r.boxArtUrl,
      videoUrl: isDeadOrLocalBlobUrl(r.videoUrl) ? undefined : r.videoUrl,
      media: stripBlobMedia(r.media),
    }));
    const id = 'db_scanned_live';
    const entry: NamedDatabaseEntry = {
      id,
      name: tf('lib.scannedDbTitle', { folder: fd.folderName || t('app.defaultFolderLabel') }),
      pathHint: fd.pathHint,
      updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
      rows,
    };
    hydratedDbIdsRef.current.delete(id);
    setSavedDatabases((prev) => {
      const next = [entry, ...prev.filter((d) => d.id !== id)];
      persistDatabasesSafely(next);
      return next;
    });
    setActiveDbId(id);
    setActiveSidebarFilterKey('ALL');
    if (rows[0]) setSelectedGameId(rows[0].id);
    forgetMediaTried(id);
    void hydrateDbRowsMedia(id, rows, fd.pathHint);
  }, [folderDatabase]);

  // Open an existing Database file (.json) directly without scanning folders!
  const handleOpenDatabaseFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const loadedRows = rowsFromDatabasePayload(parsed);

      if (loadedRows.length > 0) {
        const collapsedLoaded = collapseMultiDiscUnifiedRows(loadedRows);
        const sanitizedRows = collapsedLoaded.map((r) => ({
          ...r,
          boxArtUrl: isDeadOrLocalBlobUrl(r.boxArtUrl) ? undefined : r.boxArtUrl,
          videoUrl: isDeadOrLocalBlobUrl(r.videoUrl) ? undefined : r.videoUrl,
          media: stripBlobMedia(r.media),
        }));
        const newDbId = `db_file_${Date.now()}`;
        const pathHint = parsed?.libraryPath || libraryPath || file.name;
        const newEntry: NamedDatabaseEntry = {
          id: newDbId,
          name: tf('lib.fileDbTitle', { file: file.name }),
          pathHint,
          updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
          rows: sanitizedRows,
        };
        setSavedDatabases((prev) => {
          const updated = [newEntry, ...prev];
          persistDatabasesSafely(updated);
          return updated;
        });
        setActiveDbId(newDbId);
        setActiveSidebarFilterKey('ALL');
        setSelectedGameId(sanitizedRows[0].id);
        onAddLog?.(
          tf('lib.dbOpenedLog', { file: file.name, count: sanitizedRows.length })
        );
        forgetMediaTried(newDbId);
        void hydrateDbRowsMedia(newDbId, sanitizedRows, pathHint);
      } else {
        onAddLog?.(tf('lib.dbEmptyFileLog', { file: file.name }));
      }
    } catch (err) {
      onAddLog?.(tf('lib.dbReadErrLog', { file: file.name, err: String(err) }));
    }
    e.target.value = '';
  };

  // Save current active database to a portable .json file (so new app versions can open it immediately without scanning)
  // «Сохранить как» (решение №14): база, открытая из .json или скана флешки, пишется в aegisrom_db.json
  // выбранной папки. Если там уже есть файл, рядом остаётся его копия aegisrom_db.json.bak.
  // "Save as": a base opened from .json or an SD scan goes into aegisrom_db.json of a chosen folder.
  const handleSaveDatabaseAs = async () => {
    const win = window as any;
    const currentDb = savedDatabases.find((d) => d.id === activeDbId);
    if (!currentDb || typeof win.showDirectoryPicker !== 'function') return;
    let dir: any;
    try {
      dir = await win.showDirectoryPicker({ mode: 'readwrite' });
    } catch {
      return;
    }
    try {
      const old = await readLibraryFile(dir).catch(() => null);
      if (old) {
        const fh = await dir.getFileHandle('aegisrom_db.json.bak', { create: true });
        const w = await fh.createWritable();
        await w.write(JSON.stringify(old.raw, null, 2));
        await w.close();
      }
      await writeLibraryFile(
        dir,
        buildLibraryFile({
          name: currentDb.name,
          libraryPath: dir.name,
          rows: currentDb.rows,
          manualEdits: exportManualEdits(),
          manualGroups: exportManualGroups(),
        })
      );
      onAddLog?.(tf('lib.saveAsDoneLog', { folder: dir.name, count: currentDb.rows.length, backup: old ? 'aegisrom_db.json.bak' : '—' }));
    } catch (err) {
      onAddLog?.(tf('lib.saveAsErrLog', { err: String((err as any)?.message || err) }));
    }
  };

  const handleSaveDatabaseToFile = () => {
    const currentDb = savedDatabases.find((d) => d.id === activeDbId) || savedDatabases[0];
    const payload = {
      aegisDatabaseFormat: '0.5',
      databaseName: currentDb?.name || 'AegisROM Library Database',
      libraryPath: effectiveLibraryPath,
      exportedAt: new Date().toISOString(),
      totalGames: gamesSource.length,
      // Ручные правки редактора хранятся отдельно от строк. / Editor manual edits are kept apart from rows.
      manualEdits: exportManualEdits(),
      // Ручные коллекции и серии. / Manual collections and series.
      manualGroups: exportManualGroups(),
      rows: gamesSource.map((g) => ({
        ...g,
        fileObj: undefined,
        manualFile: undefined,
        companionFiles: undefined,
        parentHandle: undefined,
        discs: Array.isArray(g.discs)
          ? g.discs.map((d) => ({
              ...d,
              fileObj: undefined,
              companionFiles: undefined,
              parentHandle: undefined,
            }))
          : undefined,
        boxArtUrl: isDeadOrLocalBlobUrl(g.boxArtUrl) ? undefined : g.boxArtUrl,
        videoUrl: isDeadOrLocalBlobUrl(g.videoUrl) ? undefined : g.videoUrl,
        media: stripBlobMedia(g.media),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (currentDb?.name || 'aegisrom_db')
      .replace(/[^a-zA-Z0-9а-яА-Я_-]/g, '_')
      .slice(0, 40);
    a.download = `${safeName}.aegisdb.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    onAddLog?.(
      tf('lib.dbSavedLog', {
        name: currentDb?.name || 'AegisDB',
        count: gamesSource.length,
        file: `${safeName}.aegisdb.json`,
      })
    );
  };

  const [isLogModalOpen, setIsLogModalOpen] = useState<boolean>(false);
  const [copiedLogs, setCopiedLogs] = useState<boolean>(false);

  // Local simulated task state when user runs a quick operation without a mounted disk handle
  const [simRunning, setSimRunning] = useState<boolean>(false);
  const [simProgress, setSimProgress] = useState<number>(0);
  const [simActionText, setSimActionText] = useState<string>('');
  const simTimerRef = useRef<number | null>(null);

  const activeDbEntry =
    savedDatabases.find((d) => d.id === activeDbId) || savedDatabases[0];
  const isBuiltinDb = !activeDbEntry || activeDbEntry.id === 'db_master_full' || activeDbEntry.id === 'db_portable_retro';
  // Операции работают и без скана: App берёт ромы из открытой базы (ensureSessionRoms).
  // Operations work without a scan too: App takes ROMs from the open database (ensureSessionRoms).
  const canRunOps = scannedRows.length > 0 || (!isBuiltinDb && (activeDbEntry?.rows.length || 0) > 0);
  useEffect(() => {
    if (activeDbEntry) onActiveDbChange?.(activeDbEntry.id, activeDbEntry.rows, isBuiltinDb);
  }, [activeDbEntry, isBuiltinDb]);

  // Записи BIOS, попавшие в базу как игры до того, как сканер научился их пропускать.
  // BIOS records that got into the database as games before the scanner learned to skip them.
  const biosRowIds = React.useMemo(() => {
    if (isBuiltinDb || !activeDbEntry) return [] as string[];
    return activeDbEntry.rows.filter(isBiosRow).map((r) => r.id);
  }, [activeDbEntry, isBuiltinDb]);

  const removeBiosRows = () => {
    if (biosRowIds.length === 0 || !activeDbEntry) return;
    const drop = new Set(biosRowIds);
    const targetId = activeDbEntry.id;
    const removed = biosRowIds.length;
    setSavedDatabases((prev) => {
      const updated = prev.map((db) =>
        db.id !== targetId
          ? db
          : {
              ...db,
              updatedAt: new Date().toLocaleTimeString(locale, { hour12: false }),
              rows: db.rows.filter((r) => !drop.has(r.id)),
            }
      );
      persistDatabasesSafely(updated);
      return updated;
    });
    if (selectedGameId && drop.has(selectedGameId)) setSelectedGameId('');
    onAddLog?.(tf('bios.cleanup.doneLog', { count: removed }));
  };

  // Окно выбора области перед операцией. / Scope window before an operation.
  const [scopeRequest, setScopeRequest] = useState<{
    op: ScopeOperation;
    run: (ids: string[]) => void;
  } | null>(null);
  // Типы медиа и повтор промахов для скраппера: показываются внутри окна области.
  // Scraper media types and miss retry: shown inside the scope window.
  const [scrapeOpts, setScrapeOpts] = useState<ScrapeOptions>(() => loadScrapeOptions(defaultScrapeOptions(scrapeShortVideos)));
  // Ref: запуск берёт выбор, сделанный уже в открытом окне. / The run reads the choice made in the open window.
  const scrapeOptsRef = useRef(scrapeOpts);
  scrapeOptsRef.current = scrapeOpts;
  // Формат выгрузки данных игр, выбирается в окне области. / Game data export format, chosen in the scope window.
  const [gameDataFormat, setGameDataFormat] = useState(loadGameDataFormat);
  const gameDataFormatRef = useRef(gameDataFormat);
  gameDataFormatRef.current = gameDataFormat;
  const scopeRows: UnifiedGameRow[] = !isBuiltinDb && activeDbEntry ? activeDbEntry.rows : scannedRows;
  const openScope = (op: ScopeOperation, run: (ids?: string[]) => void) => {
    if (scopeRows.length === 0) {
      run();
      return;
    }
    setScopeRequest({ op, run });
  };

  // Без базы и скана — пусто, а не примеры игр (решение №16). / No base and no scan: empty, not sample games.
  const gamesSource =
    activeDbEntry && activeDbEntry.rows.length > 0 ? activeDbEntry.rows : scannedRows.length > 0 ? scannedRows : EMPTY_ROWS;

  // Ручные правки редактора поверх строк базы. / Editor manual edits laid over the database rows.
  const manualEditsVersion = useManualEditsVersion();
  // Ручные коллекции и серии (utils/manualGroups.ts) тоже накладываются здесь.
  // Manual collections and series (utils/manualGroups.ts) are laid over here too.
  const manualGroupsVersion = useManualGroupsVersion();
  const enrichedGamesSource = React.useMemo(
    () => applyManualGroups(gamesSource.map((g) => enrichGameForBuild(applyManualEditToRow(g))), getManualGroupsState()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gamesSource, manualEditsVersion, manualGroupsVersion]
  );
  // Предложения: игры, похожие на часть серии или коллекции. Применяются только по «Принять».
  // Suggestions: games that look like part of a series or collection. Applied only on "Accept".
  const deferredGamesForSuggest = useDeferredValue(enrichedGamesSource);
  const groupSuggestions = React.useMemo(
    () => suggestGroups(deferredGamesForSuggest, getManualGroupsState()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deferredGamesForSuggest, manualGroupsVersion]
  );
  const [editorEditIds, setEditorEditIds] = useState<string[] | null>(null);
  const editorEditGames = React.useMemo(() => {
    if (!editorEditIds) return [];
    const set = new Set(editorEditIds);
    return enrichedGamesSource.filter((g) => set.has(g.id));
  }, [editorEditIds, enrichedGamesSource]);
  const openEditorForOne = useCallback((id: string) => setEditorEditIds([id]), []);

  const effectiveLibraryPath =
    selectedFolderName || activeDbEntry?.pathHint || libraryPath || 'D:/AegisROM_MasterLibrary';

  // Compute dynamic sidebar items from ALL games actually present in the active database!
  const dynamicSidebarGroups = React.useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();

    for (const g of enrichedGamesSource) {
      let key = '';
      let label = '';
      if (sidebarGroupBy === 'console') {
        key = g.consoleShort.toUpperCase();
        label = `${g.console || g.consoleShort} (${key})`;
      } else if (sidebarGroupBy === 'bitness') {
        key = g.bitnessGroup;
        label =
          g.bitnessGroup === '8-bit'
            ? t('cat.bit8')
            : g.bitnessGroup === '16-bit'
            ? t('cat.bit16')
            : t('cat.bit32_64');
      } else if (sidebarGroupBy === 'genre') {
        const primaryGenre = g.genre ? g.genre.split('/')[0].trim() : '';
        key = primaryGenre || 'unknown';
        label = primaryGenre ? localizeGenre(primaryGenre, t) : t('genre.unknown');
      } else {
        // 'age'
        key = g.ageRating;
        label =
          g.ageRating === '6+'
            ? t('cat.age6')
            : g.ageRating === '10+'
            ? t('cat.age10')
            : g.ageRating === '14+'
            ? t('cat.age14')
            : g.ageRating === '18+'
            ? t('cat.age18')
            : t('cat.ageUnknown');
      }

      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { key, label, count: 1 });
      }
    }

    const list = Array.from(map.values());
    if (sidebarGroupBy === 'age') {
      const order: Record<string, number> = { '6+': 1, '10+': 2, '14+': 3, '18+': 4, unknown: 5 };
      list.sort((a, b) => (order[a.key] || 99) - (order[b.key] || 99));
    } else if (sidebarGroupBy === 'bitness') {
      const order: Record<string, number> = { '8-bit': 1, '16-bit': 2, '32/64-bit': 3 };
      list.sort((a, b) => (order[a.key] || 99) - (order[b.key] || 99));
    } else {
      list.sort((a, b) => b.count - a.count || activeCollator.compare(a.label, b.label));
    }

    return list;
  }, [enrichedGamesSource, sidebarGroupBy, t, activeCollator]);

  // Подсказка с полным названием консоли у списка категорий. position: fixed, чтобы её не обрезал
  // список с прокруткой. / Full console name tooltip for the category list; fixed so the scrolling list
  // does not clip it.
  const [sidebarTip, setSidebarTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const showSidebarTip = useCallback((el: HTMLElement, text: string) => {
    const r = el.getBoundingClientRect();
    setSidebarTip({ text, top: r.top + r.height / 2, left: r.right + 8 });
  }, []);
  const hideSidebarTip = useCallback(() => setSidebarTip(null), []);

  // Принадлежность к коллекциям и сериям по всей Библиотеке (только когда фильтр включён).
  // Collection and series membership over the whole Library (only while the filter is on).
  // Галочки обновляются сразу, а пересчёт списка идёт следом. / Checkboxes update at once, the list follows.
  const deferredGroupFilter = useDeferredValue(libraryGroupFilter);
  const groupFilterOn = !isGroupFilterAll(deferredGroupFilter);
  const libraryGroupMembership = React.useMemo(
    () => (groupFilterOn ? groupMembership(enrichedGamesSource) : null),
    [enrichedGamesSource, groupFilterOn]
  );

  // Виды медиа строки: найденные в папках (mediaKinds) плюс то, что уже есть у строки.
  // A row's media kinds: those found in folders (mediaKinds) plus what the row already has.
  const rowMediaKinds = useCallback((g: UnifiedGameRow): Set<string> => {
    const set = new Set<string>(g.mediaKinds || []);
    if (g.boxArtUrl || g.media?.boxart) set.add('boxart');
    if (g.media?.snap) set.add('snap');
    if (g.media?.title) set.add('title');
    if (g.media?.marquee) set.add('marquee');
    if (g.media?.image) set.add('image');
    if (g.videoUrl) set.add('video');
    if (g.manualRel || g.manualFile) set.add('manual');
    return set;
  }, []);
  const libraryMediaCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    let noCover = 0;
    for (const g of enrichedGamesSource) {
      const k = rowMediaKinds(g);
      if (!k.has('boxart')) noCover++;
      k.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
    }
    return { counts, noCover };
  }, [enrichedGamesSource, rowMediaKinds]);

  const filteredGames = React.useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const hasQuery = q.length > 0;
    const filtered: typeof enrichedGamesSource = [];

    for (let i = 0; i < enrichedGamesSource.length; i++) {
      const g = enrichedGamesSource[i];
      if (activeSidebarFilterKey !== 'ALL') {
        if (sidebarGroupBy === 'console' && g.consoleShort.toUpperCase() !== activeSidebarFilterKey) {
          continue;
        }
        if (sidebarGroupBy === 'bitness' && g.bitnessGroup !== activeSidebarFilterKey) {
          continue;
        }
        if (sidebarGroupBy === 'genre') {
          const primaryGenre = (g.genre || t('app.miscGenre')).split('/')[0].trim();
          if (primaryGenre !== activeSidebarFilterKey) continue;
        }
        if (sidebarGroupBy === 'age' && g.ageRating !== activeSidebarFilterKey) {
          continue;
        }
      }
      if (libraryModFilter === 'dup' || libraryModFilter === 'junk') {
        if (g.dupStatus !== libraryModFilter) continue;
      } else if (libraryModFilter !== 'all') {
        const grp = modGroup((g.modKind as RomModKind) || 'original');
        if (libraryModFilter === 'modded' ? grp === 'original' : grp !== libraryModFilter) continue;
      }
      if (libraryMediaFilter !== 'all') {
        const k = rowMediaKinds(g);
        if (libraryMediaFilter === 'noCover' ? k.has('boxart') : !k.has(libraryMediaFilter)) continue;
      }
      if (libraryGroupMembership && !passesGroupFilter(g.id, libraryGroupMembership, deferredGroupFilter)) {
        continue;
      }
      if (hasQuery) {
        const hit =
          g.title.toLowerCase().includes(q) ||
          g.oldFile.toLowerCase().includes(q) ||
          g.cleanFile.toLowerCase().includes(q) ||
          g.serial.toLowerCase().includes(q) ||
          g.genre.toLowerCase().includes(q) ||
          g.console.toLowerCase().includes(q) ||
          (g.developer || '').toLowerCase().includes(q) ||
          (g.publisher || '').toLowerCase().includes(q);
        if (!hit) continue;
      }
      filtered.push(g);
    }

    const ageRank: Record<string, number> = { '6+': 1, '10+': 2, '14+': 3, '18+': 4 };
    const bitRank: Record<string, number> = { '8-bit': 1, '16-bit': 2, '32/64-bit': 3 };

    filtered.sort((a, b) => {
      if (librarySortBy === 'title') {
        return activeCollator.compare(a.title, b.title);
      }
      if (librarySortBy === 'console') {
        return (
          SHORT_COLLATOR.compare(a.consoleShort, b.consoleShort) ||
          activeCollator.compare(a.title, b.title)
        );
      }
      if (librarySortBy === 'bitness') {
        return (
          (bitRank[a.bitnessGroup] || 9) - (bitRank[b.bitnessGroup] || 9) ||
          activeCollator.compare(a.title, b.title)
        );
      }
      if (librarySortBy === 'genre') {
        return (
          activeCollator.compare(a.genre, b.genre) ||
          activeCollator.compare(a.title, b.title)
        );
      }
      if (librarySortBy === 'age') {
        return (
          (ageRank[a.ageRating] || 9) - (ageRank[b.ageRating] || 9) ||
          activeCollator.compare(a.title, b.title)
        );
      }
      if (librarySortBy === 'size') {
        return b.sizeMB - a.sizeMB;
      }
      if (librarySortBy === 'status') {
        return (
          (MOD_SORT_RANK[modGroup((a.modKind as RomModKind) || 'original')] || 9) -
            (MOD_SORT_RANK[modGroup((b.modKind as RomModKind) || 'original')] || 9) ||
          activeCollator.compare(a.title, b.title)
        );
      }
      return 0;
    });

    return filtered;
  }, [enrichedGamesSource, activeSidebarFilterKey, sidebarGroupBy, deferredSearchQuery, librarySortBy, libraryModFilter, libraryMediaFilter, rowMediaKinds, libraryGroupMembership, deferredGroupFilter, t, activeCollator]);

  // В редакторе (таблица файлов) нужны все файлы, поэтому там коллекции не сворачиваются.
  // Внутри одной консоли сворачивание тоже работает (регионы, ревизии, хаки, части серии).
  // The editor (file table) needs every file, so collections are not collapsed there.
  // Collapsing also works inside one console (regions, revisions, hacks, parts of a series).
  const collectionsActive = libraryGrouping !== 'none' && selectedConcept !== 'concept_c_workbench';

  const groupedLibraryView = React.useMemo(() => {
    if (!collectionsActive) return null;
    const leadOf = new Map<string, string>();
    const labelByLead = new Map<string, string>();
    if (libraryGrouping === 'series') {
      const series = buildSeries(filteredGames);
      const games: typeof filteredGames = [];
      for (const s of series) {
        const multi = s.games.length > 1;
        if (multi) labelByLead.set(s.lead.id, s.label);
        for (const m of s.members) leadOf.set(m.id, s.lead.id);
        // На карточке серии — название серии. / A series card shows the series name.
        games.push(multi ? { ...s.lead, title: s.label } : s.lead);
      }
      return { mode: 'series' as const, games, leadOf, labelByLead };
    }
    const cols = buildCollections(filteredGames);
    for (const c of cols) for (const m of c.members) leadOf.set(m.id, c.lead.id);
    // Ручная коллекция показывает своё название. / A manual collection shows its own name.
    const games = cols.map((c) => (c.label && c.members.length > 1 ? { ...c.lead, title: c.label } : c.lead));
    return { mode: 'collections' as const, games, leadOf, labelByLead };
  }, [collectionsActive, libraryGrouping, filteredGames]);

  // Коллекции и серии по всей Библиотеке: значки на карточках, окно выбора рома и инспектор.
  // Значок есть в любом режиме (без группировки, внутри одной консоли) и у ручных групп.
  // Library-wide collections and series: card badges, the ROM picker and the inspector.
  // The badge shows in every mode (ungrouped, inside one console) and for manual groups.
  const libraryGroups = React.useMemo(() => indexLibraryGroups(enrichedGamesSource), [enrichedGamesSource]);
  const groupBadgesOf = useCallback(
    (id: string): LibraryGroupBadges | undefined => {
      const c = libraryGroups.collectionOf.get(id);
      const sr = libraryGroups.seriesOf.get(id);
      const out: LibraryGroupBadges = {};
      const seriesCard = groupedLibraryView?.mode === 'series' && groupedLibraryView.labelByLead.has(id);
      if (!seriesCard && c && hasCollectionBadge(c)) {
        out.collection = { count: c.members.length, consoles: c.consoles, label: c.label };
      }
      if (sr && hasSeriesBadge(sr)) {
        out.series = { count: sr.games.length, consoles: sr.consoles, label: sr.label };
      }
      // Свёрнутая карточка стоит за всю группу: показываем все её консоли.
      // A collapsed card stands for the whole group: show all of its consoles.
      if (seriesCard && sr) out.groupConsoles = sr.consoles;
      else if (groupedLibraryView && c) out.groupConsoles = c.consoles;
      return out.collection || out.series || out.groupConsoles ? out : undefined;
    },
    [libraryGroups, groupedLibraryView]
  );
  const groupModalData = React.useMemo(() => {
    if (!groupModal) return null;
    if (groupModal.kind === 'series') {
      const sr = libraryGroups.seriesOf.get(groupModal.id);
      return sr ? { kind: 'series' as const, title: sr.label, members: sr.members } : null;
    }
    const c = libraryGroups.collectionOf.get(groupModal.id);
    return c ? { kind: 'collection' as const, title: c.label || c.lead.title, members: c.members } : null;
  }, [groupModal, libraryGroups]);

  // Индекс по всей библиотеке для правой панели (не зависит от фильтров).
  // Whole-library index for the right panel (does not depend on filters).
  const libraryCollectionIndex = React.useMemo(
    () => indexCollections(enrichedGamesSource),
    [enrichedGamesSource]
  );
  // Кнопка на карточке: в сгруппированном виде берём все версии игры, в таблице без группировки — один файл.
  // Card button: grouped views take every version of the game, an ungrouped table takes one file.
  const openAddToGroup = useCallback(
    (id: string, wholeGame: boolean) => {
      const members = wholeGame
        ? libraryCollectionIndex.byKey.get(libraryCollectionIndex.keyOfId.get(id) || '')?.members
        : undefined;
      setAddToGroupIds(members && members.length > 0 ? members.map((m) => m.id) : [id]);
    },
    [libraryCollectionIndex]
  );
  const groupedForAdd = Boolean(groupedLibraryView);
  const onCardAddToGroup = useCallback((id: string) => openAddToGroup(id, groupedForAdd), [openAddToGroup, groupedForAdd]);
  const addToGroupTargets = React.useMemo(() => {
    if (!addToGroupIds) return [];
    const set = new Set(addToGroupIds);
    return enrichedGamesSource.filter((g) => set.has(g.id));
  }, [addToGroupIds, enrichedGamesSource]);

  const libraryLeadByKey = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, c] of libraryCollectionIndex.byKey) m.set(k, c.lead.id);
    return m;
  }, [libraryCollectionIndex]);

  const selectedGame = React.useMemo(
    () =>
      enrichedGamesSource.find((g) => g.id === selectedGameId) ||
      filteredGames[0] ||
      enrichedGamesSource[0],
    [enrichedGamesSource, selectedGameId, filteredGames]
  );

  // Отмечено в Редакторе: только игры, которые есть в текущей базе (как счётчик самого Редактора).
  // Ticked in the Editor: only games present in the current database (same as the Editor's own counter).
  const checkedInLibraryCount = React.useMemo(
    () => enrichedGamesSource.reduce((n, g) => n + (checkedGameIds[g.id] ? 1 : 0), 0),
    [enrichedGamesSource, checkedGameIds]
  );

  // Compute matched items for Mass Operations inside Combine Tab
  const massMatchedGames = React.useMemo(() => {
    if (massFilter === 'checked') {
      return enrichedGamesSource.filter((g) => Boolean(checkedGameIds[g.id]));
    }
    if (massFilter === 'region_jpn') {
      return enrichedGamesSource.filter((g) =>
        ['JPN', 'JAPAN', 'JP'].includes((g.region || '').toUpperCase())
      );
    }
    if (massFilter === 'bad_dumps') {
      return enrichedGamesSource.filter((g) => {
        const hay = `${g.oldFile} ${g.cleanFile} ${g.status}`.toLowerCase();
        return (
          hay.includes('beta') ||
          hay.includes('proto') ||
          hay.includes('[b') ||
          hay.includes('bad') ||
          hay.includes('hack') ||
          hay.includes('bootleg')
        );
      });
    }
    if (massFilter === 'duplicates_1g1r') {
      const seen = new Set<string>();
      const dups: typeof enrichedGamesSource = [];
      for (const g of enrichedGamesSource) {
        const key = `${g.consoleShort.toUpperCase()}::${buildSyncComparisonKey(
          g.title,
          g.cleanFile || g.oldFile
        )}`;
        if (seen.has(key)) {
          dups.push(g);
        } else {
          seen.add(key);
        }
      }
      return dups;
    }
    // 'console_active': use current filteredGames
    return filteredGames;
  }, [massFilter, enrichedGamesSource, checkedGameIds, filteredGames]);

  const modeShortCode = t(`header.viewShort.${selectedConcept}`);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const handleSelectGame = useCallback((id: string) => {
    setSelectedGameId(id);
    setSelectedDiscIndex(null);
  }, []);

  // Полный вид игры в средней колонке (двойной щелчок по рому). Прокрутку списка запоминаем и возвращаем.
  // The full game view in the middle column (double click a ROM). The list scroll is kept and restored.
  // Каталог PortMaster в Библиотеке (раньше вкладка «Эмуляторов и BIOS»), кнопка внизу левой колонки.
  // The PortMaster catalog in the Library (was an Emulators & BIOS tab), button at the bottom of the left column.
  const [portMasterOpen, setPortMasterOpen] = useState(false);
  // Окно «Запуск на ПК» для порта и «Порядок в папке портов». / The port PC launch and ports tidy windows.
  const [portLaunch, setPortLaunch] = useState<PortLaunchTarget | null>(null);
  // Окно запуска порта на ПК: абсолютные пути-кандидаты скрипта (записанный при установке, файл скана,
  // корни базы). Раньше Go получал только имя папки и не находил только что установленный порт.
  // The PC port launch window: absolute script candidates (saved at install, scanned file, library roots).
  // Go used to get only the folder name and missed a freshly installed port.
  const openPortLaunch = async (row: {
    title: string;
    relativePath?: string;
    oldFile?: string;
    fileObj?: unknown;
    portMasterScriptPath?: string;
  }) => {
    const roots: string[] = [nativeFolderPath(layoutDir('roms')), libraryDiskPath];
    try {
      const rec = await loadDirectoryHandleRecord('library_root');
      roots.push(nativeFolderPath(rec?.handle));
    } catch {}
    const relativePath = row.relativePath || `ports/${row.oldFile || ''}`;
    setPortLaunch({
      title: row.title,
      relativePath,
      romFileName: row.oldFile,
      paths: portLaunchCandidates({
        scriptPath: row.portMasterScriptPath,
        filePath: nativePathOf(row.fileObj) || '',
        relativePath,
        romFileName: row.oldFile,
        roots,
      }),
    });
  };
  // Проблема запуска во внешнем эмуляторе (нет эмулятора, рома, BIOS). / An external launch problem.
  const [launchIssue, setLaunchIssue] = useState<
    (GameLaunchIssue & { retry: (o?: { force?: boolean; allowPick?: boolean }) => Promise<void> }) | null
  >(null);
  const [portsTidyOpen, setPortsTidyOpen] = useState(false);
  useEffect(() => {
    if (previewTab !== 'library') setPortMasterOpen(false);
  }, [previewTab]);
  useEffect(() => {
    if (!portMasterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]:not([hidden])')) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      setPortMasterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [portMasterOpen]);
  const [gameDetailOpen, setGameDetailOpen] = useState(false);
  const gameDetailOpenRef = useRef(false);
  const libraryScrollTopRef = useRef(0);
  const openGameDetail = useCallback(
    (id: string) => {
      if (!gameDetailOpenRef.current) libraryScrollTopRef.current = mainScrollRef.current?.scrollTop || 0;
      gameDetailOpenRef.current = true;
      setPortMasterOpen(false);
      handleSelectGame(id);
      setGameDetailOpen(true);
      setInspectorOpen(false);
      requestAnimationFrame(() => mainScrollRef.current?.scrollTo({ top: 0 }));
    },
    [handleSelectGame]
  );
  const closeGameDetail = useCallback(() => {
    gameDetailOpenRef.current = false;
    setGameDetailOpen(false);
    const top = libraryScrollTopRef.current;
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = top;
    });
  }, []);

  // Коллекция или серия плиткой на всю среднюю колонку («Развернуть» в окне группы).
  // Если развернули из полного вида игры, «Назад» возвращает к нему.
  // A collection or series as tiles over the whole middle column ("Expand" in the group window).
  // When expanded from the full game view, "Back" returns to it.
  const [groupPage, setGroupPage] = useState<{ id: string; kind: GroupBadgeKind; fromDetail: string | null } | null>(null);
  const groupPageScrollRef = useRef<number | null>(null);
  const expandGroup = useCallback(
    (id: string, kind: GroupBadgeKind) => {
      const fromDetail = gameDetailOpenRef.current ? id : null;
      if (!gameDetailOpenRef.current && groupPageScrollRef.current === null) {
        groupPageScrollRef.current = mainScrollRef.current?.scrollTop || 0;
      }
      gameDetailOpenRef.current = false;
      setGameDetailOpen(false);
      setPortMasterOpen(false);
      setGroupPage({ id, kind, fromDetail });
      requestAnimationFrame(() => mainScrollRef.current?.scrollTo({ top: 0 }));
    },
    []
  );
  const closeGroupPage = useCallback(() => {
    const page = groupPage;
    setGroupPage(null);
    if (page?.fromDetail) {
      gameDetailOpenRef.current = true;
      handleSelectGame(page.fromDetail);
      setGameDetailOpen(true);
      requestAnimationFrame(() => mainScrollRef.current?.scrollTo({ top: 0 }));
      return;
    }
    const top = groupPageScrollRef.current || 0;
    groupPageScrollRef.current = null;
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = top;
    });
  }, [groupPage, handleSelectGame]);

  // Игры развёрнутой группы: серия по году выхода, коллекция по консоли и региону (как в окне группы).
  // Games of the expanded group: a series by release year, a collection by console and region (as in the group window).
  const groupPageData = React.useMemo(() => {
    if (!groupPage) return null;
    const isSeries = groupPage.kind === 'series';
    let title = '';
    let members: typeof enrichedGamesSource = [];
    if (isSeries) {
      const sr = libraryGroups.seriesOf.get(groupPage.id);
      if (!sr) return null;
      title = sr.label;
      members = sr.members;
    } else {
      const c = libraryGroups.collectionOf.get(groupPage.id);
      if (!c) return null;
      title = c.label || c.lead.title;
      members = c.members;
    }
    const sorted = [...members].sort(
      isSeries
        ? (a, b) =>
            (a.year || 9999) - (b.year || 9999) ||
            a.title.localeCompare(b.title, undefined, { numeric: true }) ||
            a.consoleShort.localeCompare(b.consoleShort)
        : (a, b) =>
            a.consoleShort.localeCompare(b.consoleShort) || (a.year || 0) - (b.year || 0) || a.region.localeCompare(b.region)
    );
    const consoles = new Set(members.map((m) => m.consoleShort.toUpperCase())).size;
    return { kind: groupPage.kind, title, members: sorted, consoles };
  }, [groupPage, libraryGroups]);

  // Esc на развёрнутой группе — назад, если не открыто окно поверх. / Esc on the expanded group goes back unless a dialog is on top.
  useEffect(() => {
    if (!groupPage || gameDetailOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], .fixed.inset-0')) return;
      closeGroupPage();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groupPage, gameDetailOpen, closeGroupPage]);

  // Список Библиотеки на экране (не полный вид игры, не группа, не PortMaster).
  // The Library list is on screen (not the game page, a group page or PortMaster).
  const libraryListShown = previewTab === 'library' && !portMasterOpen && !gameDetailOpen && !groupPageData;

  // Шапка прячется при прокрутке вниз и выезжает при прокрутке вверх.
  // The header hides on scroll down and slides back on scroll up.
  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el || !libraryListShown) {
      setLibToolbarHidden(false);
      return;
    }
    let lastY = el.scrollTop;
    setLibToolbarHidden(false);
    let raf = 0;
    const tick = () => {
      raf = 0;
      const bar = libToolbarRef.current;
      const mark = libToolbarSentinelRef.current;
      if (!bar || !mark) return;
      const y = el.scrollTop;
      const markTop = mark.getBoundingClientRect().top - el.getBoundingClientRect().top + y;
      const active = document.activeElement;
      const hidden = libToolbarHiddenRef.current;
      const next = nextHeaderHidden({
        y,
        lastY,
        headerBottom: markTop + bar.offsetHeight,
        hidden,
        // Держим только пока курсор в поле поиска; кнопки и списки фокус не держат.
        // Pinned only while the caret is in the search field; buttons and selects do not pin it.
        pinned: !!active && active === librarySearchRef.current,
      });
      if (next !== hidden) setLibToolbarHidden(next);
      // Плавная прокрутка идёт шагами по 1–5 px: копим сдвиг, пока он не превысит порог.
      // Smooth scrolling moves 1–5 px per frame: accumulate until the shift passes the threshold.
      if (Math.abs(y - lastY) > AUTO_HIDE_THRESHOLD) lastY = y;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(tick);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [libraryListShown]);

  // Ctrl+F или «/» — в поиск Библиотеки. / Ctrl+F or "/" focuses the Library search.
  useEffect(() => {
    if (!libraryListShown) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const isFind = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f';
      const isSlash = e.key === '/' && !typing && !e.ctrlKey && !e.metaKey;
      if (!isFind && !isSlash) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setLibToolbarHidden(false);
      librarySearchRef.current?.focus();
      librarySearchRef.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [libraryListShown]);

  // Удаление игр (окно RomDeleteModal): из полного вида, правой панели, Редактора и Комбайна.
  // Deleting games (RomDeleteModal): from the full view, the right panel, the Editor and the Combine tool.
  // Снимок записей на момент открытия: окно не закрывается, когда они уходят из базы.
  // A snapshot of the records when opened: the window stays while they leave the database.
  const [deleteSnap, setDeleteSnap] = useState<{ rows: UnifiedGameRow[]; allRows: UnifiedGameRow[] } | null>(null);
  const openDeleteRoms = (ids: string[]) => {
    if (!ids.length) return;
    const want = new Set(ids);
    const allRows = savedDatabases.flatMap((db) => db.rows);
    const seen = new Set<string>();
    const rows = allRows.filter((r) => want.has(r.id) && !seen.has(r.id) && (seen.add(r.id), true));
    if (rows.length) setDeleteSnap({ rows, allRows });
  };
  const removeRowsFromDatabases = (ids: string[]) => {
    if (!ids.length) return;
    const set = new Set(ids);
    setSavedDatabases((prev) => {
      if (!prev.some((db) => db.rows.some((r) => set.has(r.id)))) return prev;
      const next = prev.map((db) => (db.rows.some((r) => set.has(r.id)) ? { ...db, rows: db.rows.filter((r) => !set.has(r.id)) } : db));
      persistDatabasesSafely(next);
      return next;
    });
    setCheckedGameIds((prev) => {
      if (!ids.some((id) => prev[id])) return prev;
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    if (gameDetailOpenRef.current && selectedGame && set.has(selectedGame.id)) closeGameDetail();
  };

  const toggleCheckGame = useCallback((id: string) => {
    setCheckedGameIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const updateLiveTaskProgress = (running: boolean, pct: number, text: string) => {
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimRunning(running);
    setSimProgress(Math.max(0, Math.min(100, pct)));
    if (text) setSimActionText(text);
  };

  // Раньше здесь была имитация прогресса: полоса доходила до 100 % и писала «Завершено», хотя
  // ничего не делалось. Теперь честно говорим, что сначала нужно отсканировать папку.
  // This used to fake progress up to 100 % and log "Done" while nothing happened. Now it says
  // plainly that a folder has to be scanned first.
  const startSimulatedProgressTask = (taskLabel: string, _steps: string[]) => {
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimRunning(false);
    setSimProgress(0);
    const msg = tf('tools.sim.needScan', { label: taskLabel });
    setSimActionText(msg);
    onAddLog?.(msg);
  };

  const handleStopAll = () => {
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimRunning(false);
    setSimProgress(0);
    setSimActionText(`⏹ ${t('status.stoppedByUser')}`);
    // Выгрузка сборки живёт в своей вкладке: раньше СТОП только прятал её прогресс.
    // The build export lives in its own tab: STOP used to only hide its progress.
    requestBuildStop();
    onEmergencyStop?.();
  };

  useEffect(() => {
    return () => {
      if (simTimerRef.current) window.clearInterval(simTimerRef.current);
    };
  }, []);

  // Clear old simulated action text whenever a real background operation starts so the bottom bar shows the live task
  useEffect(() => {
    if (isAnyProcessRunning) {
      if (simTimerRef.current) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      setSimRunning(false);
      setSimActionText('');
    }
  }, [isAnyProcessRunning]);

  // Automatically hydrate cover art & video previews for active DB when permissions are granted or DB is loaded
  // A newly granted folder invalidates earlier attempts: they ran without local access.
  const lastMediaAccessVersionRef = useRef(mediaAccessVersion);
  useEffect(() => {
    if (!activeDbEntry || activeDbEntry.rows.length === 0) return;
    if (lastMediaAccessVersionRef.current !== mediaAccessVersion) {
      lastMediaAccessVersionRef.current = mediaAccessVersion;
      hydratedDbIdsRef.current.clear();
      mediaTriedRef.current.clear();
    }
    if (pendingRestoreHandles.length === 0 && !hydratedDbIdsRef.current.has(activeDbEntry.id)) {
      const hasStaleOrMissing = activeDbEntry.rows.some(
        (r) => !r.boxArtUrl || isDeadOrLocalBlobUrl(r.boxArtUrl) || isDeadOrLocalBlobUrl(r.videoUrl)
      );
      if (hasStaleOrMissing) {
        hydratedDbIdsRef.current.add(activeDbEntry.id);
        void hydrateDbRowsMedia(activeDbEntry.id, activeDbEntry.rows, activeDbEntry.pathHint);
      }
    }
  }, [activeDbEntry?.id, pendingRestoreHandles.length, mediaAccessVersion]);

  // Keep native desktop Go server alive via regular heartbeat while window is open
  useEffect(() => {
    if (
      !isNativeDesktopHost &&
      window.location.hostname !== '127.0.0.1' &&
      window.location.hostname !== 'localhost'
    ) {
      return;
    }
    const ping = () => {
      fetch('/api/native/heartbeat', { method: 'POST' }).catch(() => {});
    };
    ping();
    const id = window.setInterval(ping, 3000);
    return () => window.clearInterval(id);
  }, [isNativeDesktopHost]);

  // Effective progress & single-line status text for the bottom bar
  const activeRunning = isAnyProcessRunning || simRunning;

  // «Найти медиа в папках»: без пересканирования ромов ищет обложки, видео и мануалы рядом с ромами,
  // в том числе в <консоль>/media/<вид>/ (раскладка Skraper), и привязывает их к играм открытой базы.
  // "Find media in folders": without rescanning ROMs, finds covers, videos and manuals next to the ROMs,
  // including <console>/media/<kind>/ (Skraper layout), and links them to the open database's games.
  const [mediaRefreshBusy, setMediaRefreshBusy] = useState(false);
  // «Разбор и порядок»: «Из другой папки» (разбор доп. файлов) или «Порядок в базе» (упорядочить + дубли).
  // Решение Valentin 2026-12-10: один инструмент вместо двух. / One tool with two modes instead of two tools.
  const [extrasMode, setExtrasMode] = useState<'folder' | 'library'>('folder');
  const openLibraryOrder = useCallback(() => {
    setPreviewTab('tools');
    setToolsMode('library');
    setExtrasMode('library');
    setOpenTool('extrasSort');
  }, []);
  const mediaRefreshText = (key: 'button' | 'hint' | 'start' | 'done' | 'noDb', vars: Record<string, number> = {}) => {
    const ru = lang === 'ru';
    const dict = {
      button: ru ? 'Найти медиа в папках (в т.ч. media/ Skraper)' : 'Find media in folders (incl. Skraper media/)',
      hint: ru
        ? 'Без пересканирования ромов: обложки, видео и мануалы рядом с ромами и в <консоль>/media/images, videos, manuals.'
        : 'No ROM rescan: covers, videos and manuals next to the ROMs and in <console>/media/images, videos, manuals.',
      start: ru ? '🖼 Ищу медиа в папках библиотеки ({count} игр)…' : '🖼 Looking for media in the library folders ({count} games)…',
      done: ru
        ? '🖼 Медиа из папок: обложки у {covers} игр, видео у {videos}, мануалы у {manuals} (всего игр {count}).'
        : '🖼 Media from folders: covers for {covers} games, videos for {videos}, manuals for {manuals} ({count} games).',
      noDb: ru ? '🖼 Нет открытой базы: сначала выберите папку библиотеки или сделайте полный скан.' : '🖼 No open database: choose the library folder or run a full scan first.',
    }[key];
    return dict.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  };
  const handleRefreshFolderMedia = async () => {
    if (!onResolveMediaForDbRows || !activeDbEntry || activeDbEntry.rows.length === 0) {
      onAddLog?.(mediaRefreshText('noDb'));
      return;
    }
    const target = activeDbEntry;
    setMediaRefreshBusy(true);
    onAddLog?.(mediaRefreshText('start', { count: target.rows.length }));
    try {
      const hydrated = await onResolveMediaForDbRows(target.rows, target.pathHint, true);
      const isLocal = (u?: string) => Boolean(u && (u.startsWith('blob:') || (u.includes('/api/native/fs/media') || u.includes('/api/native/vfs/read'))));
      const covers = hydrated.filter((r) => isLocal(r.boxArtUrl)).length;
      const videos = hydrated.filter((r) => isLocal(r.videoUrl)).length;
      const manuals = hydrated.filter((r) => r.manualFile || r.manualRel).length;
      setSavedDatabases((prev) => {
        const updated = prev.map((db) => (db.id === target.id ? { ...db, rows: hydrated } : db));
        persistDatabasesSafely(updated);
        return updated;
      });
      onAddLog?.(mediaRefreshText('done', { covers, videos, manuals, count: hydrated.length }));
      setGameMediaRev((n) => n + 1);
    } finally {
      setMediaRefreshBusy(false);
    }
  };
  // Свежая версия для фоновой операции «Упорядочить медиа» (она завершается позже рендера, который её запустил).
  // The latest version for the background "Tidy media" run, which ends after the render that started it.
  const mediaRefreshRef = useRef(handleRefreshFolderMedia);
  mediaRefreshRef.current = handleRefreshFolderMedia;
  const activePct = isAnyProcessRunning ? Math.max(progressPct, 5) : simRunning ? simProgress : 0;

  // Уровни строк журнала (ошибки — красным, фильтр «Ошибки»). / Journal line levels (errors in red, "Errors" filter).
  const [logFilter, setLogFilter] = useState<'all' | 'errors'>('all');
  const leveledLogs = useMemo(() => logs.map((line) => ({ line, level: logLevelOf(line) })), [logs]);
  const logErrorCount = useMemo(() => leveledLogs.filter((l) => l.level === 'error').length, [leveledLogs]);
  const visibleLogs = logFilter === 'errors' ? leveledLogs.filter((l) => l.level === 'error') : leveledLogs;

  const latestLogLine =
    logs.length > 0
      ? logs[logs.length - 1]
      : t('status.readyIdle');

  const statusIsError = !isAnyProcessRunning && !simRunning && logLevelOf(currentActionText || latestLogLine) === 'error';
  const statusLineText = isAnyProcessRunning
    ? currentActionText || latestLogLine
    : simRunning
    ? simActionText || latestLogLine
    : currentActionText || simActionText || latestLogLine;

  // Narrow windows (<1024px): the inspector slides over the content; open it when a game is picked.
  const inspectorSkipFirstRef = useRef(true);
  useEffect(() => {
    if (inspectorSkipFirstRef.current) {
      inspectorSkipFirstRef.current = false;
      return;
    }
    // Only the Library shows the game inspector; other sections select games without opening it.
    // В полном виде игры панель не выезжает. / Not over the full game view.
    // На узком окне панель закрывает колонки таблицы (QA B18): в «Списке» ниже 1024 px и в «Редакторе»
    // ниже 1280 px щелчок только выбирает строку. Подробности открывает двойной щелчок (полный вид или правка).
    // On a narrow window the panel covers the table columns (QA B18): in List below 1024 px and in Editor
    // below 1280 px a click only selects the row. A double click opens the details (full view or edit).
    const w = typeof window !== 'undefined' ? window.innerWidth : 1500;
    const tableCovered =
      (selectedConcept === 'concept_b_split' && w < 1024) || (selectedConcept === 'concept_c_workbench' && w < 1280);
    if (previewTab === 'library' && !gameDetailOpenRef.current && !tableCovered) setInspectorOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGameId]);
  useEffect(() => {
    setInspectorOpen(false);
  }, [selectedConcept]);
  useEffect(() => {
    setInspectorOpen(false);
    gameDetailOpenRef.current = false;
    setGameDetailOpen(false);
    setGroupPage(null);
    groupPageScrollRef.current = null;
  }, [previewTab]);

  // Tools: the right panel describes the tool under the pointer / keyboard focus.
  const [hoveredTool, setHoveredTool] = useState<HoveredTool | null>(null);
  // Сборка, выбранная одним щелчком в галерее «Сборок» (правая колонка). / Build chosen with one click.
  const [selectedBuildInfo, setSelectedBuildInfo] = useState<SelectedBuildInfo | null>(null);
  useEffect(() => {
    setHoveredTool(null);
  }, [previewTab, toolsMode]);
  const hubGroupsNow = useMemo(() => hubGroups(t, toolsMode), [t, toolsMode]);
  const hubModes = useMemo<HubMode<HubModeId>[]>(
    () =>
      (['library', 'sd_folder', 'combine'] as HubModeId[]).map((id) => ({
        id,
        label: t(id === 'library' ? 'tools.tab.library' : id === 'sd_folder' ? 'tools.tab.sdFolder' : 'tools.tab.combine'),
        desc: t(id === 'library' ? 'hub.mode.library.desc' : id === 'sd_folder' ? 'hub.mode.sd.desc' : 'hub.mode.combine.desc'),
        icon: HUB_MODE_ICONS[id],
        count: hubToolCount(t, id),
      })),
    [t]
  );
  // Разделы друг под другом; клик по карточке группы открывает окно с её инструментами.
  // Sections stacked; a click on a group card opens the window with its tools.
  const hubSections = useMemo<HubSection<HubModeId>[]>(
    () => hubModes.map((mode) => ({ mode, groups: hubGroups(t, mode.id) })),
    [hubModes, t]
  );
  const openHubGroup = useCallback(
    (mode: HubModeId, groupId: string) => {
      const g = hubGroups(t, mode).find((x) => x.id === groupId);
      const first = g?.tools.find((x) => !x.hidden);
      if (!first) return;
      setToolsMode(mode);
      setOpenTool(first.id);
    },
    [t]
  );
  const hubNav = useMemo(
    () => ({
      groups: hubGroupsNow,
      onSwitch: (id: string) => setOpenTool(id),
      modeLabel: hubModes.find((m) => m.id === toolsMode)?.label,
    }),
    [hubGroupsNow, hubModes, toolsMode]
  );
  const handleToolHover = (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest?.('[data-tool]') as HTMLElement | null;
    if (!el) return;
    const id = el.dataset.tool || '';
    if (hoveredTool?.id === id) return;
    const label = (el.dataset.toolLabel || el.textContent || el.getAttribute('title') || '').trim();
    setHoveredTool({ id, label });
  };
  const contextStats = React.useMemo(() => {
    const consoles = new Set<string>();
    let multiDisc = 0;
    for (const g of enrichedGamesSource) {
      if (g.consoleShort) consoles.add(g.consoleShort.toUpperCase());
      if (g.isMultiDisc || (g.discs && g.discs.length > 1)) multiDisc++;
    }
    // «Без обложки» берём из счётчика фильтра «Медиа»: обложки из папок тоже считаются (B4/Q5).
    // "No cover" comes from the Media filter count: covers found in folders count too (B4/Q5).
    return { consoles: consoles.size, noCover: libraryMediaCounts.noCover, multiDisc };
  }, [enrichedGamesSource, libraryMediaCounts]);
  const showContextPanel = previewTab !== 'library';
  useEffect(() => {
    if (!inspectorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectorOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectorOpen]);

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(logs.join('\n')).catch(() => {});
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  // Игра для правой панели и полного вида (двойной щелчок). / The game for the right panel and the full view (double click).
  const gameView = (() => {
    if (showContextPanel || !selectedGame) return null;
    const resolvedEmu = resolvePriorityEmulatorForConsole(
      selectedGame.consoleShort,
      emulatorCustomPaths,
      starredEmulatorsByConsole
    );
    const activeEmuName = `${resolvedEmu.option.name.split(' (')[0]} ★`;
    // Эмулятор отмечен ★ для консоли в «Эмуляторы и BIOS»: в десктопе главная кнопка запускает его,
    // встроенное ядро остаётся ссылкой «в окне». / A ★ emulator for the console: on desktop the main
    // button starts it; the built-in core stays as an "in the window" link.
    const preferExternal = Boolean(
      isNativeDesktopHost &&
        starredEmulatorsByConsole[normalizeConsoleKeyForEmulator(selectedGame.consoleShort)]
    );

    const hasMultiDisc = Boolean(selectedGame.discs && selectedGame.discs.length > 1);
    const activeDiscObj =
      hasMultiDisc && selectedDiscIndex !== null && selectedGame.discs
        ? selectedGame.discs[selectedDiscIndex] || selectedGame.discs[0]
        : null;

    const handleLaunchGame = async () => {
      // Порт PortMaster: не эмулятор и не «укажите файл», а окно запуска на ПК (Godot/LÖVE или объяснение).
      // A PortMaster port: no emulator and no file picker, the PC launch window instead.
      if (isPortRow(selectedGame)) {
        void openPortLaunch(selectedGame);
        return;
      }
      // Многодисковая игра без выбранного диска: эмулятору — первый диск (и .m3u, если он есть на
      // диске: RetroArch и DuckStation меняют диски по нему). PCSX2 .m3u не понимает.
      // A multi-disc game with no disc picked: the first disc (plus the .m3u when it is on disk:
      // RetroArch and DuckStation switch discs from it). PCSX2 does not read .m3u.
      const launchDisc = activeDiscObj || (hasMultiDisc && selectedGame.discs ? selectedGame.discs[0] : null);
      const launchSrc: any = launchDisc || selectedGame;
      const targetRom = launchDisc
        ? launchDisc.cleanFile || launchDisc.oldFile
        : selectedGame.oldFile || selectedGame.cleanFile;
      const targetRelPath = launchDisc
        ? launchDisc.relativePath || ''
        : selectedGame.relativePath || '';
      if (isNativeDesktopHost) {
        const runLaunch = async (opts: { force?: boolean; allowPick?: boolean } = {}) => {
          // Файл рома по пути из базы: тот же поиск, что у «Запуска» в окне (без повторного выбора).
          // The ROM file by the database path: the same lookup as the in-window Play (no re-picking).
          let romPath = nativePathOf(launchSrc.fileObj) || '';
          if (!romPath && onResolveRomForLaunch) {
            const found = await onResolveRomForLaunch({
              relativePath: targetRelPath || targetRom,
              altNames: [launchSrc.cleanFile, launchSrc.oldFile].filter((n: unknown): n is string => Boolean(n)),
              parentHandle: launchSrc.parentHandle,
            });
            romPath = (found && nativePathOf(found.file)) || '';
          }
          const m3uPath =
            hasMultiDisc && !activeDiscObj && selectedGame.m3uFileName && romPath
              ? romPath.replace(/[^\\/]+$/, selectedGame.m3uFileName)
              : '';
          const biosNeed = biosNeedForLaunch(selectedGame.consoleShort, resolvedEmu.option.name);
          const bios =
            biosNeed === 'none' ? { dir: null, files: [] } : await getBiosLaunchInfo(selectedGame.consoleShort);
          onAddLog?.(
            `▶ ${tf('insp.launchLog', {
              title: selectedGame.title,
              rom: romPath || targetRom,
              emu: resolvedEmu.option.name,
            })}`
          );
          try {
            const resp = await fetch('/api/native/emulators/launch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                consoleCode: selectedGame.consoleShort,
                emulatorId: resolvedEmu.option.id,
                exePath: resolvedEmu.exePath,
                coreFile: resolvedEmu.option.isUniversalRetroArch
                  ? resolvedEmu.option.coreOrBinary
                  : '',
                romFileName: targetRom,
                relativePath: targetRelPath,
                libraryPath: libraryDiskPath || effectiveLibraryPath,
                sdCardPath: selectedFolderName || '',
                isRetroArch: Boolean(resolvedEmu.option.isUniversalRetroArch),
                romPath,
                m3uPath,
                biosDir: bios.dir || '',
                biosFiles: bios.files,
                biosRequired: biosNeed === 'required',
                force: Boolean(opts.force),
                allowPick: Boolean(opts.allowPick),
              }),
            });
            const data = await resp.json();
            if (data && data.ok) {
              setLaunchIssue(null);
              if (Array.isArray(data.biosCopied) && data.biosCopied.length) {
                onAddLog?.(tf('gl.log.biosCopied', { files: data.biosCopied.join(', ') }));
              }
              updateLiveTaskProgress(
                false,
                100,
                `✔ ${tf('insp.launchOk', {
                  pid: data.pid,
                  title: selectedGame.title,
                  emu: resolvedEmu.option.name,
                })}`
              );
              onAddLog?.(
                `✔ ${tf('insp.launchOkLog', {
                  pid: data.pid,
                  cmd: data.commandLine,
                })}`
              );
            } else {
              const errTxt = data?.error || t('insp.launchErrNotFound');
              onAddLog?.(tf('gl.log.issue', { title: selectedGame.title, err: errTxt }));
              setLaunchIssue({
                code: (data?.code as LaunchIssueCode) || 'start_failed',
                title: selectedGame.title,
                console: selectedGame.consoleShort.toUpperCase(),
                emu: resolvedEmu.option.name.split(' (')[0],
                error: errTxt,
                biosDir: data?.biosDir,
                tried: Array.isArray(data?.tried) ? data.tried : undefined,
                retry: runLaunch,
              });
            }
          } catch (err) {
            onAddLog?.(`⛔ ${tf('insp.launchProcessErr', { err: String(err) })}`);
          }
        };
        await runLaunch();
        return;
      }

      // Browser fallback: create an honest, ready-to-run .CMD launcher script instead of fake animation
      const romArg = targetRelPath
        ? targetRelPath.replace(/\//g, '\\')
        : targetRom;
      const cliResolved = resolvedEmu.option.cliTemplate
        .replace(resolvedEmu.option.defaultExePath, resolvedEmu.exePath)
        .replace('{ROM_PATH}', romArg);
      const cmdLines = [
        '@echo off',
        'chcp 65001 >nul',
        `echo ${tf('insp.cmdEcho', {
          title: selectedGame.title,
          console: selectedGame.consoleShort,
        })}`,
        cliResolved,
        'if errorlevel 1 pause',
      ];
      const blob = new Blob([cmdLines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Play_${selectedGame.title.replace(/[^a-zA-Z0-9а-яА-Я_-]/g, '_').slice(0, 40)}.cmd`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      onAddLog?.(
        `📜 ${tf('insp.browserCmdLog', {
          title: selectedGame.title,
          cli: cliResolved,
        })}`
      );
    };

    // «Запуск»: встроенное WASM-ядро прямо в окне приложения (основной способ).
    const qtDisc =
      activeDiscObj || (hasMultiDisc && selectedGame.discs ? selectedGame.discs[0] : null);
    const qtFileName = qtDisc
      ? qtDisc.cleanFile || qtDisc.oldFile
      : selectedGame.oldFile || selectedGame.cleanFile;
    const qtCore = resolveQuickTestCore(selectedGame.consoleShort, qtFileName);
    // В десктопе ром лежит на диске: и файл, и сохранения берём по этому адресу.
    // Desktop: the ROM is on disk, both the file and its saves are found by this address.
    const romDiskRef = isNativeDesktopHost
      ? {
          romFileName: qtFileName,
          relativePath: (qtDisc ? qtDisc.relativePath : selectedGame.relativePath) || '',
          consoleCode: selectedGame.consoleShort,
          // Имя папки из браузера не путь на диске: в своём окне берём абсолютный.
          // A browser folder name is not a disk path: the native window gives the absolute one.
          libraryPath: libraryDiskPath || effectiveLibraryPath || '',
          sdCardPath: selectedFolderName || '',
        }
      : null;
    const handleQuickTest = async () => {
      if (!qtCore) return;
      const src = qtDisc || selectedGame;
      let romRef = romDiskRef;
      let file: File | undefined | null = src.fileObj;
      let cueText = src.cueText;
      let companions = src.companionFiles;
      // Игра из базы без скана: файла в сеансе нет, берём его по пути из базы.
      // A database game without a scan: no session file, take it by the database path.
      if (!file && onResolveRomForLaunch) {
        const relPath = src.relativePath || '';
        const found = await onResolveRomForLaunch({
          relativePath: relPath || qtFileName,
          altNames: [src.cleanFile, src.oldFile].filter((n): n is string => Boolean(n)),
          parentHandle: src.parentHandle,
        });
        if (found) {
          // В своём окне знаем точный путь на диске: по нему же и сохранения.
          // In the native window the exact disk path is known: saves use it too.
          const diskPath = nativePathOf(found.file);
          if (diskPath && romRef) romRef = { ...romRef, relativePath: diskPath };
          file = found.file;
          cueText = found.cueText;
          companions = found.companionFiles;
        }
      }
      if (file && fileExt(file.name) === 'cue') {
        file = pickCueDataTrack(cueText, companions);
      }
      // BIOS из раздела «BIOS»: только проверенные по MD5. Запрос доступа к папке
      // допустим только по клику, поэтому берём их здесь, а не в окне теста.
      let biosFile: File | null = null;
      if (qtCore.biosKey) {
        try {
          const list = await getVerifiedBiosFiles(qtCore.biosKey, true);
          biosFile = pickBiosForRegion(list, selectedGame.region)?.file || null;
        } catch {
          biosFile = null;
        }
      }
      setQuickTestReq({
        title: selectedGame.title,
        consoleShort: selectedGame.consoleShort,
        core: qtCore,
        biosFile,
        saveTarget: romRef,
        source: file
          ? { kind: 'file', file }
          : romRef
          ? { kind: 'native', ...romRef }
          : { kind: 'pick' },
      });
    };


    const groupPills = (withAdd: boolean) => {
      const ib = groupBadgesOf(selectedGame.id);
      if (!withAdd && !ib?.collection && !ib?.series) return null;
      const pill =
        'h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition min-w-0';
      return (
        <div className="flex items-stretch gap-1.5">
          {ib?.collection && (
            <button
              type="button"
              onClick={() => openGroupModal(selectedGame.id, 'collection')}
              title={ib.collection.label || undefined}
              className={pill}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">{ib.collection.count}</span>
            </button>
          )}
          {ib?.series && (
            <button
              type="button"
              onClick={() => openGroupModal(selectedGame.id, 'series')}
              title={ib.series.label || undefined}
              className={pill}
            >
              <LibraryBig className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">{ib.series.count}</span>
            </button>
          )}
          {withAdd && (
            <button
              type="button"
              onClick={() => openAddToGroup(selectedGame.id, true)}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer transition min-w-0"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('atg.button')}</span>
            </button>
          )}
        </div>
      );
    };
    const coverNode = (
      <GameInspectorCoverVideo
        title={selectedGame.title}
        consoleCode={selectedGame.consoleShort}
        genre={selectedGame.genre}
        year={selectedGame.year}
        region={selectedGame.region}
        boxArtUrl={selectedGame.boxArtUrl}
        videoUrl={selectedGame.videoUrl}
      />
    );
    const playButtonEl = (wide: boolean) => (
      <button
        type="button"
        onClick={qtCore && !preferExternal ? handleQuickTest : handleLaunchGame}
        title={
          preferExternal
            ? `${t('insp.launchExternalHint')}: ${resolvedEmu.exePath}`
            : qtCore
            ? tf('qt.buttonHint', { core: qtCore.label })
            : `${tf('qt.unsupported', { console: selectedGame.consoleShort })} (${activeEmuName})`
        }
        data-testid="panel-play"
        className={`${wide ? 'flex-1 min-w-[12rem]' : 'min-w-0'} h-10 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition`}
      >
        <Play className="w-4 h-4 fill-white shrink-0" />
        <span className="truncate">
          {preferExternal
            ? tf('gl.externalMain', { emu: activeEmuName })
            : qtCore
            ? t('qt.button')
            : isNativeDesktopHost
            ? t('insp.launchNative')
            : t('insp.launchCmd')}
        </span>
      </button>
    );
    const playButton = playButtonEl(true);
    const addToBuildButtonEl = (wide: boolean) => (
      <button
        type="button"
        onClick={() => {
          setAddToBuildGame(selectedGame);
          setNewBuildNameInput('');
        }}
        title={t('lib.addToBuild')}
        data-testid="panel-add-build"
        className={`${wide ? 'px-3.5' : 'min-w-0 px-3'} h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition`}
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span className="truncate">{t('lib.addToBuild')}</span>
      </button>
    );
    const addToBuildButton = addToBuildButtonEl(true);

    // Правая панель: обложка, данные об игре, описание и основные действия. Остальное — в полном виде.
    // Right panel: cover, game facts, description and the main actions. Everything else is in the full view.
    const panelBadges = groupBadgesOf(selectedGame.id);
    const panelFacts: Array<[string, string]> = (
      [
        ['gd.developer', selectedGame.developer],
        ['gd.publisher', selectedGame.publisher],
        ['gd.players', selectedGame.players],
        ['gd.rating', selectedGame.rating],
      ] as Array<[string, string | undefined]>
    ).filter((f): f is [string, string] => Boolean(f[1] && String(f[1]).trim()));
    const panelGroupRow = (kind: GroupBadgeKind) => {
      const b = kind === 'series' ? panelBadges?.series : panelBadges?.collection;
      if (!b) return null;
      const Icon = kind === 'series' ? LibraryBig : Layers;
      return (
        <button
          key={kind}
          type="button"
          onClick={() => openGroupModal(selectedGame.id, kind)}
          data-testid={`panel-group-${kind}`}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left cursor-pointer transition min-w-0"
        >
          <Icon className="w-4 h-4 text-accent shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {t(kind === 'series' ? 'gd.inSeries' : 'gd.inCollection')}
            </span>
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {b.label || selectedGame.title}
            </span>
          </span>
          <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">{b.count}</span>
        </button>
      );
    };
    const secondaryBtn =
      'min-w-0 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition';
    const panel = (
      <>
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md px-2 py-0.5">
              {selectedGame.consoleShort} · {selectedGame.bitness}
              {hasMultiDisc && selectedGame.discs
                ? ` · ${tf('lib.multiDiscCount', { count: selectedGame.discs.length })}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              className="lg:hidden w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
              title={t('status.close')}
              aria-label={t('status.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {coverNode}

          <div>
            <h3 className="text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
              {selectedGame.title}
            </h3>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {[selectedGame.genre ? localizeGenre(selectedGame.genre, t) : '', selectedGame.year ? `${selectedGame.year}${t('lib.yearSuffix')}` : '', selectedGame.region, localizeSizeUnits(selectedGame.size, t)]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {selectedGame.modKind && selectedGame.modKind !== 'original' && (
              <div className="mt-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 truncate" title={selectedGame.modNote}>
                {t(`hack.kind.${selectedGame.modKind}`, selectedGame.modKind)}
                {selectedGame.modTag ? ` [${selectedGame.modTag}]` : ''}
              </div>
            )}
          </div>

          {panelFacts.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs" data-testid="panel-facts">
              {panelFacts.map(([key, v]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-slate-500 dark:text-slate-400">{t(key)}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-100 truncate" title={v}>{v}</dd>
                </div>
              ))}
            </dl>
          )}

          {(panelBadges?.collection || panelBadges?.series) && (
            <div className="space-y-1.5">
              {panelGroupRow('collection')}
              {panelGroupRow('series')}
            </div>
          )}

          <div className="space-y-1" data-testid="panel-desc">
            {selectedGame.desc ? (
              <>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line line-clamp-5">
                  {selectedGame.desc}
                </p>
                <button
                  type="button"
                  onClick={() => openGameDetail(selectedGame.id)}
                  className="text-xs font-semibold text-accent dark:text-accent-dark hover:underline cursor-pointer"
                >
                  {t('gd.more')}
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('gd.noDesc')}</p>
            )}
          </div>
        </div>

        {/* Кнопки сеткой 2×2 одинаковой ширины, прилипают к низу панели при прокрутке.
            Buttons in an even 2×2 grid, stuck to the bottom of the panel while it scrolls. */}
        <div
          className="sticky bottom-0 -mx-5 -mb-5 px-5 pt-3 pb-5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2"
          data-testid="panel-actions"
        >
          {playButtonEl(false)}
          {addToBuildButtonEl(false)}
          <button
            type="button"
            onClick={() => openEditorForOne(selectedGame.id)}
            title={t('gd.editHint')}
            data-testid="panel-edit"
            className={`${secondaryBtn} text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800`}
          >
            <Pencil className="w-4 h-4 shrink-0" />
            <span className="truncate">{t('gd.edit')}</span>
          </button>
          {romDelete ? (
            <button
              type="button"
              onClick={() => openDeleteRoms([selectedGame.id])}
              title={t('del.buttonHint')}
              data-testid="panel-delete"
              className={`${secondaryBtn} text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40`}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{t('del.button')}</span>
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => openGameDetail(selectedGame.id)}
            title={t('gd.openHint')}
            className="col-span-2 h-9 px-3 rounded-lg text-sm font-semibold text-accent hover:bg-accent-soft dark:hover:bg-accent-soft-dark inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Maximize2 className="w-4 h-4" />
            <span>{t('gd.open')}</span>
          </button>
        </div>
      </>
    );

    const detail = (
      <GameDetailView
        game={selectedGame}
        onBack={closeGameDetail}
        cover={coverNode}
        mediaVersions={
          onLoadMediaVersions && onSelectMediaVersion && (
            <MediaVersionsPanel
              gameKey={`${selectedGame.id}|${mediaVersionsRev}`}
              title={selectedGame.title}
              load={() => onLoadMediaVersions(selectedGame)}
              select={async (slot, id) => {
                const url = await onSelectMediaVersion(selectedGame, slot, id);
                if (!url) return false;
                patchRowMedia(selectedGame.id, slot, url);
                return true;
              }}
            />
          )
        }
        gallery={
          <GameMediaGallery
            gameKey={`${selectedGame.id}|${mediaVersionsRev}|${gameMediaRev}`}
            title={selectedGame.title}
            load={async () => {
              const viaHandles = onLoadGameMedia ? await onLoadGameMedia(selectedGame).catch(() => null) : null;
              if (viaHandles && viaHandles.length) return viaHandles;
              if (romDiskRef) {
                try {
                  const r = await fetch(`/api/native/fs/game-media?${nativeRomQuery(romDiskRef)}`, { cache: 'no-store' });
                  const data = await r.json();
                  if (data?.ok && Array.isArray(data.items)) return data.items as GameMediaItem[];
                } catch {}
              }
              return viaHandles || [];
            }}
            onKinds={(kinds) => patchRowMediaKinds(selectedGame.id, kinds)}
          />
        }
        groupButtons={groupPills(true)}
        relations={
          <GameRelationsPanel
            game={selectedGame}
            versions={libraryGroups.collectionOf.get(selectedGame.id)?.members || [selectedGame]}
            series={(libraryGroups.seriesOf.get(selectedGame.id)?.games || []).filter(
              (c) => !c.members.some((m) => m.id === selectedGame.id)
            )}
            libraryLeadByKey={libraryLeadByKey}
            onSelect={handleSelectGame}
          />
        }
        actions={
          <div className="flex flex-wrap items-stretch gap-2 max-w-xl">
            {playButton}
            {addToBuildButton}
            <ManualButton
              title={selectedGame.title}
              file={selectedGame.manualFile}
              manualRel={selectedGame.manualRel}
              romRef={romDiskRef}
            />
            {qtCore && (
              <button
                type="button"
                onClick={preferExternal ? handleQuickTest : handleLaunchGame}
                title={
                  preferExternal
                    ? tf('qt.buttonHint', { core: qtCore.label })
                    : isNativeDesktopHost
                    ? `${t('insp.launchExternalHint')}: ${resolvedEmu.exePath}`
                    : `${t('insp.launchCmd')}: ${selectedGame.title}`
                }
                className="basis-full inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer max-w-full"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {preferExternal
                    ? t('gl.inWindow')
                    : isNativeDesktopHost
                    ? tf('insp.launchExternal', { emu: activeEmuName })
                    : t('insp.launchCmd')}
                </span>
              </button>
            )}
          </div>
        }
        discs={
          hasMultiDisc && selectedGame.discs && (
            <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/80 rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-indigo-950 dark:text-indigo-200">
                  💿 {t('insp.multiDiscTitle')} ({tf('lib.multiDiscCount', { count: selectedGame.discs.length })})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDiscIndex(null)}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer transition ${
                    selectedDiscIndex === null
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {t('insp.playlistM3U')}
                </button>
              </div>

              <div className="text-[11px] font-mono text-indigo-900/80 dark:text-indigo-300 truncate">
                📁 {selectedGame.consoleShort.toLowerCase()}/{selectedGame.multiDiscFolderName}/
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                {selectedGame.discs.map((disc, dIdx) => {
                  const isActive = selectedDiscIndex === dIdx;
                  return (
                    <button
                      key={disc.id}
                      type="button"
                      onClick={() => setSelectedDiscIndex(isActive ? null : dIdx)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left font-mono text-[11px] cursor-pointer transition ${
                        isActive
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-indigo-200/80 dark:border-indigo-800/70 text-slate-800 dark:text-slate-200 hover:border-indigo-400'
                      }`}
                    >
                      <span className="truncate font-semibold">
                        {t('insp.discLabel')} {disc.discNumber}: {disc.cleanFile || disc.oldFile}
                      </span>
                      <span className={`shrink-0 tabular-nums ${isActive ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                        {localizeSizeUnits(disc.size, t)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        }
        romActions={
          romActions && (
            <RomActionsPanel
              game={selectedGame}
              api={romActions}
              isNative={Boolean(isNativeDesktopHost)}
              busy={Boolean(isAnyProcessRunning)}
              onEdit={() => openEditorForOne(selectedGame.id)}
              onDelete={romDelete ? () => openDeleteRoms([selectedGame.id]) : undefined}
              onOnlineRename={onOnlineRename ? () => onOnlineRename([selectedGame.id]) : undefined}
              onScrape={onScrapeMedia ? () => onScrapeMedia([selectedGame.id]) : undefined}
              onWriteGamelist={onEditorWriteGamelist ? () => onEditorWriteGamelist([selectedGame.id]) : undefined}
              onCheck={onCheckRoms ? () => onCheckRoms([selectedGame.id]) : undefined}
              checkRunning={Boolean(romCheckRunning)}
              checkResult={romCheckReport?.results.find((r) => r.id === selectedGame.id) || null}
              onFix={onRomCheckAction ? () => void onRomCheckAction('fix', [selectedGame.id]) : undefined}
              issueText={(is) => tf(`rc.issue.${is.code}`, { msg: '', ...(is.params || {}) }).trim()}
              onRowResult={(res) => {
                const id = selectedGame.id;
                if (res.removed) closeGameDetail();
                applyRomRowResult(id, res);
              }}
              onMediaAdded={(field, path, file) => {
                if (field && path) {
                  applyManualEdits([{ key: manualEditKey(selectedGame), patch: { [field]: path } }], t('ed.label.edit'));
                }
                if (field === 'image') patchRowMedia(selectedGame.id, 'image', URL.createObjectURL(file));
              }}
              onMediaChanged={() => setGameMediaRev((n) => n + 1)}
            />
          )
        }
        portExtra={
          isPortRow(selectedGame) && (
            <div className="bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 space-y-2 text-xs">
              <div className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">{t('pl.linuxPcHint')}</div>
              <button
                type="button"
                data-testid="port-run-on-pc"
                onClick={() => void openPortLaunch(selectedGame)}
                className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer"
              >
                ▶ {t('pl.button')}
              </button>
            </div>
          )
        }
        saves={
          <div className="space-y-3">
            <RomSavesPanel
              romRef={romDiskRef}
              title={selectedGame.title}
              emulatorPaths={Array.from(
                new Set([resolvedEmu.exePath, ...Object.values(emulatorCustomPaths || {})].filter(Boolean))
              )}
              scanCount={selectedGame.saveCount}
              refreshKey={quickTestReq ? 'playing' : 'idle'}
              onAddLog={onAddLog}
            />
            {/* Достижения RetroAchievements и саундтрек из локальных файлов (0.7.0). */}
            {/* RetroAchievements and the local soundtrack (0.7.0). */}
            {!selectedGame.portMasterSlug && (
              <>
                <AchievementsPanel
                  gameKey={selectedGame.id}
                  title={selectedGame.title}
                  consoleCode={selectedGame.consoleShort}
                  crc32={selectedGame.crc32}
                  file={selectedGame.fileObj}
                  romRef={romDiskRef}
                  onAddLog={onAddLog}
                />
                <OstPlayer gameKey={selectedGame.id} title={selectedGame.title} romRef={romDiskRef} />
              </>
            )}
          </div>
        }
        builtInCore={qtCore ? qtCore.label : null}
        priorityEmulatorId={resolvedEmu.option.id}
        priorityEmulatorName={activeEmuName}
        exePath={resolvedEmu.exePath}
        onOpenEnv={() => setPreviewTab('env')}
      />
    );
    return { panel, detail };
  })();

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 select-none transition-colors">
      {/* ==================================================================== */}
      {/* TOP BAR (Exact match to user screenshot + Journal & Install buttons) */}
      {/* ==================================================================== */}
      <header className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-4 h-12 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0" title={APP_FULL_TITLE}>
          <img src="/aegisrom-icon.png" alt="" className="w-6 h-6 rounded-md shrink-0" />
          <span className="text-sm font-bold tracking-tight truncate">{APP_FULL_TITLE}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isNativeDesktopHost && (
            <a
              href={DOWNLOAD_ZIP_URL}
              download={ZIP_PKG_FILENAME}
              onClick={() => onDownloadZip?.()}
              title={`${t('header.downloadZip')} · ${ZIP_PKG_FILENAME}`}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Archive className="w-4 h-4" />
              <span className="hidden xl:inline">{t('header.downloadZip')}</span>
            </a>
          )}

          {!isNativeDesktopHost && (
            <a
              href={DOWNLOAD_SETUP_URL}
              download={SETUP_EXE_FILENAME}
              onClick={() => onDownloadExe?.()}
              title={`${t('header.setupExe')} · ${SETUP_EXE_FILENAME}`}
              className="h-8 px-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              <span className="hidden xl:inline">{t('header.setupExe')}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setDonateOpen(true)}
            title={`${t('coffee.button')}. ${t('coffee.hint')}`}
            aria-label={t('coffee.button')}
            className="h-8 px-2.5 rounded-lg border border-amber-300/70 dark:border-amber-700/60 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Coffee className="w-4 h-4" />
            <span className="hidden 2xl:inline">{t('coffee.button')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={t('settings.button')}
            aria-label={t('settings.button')}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
          >
            <SettingsIcon className="w-4 h-4" />
            <span className="hidden xl:inline">{t('settings.button')}</span>
          </button>

          {onOpenSetupWizard && (
            <button
              type="button"
              onClick={onOpenSetupWizard}
              title={t('header.setupWizard')}
              aria-label={t('header.setupWizard')}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition"
            >
              <Wand2 className="w-4 h-4" />
            </button>
          )}

          {/* System Language Switcher directly next to Theme Toggle */}
          <div className="h-8 flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-lg px-2 text-xs">
            <Globe className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as SupportedLanguage)}
              title={t('header.langLabel')}
              aria-label={t('header.langLabel')}
              className="bg-transparent text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer pr-0.5 max-w-[9.5rem]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  {l.shortCode} · {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Switcher Button */}
          <button
            onClick={onToggleDarkMode}
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition"
            title={isDarkMode ? t('header.themeLight') : t('header.themeDark')}
            aria-label={isDarkMode ? t('header.themeLight') : t('header.themeDark')}
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Hidden File Input for Opening a Ready Database File (.json) Without Scanning */}
      <input
        ref={openDbFileInputRef}
        type="file"
        accept=".json"
        onChange={handleOpenDatabaseFromFile}
        className="hidden"
      />

      {/* ==================================================================== */}
      {/* MAIN 12-COLUMN WORKSPACE (Fills remaining height above status bar)   */}
      {/* ==================================================================== */}
      <div
        className="aegis-shell flex-1"
        data-wide-main={previewTab === 'library' && selectedConcept === 'concept_c_workbench' && !gameDetailOpen}
      >
        {/* LEFT COLUMN: Sidebar — same in every view; collapses to an icon rail below 1280px */}
        {(
          <aside className="aegis-nav bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-3 py-3 flex flex-col min-h-0 overflow-hidden gap-4">
            {(
              <div className="aegis-nav-sections shrink-0">
                <nav className="space-y-0.5" aria-label={t('header.sections')}>
                  {[
                    {
                      id: 'library',
                      label: t('nav.library'),
                      icon: Database,
                      count: String(enrichedGamesSource.length),
                    },
                    { id: 'tools', label: t('nav.tools'), icon: Wrench },
                    { id: 'builds', label: t('nav.builds'), icon: Share2 },
                    { id: 'env', label: t('nav.env'), short: t('nav.short.env'), icon: Gamepad2 },
                  ].map((tab: { id: string; label: string; short?: string; icon: any; count?: string }) => {
                    const Icon = tab.icon;
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => {
                          // Повторный щелчок по «Библиотеке» из полного вида игры — назад к списку всех ромов.
                          // Clicking Library again from the full game view goes back to the list of all ROMs.
                          if (portMasterOpen) setPortMasterOpen(false);
                          if (tab.id === 'library' && previewTab === 'library' && gameDetailOpenRef.current) {
                            closeGameDetail();
                            return;
                          }
                          setPreviewTab(tab.id as any);
                        }}
                        title={tab.label}
                        aria-current={active ? 'page' : undefined}
                        className={`aegis-nav-item w-full flex items-center justify-between px-3 h-9 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent-soft text-accent dark:bg-accent-soft-dark dark:text-accent-dark'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="aegis-nav-label">{tab.label}</span>
                        </span>
                        {/* Подпись под значком в узкой колонке (QA U5). / Caption under the icon in the narrow rail. */}
                        <span className="aegis-nav-rail-label" aria-hidden="true">
                          {tab.short || tab.label}
                        </span>
                        {tab.count && (
                          <span
                            className={`aegis-nav-count text-xs tabular-nums ${
                              active ? 'text-accent dark:text-accent-dark' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>
            )}

            {/* DYNAMIC GROUPING & FILTERING OF ALL ROMS FOUND IN THE DATABASE (Full-height list) */}
            <div className="aegis-nav-cats flex-1 flex flex-col min-h-0 w-full">
              <div className="flex items-center justify-between px-3 mb-1.5 shrink-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('cat.title')}
                </span>
              </div>

              {/* 4-Mode Grouping Switcher */}
              <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg mb-2 text-[11px] font-semibold shrink-0">
                {[
                  { id: 'console', label: t('cat.byConsole') },
                  { id: 'bitness', label: t('cat.byBitness') },
                  { id: 'genre', label: t('cat.byGenre') },
                  { id: 'age', label: t('cat.byAge') },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      startUiTransition(() => {
                        setSidebarGroupBy(mode.id as any);
                        setActiveSidebarFilterKey('ALL');
                        setPortMasterOpen(false);
                        if (previewTab !== 'library' && previewTab !== 'tools') {
                          setPreviewTab('library');
                        }
                        if (gameDetailOpenRef.current) closeGameDetail();
                      });
                    }}
                    className={`py-1 px-1.5 rounded-md text-center cursor-pointer transition ${
                      sidebarGroupBy === mode.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-0.5 pr-1" onScroll={sidebarTip ? hideSidebarTip : undefined} data-testid="sidebar-cats">
                <button
                  onClick={() => {
                    startUiTransition(() => {
                      setActiveSidebarFilterKey('ALL');
                      setPortMasterOpen(false);
                      if (previewTab !== 'library' && previewTab !== 'tools') {
                        setPreviewTab('library');
                      }
                      if (gameDetailOpenRef.current) closeGameDetail();
                    });
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                    activeSidebarFilterKey === 'ALL'
                      ? 'bg-accent-soft dark:bg-accent-soft-dark text-accent dark:text-accent-dark font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">
                    {sidebarGroupBy === 'console'
                      ? t('cat.allConsole')
                      : sidebarGroupBy === 'bitness'
                      ? t('cat.allBitness')
                      : sidebarGroupBy === 'genre'
                      ? t('cat.allGenre')
                      : t('cat.allAge')}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {enrichedGamesSource.length}
                  </span>
                </button>

                {dynamicSidebarGroups.map((grp) => (
                  <button
                    key={grp.key}
                    onClick={() => {
                      startUiTransition(() => {
                        setActiveSidebarFilterKey(grp.key);
                        setPortMasterOpen(false);
                        if (previewTab !== 'library' && previewTab !== 'tools') {
                          setPreviewTab('library');
                        }
                        if (gameDetailOpenRef.current) closeGameDetail();
                      });
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                      activeSidebarFilterKey === grp.key
                        ? 'bg-accent-soft dark:bg-accent-soft-dark text-accent dark:text-accent-dark font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title={sidebarGroupBy === 'console' ? undefined : grp.label}
                    aria-label={`${grp.label}: ${grp.count}`}
                    data-sidebar-key={grp.key}
                    onMouseEnter={sidebarGroupBy === 'console' ? (e) => showSidebarTip(e.currentTarget, grp.label) : undefined}
                    onMouseLeave={sidebarGroupBy === 'console' ? hideSidebarTip : undefined}
                    onFocus={sidebarGroupBy === 'console' ? (e) => showSidebarTip(e.currentTarget, grp.label) : undefined}
                    onBlur={sidebarGroupBy === 'console' ? hideSidebarTip : undefined}
                  >
                    {sidebarGroupBy === 'console' ? (
                      // Логотип вместо длинного названия, полное имя — во всплывающей подсказке.
                      // A logo instead of the long name, the full name is in the hover tooltip.
                      <ConsoleLogoChip consoleShort={grp.key} className="h-6 w-[112px]" />
                    ) : (
                      <span className="truncate">{grp.label}</span>
                    )}
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums ml-1.5">
                      {grp.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {sidebarTip && (
              <div
                role="tooltip"
                data-testid="sidebar-console-tip"
                className="fixed z-[60] -translate-y-1/2 pointer-events-none max-w-[280px] rounded-md bg-slate-900 dark:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-white dark:text-slate-900 shadow-lg"
                style={{ top: sidebarTip.top, left: sidebarTip.left }}
              >
                {sidebarTip.text}
              </div>
            )}

            {/* Каталог PortMaster: внизу левой колонки, открывается в Библиотеке. */}
            {/* PortMaster catalog: at the bottom of the left column, opens in the Library. */}
            <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 pt-2">
              <button
                type="button"
                data-testid="nav-portmaster"
                onClick={() => {
                  if (gameDetailOpenRef.current) closeGameDetail();
                  if (groupPage) setGroupPage(null);
                  setPreviewTab('library');
                  setPortMasterOpen(true);
                  requestAnimationFrame(() => mainScrollRef.current?.scrollTo({ top: 0 }));
                }}
                title={t('lib.pm.tip')}
                aria-current={previewTab === 'library' && portMasterOpen ? 'page' : undefined}
                className={`aegis-nav-item w-full flex items-center justify-between px-3 h-9 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                  previewTab === 'library' && portMasterOpen
                    ? 'bg-accent-soft text-accent dark:bg-accent-soft-dark dark:text-accent-dark'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <PackageIcon className="w-4 h-4 shrink-0" />
                  <span className="aegis-nav-label">{t('lib.pm.btn')}</span>
                </span>
                <span className="aegis-nav-rail-label" aria-hidden="true">PM</span>
                {portMasterBuildSlugs.length > 0 && (
                  <span className="aegis-nav-count text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {portMasterBuildSlugs.length}
                  </span>
                )}
              </button>
            </div>
          </aside>
        )}

        {/* CENTER WORKSPACE COLUMN (Scrollable content area) */}
        <main
          ref={mainScrollRef}
          className="min-w-0 min-h-0 p-5 bg-slate-50 dark:bg-slate-950 overflow-y-auto space-y-3.5"
        >
          {/* ============================================================ */}
          {/* TAB 1: БИБЛИОТЕКА (Чистое отображение ромов + Открыть/Сохранить БД + «+» в сборку) */}
          {/* ============================================================ */}
          {previewTab === 'library' && portMasterOpen && (
            <div className="space-y-4" data-testid="library-portmaster">
              <div className="flex flex-wrap items-center gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPortMasterOpen(false)}
                  data-testid="library-portmaster-back"
                  className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('lib.pm.back')}</span>
                  <kbd className="ml-1 text-[10px] font-mono text-slate-400 border border-slate-300 dark:border-slate-700 rounded px-1">Esc</kbd>
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <PackageIcon className="w-5 h-5 text-accent shrink-0" />
                    <span>{t('lib.pm.title')}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('lib.pm.desc')}</p>
                </div>
              </div>
              <PortMasterTab
                portMasterBuildSlugs={portMasterBuildSlugs}
                onToggleBuildPort={handleTogglePortMasterBuild}
                libraryPortSlugs={libraryPortSlugs}
                onAddPortToLibrary={handleAddPortMasterToLibrary}
                installedPorts={installedPorts}
                onPortInstalled={handlePortMasterInstalled}
                isNativeDesktopHost={!!isNativeDesktopHost}
                emulatorCustomPaths={emulatorCustomPaths}
                libraryPath={effectiveLibraryPath}
                sourceConfigs={portMasterSourceConfigs}
                onUpdateSourceConfig={(slug, cfg) => setPortMasterSourceConfigs((prev) => ({ ...prev, [slug]: cfg }))}
                onCatalogLoaded={setPortMasterCatalog}
                onAddLog={onAddLog}
                onRunPort={(port, info) =>
                  void openPortLaunch({
                    title: port.title,
                    relativePath: info.relativePath,
                    oldFile: info.relativePath.split('/').pop() || `${port.slug}.sh`,
                    portMasterScriptPath: info.scriptPath,
                  })
                }
                onTidyPorts={portsTidy ? () => setPortsTidyOpen(true) : undefined}
              />
            </div>
          )}
          {previewTab === 'library' && !portMasterOpen && gameDetailOpen && gameView?.detail}
          {previewTab === 'library' && !portMasterOpen && !(gameDetailOpen && gameView) && groupPageData && (
            <div className="space-y-3.5" data-testid="group-page">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeGroupPage}
                  data-testid="group-page-back"
                  className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('gp.back')}</span>
                  <kbd className="ml-1 text-[10px] font-mono text-slate-400 border border-slate-300 dark:border-slate-700 rounded px-1">Esc</kbd>
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 min-w-0">
                    {groupPageData.kind === 'series' ? (
                      <LibraryBig className="w-5 h-5 text-accent shrink-0" />
                    ) : (
                      <Layers className="w-5 h-5 text-accent shrink-0" />
                    )}
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400 shrink-0">
                      {t(groupPageData.kind === 'series' ? 'gp.series' : 'gp.collection')}:
                    </span>
                    <span className="truncate">{groupPageData.title}</span>
                  </h2>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {tf('gp.count', { count: groupPageData.members.length, consoles: groupPageData.consoles })}
                  </div>
                </div>
              </div>
              <VirtualizedLibraryViews
                onEditGame={openEditorForOne}
                games={groupPageData.members}
                viewMode="concept_a_sidebar"
                scrollContainerRef={mainScrollRef}
                selectedGameId={selectedGame?.id || ''}
                groupBadgesOf={groupBadgesOf}
                onOpenGroup={openGroupModal}
                onAddToGroup={onCardAddToGroup}
                mediaPrefs={libraryMediaPrefs}
                checkedGameIds={checkedGameIds}
                onSelectGame={handleSelectGame}
                onOpenGame={openGameDetail}
                onToggleCheck={toggleCheckGame}
                onAddToBuild={(game) => {
                  setAddToBuildGame(game);
                  setNewBuildNameInput('');
                }}
              />
            </div>
          )}
          {previewTab === 'library' && !portMasterOpen && !(gameDetailOpen && gameView) && !groupPageData && (
            <>
              <div>
                <div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-baseline gap-2 flex-wrap">
                    <span>{t('lib.title')}</span>
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredGames.length === enrichedGamesSource.length
                        ? tf('lib.gamesCount', { count: enrichedGamesSource.length })
                        : `${formatCount(filteredGames.length, locale)} ${t('lib.gamesOf')} ${tf('lib.gamesCount', { count: enrichedGamesSource.length })}`}
                      {groupedLibraryView && groupedLibraryView.games.length < filteredGames.length
                        ? ` · ${tf(groupedLibraryView.mode === 'series' ? 'series.countN' : 'coll.countN', { count: groupedLibraryView.games.length })}`
                        : ''}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                    {t('lib.activeDb')} <strong className="text-slate-700 dark:text-slate-200">{activeDbEntry ? localizeDbName(activeDbEntry.name, t) : ''}</strong> · {t('lib.activePath')} <code className="font-mono">{effectiveLibraryPath}</code>
                  </p>
                </div>
              </div>

              {/* Метка места шапки в потоке. / Marks where the header sits in normal flow. */}
              <div ref={libToolbarSentinelRef} aria-hidden="true" className="h-0 !mt-0" />
              {/* Шапка: поиск отдельной строкой, ниже вид, фильтры, сортировка. Прячется при прокрутке вниз,
                  выезжает при прокрутке вверх и дальше едет вместе со списком.
                  Header: search on its own row, then view, filters and sorting. Hides on scroll down,
                  slides back on scroll up and then stays with the list. */}
              <div
                ref={libToolbarRef}
                data-testid="library-toolbar"
                data-hidden={libToolbarHidden ? 'true' : 'false'}
                className={`sticky -top-5 z-20 -mx-5 px-5 pt-3 pb-3 !mt-1 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 transition-transform duration-300 ease-out will-change-transform ${
                  libToolbarHidden ? '-translate-y-full pointer-events-none shadow-none' : 'translate-y-0 shadow-[0_6px_12px_-10px_rgba(15,23,42,0.35)]'
                }`}
              >
                <div className="flex items-center gap-3 mb-2.5">
                  <div className="relative flex-1 min-w-0 max-w-3xl">
                    <Search className="w-[18px] h-[18px] text-accent absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={librarySearchRef}
                      type="text"
                      data-testid="library-search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' && searchQuery) {
                          e.preventDefault();
                          e.stopPropagation();
                          setSearchQuery('');
                        }
                      }}
                      placeholder={t('lib.searchPlaceholder')}
                      aria-label={t('lib.searchPlaceholder')}
                      className="w-full h-11 bg-white dark:bg-slate-900 border-2 border-accent/45 dark:border-accent/50 rounded-xl pl-11 pr-24 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 shadow-xs focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/20 transition"
                    />
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          librarySearchRef.current?.focus();
                        }}
                        title={lang === 'ru' ? 'Очистить (Esc)' : 'Clear (Esc)'}
                        aria-label={lang === 'ru' ? 'Очистить поиск' : 'Clear search'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <kbd className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 items-center h-6 px-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-slate-500 dark:text-slate-400 pointer-events-none">
                        Ctrl+F
                      </kbd>
                    )}
                  </div>
                  {searchQuery.trim() && (
                    <span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums" data-testid="library-search-count">
                      {lang === 'ru' ? 'Найдено: ' : 'Found: '}
                      {formatCount(filteredGames.length, locale)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Library view switcher (tiles / compact list / editor) */}
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                    role="group"
                    aria-label={t('header.viewLabel')}
                  >
                    {(
                      [
                        ['concept_a_sidebar', t('header.view.a')],
                        ['concept_b_split', t('header.view.b')],
                        ['concept_c_workbench', t('header.view.c')],
                      ] as const
                    ).map(([cid, label]) => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onSelectConcept(cid)}
                        aria-pressed={selectedConcept === cid}
                        className={`h-7 px-2.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                          selectedConcept === cid
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Category filter: replaces the sidebar list when the sidebar is collapsed (<1280px) */}
                  <select
                    value={activeSidebarFilterKey}
                    onChange={(e) => {
                      const key = e.target.value;
                      startUiTransition(() => setActiveSidebarFilterKey(key));
                    }}
                    aria-label={t('cat.title')}
                    className="xl:hidden h-8 max-w-[14rem] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <option value="ALL">
                      {sidebarGroupBy === 'console'
                        ? t('cat.allConsole')
                        : sidebarGroupBy === 'bitness'
                        ? t('cat.allBitness')
                        : sidebarGroupBy === 'genre'
                        ? t('cat.allGenre')
                        : t('cat.allAge')}{' '}
                      ({enrichedGamesSource.length})
                    </option>
                    {dynamicSidebarGroups.map((grp) => (
                      <option key={grp.key} value={grp.key}>
                        {grp.label} ({grp.count})
                      </option>
                    ))}
                  </select>

                  {/* Группы: сворачивание и фильтр коллекций/серий / Groups: collapsing and collection/series filter */}
                  <LibraryGroupsControl
                    grouping={libraryGrouping}
                    onGrouping={changeLibraryGrouping}
                    groupingDisabled={selectedConcept === 'concept_c_workbench'}
                    filter={libraryGroupFilter}
                    onFilter={changeLibraryGroupFilter}
                    onOpenManager={() => setManualGroupsTab('groups')}
                  />

                  {/* Предложения по сериям и коллекциям после скана / Series and collection suggestions after a scan */}
                  {groupSuggestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setManualGroupsTab('suggest')}
                      title={t('mg.badgeHint')}
                      className="h-8 px-2.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/40"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {tf('mg.badge', { count: groupSuggestions.length })}
                    </button>
                  )}

                  {/* Записи BIOS в базе: убрать / BIOS records in the database: remove */}
                  <BiosCleanupBadge count={biosRowIds.length} onRemove={removeBiosRows} />

                  {/* Медиа на карточках / Media on cards */}
                  {selectedConcept !== 'concept_c_workbench' && (
                    <LibraryMediaControl
                      prefs={libraryMediaPrefs}
                      onChange={changeLibraryMediaPrefs}
                      view={selectedConcept === 'concept_a_sidebar' ? 'grid' : 'compact'}
                      games={filteredGames}
                    />
                  )}

                  {/* Sorting Dropdown */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">{t('lib.sort')}</span>
                    <select
                      value={librarySortBy}
                      onChange={(e) => setLibrarySortBy(e.target.value as any)}
                      className="h-8 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <option value="title">{t('lib.sort.title')}</option>
                      <option value="console">{t('lib.sort.console')}</option>
                      <option value="bitness">{t('lib.sort.bitness')}</option>
                      <option value="genre">{t('lib.sort.genre')}</option>
                      <option value="age">{t('lib.sort.age')}</option>
                      <option value="size">{t('lib.sort.size')}</option>
                      <option value="status">{t('lib.sort.status')}</option>
                    </select>
                  </div>

                  {/* Status Filter (hacks / translations / patches) */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">{t('lib.modFilter')}</span>
                    <select
                      value={libraryModFilter}
                      onChange={(e) => setLibraryModFilter(e.target.value as any)}
                      className="h-8 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">{t('lib.modFilter.all')}</option>
                      <option value="original">{t('lib.modFilter.original')}</option>
                      <option value="modded">{t('lib.modFilter.modded')}</option>
                      <option value="translation">{t('lib.modFilter.translation')}</option>
                      <option value="hack">{t('lib.modFilter.hack')}</option>
                      <option value="patched">{t('lib.modFilter.patched')}</option>
                      <option value="dup">{t('lib.dupFilter.dup')}</option>
                      <option value="junk">{t('lib.dupFilter.junk')}</option>
                    </select>
                  </div>

                  {/* Фильтр по медиа (виды Skraper). / Media filter (Skraper kinds). */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">{lang === 'ru' ? 'Медиа:' : 'Media:'}</span>
                    <select
                      value={libraryMediaFilter}
                      onChange={(e) => setLibraryMediaFilter(e.target.value as any)}
                      data-testid="library-media-filter"
                      title={
                        lang === 'ru'
                          ? 'Фон, карты, картридж и другие виды появляются после «Найти медиа в папках» (Инструменты → Библиотека) или при открытии игры'
                          : 'Fan art, maps, cartridge and other kinds appear after "Find media in folders" (Tools → Library) or when a game is opened'
                      }
                      className="h-8 max-w-[11rem] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">{lang === 'ru' ? 'Все' : 'All'}</option>
                      <option value="noCover">
                        {lang === 'ru' ? 'Без обложки' : 'No cover'} ({libraryMediaCounts.noCover})
                      </option>
                      {GAME_MEDIA_KINDS.filter((k) => (libraryMediaCounts.counts.get(k) || 0) > 0 || libraryMediaFilter === k).map((k) => (
                        <option key={k} value={k}>
                          {(lang === 'ru' ? 'Есть: ' : 'Has: ') + GAME_MEDIA_LABELS[lang === 'ru' ? 'ru' : 'en'][k]} ({libraryMediaCounts.counts.get(k) || 0})
                        </option>
                      ))}
                    </select>
                  </div>

                </div>
              </div>

              {/* 1-CLICK PERSISTENT PERMISSION RECOVERY BANNER */}
              {pendingRestoreHandles.length > 0 && onRestoreSavedPermissions && (
                <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs text-amber-950 dark:text-amber-200 leading-snug min-w-0 flex-1">
                    <strong>🔓 {t('lib.restoreAccessTitle')} {pendingRestoreHandles.length}:</strong>{' '}
                    <span className="font-mono">
                      {pendingRestoreHandles.map((h) => `«${h.folderName}»`).join(', ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onRestoreSavedPermissions}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0 shadow-2xs"
                  >
                    🔓 {t('lib.restoreAccessBtn')}
                  </button>
                  <div className="basis-full text-[11px] text-amber-900/80 dark:text-amber-300/80 leading-snug">
                    {t('lib.restoreAccessHint')}
                  </div>
                </div>
              )}

              {/* DB opened but no library folder is known: covers can't be read from disk */}
              {pendingRestoreHandles.length === 0 &&
                !hasMediaFolderAccess &&
                onSelectLibraryPath &&
                !isAnyProcessRunning &&
                (activeDbEntry?.rows.length || 0) > 0 &&
                activeDbEntry?.id !== 'db_master_full' &&
                activeDbEntry?.id !== 'db_portable_retro' &&
                activeDbEntry?.rows.some((r) => !r.boxArtUrl) && (
                  <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="text-xs text-sky-950 dark:text-sky-200 leading-snug min-w-0 flex-1">
                      {t('lib.mediaFolderMissing')}
                    </div>
                    <button
                      type="button"
                      onClick={onSelectLibraryPath}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer shrink-0 shadow-2xs"
                    >
                      📁 {t('lib.mediaFolderPickBtn')}
                    </button>
                  </div>
                )}

              {/* CLEAN DATABASE FILE BAR (Switch DB + Open .json + Save .json ONLY) */}
              {/* Narrow: label/select stacked on the left, Open/Save stacked on the right, row by row.
                  Wide: everything on one line. See .aegis-dbbar in index.css. */}
              <div className="aegis-dbbar-wrap bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
               <div className="aegis-dbbar">
                <div className="contents">
                  <span className="aegis-dbbar-label text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0">
                    <Database className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{t('lib.activeDb')}</span>
                  </span>
                  <select
                    value={activeDbId}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setActiveDbId(newId);
                      setActiveSidebarFilterKey('ALL');
                      const found = savedDatabases.find((d) => d.id === newId);
                      if (found) {
                        const displayName =
                          found.id === 'db_master_full'
                            ? t('lib.defaultDbFullName')
                            : found.id === 'db_portable_retro'
                            ? t('lib.defaultDbPortableName')
                            : localizeDbName(found.name, t);
                        if (found.rows[0]) setSelectedGameId(found.rows[0].id);
                        onAddLog?.(
                          `🔄 ${tf('lib.switchedDbLog', { name: displayName, count: found.rows.length })}`
                        );
                        void hydrateDbRowsMedia(found.id, found.rows, found.pathHint);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 h-8 text-xs font-semibold text-slate-900 dark:text-slate-100 aegis-dbbar-select min-w-0 w-full"
                  >
                    {savedDatabases.map((db) => {
                      const displayName =
                        db.id === 'db_master_full'
                          ? t('lib.defaultDbFullName')
                          : db.id === 'db_portable_retro'
                          ? t('lib.defaultDbPortableName')
                          : localizeDbName(db.name, t);
                      return (
                        <option key={db.id} value={db.id}>
                          {displayName} ({tf('lib.gamesCount', { count: db.rows.length })})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="contents">
                  <button
                    onClick={() => openDbFileInputRef.current?.click()}
                    disabled={activeRunning}
                    className="aegis-dbbar-open h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                  >
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('lib.openDb')}</span>
                  </button>

                  <button
                    onClick={handleSaveDatabaseToFile}
                    disabled={activeRunning}
                    className="aegis-dbbar-save h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('lib.saveDb')}</span>
                  </button>
                  {activeDbEntry && activeDbEntry.id !== 'db_scanned_live' && (
                    <button
                      onClick={() => void handleSaveDatabaseAs()}
                      disabled={activeRunning}
                      data-db="save-as"
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('lib.saveAs')}</span>
                    </button>
                  )}
                </div>
               </div>
               {/* Где база: режим данных и путь файла. / Where the database is: data mode and file path. */}
               <div className="mt-1.5">
                 <DataLocationInfo
                   compact
                   dbPath={
                     !activeDbEntry || DEMO_DB_IDS.includes(activeDbEntry.id)
                       ? t('dataloc.demo')
                       : activeDbEntry.pathHint || undefined
                   }
                 />
               </div>
              </div>

              {selectedConcept === 'concept_c_workbench' && (
                <EditorToolbar
                  visibleGames={filteredGames}
                  allGames={enrichedGamesSource}
                  checkedGameIds={checkedGameIds}
                  onSetChecked={setCheckedGameIds}
                  onEdit={setEditorEditIds}
                  onWriteGamelist={onEditorWriteGamelist}
                  onScrapeMedia={onEditorScrapeMedia}
                  onMoveRoms={canRunOps ? onMassMoveRoms : undefined}
                  onDeleteRoms={romDelete ? openDeleteRoms : undefined}
                  onAddLog={onAddLog}
                  busy={activeRunning}
                />
              )}

              {/* VIRTUALIZED + BUFFERED VIEWS WITH «+» ADD-TO-BUILD BUTTON */}
              <VirtualizedLibraryViews
                onEditGame={openEditorForOne}
                games={groupedLibraryView ? groupedLibraryView.games : filteredGames}
                viewMode={selectedConcept}
                scrollContainerRef={mainScrollRef}
                selectedGameId={
                  (selectedGame && groupedLibraryView?.leadOf.get(selectedGame.id)) || selectedGame?.id || ''
                }
                groupBadgesOf={groupBadgesOf}
                onOpenGroup={openGroupModal}
                onAddToGroup={onCardAddToGroup}
                mediaPrefs={libraryMediaPrefs}
                checkedGameIds={checkedGameIds}
                onSelectGame={handleSelectGame}
                onOpenGame={openGameDetail}
                onToggleCheck={toggleCheckGame}
                onAddToBuild={(game) => {
                  setAddToBuildGame(game);
                  setNewBuildNameInput('');
                }}
              />
            </>
          )}

          {/* ============================================================ */}
          {/* TAB 2: ИНСТРУМЕНТЫ (3 Sub-Tabs: Библиотека | Флешка/Папка | Комбайн) */}
          {/* ============================================================ */}
          {previewTab === 'tools' && (
            <div className="space-y-4" onMouseOver={handleToolHover} onFocus={handleToolHover}>
              {/* Открытый инструмент занимает всю среднюю колонку вместо карточек (аудит UI 2026-12-02).
                  An open tool takes the whole middle column instead of the cards (UI audit 2026-12-02). */}
              {!openTool && (
              <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t('tools.title')}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('tools.subtitle')}</p>
                  </div>
                  {canUndo && onUndo && (
                    <button data-tool="undo"
                      type="button"
                      onClick={onUndo}
                      className="py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>{t('hub.undo')}</span>
                    </button>
                  )}
                </div>
              </div>

              )}
              {!openTool && <ToolSections sections={hubSections} onOpen={openHubGroup} />}
              <HubNavContext.Provider value={hubNav}>

              {/* ======================================================== */}
              {/* SUB-TAB 1: БИБЛИОТЕКА                                    */}
              {/* ======================================================== */}
              {toolsMode === 'library' && (
                <div className="space-y-4">
<ToolWindow tool={hubTool(hubGroupsNow, 'scan')} open={openTool === 'scan'} onClose={closeTool}>
                  {/* Location & Scanning + Import/Export */}
                  <div className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {t('tools.lib.locationTitle')}
                        </div>
                        <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400 truncate mt-0.5">
                          📁 {effectiveLibraryPath}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button data-tool="importDb"
                          type="button"
                          onClick={() => onImportLibrary?.()}
                          disabled={activeRunning}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5 text-indigo-600" />
                          <span>{t('tools.lib.importDbXml')}</span>
                        </button>
                        <button data-tool="exportDb"
                          type="button"
                          onClick={() => onExportLibrary?.()}
                          disabled={activeRunning}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{t('core.export.btn')}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button data-tool="pickLibrary"
                        type="button"
                        onClick={onSelectLibraryPath || onSelectAndScanFolder}
                        disabled={activeRunning}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FolderInput className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.lib.pickLocation')}</span>
                      </button>

                      <button data-tool="fullScan"
                        type="button"
                        onClick={onSelectAndScanFolder}
                        disabled={activeRunning}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.lib.fullScan')}</span>
                      </button>

                      <button data-tool="addFolder"
                        type="button"
                        onClick={onAddFolderToLibrary || onSelectAndScanFolder}
                        disabled={activeRunning}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.lib.addFolder')}</span>
                      </button>
                    </div>

</div>
</ToolWindow>
<ToolWindow tool={hubTool(hubGroupsNow, 'mediaFolders')} open={openTool === 'mediaFolders'} onClose={closeTool}>
<div className="space-y-2">
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button data-tool="refreshMedia"
                      type="button"
                      onClick={() => void handleRefreshFolderMedia()}
                      disabled={activeRunning || mediaRefreshBusy}
                      title={mediaRefreshText('hint')}
                      className="w-full bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {mediaRefreshBusy ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 shrink-0" />}
                      <span>{mediaRefreshText('button')}</span>
                    </button>
                    <button data-tool="tidyMedia"
                      type="button"
                      onClick={openLibraryOrder}
                      disabled={activeRunning || mediaRefreshBusy}
                      title={lang === 'ru' ? 'Открывает «Разбор и порядок» в режиме «Порядок в базе»: возврат слитых раньше файлов в папки видов и дубли медиа.' : 'Opens "Sort and tidy" in "Library order" mode: files merged earlier go back to kind folders, plus media duplicates.'}
                      className="w-full bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{lang === 'ru' ? 'Порядок медиа в базе…' : 'Library media order…'}</span>
                    </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{mediaRefreshText('hint')}</p>
                  </div>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'extrasSort')} open={openTool === 'extrasSort'} onClose={closeTool}>
                  <div className="space-y-3">
                    <div role="tablist" className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 text-xs font-semibold" data-testid="extras-mode">
                      {(['folder', 'library'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="tab"
                          aria-selected={extrasMode === m}
                          data-extras-mode={m}
                          onClick={() => setExtrasMode(m)}
                          className={
                            'h-8 px-3 rounded-md cursor-pointer ' +
                            (extrasMode === m
                              ? 'bg-accent text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800')
                          }
                        >
                          {m === 'folder'
                            ? lang === 'ru' ? 'Из другой папки' : 'From another folder'
                            : lang === 'ru' ? 'Порядок в базе' : 'Library order'}
                        </button>
                      ))}
                    </div>
                    {extrasMode === 'folder' ? (
                      <ExtrasSortPanel
                        host={extrasSortHost || null}
                        onAddLog={onAddLog}
                        onApplied={() => void mediaRefreshRef.current()}
                      />
                    ) : (
                      <MediaTidyModal
                        embedded
                        onClose={closeTool}
                        onAddLog={onAddLog}
                        onApplied={() => void mediaRefreshRef.current()}
                        rows={activeDbEntry?.rows || []}
                      />
                    )}
                  </div>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'romCheck')} open={openTool === 'romCheck'} onClose={closeTool}>
                  {/* Проверка ромов: сразу под папкой библиотеки, чтобы её было видно. / ROM check: right below the library folder so it is easy to find. */}
                  <RomCheckPanel
                    disabled={activeRunning}
                    running={romCheckRunning}
                    progressText={romCheckProgress}
                    report={romCheckReport}
                    onRun={onCheckRoms ? (deep) => openScope('romCheck', (ids) => onCheckRoms(ids, deep)) : undefined}
                    onStop={onStopRomCheck}
                    onAction={onRomCheckAction}
                    actionBusy={romCheckActionBusy}
                  />
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'gameData')} open={openTool === 'gameData'} onClose={closeTool}>
                  {/* Данные игр: CSV / XML туда и обратно. / Game data: CSV / XML out and back in. */}
                  <GameDataPanel
                    games={enrichedGamesSource}
                    busy={activeRunning}
                    onExport={() =>
                      openScope('gameData', (ids) => {
                        const set = ids ? new Set(ids) : null;
                        const rows = set ? enrichedGamesSource.filter((g) => set.has(g.id)) : enrichedGamesSource;
                        const file = exportGameData(rows, gameDataFormatRef.current);
                        onAddLog?.(tf('gameData.log.export', { count: rows.length, file }));
                      })
                    }
                    onAddLog={onAddLog}
                  />
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'scraper')} open={openTool === 'scraper'} onClose={closeTool}>
                  {/* Smart Media Scraper Banner (~1.5KB placeholder check) */}
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{t('tools.lib.scraperTitle')}</span>
                      </div>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                        {t('tools.lib.scraperDesc')}
                      </p>
                    </div>
                    <button data-tool="scraper"
                      type="button"
                      onClick={() => {
                        // Без ромов в сеансе App берёт их из базы, без скана. / Without session ROMs App takes them from the database, no scan.
                        if (onScrapeMedia) {
                          openScope('scrape', (ids) => onScrapeMedia?.(ids, scrapeOptsRef.current));
                        } else {
                          startSimulatedProgressTask(t('tools.lib.scraperTitle'), []);
                        }
                      }}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('tools.lib.runScraper')}</span>
                    </button>
                  </div>

                  {scrapeReport && (
                    <ScrapeReportCard
                      report={scrapeReport}
                      disabled={activeRunning}
                      onStep={(step) => {
                        if (step === 'rename') {
                          onOnlineRename?.();
                        } else if (step === 'retry') {
                          onScrapeMedia?.();
                        } else {
                          setOpenTool('screenscraper');
                        }
                      }}
                    />
                  )}
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'dat')} open={openTool === 'dat'} onClose={closeTool}>
                  <DatFilesPanel disabled={activeRunning} systems={datSystems} />
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'screenscraper')} open={openTool === 'screenscraper'} onClose={closeTool}>
                  <ScreenScraperPanel disabled={activeRunning} />
</ToolWindow>

                  {/* Core Library Action Grid: 1G1R, Online Rename, XML Rename, Phantom Cleanup, Multi-Disc .M3U */}
<ToolWindow tool={hubTool(hubGroupsNow, 'g1r')} open={openTool === 'g1r'} onClose={closeTool}>
                    <button data-tool="g1r"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onOrganizeCatalog) {
                          openScope('g1r', onOrganizeCatalog);
                        } else {
                          startSimulatedProgressTask('1G1R', [
                            t('tools.sim.g1r1'),
                            t('tools.sim.g1r2'),
                            t('tools.sim.g1r3'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>{t('plan.btn.findDups')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'onlineRename')} open={openTool === 'onlineRename'} onClose={closeTool}>
                    <button data-tool="onlineRename"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onOnlineRename) {
                          openScope('rename', onOnlineRename);
                        } else {
                          startSimulatedProgressTask(t('tools.lib.onlineRename'), [
                            t('tools.sim.online1'),
                            t('tools.sim.online2'),
                            t('tools.sim.online3'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>{t('tools.lib.onlineRename')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'xmlRename')} open={openTool === 'xmlRename'} onClose={closeTool}>
                    <div className="flex items-center gap-1.5">
                      <button data-tool="xmlRename"
                        type="button"
                        onClick={onOpenXmlModal}
                        disabled={activeRunning}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                      >
                        <FileCode2 className="w-4 h-4 shrink-0" />
                        <span className="truncate">{t('tools.lib.xmlRename')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadXmlTemplateFile()}
                        title={t('tools.lib.xmlTemplate')}
                        className="px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 border border-slate-300 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 font-bold cursor-pointer shrink-0"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'cleanup')} open={openTool === 'cleanup'} onClose={closeTool}>
                    <button data-tool="cleanup"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onScanPhantomFolders) {
                          onScanPhantomFolders();
                        } else {
                          startSimulatedProgressTask(t('tools.lib.cleanupPhantom'), [
                            t('tools.sim.phantom1'),
                            t('tools.sim.phantom2'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 font-bold cursor-pointer disabled:opacity-50"
                    >
                      <FolderSearch className="w-4 h-4 shrink-0" />
                      <span>{t('tools.lib.cleanupPhantom')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'multiDisc')} open={openTool === 'multiDisc'} onClose={closeTool}>
                    <button data-tool="multiDisc"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onGroupMultiDiscFolders) {
                          onGroupMultiDiscFolders();
                        } else {
                          startSimulatedProgressTask(t('tools.lib.multiDiscGroup'), [
                            t('tools.sim.multi1'),
                            t('tools.sim.multi2'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700 font-bold cursor-pointer disabled:opacity-50"
                    >
                      <FolderOpen className="w-4 h-4 shrink-0" />
                      <span>{t('tools.lib.multiDiscGroup')}</span>
                    </button>

                    <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoGroupMultiDisc}
                        onChange={(e) => onChangeAutoGroupMultiDisc?.(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600"
                      />
                      <span>{t('tools.lib.autoMultiDiscLabel')}</span>
                    </label>
</ToolWindow>


<ToolWindow tool={hubTool(hubGroupsNow, 'nameBuilder')} open={openTool === 'nameBuilder'} onClose={closeTool}>
                  {/* Filename Constructor (Used by Online Rename, XML Rename, and Fast Sorting) */}
                  <FilenameConstructorCard
                    config={filenameConfig}
                    onChange={(next) => onChangeFilenameConfig?.(next)}
                    sampleTitle={selectedGame?.title || 'Tekken 3'}
                    sampleYear={selectedGame?.year || 1998}
                    sampleRegion={selectedGame?.region || 'RUS'}
                    sampleBitness={selectedGame?.bitness || '32-bit'}
                    sampleConsole={selectedGame?.consoleShort || 'PSX'}
                    sampleExt={selectedGame?.sourceExt || '.chd'}
                  />
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'sortRules')} open={openTool === 'sortRules'} onClose={closeTool}>
                  {/* Fast Sorting & Folder Organization Rules Card */}
                  <div className="space-y-3 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {t('tools.lib.sortRulesTitle')}
                        </div>
                        <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400 truncate">
                          📁 {sortTargetFolderName || selectedFolderName || effectiveLibraryPath}
                        </div>
                      </div>
                      <button data-tool="pickLibrary"
                        type="button"
                        onClick={onSelectSortTargetFolder}
                        disabled={activeRunning}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-blue-600" />
                        <span>{t('tools.lib.pickLocation')}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {t('tools.lib.catalogMode')}
                        </label>
                        <select
                          value={catalogMode}
                          onChange={(e) => onChangeCatalogMode?.(e.target.value as any)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                        >
                          <option value="r36s_flat_console">{t('tools.lib.catalogMode.flat')}</option>
                          <option value="gen_then_console">{t('tools.lib.catalogMode.organized')}</option>
                          <option value="r36s_gen_direct">{t('tools.lib.catalogMode.genDirect')}</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {t('tools.lib.priorityMode')}
                        </label>
                        <select
                          value={priorityPreset}
                          onChange={(e) => onChangePriorityPreset?.(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                        >
                          <option value="rus_first">{t('tools.lib.priority.rusFirst')}</option>
                          <option value="usa_first">{t('tools.lib.priority.usaFirst')}</option>
                          <option value="eur_first">{t('tools.lib.priority.eurFirst')}</option>
                          <option value="jpn_first">{t('tools.lib.priority.jpnFirst')}</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={renameOnSortRules}
                          onChange={(e) => setRenameOnSortRules(e.target.checked)}
                          className="w-3.5 h-3.5 accent-indigo-600"
                        />
                        <span>{t('tools.lib.renameOnSort')}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoScrapeAfterSort}
                          onChange={(e) => onChangeAutoScrape?.(e.target.checked)}
                          className="w-3.5 h-3.5 accent-blue-600"
                        />
                        <span>{t('tools.lib.autoScrape')}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scrapeShortVideos}
                          onChange={(e) => onChangeScrapeShortVideos?.(e.target.checked)}
                          className="w-3.5 h-3.5 accent-blue-600"
                        />
                        <span>{t('tools.lib.scrapeVideos')}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!deleteJunkPermanently}
                          onChange={(e) => onChangeDeleteJunk?.(!e.target.checked)}
                          className="w-3.5 h-3.5 accent-emerald-600"
                        />
                        <span>{t('plan.keepBackupShort')}</span>
                      </label>
                    </div>

                    {deleteJunkPermanently && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 font-bold">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{t('plan.deleteWarn')}</span>
                      </div>
                    )}

                    <button data-tool="applySort"
                      type="button"
                      onClick={() => onApplySortRulesInFolder?.(renameOnSortRules)}
                      disabled={activeRunning}
                      className="bg-accent hover:bg-accent-hover text-white w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {t('plan.btn.sortPreview')} («{sortTargetFolderName || selectedFolderName || t('nav.library')}»)
                      </span>
                    </button>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">{t('plan.btn.sortHint')}</p>
                  </div>
</ToolWindow>
                </div>
              )}

              {/* ======================================================== */}
              {/* SUB-TAB 2: ФЛЕШКА / ПАПКА (SD Card & External Folder)    */}
              {/* ======================================================== */}
              {toolsMode === 'sd_folder' && (
                <div className="space-y-4 text-xs">
<ToolWindow tool={hubTool(hubGroupsNow, 'sdCard')} open={openTool === 'sdCard'} onClose={closeTool}>
                  {/* SD Card / Folder Location + Scan + Diff Sync */}
                  <div className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-2.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {t('tools.sd.locationTitle')}
                    </div>
                    <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 truncate bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                      💾 {sdTargetFolderName || selectedFolderName || 'EASYROMS (E:\\)'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button data-tool="sdPick"
                        type="button"
                        onClick={onSelectSdFolder || onSelectAndScanFolder}
                        disabled={activeRunning}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FolderInput className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.sd.pickLocation')}</span>
                      </button>

                      <button data-tool="sdScan"
                        type="button"
                        onClick={onScanSdFolder || onSelectAndScanFolder}
                        disabled={activeRunning}
                        className="bg-accent hover:bg-accent-hover text-white px-3 py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.sd.scanBtn')}</span>
                      </button>

                      <button data-tool="sdDiff"
                        type="button"
                        onClick={() => setLibrarySyncModalOpen(true)}
                        disabled={activeRunning}
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <GitCompare className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.sd.diffSyncBtn')}</span>
                      </button>
                    </div>
                  </div>
</ToolWindow>

                  {/* SD Card Maintenance Tools Grid */}
<ToolWindow tool={hubTool(hubGroupsNow, 'scraper')} open={openTool === 'scraper'} onClose={closeTool}>
                    <button data-tool="scraper"
                      type="button"
                      onClick={() => {
                        if (onScrapeMedia) {
                          openScope('scrape', (ids) => onScrapeMedia?.(ids, scrapeOptsRef.current));
                        } else {
                          startSimulatedProgressTask(t('tools.sd.scraperBtn'), []);
                        }
                      }}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.scraperBtn')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'g1r')} open={openTool === 'g1r'} onClose={closeTool}>
                    <button data-tool="g1r"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onOrganizeCatalog) {
                          openScope('g1r', onOrganizeCatalog);
                        } else {
                          startSimulatedProgressTask(t('tools.sd.dedupBtn'), [
                            t('tools.sim.sdDedup1'),
                            t('tools.sim.sdDedup2'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.dedupBtn')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'onlineRename')} open={openTool === 'onlineRename'} onClose={closeTool}>
                    <button data-tool="onlineRename"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onOnlineRename) {
                          openScope('rename', onOnlineRename);
                        } else {
                          startSimulatedProgressTask(t('tools.sd.onlineRenameBtn'), [
                            t('tools.sim.sdOnline1'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.onlineRenameBtn')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'xmlRename')} open={openTool === 'xmlRename'} onClose={closeTool}>
                    <button data-tool="xmlRename"
                      type="button"
                      onClick={onOpenXmlModal}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                    >
                      <FileCode2 className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.xmlRenameBtn')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'cleanup')} open={openTool === 'cleanup'} onClose={closeTool}>
                    <button data-tool="cleanup"
                      type="button"
                      onClick={() => {
                        if (canRunOps && onScanPhantomFolders) {
                          onScanPhantomFolders();
                        } else {
                          startSimulatedProgressTask(t('tools.sd.cleanupBtn'), [
                            t('tools.sim.sdPhantom1'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="sm:col-span-2 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 font-bold cursor-pointer disabled:opacity-50"
                    >
                      <FolderSearch className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.cleanupBtn')}</span>
                    </button>
</ToolWindow>

<ToolWindow tool={hubTool(hubGroupsNow, 'sdRepair')} open={openTool === 'sdRepair'} onClose={closeTool}>
                  {/* Multi-Console SD Card Repair Card */}
                  <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-3">
                    <div className="font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{t('tools.sd.repairTitle')}</span>
                    </div>

                    <div>
                      <label className="block font-bold text-amber-900 dark:text-amber-300 mb-1">
                        {t('tools.sd.repairFirmware')}
                      </label>
                      <select
                        value={sdFirmwareId}
                        onChange={(e) => onChangeSdFirmwareId?.(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg px-3 py-2 font-bold text-slate-900 dark:text-slate-100"
                      >
                        {SD_REPAIR_FIRMWARE_IDS.map((id) => (
                          <option key={id} value={id}>{t(`tools.sd.fw.${id}`)}</option>
                        ))}
                      </select>
                    </div>

                    <button data-tool="sdRepair"
                      type="button"
                      onClick={() => {
                        if (onRepairSdCard) {
                          onRepairSdCard(sdFirmwareId);
                        } else {
                          startSimulatedProgressTask(`${t('tools.sd.repairTitle')} (${sdFirmwareId})`, [
                            tf('tools.sim.sdRepair1', { fw: sdFirmwareId }),
                            t('tools.sim.sdRepair2'),
                            t('tools.sim.sdRepair3'),
                          ]);
                        }
                      }}
                      disabled={activeRunning}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 w-full py-2.5 px-4 rounded-xl font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Wrench className="w-4 h-4 shrink-0" />
                      <span>{t('tools.sd.repairBtn')}</span>
                    </button>
                    <p className="text-xs text-amber-900/80 dark:text-amber-200/80">{t('tools.sd.repairHint')}</p>
                  </div>
</ToolWindow>
                </div>
              )}

              {/* ======================================================== */}
              {/* SUB-TAB 3: COMBINE (Buffer Auto-Sort + Mass File Ops)    */}
              {/* ======================================================== */}
              {toolsMode === 'combine' && (
                <div className="space-y-4">
<ToolWindow tool={hubTool(hubGroupsNow, 'converter')} open={openTool === 'converter'} onClose={closeTool} wide>
                  {/* Конвертер (раньше шаг «Сборок»): выбрать ромы, затем сменить формат и записать в папку. */}
                  {/* Converter (was a Builds step): pick ROMs, then change the format and write to a folder. */}
                  {openTool === 'converter' && (
                    <SmartBuildsAndConverterTab
                      variant="converter"
                      scannedRows={gamesSource}
                      modeShortCode={modeShortCode}
                      activeRunning={activeRunning}
                      isNativeDesktopHost={!!isNativeDesktopHost}
                      selectedGameId={selectedGameId}
                      onSelectGameId={setSelectedGameId}
                      onStartSimulatedTask={startSimulatedProgressTask}
                      onUpdateLiveProgress={updateLiveTaskProgress}
                      onAddLog={onAddLog}
                      portMasterCatalog={portMasterCatalog}
                      portMasterBuildSlugs={portMasterBuildSlugs}
                      onRemoveBuildPort={(slug) => setPortMasterBuildSlugs((prev) => prev.filter((x) => x !== slug))}
                      onSetBuildPortSlugs={setPortMasterBuildSlugs}
                      portMasterSourceConfigs={portMasterSourceConfigs}
                      savedBuildsProp={savedBuilds}
                      onSavedBuildsChanged={handleSavedBuildsChanged}
                    />
                  )}
</ToolWindow>
<ToolWindow tool={hubTool(hubGroupsNow, 'patcher')} open={openTool === 'patcher'} onClose={closeTool}>
                  <PatcherPanel disabled={activeRunning} />
</ToolWindow>
<ToolWindow tool={hubTool(hubGroupsNow, 'buffer')} open={openTool === 'buffer'} onClose={closeTool} wide>
                  {/* Clear human explanation */}
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-3.5 text-xs space-y-1 aegis-ctx-inline">
                    <div className="text-sm font-semibold text-blue-950 dark:text-blue-200">
                      {t('tools.comb.bufferTitle')}
                    </div>
                    <p className="text-blue-900/80 dark:text-blue-300/90 leading-relaxed">
                      {t('tools.comb.bufferDesc')}
                    </p>
                  </div>

                  {/* Мастер из трёх шагов вместо длинной формы (аудит UI 2026-12-02).
                      A three-step wizard instead of one long form (UI audit 2026-12-02). */}
                  <ol className="flex flex-wrap items-center gap-2 text-xs" data-buffer-steps>
                    {(['buf.step.folders', 'buf.step.names', 'buf.step.run'] as const).map((key, i) => (
                      <li key={key} className="flex items-center gap-2">
                        {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        <button
                          type="button"
                          data-buffer-step={i}
                          aria-current={bufferStep === i ? 'step' : undefined}
                          onClick={() => setBufferStep(i)}
                          className={`flex items-center gap-2 rounded-full px-3 py-1.5 font-semibold cursor-pointer transition ${
                            bufferStep === i
                              ? 'bg-accent text-white'
                              : i < bufferStep
                                ? 'bg-accent-soft/70 text-accent dark:bg-accent-soft-dark dark:text-accent-dark'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[11px] tabular-nums">
                            {i < bufferStep ? <Check className="w-3 h-3" /> : i + 1}
                          </span>
                          {t(key)}
                        </button>
                      </li>
                    ))}
                  </ol>

                  {bufferStep === 0 && (
                  <div className="space-y-3">
                    {/* Step 1: Buffer & Target Folder Pickers */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {t('tools.comb.bufferFromLabel')}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                          {bufferFolderName
                            ? `📥 ${bufferFolderName} (${bufferPreviewItems.length})`
                            : '—'}
                        </div>
                        <button data-tool="bufferPick"
                          type="button"
                          onClick={onSelectBufferFolder}
                          disabled={activeRunning}
                          className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 w-full py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FolderInput className="w-3.5 h-3.5" />
                          <span>{t('tools.comb.bufferPick')}</span>
                        </button>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {t('tools.comb.targetToLabel')}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                          📁 {combineTargetFolderName || effectiveLibraryPath}
                        </div>
                        <button data-tool="targetPick"
                          type="button"
                          onClick={onSelectCombineTargetFolder}
                          disabled={activeRunning}
                          className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 w-full py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{t('tools.comb.targetPick')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Step 3: Folder Sorting + Buffer Mode Options */}
                    <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            {t('tools.lib.catalogMode')}
                          </label>
                          <select
                            value={catalogMode}
                            onChange={(e) => onChangeCatalogMode?.(e.target.value as any)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                          >
                            <option value="r36s_flat_console">{t('tools.lib.catalogMode.flat')}</option>
                            <option value="gen_then_console">{t('tools.lib.catalogMode.organized')}</option>
                            <option value="r36s_gen_direct">{t('tools.lib.catalogMode.genDirect')}</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                            {t('tools.comb.bufferModeLabel')}
                          </label>
                          <select
                            value={combineMoveMode}
                            onChange={(e) => onChangeCombineMoveMode?.(e.target.value as 'move' | 'copy')}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                          >
                            <option value="move">{t('tools.comb.bufferMode.move')}</option>
                            <option value="copy">{t('tools.comb.bufferMode.copy')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        <label className="flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={combineSortFolders}
                            onChange={(e) => onChangeCombineSortFolders?.(e.target.checked)}
                            className="w-3.5 h-3.5 accent-blue-600"
                          />
                          <span>{t('tools.comb.sortFolders')}</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={combineDedup1G1R}
                            onChange={(e) => onChangeCombineDedup1G1R?.(e.target.checked)}
                            className="w-3.5 h-3.5 accent-blue-600"
                          />
                          <span>{t('tools.comb.dedup1G1R')}</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={combineAddToLibrary}
                            onChange={(e) => onChangeCombineAddToLibrary?.(e.target.checked)}
                            className="w-3.5 h-3.5 accent-blue-600"
                          />
                          <span>{t('tools.comb.addToLibrary')}</span>
                        </label>
                      </div>
                    </div>

                  </div>
                  )}

                  {bufferStep === 1 && (
                  <div className="space-y-3">
                    {/* Step 2: Filename Constructor */}
                    <FilenameConstructorCard
                      config={filenameConfig}
                      onChange={(next) => onChangeFilenameConfig?.(next)}
                      sampleTitle={bufferPreviewItems[0]?.cleanTitle || selectedGame?.title || 'Tekken 3'}
                      sampleYear={bufferPreviewItems[0]?.year || selectedGame?.year || 1998}
                      sampleRegion={bufferPreviewItems[0]?.region || selectedGame?.region || 'USA'}
                      sampleBitness={bufferPreviewItems[0]?.bitness || selectedGame?.bitness || '32-bit'}
                      sampleConsole={bufferPreviewItems[0]?.consoleCode || selectedGame?.consoleShort || 'PSX'}
                      sampleExt={bufferPreviewItems[0]?.extension || '.chd'}
                    />

                  </div>
                  )}

                  {bufferStep === 2 && (
                  <div className="space-y-3">
                    {/* Step 4: Live Preview & Action Buttons */}
                    <BufferPreviewList
                      items={bufferPreviewItems}
                      totals={bufferActionTotals}
                      folderLabel={bufferFolderName || effectiveLibraryPath}
                      policy={combineExistingPolicy}
                      onChangePolicy={onChangeCombineExistingPolicy}
                      onChangeItemPolicy={onChangeBufferItemPolicy}
                    />

                    <div className="flex flex-wrap items-center gap-2.5">
                      <BufferRunButton
                        replaceCount={bufferActionTotals.replace || 0}
                        disabled={activeRunning}
                        onRun={() => onRunBufferAutoProcess?.()}
                      />

                      <button
                        type="button"
                        onClick={() => onDownloadBufferCmdScript?.()}
                        disabled={activeRunning || bufferPreviewItems.length === 0}
                        className="py-2.5 px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-600" />
                        <span>.CMD</span>
                      </button>
                    </div>
                  </div>
                  )}

                  {/* Низ мастера закреплён у края колонки. / The wizard footer sticks to the column edge. */}
                  <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-950/95 px-1 py-3 backdrop-blur">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{tf('buf.stepOf', { n: bufferStep + 1 })}</span>
                    <div className="flex items-center gap-2">
                      {bufferStep > 0 && (
                        <button
                          type="button"
                          data-buffer-prev
                          onClick={() => setBufferStep((n) => Math.max(0, n - 1))}
                          className="py-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>{t('buf.prev')}</span>
                        </button>
                      )}
                      {bufferStep < 2 && (
                        <button
                          type="button"
                          data-buffer-next
                          onClick={() => setBufferStep((n) => Math.min(2, n + 1))}
                          className="py-2 px-4 rounded-xl bg-accent hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{t('buf.next')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
</ToolWindow>

                  {/* ======================================================== */}
<ToolWindow tool={hubTool(hubGroupsNow, 'mass')} open={openTool === 'mass'} onClose={closeTool} wide>
                  {/* MASS FILE OPERATIONS CARD (Delete / Move / Split)        */}
                  {/* ======================================================== */}
                  <div className="bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 text-xs">
                    {/* Заголовок «Пакетные действия» уже в шапке страницы. / The title is already in the page header. */}
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{t('tools.comb.massDesc')}</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {t('tools.comb.massFilter')}
                        </label>
                        <select
                          value={massFilter}
                          onChange={(e) => {
                            setMassFilter(e.target.value as any);
                            setConfirmMassDelete(false);
                          }}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                        >
                          <option value="checked">
                            {tf('tools.comb.massFilter.checked', {
                              count: checkedInLibraryCount,
                            })}
                          </option>
                          <option value="duplicates_1g1r">{t('tools.comb.massFilter.duplicates')}</option>
                          <option value="region_jpn">{t('tools.comb.massFilter.jpn')}</option>
                          <option value="bad_dumps">{t('tools.comb.massFilter.bad')}</option>
                          <option value="console_active">
                            {tf('tools.comb.massFilter.active', { count: filteredGames.length })}
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {t('tools.comb.massSplitMode')}
                        </label>
                        <select
                          value={massSplitMode}
                          onChange={(e) => setMassSplitMode(e.target.value as any)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
                        >
                          <option value="by_console">{t('tools.comb.split.byConsole')}</option>
                          <option value="alphabetical">{t('tools.comb.split.alpha')}</option>
                          <option value="multidisc_subfolders">{t('tools.comb.split.multiDisc')}</option>
                        </select>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {t('tools.comb.matchedCount')}{' '}
                        <strong className="text-blue-600 dark:text-blue-400 font-mono">
                          {massMatchedGames.length}
                        </strong>
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 truncate max-w-md">
                        {massMatchedGames
                          .slice(0, 3)
                          .map((m) => m.cleanFile || m.oldFile)
                          .join(' · ') || '—'}
                      </span>
                    </div>

                    {confirmMassDelete && (
                      <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200 font-bold">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>
                            {tf('tools.comb.confirmDeleteMsg', { count: massMatchedGames.length })}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const ids = massMatchedGames.map((g) => g.id);
                              setConfirmMassDelete(false);
                              if (canRunOps && onMassDeleteRoms) {
                                onMassDeleteRoms(ids);
                              } else {
                                const idSet = new Set(ids);
                                setSavedDatabases((prev) => {
                                  const next = prev.map((db) =>
                                    db.id === activeDbId
                                      ? { ...db, rows: db.rows.filter((r) => !idSet.has(r.id)) }
                                      : db
                                  );
                                  persistDatabasesSafely(next);
                                  return next;
                                });
                                onAddLog?.(`🗑 ${tf('tools.comb.deletedLog', { count: ids.length })}`);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                          >
                            {tf('tools.comb.confirmDeleteBtn', { count: massMatchedGames.length })}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmMassDelete(false)}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                          >
                            {t('tools.comb.cancelBtn')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button data-tool="massDelete"
                        type="button"
                        disabled={activeRunning || massMatchedGames.length === 0}
                        onClick={() =>
                          romDelete ? openDeleteRoms(massMatchedGames.map((g) => g.id)) : setConfirmMassDelete(true)
                        }
                        className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.comb.massDeleteBtn')} ({massMatchedGames.length})</span>
                      </button>

                      <button data-tool="massMove"
                        type="button"
                        disabled={activeRunning || massMatchedGames.length === 0}
                        onClick={() => {
                          const ids = massMatchedGames.map((g) => g.id);
                          if (canRunOps && onMassMoveRoms) {
                            onMassMoveRoms(ids);
                          } else {
                            startSimulatedProgressTask(
                              `${t('tools.comb.massMoveBtn')} (${ids.length})`,
                              [
                                tf('tools.sim.move1', { count: ids.length }),
                                t('tools.sim.move2'),
                              ]
                            );
                          }
                        }}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <FolderInput className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.comb.massMoveBtn')} ({massMatchedGames.length})</span>
                      </button>

                      <button data-tool="massSplit"
                        type="button"
                        disabled={activeRunning}
                        onClick={() => {
                          if (canRunOps && onMassSplitRoms) {
                            onMassSplitRoms(massSplitMode, massMatchedGames.map((g) => g.id));
                          } else {
                            startSimulatedProgressTask(
                              `${t('tools.comb.massSplitBtn')} (${massSplitMode})`,
                              [
                                tf('tools.sim.split1', { mode: massSplitMode }),
                                t('tools.sim.split2'),
                              ]
                            );
                          }
                        }}
                        className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Scissors className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('tools.comb.massSplitBtn')}</span>
                      </button>
                    </div>
                  </div>
</ToolWindow>
                </div>
              )}
              </HubNavContext.Provider>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 3: СБОРКИ (Thematic Presets + Custom Queue + Converter)  */}
          {/* ============================================================ */}
          {previewTab === 'builds' && (
            <SmartBuildsAndConverterTab
              scannedRows={gamesSource}
              modeShortCode={modeShortCode}
              activeRunning={activeRunning}
              isNativeDesktopHost={!!isNativeDesktopHost}
              selectedGameId={selectedGameId}
              onSelectGameId={setSelectedGameId}
              onStartSimulatedTask={startSimulatedProgressTask}
              onUpdateLiveProgress={updateLiveTaskProgress}
              onAddLog={onAddLog}
              portMasterCatalog={portMasterCatalog}
              portMasterBuildSlugs={portMasterBuildSlugs}
              onRemoveBuildPort={(slug) =>
                setPortMasterBuildSlugs((prev) => prev.filter((s) => s !== slug))
              }
              onSetBuildPortSlugs={setPortMasterBuildSlugs}
              portMasterSourceConfigs={portMasterSourceConfigs}
              savedBuildsProp={savedBuilds}
              onSavedBuildsChanged={handleSavedBuildsChanged}
              onSelectBuildCard={setSelectedBuildInfo}
            />
          )}

          {/* ============================================================ */}
          {/* TAB 4: СРЕДА (Real Emulators, Exe Bindings & PortMaster ★)   */}
          {/* ============================================================ */}
          {previewTab === 'env' && (
            <EnvironmentEmulatorsTab
              modeShortCode={modeShortCode}
              isNativeDesktopHost={!!isNativeDesktopHost}
              emulatorCustomPaths={emulatorCustomPaths}
              starredEmulatorsByConsole={starredEmulatorsByConsole}
              onUpdateEmulatorConfig={(customPaths, starredMap) => {
                onUpdateEmulatorConfig?.(customPaths, starredMap);
              }}
              onAddLog={onAddLog}
              portMasterBuildSlugs={portMasterBuildSlugs}
              onToggleBuildPort={handleTogglePortMasterBuild}
              portMasterSourceConfigs={portMasterSourceConfigs}
              onUpdatePortMasterSourceConfig={(slug, cfg) =>
                setPortMasterSourceConfigs((prev) => ({ ...prev, [slug]: cfg }))
              }
              onPortMasterCatalogLoaded={setPortMasterCatalog}
              libraryPortSlugs={libraryPortSlugs}
              onAddPortToLibrary={handleAddPortMasterToLibrary}
              installedPorts={installedPorts}
              onPortInstalled={handlePortMasterInstalled}
              libraryPath={effectiveLibraryPath}
              initialSubTab={envInitialSubTab}
              onOpenPortMaster={() => {
                setPreviewTab('library');
                setPortMasterOpen(true);
              }}
            />
          )}
        </main>

        {/* RIGHT COLUMN: GAME INSPECTOR WITH COVER ART + HOVER VIDEO PREVIEW */}
        <div
          className="aegis-insp-backdrop absolute inset-0 z-30 bg-slate-900/30"
          data-open={inspectorOpen}
          onClick={() => setInspectorOpen(false)}
          aria-hidden="true"
        />
        <aside
          className="aegis-insp min-w-0 p-5 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 overflow-y-auto"
          data-open={inspectorOpen}
          data-ctx={showContextPanel}
          aria-label={showContextPanel ? t('ctx.panelLabel') : t('insp.header')}
        >
          {showContextPanel && (
            <WorkbenchContextPanel
              section={previewTab as 'tools' | 'builds' | 'env'}
              toolsMode={toolsMode}
              hoveredTool={hoveredTool}
              gameCount={enrichedGamesSource.length}
              consoleCount={contextStats.consoles}
              noCoverCount={contextStats.noCover}
              multiDiscCount={contextStats.multiDisc}
              libraryPath={effectiveLibraryPath}
              sdFolderName={sdTargetFolderName || selectedFolderName || ''}
              bufferFolderName={bufferFolderName}
              bufferItemCount={bufferPreviewItems.length}
              savedBuilds={savedBuilds}
              selectedBuild={previewTab === 'builds' ? selectedBuildInfo : null}
              buildPortCount={portMasterBuildSlugs.length}
              assignedEmulatorCount={Object.keys(starredEmulatorsByConsole || {}).length}
              customExeCount={Object.values(emulatorCustomPaths || {}).filter(Boolean).length}
              portCatalogCount={portMasterCatalog.length}
              libraryPortCount={libraryPortSlugs.length}
              running={activeRunning}
              progressPct={activePct}
              statusText={statusLineText}
              logs={logs}
            />
          )}
          {gameView?.panel}
        </aside>
      </div>

      {/* ==================================================================== */}
      {/* SINGLE-LINE BOTTOM STATUS BAR WITH INTEGRATED COLOR PROGRESS FILL    */}
      {/* ("снизу одной строкой показывать текущее действие и в этой же строке */}
      {/*  заполнение цветом прогресса всего задания")                         */}
      {/* ==================================================================== */}
      <footer className="relative h-10 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4 overflow-hidden shrink-0 z-20">
        {/* Background Color Fill of the Entire Task Progress inside the same single row */}
        <div
          className={`absolute inset-y-0 left-0 pointer-events-none transition-all duration-200 ${
            activeRunning
              ? 'bg-blue-500/25 dark:bg-blue-500/35 border-r-2 border-blue-600 dark:border-blue-400'
              : 'bg-transparent'
          }`}
          style={{ width: `${activeRunning ? Math.min(100, Math.max(activePct, 4)) : 0}%` }}
        />

        {/* Subtle bottom accent progress line */}
        {activeRunning && (
          <div
            className="absolute bottom-0 left-0 h-0.5 bg-blue-600 dark:bg-blue-400 transition-all duration-200 pointer-events-none"
            style={{ width: `${Math.min(100, Math.max(activePct, 4))}%` }}
          />
        )}

        {/* Foreground Single-Line Current Action Text */}
        <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1 text-xs">
          {activeRunning ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-600 text-white font-mono font-semibold text-[11px] shrink-0 shadow-2xs">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>{activePct}%</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-mono font-bold text-[11px] shrink-0">
              <CheckCircle2 className="w-3 h-3" />
              <span>{t('status.ready')}</span>
            </span>
          )}

          <div
            className="text-slate-600 dark:text-slate-300 truncate"
            title={statusLineText}
          >
            {statusLineText}
          </div>
        </div>

        {/* Right Side Controls in the Same Single Row: Separate Journal Button + STOP Button */}
        <div className="relative z-10 flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsLogModalOpen(true)}
            title={t('status.journalTitle')}
            className="h-7 px-2.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>{t('header.journal')} ({logs.length})</span>
            {logErrorCount > 0 && (
              <span
                className="ml-0.5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] leading-4 font-bold"
                title={tf('journal.filter.errors', { count: logErrorCount })}
              >
                {logErrorCount}
              </span>
            )}
          </button>

          {/* STOP is shown only while a task is running, so red keeps meaning "something is happening" */}
          {activeRunning && (
            <button
              onClick={handleStopAll}
              title={t('status.stop')}
              className="h-7 px-3 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <OctagonX className="w-3.5 h-3.5" />
              <span>{t('status.stop')}</span>
            </button>
          )}
        </div>
      </footer>

      {/* ==================================================================== */}
      {/* ADD GAME TO BUILD MODAL («+» в библиотеке / инспекторе)               */}
      {/* ==================================================================== */}
      {editorEditGames.length > 0 && (
        <GameEditModal
          games={editorEditGames}
          onClose={() => setEditorEditIds(null)}
          onSaved={onEditorWriteGamelist}
          onAddLog={onAddLog}
        />
      )}

      {groupModal && groupModalData && (
        <CollectionModal
          mode={groupModalData.kind}
          title={groupModalData.title}
          members={groupModalData.members}
          selectedId={selectedGame?.id || ''}
          onPick={(id) => {
            handleSelectGame(id);
            setGroupModal(null);
          }}
          onClose={() => setGroupModal(null)}
          onRemove={(id) => {
            // Ручная группа — убрать из неё; автоматическая — вынуть игру из группы.
            // Manual group: remove from it; automatic group: take the game out.
            const row = enrichedGamesSource.find((g) => g.id === id);
            if (!row) return;
            const key = gameKeyOf(row);
            const isSeries = groupModalData.kind === 'series';
            const manual = isSeries ? row.manualSeries : row.manualCollection;
            const prefix = isSeries ? 'm:s:' : 'm:c:';
            if (manual && manual.startsWith(prefix)) removeFromManualGroup(manual.slice(prefix.length), [key]);
            else setDetached(isSeries ? 'series' : 'collection', [key], true);
          }}
          onOpenManager={() => {
            setGroupModal(null);
            setManualGroupsTab('groups');
          }}
          onExpand={
            previewTab === 'library'
              ? () => {
                  expandGroup(groupModal.id, groupModal.kind);
                  setGroupModal(null);
                }
              : undefined
          }
        />
      )}

      {addToGroupTargets.length > 0 && (
        <AddToGroupModal
          games={enrichedGamesSource}
          targets={addToGroupTargets}
          onClose={() => setAddToGroupIds(null)}
          onLog={onAddLog}
        />
      )}

      {manualGroupsTab && (
        <ManualGroupsModal
          games={enrichedGamesSource}
          checkedIds={Object.keys(checkedGameIds).filter((id) => checkedGameIds[id])}
          suggestions={groupSuggestions}
          initialTab={manualGroupsTab}
          onClose={() => setManualGroupsTab(null)}
          onLog={onAddLog}
        />
      )}

      <DonateModal open={donateOpen} onClose={() => setDonateOpen(false)} />
      {settingsOpen && (
        <SettingsModal onClose={() => setSettingsOpen(false)} onSaved={() => onSettingsSaved?.()} />
      )}

      <OperationScopeModal
        open={Boolean(scopeRequest)}
        operation={scopeRequest?.op || 'other'}
        rows={scopeRows}
        busy={activeRunning}
        extra={
          scopeRequest?.op === 'scrape' ? (
            <div className="space-y-4">
              <ScrapeSourcesPanel
                value={scrapeOpts.sources}
                onChange={(sources) => setScrapeOpts({ ...scrapeOpts, sources })}
                onOpenScreenScraper={() => {
                  setScopeRequest(null);
                  // Блок логина ScreenScraper — в «Инструментах». / The ScreenScraper login block is in Tools.
                  setPreviewTab('tools');
                  setToolsMode('library');
                  setOpenTool('screenscraper');
                }}
              />
              <div className="border-t border-slate-200 dark:border-slate-800" />
              <ScrapeOptionsPanel value={scrapeOpts} onChange={setScrapeOpts} />
            </div>
          ) : scopeRequest?.op === 'gameData' ? (
            <GameDataFormatPicker
              value={gameDataFormat}
              onChange={(f) => {
                setGameDataFormat(f);
                saveGameDataFormat(f);
              }}
            />
          ) : undefined
        }
        hasMedia={scopeRequest?.op === 'scrape' ? (row) => rowHasScrapeMedia(row as any, scrapeOpts.slots) : undefined}
        onClose={() => setScopeRequest(null)}
        onConfirm={(ids, scope) => {
          const req = scopeRequest;
          setScopeRequest(null);
          if (!req) return;
          if (req.op === 'scrape') saveScrapeOptions(scrapeOpts);
          markProcessed(req.op, ids);
          onAddLog?.(
            tf('scope.log', { op: t(`scope.op.${req.op}`), scope: describeScope(scope), count: ids.length })
          );
          req.run(ids);
        }}
      />

      {quickTestReq && (
        <QuickTestModal
          request={quickTestReq}
          onClose={() => setQuickTestReq(null)}
          onAddLog={onAddLog}
          onOpenBios={() => {
            setQuickTestReq(null);
            setEnvInitialSubTab('bios');
            setPreviewTab('env');
          }}
        />
      )}

      {launchIssue && (
        <GameLaunchIssueDialog
          issue={launchIssue}
          onClose={() => setLaunchIssue(null)}
          onOpenEmulators={() => {
            setLaunchIssue(null);
            setEnvInitialSubTab('emulators');
            setPreviewTab('env');
          }}
          onOpenBios={() => {
            setLaunchIssue(null);
            setEnvInitialSubTab('bios');
            setPreviewTab('env');
          }}
          onRunAnyway={() => void launchIssue.retry({ force: true })}
          onPickFile={() => void launchIssue.retry({ allowPick: true })}
        />
      )}

      {portLaunch && (
        <PortLaunchDialog
          target={portLaunch}
          isNative={!!isNativeDesktopHost}
          libraryPath={libraryDiskPath || effectiveLibraryPath}
          onClose={() => setPortLaunch(null)}
          onAddLog={onAddLog}
          onEmulatorPathSaved={(id, exe) =>
            onUpdateEmulatorConfig?.({ ...emulatorCustomPaths, [id]: exe }, starredEmulatorsByConsole)
          }
        />
      )}
      {portsTidy && portsTidyOpen && <PortsTidyModal api={portsTidy} onClose={() => setPortsTidyOpen(false)} />}
      {romDelete && deleteSnap && (
        <RomDeleteModal
          rows={deleteSnap.rows}
          allRows={deleteSnap.allRows}
          api={romDelete}
          onRemoveRows={removeRowsFromDatabases}
          onClose={() => setDeleteSnap(null)}
        />
      )}

      {addToBuildGame && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t('buildModal.title')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <strong className="text-slate-800 dark:text-slate-200">{addToBuildGame.title}</strong> ({addToBuildGame.consoleShort}) · {t('buildModal.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddToBuildGame(null)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addToBuildGame.isMultiDisc && addToBuildGame.discs && addToBuildGame.discs.length > 1 && (
              <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl px-3 py-2 text-xs text-indigo-900 dark:text-indigo-200 font-semibold">
                💿 {t('buildModal.discsNote')} ({addToBuildGame.discs.length})
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('buildModal.existing')} ({savedBuilds.length})
              </div>
              {savedBuilds.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center">
                  {t('buildModal.noExisting')}
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                  {savedBuilds.map((bld) => {
                    const alreadyIn = bld.items.some(
                      (it) =>
                        it.gameId === addToBuildGame.id ||
                        (it.consoleShort.toUpperCase() === addToBuildGame.consoleShort.toUpperCase() &&
                          buildSyncComparisonKey(it.title, it.cleanFile) ===
                            buildSyncComparisonKey(addToBuildGame.title, addToBuildGame.cleanFile))
                    );
                    return (
                      <div
                        key={bld.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {bld.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tf('lib.gamesCount', { count: bld.items.length })} · {bld.targetProfileName}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn}
                          onClick={() => handleAddGameToBuild(addToBuildGame, bld.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 transition ${
                            alreadyIn
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 cursor-default'
                              : 'bg-blue-600 cursor-pointer'
                          }`}
                        >
                          {alreadyIn ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{t('buildModal.alreadyAdded')}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>{t('buildModal.addBtn')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('buildModal.newTitle')}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newBuildNameInput}
                  onChange={(e) => setNewBuildNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newBuildNameInput.trim()) {
                      handleAddGameToBuild(addToBuildGame, null, newBuildNameInput);
                    }
                  }}
                  placeholder={t('buildModal.newPlaceholder')}
                  className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  disabled={!newBuildNameInput.trim()}
                  onClick={() => handleAddGameToBuild(addToBuildGame, null, newBuildNameInput)}
                  className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
                >
                  {t('buildModal.createAndAdd')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SEPARATE LOG MODAL WINDOW                                            */}
      {/* ==================================================================== */}
      {isLogModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl max-w-3xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <ScrollText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t('status.journalTitle')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ({logs.length})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyLogs}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLogs ? t('status.copied') : t('status.copy')}</span>
                </button>
                {onClearLogs && (
                  <button
                    onClick={onClearLogs}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('status.clear')}</span>
                  </button>
                )}
                <button
                  onClick={() => setIsLogModalOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-3 ${
                activeRunning
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-950 dark:text-blue-200'
                  : statusIsError
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 font-mono font-bold truncate">
                {activeRunning ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                ) : statusIsError ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <span className="truncate">
                  {activeRunning ? `⏳ (${activePct}%): ` : statusIsError ? '' : '✔ '}
                  {statusLineText}
                </span>
              </div>
            </div>

            {/* Фильтр «Ошибки»: раньше ошибки терялись среди сотен строк. / An "Errors" filter: errors used to get lost among hundreds of lines. */}
            <div className="flex items-center gap-2 text-xs">
              {(['all', 'errors'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setLogFilter(f)}
                  className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition ${
                    logFilter === f
                      ? f === 'errors'
                        ? 'bg-rose-600 text-white'
                        : 'bg-accent text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {f === 'all'
                    ? tf('journal.filter.all', { count: logs.length })
                    : tf('journal.filter.errors', { count: logErrorCount })}
                </button>
              ))}
            </div>

            <div className="font-mono text-xs text-slate-800 dark:text-slate-200 h-80 overflow-y-auto space-y-1.5 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 select-text">
              {visibleLogs.length === 0 ? (
                <div className="text-slate-400 py-8 text-center">
                  {logFilter === 'errors' ? t('journal.noErrors') : '—'}
                </div>
              ) : (
                visibleLogs.map(({ line, level }, idx) => (
                  <div
                    key={idx}
                    className={`leading-relaxed border-b border-slate-200/40 dark:border-slate-800/40 pb-1 ${
                      level === 'error'
                        ? 'text-rose-700 dark:text-rose-300 font-semibold'
                        : level === 'warn'
                        ? 'text-amber-700 dark:text-amber-300'
                        : ''
                    }`}
                  >
                    {line}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                onClick={() => setIsLogModalOpen(false)}
                className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                {t('status.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Library External Source Sync & Discrepancy Modal */}
      <SyncDiffModal
        isOpen={librarySyncModalOpen}
        mode="library_sync"
        onClose={() => setLibrarySyncModalOpen(false)}
        currentLibraryRows={gamesSource}
        onScanExternalSourceFolder={onScanExternalSourceForDiff}
        onApplyLibrarySync={handleApplyLibrarySyncEntries}
        onAddLog={onAddLog}
      />

      {/* «Упорядочить медиа» в фоне: окно и плашка прогресса живут вне вкладки «Инструменты».
          "Tidy media" in the background: the window and progress panel live outside the Tools tab. */}
      <MediaTidyRunPanel
        windowOpen={previewTab === 'tools' && openTool === 'extrasSort' && extrasMode === 'library'}
        onOpen={openLibraryOrder}
      />
    </div>
  );
};
