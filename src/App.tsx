import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  loadAppSettings,
  resolveDarkMode,
  subscribeAppSettings,
  updateAppSettings,
  type CatalogMode,
  type AppSettings,
  type LibraryViewMode,
} from './utils/appSettings';
import {
  bufferActionKind,
  countLibraryMatches,
  indexLibraryMatches,
  isSameRomContent,
  libraryMatchKey,
  resolveExistingPolicy,
  summarizeBufferActions,
  uniqueSiblingName,
  type BufferExistingPolicy,
} from './utils/bufferConflicts';
import { mergeSessionRowIntoDbRow } from './utils/sessionRowMerge';
import {
  AEGIS_ROOT_HANDLE_KEY,
  type ActiveStorageLayout,
  getActiveStorageLayout,
  isInsideActiveLayout,
  isOutsideLayoutRoms,
  isLayoutServiceDirName,
  layoutDir,
  libraryDbDirFor,
  mediaHomeFor,
  mediaMirrorDirFor,
  mediaSearchDirsFor,
  mediaWriteDirFor,
  openStorageLayout,
  pickerStartIn,
  resolvePickedFolder,
  romsRootFor,
  scanRootFor,
  setActiveStorageLayout,
  subscribeStorageLayout,
} from './core/storage';
import { buildLibraryFile, readLibraryFile, tidyLayoutRoot, writeLibraryFile } from './core/libraryFile';
import { applyNativeStatus, setLibraryFileLabel } from './core/dataLocation';
import {
  applyRelayout,
  catalogSegments,
  countPlanFiles,
  emptyRelayoutResult,
  findConsoleDirs,
  planRelayout,
  pruneEmptyWrappers,
  type RelayoutItem,
} from './utils/catalogLayout';
import { dirLocation, fileLocation } from './utils/fileLocation';
import {
  FolderOpen,
  Download,
  Sparkles,
  CheckCircle2,
  Copy,
  Trash2,
  Search,
  RefreshCw,
  Undo2,
  AlertTriangle,
  FileSpreadsheet,
  ShieldCheck,
  Film,
  Image as ImageIcon,
  Layers,
  Eye,
  X,
  FileSignature,
  FolderSearch,
  Archive,
  CheckSquare,
  Square,
  Info,
  Wrench,
  Database,
  Gamepad2,
  FolderInput,
  Share2,
  OctagonX,
  FileCode2,
  Sun,
  Moon,
  LayoutGrid,
  List,
  Table as TableIcon,
} from 'lucide-react';
import {
  emptyScrapeReport,
  mediaFetchUrl,
  missReasonOf,
  nextScrapeSteps,
  screenScraperItem,
  totalMissed,
  type ScrapeReport,
} from './utils/scrapeReport';
import { computeCRC32Hex } from './utils/crc32';
import { isBiosDirName, isInBiosDir, isKnownBiosFile } from './utils/biosFilter';
import {
  applyServiceCarry,
  buildExtraMediaIndex,
  carryExtraMedia,
  carryOneFile,
  carryRomMedia,
  emptyLooseResult,
  fileAlreadyPlaced,
  planServiceCarry,
  SERVICE_KINDS,
  type ExtraMediaIndex,
  type ServiceKind,
  type ServicePlanItem,
} from './utils/setupCarry';
import {
  addRomsToInventory,
  buildConsolesByDir,
  consoleForLooseFile,
  inventoryRows,
  inventorySourceFolder,
  EXTRA_MEDIA_KINDS,
  selectedExtraKinds,
  selectedMediaSlots,
  fileSizeOf,
  type CarryCategory,
} from './utils/sourceInventory';
import { groupByDirHandle } from './utils/dirGroups';
import { copyFileHandle } from './utils/diskFile';
import { romanToArabicInKey, stripDiscWords } from './utils/titleAliases';
import { describeAppError } from './utils/logLevel';
import {
  LEADING_NUM_REGEX,
  PURE_NUMBERED_ROM_REGEX,
  PREFIXED_SEQ_ROM_REGEX,
  isJamesBond007Game,
  stripLeadingIndexExcept007,
  isNumberedRomFilename,
  prettifyBinaryHeaderTitle,
  extractCleanTitle,
  canBuildNameFromTitle,
  isNumericTitleWithTags,
  isPlausibleTitleText,
  stripFileExtension,
} from './utils/romTitle';
import {
  fetchDatStatus,
  fetchLibretroDats,
  lookupTitlesByHash,
  systemsWithoutDat,
  syncDatsWithLayout,
  type DatMatch,
} from './utils/datHashLookup';
import {
  isReadableTitle,
  isScrapeMatched,
  mergeScrapedUrls,
  planScrapeStart,
  slotsToDownload,
  type MediaSlot,
} from './utils/scrapePlan';
import {
  defaultScrapeOptions,
  fetchScrapeMisses,
  loadScrapeOptions,
  needsScrape,
  saveScrapeMisses,
  skipKnownMiss,
  type ScrapeMiss,
  type ScrapeOptions,
} from './utils/scrapeOptions';
import { fetchSsQuota, LOCAL_MEDIA_HANDLE_KEY, ssStateOf } from './components/ScrapeSourcesPanel';
import type { ExtrasSortHost } from './components/ExtrasSortPanel';
import { dirLabel } from './utils/extrasSort';
import { planSources, type ScrapeSourceId, type SourceStatus } from './utils/scrapeSources';
import {
  buildLocalConsoleIndex,
  findConsoleDir,
  lookupLocalMedia,
  readLocalMedia,
  type LocalConsoleIndex,
  type LocalMediaEntry,
  type LocalSlots,
} from './utils/localMediaIndex';
import { emptyWriteStats, neededSlots, recordRomWrite, usefulSlots, type WriteFail } from './utils/scrapeWriteStats';
import {
  isManualFile,
  isNonCoverDir,
  ManualIndex,
  manualStem,
  MEDIA_CONTAINER_DIRS,
  renameRomMediaInContainers,
} from './utils/skraperMedia';
import { isNonCoverMediaFile, listGameMediaInDir, type GameMediaKind } from './utils/gameMediaKinds';
import type { GameMediaItem } from './components/GameMediaGallery';
import {
  findGamelistEntry,
  indexGamelistEntries,
  normalizeGamelistPath,
  parseGamelistEntries,
  relativeFileExists,
  unescapeXml,
  type GamelistEntry,
} from './utils/gamelistXml';
import {
  exportManualEdits,
  getGamelistOriginal,
  getManualEdit,
  importManualEdits,
  manualEditKey,
  rememberGamelistOriginal,
  type ManualEdit,
} from './utils/manualEdits';
import { exportManualGroups, importManualGroups } from './utils/manualGroups';
import {
  ConsoleSteamTabs,
  type PersistentDbState,
  type PersistentRomRecord,
} from './components/ConsoleSteamTabs';
import { EXTENDED_CONSOLE_CATALOG, inferGenreAndYear } from './data/consoleSteamCatalog';
import { FACTORY_NUMBER_TO_TITLE_MAP } from './data/r36sFactoryGamelistMap';
import {
  XmlMappingModal,
  extractCoreNumberKey,
  type SelectableXmlMapping,
} from './components/XmlMappingModal';
import {
  FigmaConceptStudio,
  type FigmaConceptId,
  type MultiDiscEntry,
  type UnifiedGameRow,
} from './components/FigmaConceptStudio';
import type { MediaVersionsView } from './components/MediaVersionsPanel';
import { APP_VERSION } from './version';
import type {
  BufferRomPreviewItem,
  FilenameConstructorConfig,
} from './types/aegis';
import {
  formatRomFilenameByConfig,
  formatRomStemByConfig,
  loadFilenameConstructorConfig,
  normalizeDiskOutputExt,
  normalizeRegionTag,
  saveFilenameConstructorConfig,
  FILENAME_CONSTRUCTOR_PRESETS,
} from './utils/filenameConstructor';
import {
  SetupWizard,
  SetupRunPanel,
  SETUP_DONE_STORAGE_KEY,
  INSTALL_MODE_STORAGE_KEY,
  type SetupFolderKind,
  type SetupWizardResult,
  type SetupPickResult,
  type SetupRunState,
  type SetupStage,
  type TourTarget,
} from './components/SetupWizard';
import {
  buildDiscTargetFilename,
  buildMultiDiscFolderName,
  extractDiscNumberAndBaseTitle,
  generateM3uPlaylistText,
  parseM3uPlaylistLines,
} from './utils/multiDiscEngine';
import {
  saveDirectoryHandle,
  loadDirectoryHandleRecord,
  listAllSavedDirectoryHandles,
  findSavedHandleMatchingPath,
  listLegacyBrowserFolderNames,
  checkOrRequestHandlePermission,
  collectLocalMediaFromHandle,
  lookupMediaKinds,
  type StoredDirHandleRecord,
  isDeadOrLocalBlobUrl,
} from './utils/persistentHandles';
import {
  auditRomMediaOnDisk,
  isFetchedMediaPayloadValid,
  MIN_SCREENSHOT_BYTES,
  type FolderMediaSignatureStats,
  type RomMediaAuditResult,
} from './utils/mediaPlaceholderDetector';
import { useI18n, tStatic, tfStatic, getActiveLocale } from './i18n/translations';
import {
  HACKROMS_DIR,
  PATCH_DIR,
  describeRomMod,
  detectRomMod,
  isInPatchFolder,
  isModded,
  linkPatchesToRom,
  needsFullCrcForPatches,
  modTag,
  refineModWithDat,
  type PatchFileRef,
  type RomModInfo,
} from './utils/romHacks';
import { computeRomCrc } from './utils/patchRunner';
import { isPatchFileName, readPatchInfo } from './utils/romPatcher';
import { runRomCheck, type ChdVerifyAnswer, type NamedBlob, type RomCheckAction, type RomCheckReport, type RomCheckTarget } from './utils/romCheck';
import { runPool } from './utils/runPool';
import { nativePathOf, nativeReadUrl, isNativeFsEnabled, getScanFile, isNativeNetworkError, nativeScanCrc } from './utils/nativeFs';
import {
  COPIES_DIR,
  companionNewName,
  extOf,
  listPreparedCopies,
  mediaTargetFor,
  removePreparedCopy,
  removeRelFile,
  renamePreparedCopies,
  renameRomInDir,
  sanitizeFileStem,
  stemOf,
  writeMediaFile,
  type PreparedCopy,
  type RomActionResult,
  type RomActionsApi,
  type RomMediaAddResult,
  type RomMediaFile,
  type RomRowActionResult,
} from './utils/romActions';
import { describeFormatConversion } from './utils/buildsAndConverterEngine';
import { makeCartridgeCopy } from './utils/romCopyTargets';
import { filesToDelete, planFixes, runFix, type FixOutcome } from './utils/romCheckActions';
import {
  categoryOf,
  collectGameFiles,
  dirOfRel,
  fileKey,
  filesToRemove,
  formatBytes,
  indexRemainingRows,
  normRel,
  protectFolderSiblings,
  removeIfEmpty,
  runDelete,
  splitShared,
  type DeleteCategory,
  type DeleteFile,
  type DeletePlan,
  type RomDeleteApi,
  type RomDeleteRunSummary,
} from './utils/romDelete';
import { locateRomFile, nativeDirPath, type LocatedRom } from './utils/romLocate';
import { BIOS_HANDLE_KEY, loadBiosScanCache } from './utils/biosScan';
import { buildBiosReport } from './utils/biosCheck';
import { BIOS_GUIDE } from './data/bios/biosGuide';
import { carryRomSaves, countSavesForRom, looksLikeSaveFile, romStem } from './utils/saveFiles';
import {
  carryMediaVersions,
  loadManifest as loadMediaVersionsManifest,
  nameFromMediaUrl,
  offerMediaVersion,
  readVersionFile as readMediaVersionFile,
  saveManifest as saveMediaVersionsManifest,
  selectMediaVersion,
  systemFromMediaUrl,
  VERSION_SLOTS,
  type MediaVersionsManifest,
  type RomContext as MediaRomContext,
  type VersionSlot,
  type VersionSource,
} from './utils/mediaVersions';
import {
  MEDIA_KINDS,
  classifyMediaUrl,
  preferredCoverUrl,
  readImageSize,
  stripBlobMedia,
  type MediaKind,
  type MediaSet,
} from './utils/mediaKinds';
import { ScanMediaIndex } from './utils/scanMediaIndex';
import { HackMoveModal, type HackMoveCandidate } from './components/HackMoveModal';
import { SdRepairPlanModal, type SdRepairSelection } from './components/SdRepairPlanModal';
import { FileOpsPlanModal, type FileOpsPlanChoice } from './components/FileOpsPlanModal';
import {
  DUP_BACKUP_DIR,
  JUNK_BACKUP_DIR,
  moveKind,
  resolveKeptPath,
  type FilePlan,
  type FilePlanFollowUp,
  type FilePlanItem,
} from './utils/filePlan';
import { ThemeDownloadModal } from './components/ThemeDownloadModal';
import {
  applySdRepairPlan,
  buildSdRepairCmd,
  buildSdRepairPlan,
  getSdFirmwareProfile,
  handleSdWriter,
  sdSystemFolderNames,
  summarizeSdPlan,
  type SdRepairFirmwareId,
  type SdRepairPlan,
} from './utils/sdLayout';
import { startToolsDirSync } from './utils/toolsDir';
import { findBlockingTask, taskLabelKey, type RunningTask, type TaskKind } from './utils/taskConflicts';

// Вид задачи для операций из Studio через runWithSessionRoms (taskConflicts.ts).
// Task kind of Studio operations run through runWithSessionRoms (taskConflicts.ts).
const SESSION_OP_KIND: Record<string, TaskKind> = {
  handleRun1G1R: 'organize',
  handleGroupMultiDiscFolders: 'organize',
  handleOnlineRenameRoms: 'rename',
  handleScanPhantomFolders: 'checkRoms',
  handleMassDeleteRoms: 'organize',
  handleMassMoveRoms: 'organize',
  handleEditorWriteGamelist: 'organize',
  handleEditorScrapeMedia: 'scrape',
  handleMassSplitRoms: 'organize',
};

interface ConsoleMeta {
  code: string;
  displayName: string;
  generationFolder: string;
  generationShort: string;
  libretroSystem: string;
  archiveVideoId: string;
}

const CONSOLE_CATALOG: Record<string, ConsoleMeta> = {
  nes: {
    code: 'nes',
    displayName: 'Nintendo NES / Dendy',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Nintendo - Nintendo Entertainment System',
    archiveVideoId: 'nessnaps',
  },
  famicom: {
    code: 'famicom',
    displayName: 'Nintendo Famicom',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Nintendo - Nintendo Entertainment System',
    archiveVideoId: 'NintendoFamicomVideoSnaps',
  },
  fds: {
    code: 'fds',
    displayName: 'Famicom Disk System',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Nintendo - Family Computer Disk System',
    archiveVideoId: 'nessnaps',
  },
  mastersystem: {
    code: 'mastersystem',
    displayName: 'Sega Master System',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Sega - Master System - Mark III',
    archiveVideoId: 'mastersystemsnaps',
  },
  atari2600: {
    code: 'atari2600',
    displayName: 'Atari 2600',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Atari - 2600',
    archiveVideoId: 'atari7800snaps',
  },
  atari7800: {
    code: 'atari7800',
    displayName: 'Atari 7800',
    generationFolder: '1_8bit (NES, Famicom, MasterSystem, Atari)',
    generationShort: '8-bit',
    libretroSystem: 'Atari - 7800',
    archiveVideoId: 'atari7800snaps',
  },
  snes: {
    code: 'snes',
    displayName: 'Super Nintendo (SNES / SFC)',
    generationFolder: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
    generationShort: '16-bit',
    libretroSystem: 'Nintendo - Super Nintendo Entertainment System',
    archiveVideoId: 'snapssnaps',
  },
  genesis: {
    code: 'genesis',
    displayName: 'Sega Mega Drive / Genesis',
    generationFolder: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
    generationShort: '16-bit',
    libretroSystem: 'Sega - Mega Drive - Genesis',
    archiveVideoId: 'genesissnaps',
  },
  pcengine: {
    code: 'pcengine',
    displayName: 'NEC PC Engine / TurboGrafx-16',
    generationFolder: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
    generationShort: '16-bit',
    libretroSystem: 'NEC - PC Engine - TurboGrafx 16',
    archiveVideoId: 'pcenginesnaps',
  },
  sega32x: {
    code: 'sega32x',
    displayName: 'Sega 32X',
    generationFolder: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
    generationShort: '16-bit',
    libretroSystem: 'Sega - 32X',
    archiveVideoId: '32xsnaps',
  },
  arcade: {
    code: 'arcade',
    displayName: 'Arcade / FBNeo / NeoGeo',
    generationFolder: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
    generationShort: '16-bit',
    libretroSystem: 'FBNeo - Arcade Games',
    archiveVideoId: 'neogeosnaps_202302',
  },
  gb: {
    code: 'gb',
    displayName: 'Nintendo Game Boy',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Nintendo - Game Boy',
    archiveVideoId: 'gbcsnaps',
  },
  gbc: {
    code: 'gbc',
    displayName: 'Nintendo Game Boy Color',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Nintendo - Game Boy Color',
    archiveVideoId: 'gbcsnaps',
  },
  gba: {
    code: 'gba',
    displayName: 'Nintendo Game Boy Advance',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Nintendo - Game Boy Advance',
    archiveVideoId: 'gbasnaps',
  },
  nds: {
    code: 'nds',
    displayName: 'Nintendo DS',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Nintendo - Nintendo DS',
    archiveVideoId: 'gbasnaps',
  },
  psp: {
    code: 'psp',
    displayName: 'Sony PlayStation Portable (PSP)',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Sony - PlayStation Portable',
    archiveVideoId: 'SonyPSPVideoSnaps',
  },
  gamegear: {
    code: 'gamegear',
    displayName: 'Sega Game Gear',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Sega - Game Gear',
    archiveVideoId: 'gamegearsnaps',
  },
  lynx: {
    code: 'lynx',
    displayName: 'Atari Lynx',
    generationFolder: '3_Portable (GB, GBC, GBA, NDS, PSP, GameGear)',
    generationShort: 'Handheld',
    libretroSystem: 'Atari - Lynx',
    archiveVideoId: 'atari7800snaps',
  },
  psx: {
    code: 'psx',
    displayName: 'Sony PlayStation 1',
    generationFolder: '4_32_64bit_3D (PlayStation 1, Nintendo 64)',
    generationShort: '32/64-bit 3D',
    libretroSystem: 'Sony - PlayStation',
    archiveVideoId: 'SonyPlaystationVideoSnaps',
  },
  n64: {
    code: 'n64',
    displayName: 'Nintendo 64',
    generationFolder: '4_32_64bit_3D (PlayStation 1, Nintendo 64)',
    generationShort: '32/64-bit 3D',
    libretroSystem: 'Nintendo - Nintendo 64',
    archiveVideoId: 'n64snaps',
  },
  dreamcast: {
    code: 'dreamcast',
    displayName: 'Sega Dreamcast',
    generationFolder: '5_128bit_6thGen (PS2, Dreamcast, GameCube, Xbox)',
    generationShort: '128-bit 3D',
    libretroSystem: 'Sega - Dreamcast',
    archiveVideoId: 'dreamcastsnaps',
  },
  ps2: {
    code: 'ps2',
    displayName: 'Sony PlayStation 2',
    generationFolder: '5_128bit_6thGen (PS2, Dreamcast, GameCube, Xbox)',
    generationShort: '128-bit 3D',
    libretroSystem: 'Sony - PlayStation 2',
    archiveVideoId: 'SonyPlaystation2VideoSnaps',
  },
  gc: {
    code: 'gc',
    displayName: 'Nintendo GameCube',
    generationFolder: '5_128bit_6thGen (PS2, Dreamcast, GameCube, Xbox)',
    generationShort: '128-bit 3D',
    libretroSystem: 'Nintendo - GameCube',
    archiveVideoId: 'gamecubesnaps',
  },
  xbox: {
    code: 'xbox',
    displayName: 'Microsoft Xbox (Original / 360)',
    generationFolder: '5_128bit_6thGen (PS2, Dreamcast, GameCube, Xbox)',
    generationShort: '128-bit 3D',
    libretroSystem: 'Microsoft - Xbox',
    archiveVideoId: 'xboxsnaps',
  },
  wii: {
    code: 'wii',
    displayName: 'Nintendo Wii',
    generationFolder: '6_HD_Modern (PS3, Switch, Wii)',
    generationShort: 'HD / Modern',
    libretroSystem: 'Nintendo - Wii',
    archiveVideoId: 'wiisnaps',
  },
  ps3: {
    code: 'ps3',
    displayName: 'Sony PlayStation 3 (CFW / HEN / RPCS3)',
    generationFolder: '6_HD_Modern (PS3, Switch, Wii)',
    generationShort: 'HD / Modern',
    libretroSystem: 'Sony - PlayStation 3',
    archiveVideoId: 'ps3snaps',
  },
  switch: {
    code: 'switch',
    displayName: 'Nintendo Switch (Atmosphere / Ryujinx)',
    generationFolder: '6_HD_Modern (PS3, Switch, Wii)',
    generationShort: 'HD / Modern',
    libretroSystem: 'Nintendo - Switch',
    archiveVideoId: 'switchsnaps',
  },
  ports: {
    code: 'ports',
    displayName: 'PortMaster (PC / Linux Ports)',
    generationFolder: '7_PortMaster (PC_Linux Ports)',
    generationShort: '32/64-bit 3D',
    libretroSystem: 'DOOM',
    archiveVideoId: 'dosboxsnaps',
  },
};

const EXT_TO_DEFAULT_CONSOLE: Record<string, string> = {
  '.sfc': 'snes',
  '.smc': 'snes',
  '.fig': 'snes',
  '.swc': 'snes',
  '.nes': 'nes',
  '.unf': 'nes',
  '.fds': 'fds',
  '.md': 'genesis',
  '.gen': 'genesis',
  '.smd': 'genesis',
  '.bin': 'psx',
  '.32x': 'sega32x',
  '.sms': 'mastersystem',
  '.gg': 'gamegear',
  '.gba': 'gba',
  '.agb': 'gba',
  '.gb': 'gb',
  '.gbc': 'gbc',
  '.z64': 'n64',
  '.n64': 'n64',
  '.v64': 'n64',
  '.nds': 'nds',
  '.iso': 'psx',
  '.cue': 'psx',
  '.img': 'psx',
  '.ccd': 'psx',
  '.sub': 'psx',
  '.mdf': 'psx',
  '.mds': 'psx',
  '.toc': 'psx',
  '.m3u': 'psx',
  '.chd': 'psx',
  '.pbp': 'psx',
  '.cso': 'psp',
  '.pce': 'pcengine',
  '.sgx': 'pcengine',
  '.a26': 'atari2600',
  '.a78': 'atari7800',
  '.lnx': 'lynx',
  '.zip': 'arcade',
  '.gdi': 'dreamcast',
  '.cdi': 'dreamcast',
  '.rvz': 'gc',
  '.gcm': 'gc',
  '.wbfs': 'wii',
  '.xiso': 'xbox',
  '.pkg': 'ps3',
  '.nsp': 'switch',
  '.xci': 'switch',
  '.nsz': 'switch',
};

const PS1_SERIAL_DICTIONARY: Record<string, string> = {
  'SCUS-94163': 'Final Fantasy VII',
  'SCUS-94164': 'Final Fantasy VII (Disc 2)',
  'SCUS-94165': 'Final Fantasy VII (Disc 3)',
  'SLUS-00892': 'Final Fantasy VIII',
  'SLUS-01251': 'Final Fantasy IX',
  'SLUS-00594': 'Metal Gear Solid',
  'SLUS-00776': 'Metal Gear Solid (Disc 2)',
  'SLUS-00067': 'Castlevania - Symphony of the Night',
  'SCUS-94228': 'Spyro the Dragon',
  'SCUS-94425': 'Spyro 2 - Riptos Rage!',
  'SCUS-94467': 'Spyro - Year of the Dragon',
  'SCUS-94900': 'Crash Bandicoot',
  'SCUS-94154': 'Crash Bandicoot 2 - Cortex Strikes Back',
  'SCUS-94244': 'Crash Bandicoot - Warped',
  'SCUS-94426': 'Crash Team Racing',
  'SCUS-94571': 'Crash Bash',
  'SLUS-00402': 'Tekken 3',
  'SLUS-00213': 'Tekken 2',
  'SLUS-00006': 'Tekken',
  'SLUS-00748': 'Resident Evil 2',
  'SLUS-00923': 'Resident Evil 3 - Nemesis',
  'SLUS-00170': 'Resident Evil',
  'SLUS-00707': 'Silent Hill',
  'SCUS-94194': 'Gran Turismo',
  'SCUS-94455': 'Gran Turismo 2 (Arcade Mode)',
  'SCUS-94488': 'Gran Turismo 2 (Simulation Mode)',
  'SLUS-00869': 'Tony Hawks Pro Skater',
  'SLUS-01066': 'Tony Hawks Pro Skater 2',
  'SLUS-01419': 'Tony Hawks Pro Skater 3',
  'SLUS-00339': 'Tomb Raider',
  'SLUS-00437': 'Tomb Raider II',
  'SLUS-00691': 'Tomb Raider III',
  'SLUS-00724': 'Dino Crisis',
  'SLUS-01279': 'Dino Crisis 2',
  'SLUS-00662': 'Parasite Eve',
  'SLUS-01042': 'Parasite Eve II',
  'SLUS-01041': 'Chrono Cross',
  'SLUS-00664': 'Xenogears',
  'SLUS-00958': 'Vagrant Story',
  'SCUS-94491': 'The Legend of Dragoon',
  'SCUS-94240': 'MediEvil',
  'SCUS-94564': 'MediEvil II',
  'SLUS-00611': 'Driver',
  'SLUS-01161': 'Driver 2',
  'SCUS-94249': 'Twisted Metal 2',
  'SCUS-94304': 'Twisted Metal III',
  'SCUS-94560': 'Twisted Metal 4',
  'SCUS-94248': 'Syphon Filter',
  'SCUS-94451': 'Syphon Filter 2',
  'SCUS-94640': 'Syphon Filter 3',
  'SLUS-01115': 'Spider-Man',
  'SLUS-01378': 'Spider-Man 2 - Enter Electro',
  'SLUS-00705': 'Pepsiman',
  'SLPS-01762': 'Pepsiman',
  'SLUS-00845': 'Mortal Kombat 4',
  'SLUS-00330': 'Mortal Kombat Trilogy',
  'SLUS-00779': 'Vigilante 8',
  'SLUS-00988': 'Vigilante 8 - 2nd Offense',
  'SLUS-00615': 'Need for Speed III - Hot Pursuit',
  'SLUS-00826': 'Need for Speed - High Stakes',
  'SLUS-01104': 'Need for Speed - Porsche Unleashed',
  'SLUS-01031': 'Medal of Honor',
  'SLUS-01270': 'Medal of Honor - Underground',
  'SLUS-00551': 'Diablo',
  'SLUS-00782': 'Legacy of Kain - Soul Reaver',
  'SLUS-00014': 'Rayman',
  'SLUS-01235': 'Rayman 2 - The Great Escape',
  'SLUS-00561': 'Mega Man X4',
  'SLUS-01334': 'Mega Man X5',
  'SLUS-01395': 'Mega Man X6',
  'SLUS-00453': 'Mega Man 8',
  'SLUS-00603': 'Mega Man Legends',
  'SLUS-01140': 'Mega Man Legends 2',
  'SLUS-00975': 'Jackie Chan Stuntmaster',
  'SLUS-01176': 'WWE SmackDown! 2 - Know Your Role',
  'SLUS-00765': 'Quake II',
  'SLUS-00077': 'Doom',
  'SLUS-00922': 'Fighting Force',
  'SLUS-00665': 'Hogs of War',
  'SLUS-00886': 'Worms Armageddon',
  'SLUS-01441': 'Worms World Party',
  'SLUS-00972': '007 - Tomorrow Never Dies',
  'SLUS-01207': '007 - The World Is Not Enough',
  'SLUS-01300': '007 Racing',
  'SLES-02512': '007 - Tomorrow Never Dies',
  'SLES-03134': '007 - The World Is Not Enough',
  'SLES-03363': '007 Racing',
  'SCES-00344': 'Crash Bandicoot',
  'SCES-00967': 'Crash Bandicoot 2 - Cortex Strikes Back',
  'SCES-01420': 'Crash Bandicoot 3 - Warped',
  'SCES-02105': 'Crash Team Racing',
  'SCES-02834': 'Crash Bash',
  'SCES-01430': 'Spyro the Dragon',
  'SCES-02104': 'Spyro 2 - Gateway to Glimmer',
  'SCES-02835': 'Spyro - Year of the Dragon',
  'SCES-01237': 'Tekken 3',
  'SCES-00255': 'Tekken 2',
  'SCES-00005': 'Tekken',
  'SCES-00867': 'Final Fantasy VII',
  'SLES-01880': 'Final Fantasy VIII',
  'SLES-02965': 'Final Fantasy IX',
  'SLES-01370': 'Metal Gear Solid',
  'SLES-00524': 'Castlevania - Symphony of the Night',
  'SLES-00972': 'Resident Evil 2',
  'SLES-02529': 'Resident Evil 3 - Nemesis',
  'SLES-01514': 'Silent Hill',
  'SCES-00984': 'Gran Turismo',
  'SCES-02380': 'Gran Turismo 2',
  'SLES-02055': 'Tony Hawks Pro Skater',
  'SLES-02908': 'Tony Hawks Pro Skater 2',
  'SLES-03645': 'Tony Hawks Pro Skater 3',
  'SLES-01816': 'Driver',
  'SLES-02993': 'Driver 2',
  'SCES-01910': 'Syphon Filter',
  'SCES-02612': 'Syphon Filter 2',
  'SCES-03692': 'Syphon Filter 3',
  'SCES-01492': 'MediEvil',
  'SCES-02544': 'MediEvil 2',
  'SLES-01906': 'Dino Crisis',
  'SLES-03221': 'Dino Crisis 2',
  'SLES-02830': 'Medal of Honor',
  'SLES-03185': 'Medal of Honor - Underground',
  'SLES-01404': 'Diablo',
  'SLES-02389': 'Hogs of War',
  'SLES-01919': 'Worms Armageddon',
  'SLES-03804': 'Worms World Party',
};

// Откуда взято название рома (показывается в карточке игры и журнале).
type TitleSource =
  | 'gamelist'
  | 'factory'
  | 'header'
  | 'filename'
  | 'index-strip'
  | 'libretro-exact'
  | 'libretro-fuzzy'
  | 'screenscraper'
  | 'dat-nointro'
  | 'dat-redump'
  | 'dat';

interface ScannedRomFile {
  id: string;
  relativePath: string;
  sourceSubfolder: string;
  fileName: string;
  cleanTitle: string;
  extractedInternalTitle: string;
  isNumberedName: boolean;
  comparisonKey: string;
  canonicalName: string;
  extension: string;
  consoleCode: string;
  generationFolder: string;
  generationShort: string;
  fileSize: number;
  crc32: string;
  headerlessCrc32: string;
  region: string;
  isRussian: boolean;
  isFromTopFolder: boolean;
  revision: string;
  status: 'verified' | 'duplicate_clone' | 'junk_bad_dump';
  is1G1RWinner: boolean;
  reason: string;
  // Чей дубль (id оставленного рома): к нему 1G1R переносит сохранения. / Kept ROM id for duplicates.
  keptId?: string;
  // Сколько видов сохранений лежит рядом (скан). / How many save kinds sit next to it (scan).
  saveCount?: number;
  scrapedBoxArtUrl?: string;
  scrapedSnapUrl?: string;
  scrapedMarqueeUrl?: string;
  scrapedVideoUrl?: string;
  // Локальные картинки по видам (blob:), см. utils/mediaKinds.ts. / Local images by kind (blob:).
  localMedia?: MediaSet;
  // Мануал (PDF): файл сеанса и путь от папки скана (utils/skraperMedia.ts).
  // Manual (PDF): the session file and its path from the scan folder (utils/skraperMedia.ts).
  manualFile?: File;
  manualRel?: string;
  mediaStatus: string;
  discNumber?: number | null;
  discCount?: number;
  isMultiDisc?: boolean;
  multiDiscFolderName?: string;
  m3uFileName?: string;
  discs?: ScannedRomFile[];
  fileObj?: File;
  companionFiles?: File[];
  cueText?: string;
  parentHandle?: any;
  targetDirHandle?: any;
  titleSource?: TitleSource;
  // Почему настоящее название не найдено (пусто, если найдено).
  titleNote?: string;
  // Запись базы, из которой взят ром без скана (поля, которых нет у рома, берутся из неё).
  // The database record this ROM came from without a scan (fields a ROM lacks are kept from it).
  dbRow?: UnifiedGameRow;
  // Хак, перевод или пропатченный ром (см. utils/romHacks.ts).
  // Hack, translation or patched ROM (see utils/romHacks.ts).
  mod?: RomModInfo;
}

// Ключ ручной правки для рома: тот же, что у строки библиотеки (консоль + CRC без заголовка).
// Manual edit key for a ROM: same as for its library row (console + headerless CRC).
// Вид библиотеки из настроек → внутренний id раскладки. / Library view from settings → internal layout id.
function conceptForViewMode(mode: LibraryViewMode): FigmaConceptId {
  return mode === 'compact' ? 'concept_b_split' : mode === 'editor' ? 'concept_c_workbench' : 'concept_a_sidebar';
}

function romManualEditKey(r: { id: string; consoleCode: string; headerlessCrc32: string }): string {
  return manualEditKey({ id: r.id, consoleShort: r.consoleCode.toUpperCase(), crc32: r.headerlessCrc32 });
}

interface PhantomFolderCandidate {
  id: string;
  relPath: string;
  folderName: string;
  parentConsole: string;
  categoryReason: string;
  fileCount: number;
  totalSizeBytes: number;
  checked: boolean;
  parentDirHandle?: any;
}

interface UndoAction {
  fromDirHandle: any;
  fromName: string;
  toDirHandle: any;
  toName: string;
  fileData: ArrayBuffer;
}

const REGION_REGEX =
  /\((USA|Europe|Japan|World|Russia|Rus|Ru|Germany|France|Spain|Italy|Australia|Asia|Korea|Brazil|China|En,Fr,De|En,Ja|U|E|J|W|UE|JU)\)/i;
const RUS_TAG_REGEX =
  /(\[rus\]|\(rus\)|\(ru\)|\[r-rus\]|\[russian\]|\(russian\)|_rus\b|\.rus\b|\brus\b|рус)/i;
const REVISION_REGEX = /\((Rev\s*[0-9A-Z]+|v[0-9]+\.[0-9]+|Alt\s*[0-9]*)\)/i;
// [h] (хак) и [t] (трейнер) — не мусор: их распознаёт utils/romHacks.ts.
// [h] (hack) and [t] (trainer) are not junk: utils/romHacks.ts handles them.
const JUNK_REGEX =
  /\[(b[0-9]*|p[0-9]*|o[0-9]*)\]|\((Pirate|Bootleg|Corrupt|Bad)\)/i;
const PS1_SERIAL_REGEX =
  /\b(SLUS|SCUS|SLES|SCES|SLPS|SLPM|SCPS|PAPX|PCPX|LSP|SIPS|ESPM)[_.\-\s]?(\d{3})[_.\-\s]?(\d{2})\b/i;

const NOISE_WORDS = new Set([
  'the',
  'and',
  'version',
  'edition',
  'rus',
  'russian',
  'ru',
  'eng',
  'english',
  'usa',
  'eur',
  'europe',
  'japan',
  'jpn',
  'world',
  'rev',
  'v1',
  'v2',
  'top',
  'top100',
  'рус',
  'русская',
  'версия',
  'перевод',
]);

const OFFICIAL_R36S_MEDIA_DIRS = new Set(['images', 'marquees', 'videos']);

// Защищённые системные и консольные папки флешки R36S (EASYROMS), удаление которых ломает монтирование ArkOS / DarkOS
// Плюс системные папки всех прошивок из профилей починки флешки.
// Plus the system folders of every firmware from the card repair profiles.
const SD_SYSTEM_FOLDER_NAMES = sdSystemFolderNames();

const PROTECTED_R36S_DIRS = new Set([
  'bios',
  'tools',
  'themes',
  'ports',
  'launchimages',
  'bgmusic',
  'backup',
  'saves',
  'savestates',
  'screenshots',
  'movies',
  'music',
  'easyroms',
  'roms',
  'roms2',
  'anbernic',
  'arkos',
  'darkos',
  'emuelec',
  'retroarch',
  'gamedata',
  'nes',
  'famicom',
  'fds',
  'snes',
  'sfc',
  'gb',
  'gbc',
  'gba',
  'nds',
  'n64',
  'megadrive',
  'genesis',
  'mastersystem',
  'gamegear',
  'sega32x',
  'segacd',
  'dreamcast',
  'saturn',
  'psx',
  'ps1',
  'psp',
  'pcengine',
  'pce',
  'arcade',
  'mame',
  'fbneo',
  'neogeo',
  'cps1',
  'cps2',
  'cps3',
  'atari2600',
  'atari5200',
  'atari7800',
  'lynx',
  'pico8',
  'tic80',
  'scummvm',
  'dos',
  'openbor',
  'solarus',
  'easyrpg',
]);

const PHANTOM_MEDIA_DIR_KEYS: Record<string, Parameters<typeof tStatic>[0]> = {
  download_images: 'app.phan.dirDesc.download_images',
  downloaded_images: 'app.phan.dirDesc.downloaded_images',
  downloaded_media: 'app.phan.dirDesc.downloaded_media',
  boxart: 'app.phan.dirDesc.boxart',
  snaps: 'app.phan.dirDesc.snaps',
  snap: 'app.phan.dirDesc.snaps',
  wheels: 'app.phan.dirDesc.wheels',
  wheel: 'app.phan.dirDesc.wheels',
  titles: 'app.phan.dirDesc.titles',
  covers: 'app.phan.dirDesc.covers',
  mix: 'app.phan.dirDesc.mix',
  miximages: 'app.phan.dirDesc.mix',
  fanart: 'app.phan.dirDesc.fanart',
  manuals: 'app.phan.dirDesc.manuals',
  carts: 'app.phan.dirDesc.carts',
  '3dboxes': 'app.phan.dirDesc.3dboxes',
};

function markSequentialNumberedRoms(items: ScannedRomFile[]): ScannedRomFile[] {
  const numsByDir = new Map<string, Set<number>>();
  for (const r of items) {
    const base = r.fileName.replace(/\.[^/.]+$/, '').trim();
    let numStr = '';
    const m1 = base.match(PURE_NUMBERED_ROM_REGEX);
    if (m1 && m1[1]) {
      numStr = m1[1];
    } else {
      const m2 = base.match(PREFIXED_SEQ_ROM_REGEX);
      if (m2 && m2[1]) {
        const rawLead = base.match(LEADING_NUM_REGEX);
        if (!(rawLead && rawLead[1] === '007' && isJamesBond007Game(base))) {
          numStr = m2[1];
        }
      }
    }
    if (numStr) {
      const n = parseInt(numStr, 10);
      if (!Number.isNaN(n) && n >= 0 && n <= 999999999) {
        const set = numsByDir.get(r.sourceSubfolder) || new Set<number>();
        set.add(n);
        numsByDir.set(r.sourceSubfolder, set);
      }
    }
  }

  const sequentialDirs = new Set<string>();
  for (const [dir, set] of numsByDir.entries()) {
    const sorted = Array.from(set).sort((a, b) => a - b);
    if (sorted.length >= 2) {
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] - sorted[i - 1] <= 2) {
          sequentialDirs.add(dir);
          break;
        }
      }
    }
  }

  return items.map((r) => {
    const inSeq = sequentialDirs.has(r.sourceSubfolder);
    const isNum = isNumberedRomFilename(r.fileName, r.extractedInternalTitle, inSeq);
    return {
      ...r,
      isNumberedName: isNum,
    };
  });
}

function sanitizeAsciiTitle(bytes: Uint8Array): string {
  const chars: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) break;
    if (b >= 32 && b <= 126) {
      chars.push(String.fromCharCode(b));
    } else if (b === 9 || b === 10 || b === 13) {
      chars.push(' ');
    }
  }
  const s = chars.join('').replace(/\s+/g, ' ').trim();
  const letters = (s.match(/[a-zA-Z0-9]/g) || []).length;
  if (letters < 2) return '';
  return s;
}

function parseParamSFO(sfo: Uint8Array): string {
  if (sfo.length < 20) return '';
  if (sfo[0] !== 0x00 || sfo[1] !== 0x50 || sfo[2] !== 0x53 || sfo[3] !== 0x46) {
    return '';
  }
  const dv = new DataView(sfo.buffer, sfo.byteOffset, sfo.byteLength);
  const keyTableOffset = dv.getUint32(8, true);
  const dataTableOffset = dv.getUint32(12, true);
  const numEntries = dv.getUint32(16, true);
  if (numEntries > 256 || keyTableOffset >= sfo.length || dataTableOffset >= sfo.length) {
    return '';
  }

  let discID = '';
  for (let i = 0; i < numEntries; i++) {
    const entryPos = 20 + i * 16;
    if (entryPos + 16 > sfo.length) break;
    const keyOff = dv.getUint16(entryPos, true);
    const dataLen = dv.getUint32(entryPos + 4, true);
    const dataOff = dv.getUint32(entryPos + 12, true);

    const kStart = keyTableOffset + keyOff;
    if (kStart >= sfo.length) continue;
    let kEnd = kStart;
    while (kEnd < sfo.length && sfo[kEnd] !== 0) kEnd++;
    const keyName = new TextDecoder('utf-8').decode(sfo.subarray(kStart, kEnd));

    const dStart = dataTableOffset + dataOff;
    const dEnd = Math.min(dStart + dataLen, sfo.length);
    if (dStart >= sfo.length || dEnd <= dStart) continue;

    let rawVal = new TextDecoder('utf-8', { fatal: false })
      .decode(sfo.subarray(dStart, dEnd))
      .replace(/\0/g, '')
      .trim();

    if (
      keyName === 'TITLE' &&
      rawVal.length > 1 &&
      !PURE_NUMBERED_ROM_REGEX.test(rawVal)
    ) {
      return rawVal;
    }
    if (keyName === 'DISC_ID' && rawVal.length >= 4) {
      discID = rawVal;
    }
  }

  if (discID) {
    const norm = discID.toUpperCase().replace(/_/g, '-');
    const formatted =
      norm.length === 9 && !norm.includes('-') ? `${norm.slice(0, 4)}-${norm.slice(4)}` : norm;
    if (PS1_SERIAL_DICTIONARY[formatted]) {
      return PS1_SERIAL_DICTIONARY[formatted];
    }
  }
  return '';
}

function extractPS1MemoryCardTitleFromBuffer(buf: Uint8Array): string {
  for (let i = 0; i + 96 <= buf.length; i++) {
    if (buf[i] === 0x53 && buf[i + 1] === 0x43 && (buf[i + 2] === 0x11 || buf[i + 2] === 0x12 || buf[i + 2] === 0x13)) {
      const numIcons = buf[i + 3];
      if (numIcons < 1 || numIcons > 3) continue;
      const raw = buf.subarray(i + 4, i + 68);
      const chars: string[] = [];
      let j = 0;
      while (j < raw.length && raw[j] !== 0) {
        if (raw[j] === 0x82 && j + 1 < raw.length) {
          const b2 = raw[j + 1];
          if (b2 >= 0x4f && b2 <= 0x58) {
            chars.push(String.fromCharCode(0x30 + (b2 - 0x4f)));
            j += 2;
            continue;
          }
          if (b2 >= 0x60 && b2 <= 0x79) {
            chars.push(String.fromCharCode(0x41 + (b2 - 0x60)));
            j += 2;
            continue;
          }
          if (b2 >= 0x81 && b2 <= 0x9a) {
            chars.push(String.fromCharCode(0x61 + (b2 - 0x81)));
            j += 2;
            continue;
          }
        }
        if (raw[j] === 0x81 && j + 1 < raw.length) {
          const b2 = raw[j + 1];
          if (b2 === 0x40) chars.push(' ');
          else if (b2 === 0x46) chars.push(':');
          else if (b2 === 0x5b || b2 === 0x7c) chars.push('-');
          j += 2;
          continue;
        }
        if (raw[j] >= 32 && raw[j] <= 126) {
          chars.push(String.fromCharCode(raw[j]));
        }
        j++;
      }
      const decoded = chars.join('').replace(/\s+/g, ' ').trim();
      const letters = (decoded.match(/[a-zA-Z]/g) || []).length;
      if (
        decoded.length >= 4 &&
        letters >= 3 &&
        !PURE_NUMBERED_ROM_REGEX.test(decoded) &&
        !decoded.toUpperCase().includes('MEMORY CARD')
      ) {
        return decoded;
      }
    }
  }
  return '';
}

async function extractInternalBinaryRomTitle(
  file: File,
  ext: string,
  consoleCode: string
): Promise<string> {
  try {
    const headSize = Math.min(file.size, 2 * 1024 * 1024);
    const sliceBuf = await file.slice(0, headSize).arrayBuffer();
    const buf = new Uint8Array(sliceBuf);
    if (buf.length < 32) return '';
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

    if (
      buf.length >= 40 &&
      buf[0] === 0x00 &&
      buf[1] === 0x50 &&
      buf[2] === 0x42 &&
      buf[3] === 0x50
    ) {
      const sfoOffset = dv.getUint32(8, true);
      if (sfoOffset > 0 && sfoOffset + 32 < buf.length) {
        const title = parseParamSFO(buf.subarray(sfoOffset));
        if (title && !PURE_NUMBERED_ROM_REGEX.test(title)) return title;
      }
      const psarOffset = dv.getUint32(0x24, true);
      if (psarOffset > 0 && psarOffset < file.size) {
        const psarSlice = await file
          .slice(psarOffset, Math.min(file.size, psarOffset + 512 * 1024))
          .arrayBuffer();
        const psarText = new TextDecoder('latin1').decode(new Uint8Array(psarSlice));
        const pm = psarText.match(PS1_SERIAL_REGEX);
        if (pm) {
          const code = `${pm[1].toUpperCase()}-${pm[2]}${pm[3]}`;
          if (PS1_SERIAL_DICTIONARY[code]) return PS1_SERIAL_DICTIONARY[code];
        }
      }
    }

    if (ext === '.gba' || ext === '.agb' || consoleCode === 'gba') {
      if (buf.length >= 0xb0) {
        const t = sanitizeAsciiTitle(buf.subarray(0xa0, 0xac));
        if (t.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(t)) return t;
      }
    }

    if (ext === '.gb' || ext === '.gbc' || consoleCode === 'gb' || consoleCode === 'gbc') {
      if (buf.length >= 0x144) {
        const t = sanitizeAsciiTitle(buf.subarray(0x134, 0x143));
        if (t.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(t)) return t;
      }
    }

    if (ext === '.md' || ext === '.gen' || consoleCode === 'genesis') {
      if (buf.length >= 0x180) {
        let t = sanitizeAsciiTitle(buf.subarray(0x150, 0x180));
        if (t.length < 3) {
          t = sanitizeAsciiTitle(buf.subarray(0x120, 0x150));
        }
        if (t.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(t)) return t;
      }
    }

    if (ext === '.z64' || ext === '.n64' || ext === '.v64' || consoleCode === 'n64') {
      if (buf.length >= 0x34) {
        const t = sanitizeAsciiTitle(buf.subarray(0x20, 0x34));
        if (t.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(t)) return t;
      }
    }

    if (ext === '.sfc' || ext === '.smc' || consoleCode === 'snes') {
      const skip = buf.length % 1024 === 512 ? 512 : 0;
      for (const off of [skip + 0x7fc0, skip + 0xffc0]) {
        if (buf.length >= off + 21) {
          const t = sanitizeAsciiTitle(buf.subarray(off, off + 21));
          if (t.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(t)) return t;
        }
      }
    }

    if (ext === '.nds' || consoleCode === 'nds') {
      if (buf.length >= 0x70) {
        const bannerOff = dv.getUint32(0x68, true);
        if (bannerOff > 0 && bannerOff + 0x440 <= file.size) {
          const bSlice = await file.slice(bannerOff + 0x340, bannerOff + 0x440).arrayBuffer();
          const u16 = new Uint16Array(bSlice);
          const chars: string[] = [];
          for (let i = 0; i < u16.length; i++) {
            if (u16[i] === 0) break;
            if (u16[i] === 10 || u16[i] === 13) chars.push(' ');
            else chars.push(String.fromCharCode(u16[i]));
          }
          const title = chars.join('').replace(/\s+/g, ' ').trim();
          if (title.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(title)) return title;
        }
        const shortT = sanitizeAsciiTitle(buf.subarray(0, 12));
        if (shortT.length >= 3 && !PURE_NUMBERED_ROM_REGEX.test(shortT)) return shortT;
      }
    }

    if (
      consoleCode === 'psx' ||
      consoleCode === 'psp' ||
      ['.bin', '.iso', '.chd', '.pbp', '.cue', '.img', '.mdf'].includes(ext)
    ) {
      const latinText = new TextDecoder('latin1').decode(buf);
      const match = latinText.match(PS1_SERIAL_REGEX);
      if (match) {
        const code = `${match[1].toUpperCase()}-${match[2]}${match[3]}`;
        if (PS1_SERIAL_DICTIONARY[code]) {
          return PS1_SERIAL_DICTIONARY[code];
        }
      }

      const cdIdx = latinText.indexOf('\x01CD001');
      if (cdIdx !== -1 && cdIdx + 190 <= buf.length) {
        const volID = sanitizeAsciiTitle(buf.subarray(cdIdx + 40, cdIdx + 72))
          .replace(/_/g, ' ')
          .trim();

        // Follow ISO9660 Root Directory LBA (at cdIdx + 158) to find SYSTEM.CNF and PS1 boot executable
        const rootLBA = dv.getUint32(cdIdx + 158, true);
        if (rootLBA >= 16 && rootLBA < 400000) {
          const sectorSize = cdIdx >= 16 * 2352 ? 2352 : 2048;
          const dataOffInSector = sectorSize === 2352 ? cdIdx % 2352 : 0;
          const rootOff = rootLBA * sectorSize;
          if (rootOff + 16384 <= file.size) {
            const rootSlice = await file.slice(rootOff, rootOff + 16384).arrayBuffer();
            const rootBytes = new Uint8Array(rootSlice);
            const rootText = new TextDecoder('latin1').decode(rootBytes);
            const rm = rootText.match(PS1_SERIAL_REGEX);
            if (rm) {
              const code = `${rm[1].toUpperCase()}-${rm[2]}${rm[3]}`;
              if (PS1_SERIAL_DICTIONARY[code]) return PS1_SERIAL_DICTIONARY[code];
            }
            // Scan ISO9660 directory entries for SYSTEM.CNF
            let pos = 0;
            while (pos + 34 < rootBytes.length) {
              const recLen = rootBytes[pos];
              if (recLen === 0) {
                pos = (Math.floor(pos / 2048) + 1) * 2048;
                continue;
              }
              if (pos + recLen > rootBytes.length) break;
              const nameLen = rootBytes[pos + 32];
              if (nameLen > 0 && pos + 33 + nameLen <= pos + recLen) {
                const entryName = new TextDecoder('latin1')
                  .decode(rootBytes.subarray(pos + 33, pos + 33 + nameLen))
                  .toUpperCase();
                const entryLBA = new DataView(
                  rootBytes.buffer,
                  rootBytes.byteOffset + pos + 2,
                  4
                ).getUint32(0, true);
                if (entryName.startsWith('SYSTEM.CNF') && entryLBA > 16) {
                  const cnfOff = entryLBA * sectorSize + dataOffInSector;
                  if (cnfOff + 2048 <= file.size) {
                    const cnfSlice = await file.slice(cnfOff, cnfOff + 2048).arrayBuffer();
                    const cnfText = new TextDecoder('latin1').decode(new Uint8Array(cnfSlice));
                    const cm = cnfText.match(PS1_SERIAL_REGEX);
                    if (cm) {
                      const code = `${cm[1].toUpperCase()}-${cm[2]}${cm[3]}`;
                      if (PS1_SERIAL_DICTIONARY[code]) return PS1_SERIAL_DICTIONARY[code];
                    }
                  }
                }
              }
              pos += recLen;
            }
          }
        }

        if (
          volID.length >= 3 &&
          !['PLAYSTATION', 'CDROM', 'PSX', 'NEW', 'UNTITLED', 'SONY', 'GAME'].includes(
            volID.toUpperCase()
          ) &&
          !PURE_NUMBERED_ROM_REGEX.test(volID)
        ) {
          return volID;
        }
      }

      const mcTitle = extractPS1MemoryCardTitleFromBuffer(buf);
      if (mcTitle) return mcTitle;
    }
  } catch {}
  return '';
}

function parseGamelistXmlString(xmlContent: string): Map<string, string> {
  const map = new Map<string, string>();
  const gameBlockRegex = /<game\b[^>]*>([\s\S]*?)<\/game>/gi;
  const pathTagRegex = /<path>([\s\S]*?)<\/path>/i;
  const nameTagRegex = /<name>([\s\S]*?)<\/name>/i;

  let m: RegExpExecArray | null;
  while ((m = gameBlockRegex.exec(xmlContent)) !== null) {
    const block = m[1];
    const pm = block.match(pathTagRegex);
    const nm = block.match(nameTagRegex);
    if (!pm || !nm) continue;

    let rawPath = pm[1].trim().replace(/\\/g, '/');
    const slashIdx = rawPath.lastIndexOf('/');
    if (slashIdx !== -1) rawPath = rawPath.slice(slashIdx + 1);
    const gameName = nm[1]
      .replace(/&amp;/g, '&')
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();

    // Never allow a pure number like "000001" in gamelist.xml to overwrite or shadow real internal ROM titles!
    if (!rawPath || !gameName || PURE_NUMBERED_ROM_REGEX.test(gameName)) continue;
    const lowerBase = rawPath.toLowerCase();
    map.set(lowerBase, gameName);
    const noExt = lowerBase.replace(/\.[^/.]+$/, '');
    map.set(noExt, gameName);
  }
  return map;
}

function detectConsoleFromPathAndExt(relPath: string, ext: string): string {
  const parts = relPath.toLowerCase().split('/');
  for (let i = parts.length - 2; i >= 0; i--) {
    const seg = parts[i];
    if ((seg === 'famicom' || seg === 'fc') && (ext === '.nes' || ext === '.unf' || ext === '.zip')) {
      return 'famicom';
    }
    if (seg === 'fds') return 'fds';
    if ((seg === 'nes' || seg === 'dendy') && (ext === '.nes' || ext === '.unf' || ext === '.zip')) {
      return 'nes';
    }
    if (['snes', 'sfc', 'superfamicom'].includes(seg)) return 'snes';
    if (['gba', 'game boy advance', 'gameboy advance'].includes(seg)) return 'gba';
    if (['gbc', 'game boy color', 'gameboy color'].includes(seg)) return 'gbc';
    if (['gb', 'game boy', 'gameboy'].includes(seg)) return 'gb';
    if (['megadrive', 'genesis', 'md'].includes(seg)) return 'genesis';
    if (['mastersystem', 'sms'].includes(seg)) return 'mastersystem';
    if (['gamegear', 'gg'].includes(seg)) return 'gamegear';
    if (['sega32x', '32x'].includes(seg)) return 'sega32x';
    if (['pcengine', 'pce', 'turbografx', 'tg16'].includes(seg)) return 'pcengine';
    if (['psx', 'ps1', 'playstation', 'ps'].includes(seg)) return 'psx';
    if (seg === 'psp') return 'psp';
    if (['nds', 'ds'].includes(seg)) return 'nds';
    if (['n64', 'nintendo64'].includes(seg)) return 'n64';
    if (['arcade', 'mame', 'fbneo', 'neogeo', 'cps'].includes(seg)) return 'arcade';
    if (['ports', 'portmaster'].includes(seg)) return 'ports';
  }
  if (ext === '.sh' && relPath.toLowerCase().includes('port')) return 'ports';
  return EXT_TO_DEFAULT_CONSOLE[ext] || 'arcade';
}

// Файл с данными рома (для набора .cue/.gdi — первый трек), как в inspectFileObject.
// The ROM payload file (first track for a .cue/.gdi set), as in inspectFileObject.
function payloadFilesByRel(
  entries: Array<{ file: File; relPath: string; companionFiles?: File[] }>
): Map<string, File> {
  const map = new Map<string, File>();
  for (const e of entries) map.set(e.relPath, e.companionFiles?.[0] || e.file);
  return map;
}

function analyzeSubfolderContext(relPath: string): {
  sourceSubfolder: string;
  isRusFolder: boolean;
  isTopFolder: boolean;
} {
  const slashIdx = relPath.lastIndexOf('/');
  const sub = slashIdx !== -1 ? relPath.slice(0, slashIdx) : tStatic('cat.rootFolder');
  const lower = sub.toLowerCase();
  const isRusFolder =
    lower.includes('rus') ||
    lower.includes('рус') ||
    lower.includes('perevod') ||
    lower.includes('перевод');
  const isTopFolder =
    lower.includes('top') ||
    lower.includes('best') ||
    lower.includes('лучш') ||
    lower.includes('100');
  return { sourceSubfolder: sub, isRusFolder, isTopFolder };
}

function buildComparisonKey(cleanTitle: string): string {
  let s = ` ${stripLeadingIndexExcept007(cleanTitle.toLowerCase())} `;
  // II–XX → 2–20 (одиночные I, V, X не трогаем). Та же замена в aegiscore.BuildComparisonKey.
  // II–XX → 2–20 (lone I, V, X untouched). Same mapping as aegiscore.BuildComparisonKey.
  s = romanToArabicInKey(s);

  // «Final Fantasy VII - Disc 1», «… CD1»: номер диска не часть названия (как в aegiscore).
  // A disc number is not part of the title (as in aegiscore).
  const words = stripDiscWords(s.split(/[^a-z0-9а-яё]+/i).filter((w) => w.length > 0)).filter(
    (w) => !NOISE_WORDS.has(w)
  );
  return words.join('') || cleanTitle.toLowerCase().replace(/\s+/g, '');
}

function tokenizeNormalized(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[^a-z0-9а-яё]+/i)
    .filter((w) => w.length > 1 && !NOISE_WORDS.has(w));
}

// Одна и та же игра: тот же ключ, то же название или ≥ 85 % общих слов (слова посчитаны заранее).
// Same game: same key, same title or ≥ 85 % shared words (words precomputed).
function areTitleSetsSameGame(
  lowA: string,
  lowB: string,
  keyA: string,
  keyB: string,
  toksA: Set<string>,
  toksB: Set<string>
): boolean {
  if (keyA === keyB) return true;
  if (lowA === lowB) return true;
  if (toksA.size < 2 || toksB.size < 2) return false;
  // Доля общих слов ≥ 0.85 невозможна, если размеры сильно разные. / Jaccard ≥ 0.85 needs similar sizes.
  if (Math.min(toksA.size, toksB.size) < 0.85 * Math.max(toksA.size, toksB.size)) return false;
  let common = 0;
  for (const t of toksA) {
    if (toksB.has(t)) common++;
  }
  const union = toksA.size + toksB.size - common;
  return union > 0 && common / union >= 0.85;
}

function parseRegion(fileName: string, isRus: boolean): string {
  if (isRus) return 'Russia';
  const m = fileName.match(REGION_REGEX);
  if (m && m[1]) {
    const r = m[1].toUpperCase();
    if (['U', 'US', 'USA', 'UE', 'JU'].includes(r)) return 'USA';
    if (['E', 'EUR', 'EUROPE', 'EN,FR,DE'].includes(r)) return 'Europe';
    if (['J', 'JPN', 'JAPAN', 'EN,JA'].includes(r)) return 'Japan';
    if (['W', 'WORLD'].includes(r)) return 'World';
    if (['RUSSIA', 'RUS', 'RU'].includes(r)) return 'Russia';
    return m[1];
  }
  const lower = fileName.toLowerCase();
  if (lower.includes('usa')) return 'USA';
  if (lower.includes('eur') || lower.includes('pal')) return 'Europe';
  if (lower.includes('jap') || lower.includes('jpn')) return 'Japan';
  return 'World';
}

function parseRevision(fileName: string): string {
  const m = fileName.match(REVISION_REGEX);
  return m && m[1] ? m[1] : '';
}

// Название из DAT («Final Fantasy VII (USA) (Disc 1)») → чистое название, регион и ревизия.
// DAT name → clean title, region and revision.
function titleFromDatMatch(m: DatMatch, isRussian: boolean) {
  const name = m.name || '';
  const disc = extractDiscNumberAndBaseTitle(name);
  return {
    title: extractCleanTitle(disc.baseNameWithoutDisc || name),
    region: parseRegion(name, isRussian),
    revision: parseRevision(name),
    source: (m.source === 'no-intro' ? 'dat-nointro' : m.source === 'redump' ? 'dat-redump' : 'dat') as TitleSource,
  };
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${tStatic('size.b')}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${tStatic('size.kb')}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${tStatic('size.mb')}`;
}

function scoreRomCandidate(r: ScannedRomFile, priority: string[]): number {
  let score = 0;
  const idx = priority.findIndex((p) => p.toLowerCase() === r.region.toLowerCase());
  if (idx !== -1) {
    score += (priority.length - idx) * 100;
  }
  if (r.isRussian && priority[0]?.toLowerCase() === 'russia') {
    score += 60;
  }
  if (r.revision) score += 15;
  if (r.isFromTopFolder) score += 10;
  if (r.extension !== '.zip') score += 5;
  // Из двух одинаковых копий хака оставляем ту, что уже в hackroms/.
  // Of two identical copies of a hack, keep the one already in hackroms/.
  if (r.mod?.inHackFolder) score += 20;
  return score;
}

/** Id из области + id дисков выбранных многодисковых игр. / Scope ids plus disc ids of chosen multi-disc games. */
function expandScopeIds(items: ScannedRomFile[], ids: string[]): Set<string> {
  const out = new Set(ids);
  for (const it of items) {
    if (out.has(it.id) && Array.isArray(it.discs)) for (const d of it.discs) out.add(d.id);
  }
  return out;
}

function deduplicateAcrossSubfolders(
  items: ScannedRomFile[],
  priorityList: string[]
): ScannedRomFile[] {
  const seqMarked = markSequentialNumberedRoms(items);
  const cloned: ScannedRomFile[] = seqMarked.map((it) => ({
    ...it,
    status: JUNK_REGEX.test(it.fileName) ? 'junk_bad_dump' : 'verified',
    is1G1RWinner: !JUNK_REGEX.test(it.fileName),
    keptId: undefined,
    reason: JUNK_REGEX.test(it.fileName)
      ? tStatic('app.scan.badDumpReason')
      : tStatic('app.scan.keep1g1rReason'),
  }));

  const seenCrc = new Map<string, number>();
  for (let i = 0; i < cloned.length; i++) {
    const item = cloned[i];
    if (item.status === 'junk_bad_dump') continue;
    const key = `${item.consoleCode}::crc::${item.headerlessCrc32}`;
    const firstIdx = seenCrc.get(key);
    if (firstIdx !== undefined) {
      const first = cloned[firstIdx];
      if (scoreRomCandidate(item, priorityList) > scoreRomCandidate(first, priorityList)) {
        first.status = 'duplicate_clone';
        first.is1G1RWinner = false;
        first.keptId = item.id;
        first.reason = tfStatic('app.scan.dupCrcReason', { folder: item.sourceSubfolder });
        seenCrc.set(key, i);
      } else {
        item.status = 'duplicate_clone';
        item.is1G1RWinner = false;
        item.keptId = first.id;
        item.reason = tfStatic('app.scan.dupCrcReason', { folder: first.sourceSubfolder });
      }
    } else {
      seenCrc.set(key, i);
    }
  }

  // Хаки, переводы и пропатченные ромы — не дубли оригинала: в сравнение по названию не идут.
  // Точные копии (тот же CRC) отсеяны выше. Тем, что лежат не в hackroms/, предлагаем перенос.
  // Hacks, translations and patched ROMs are not duplicates of the original: they skip title matching.
  // Exact copies (same CRC) were removed above. Those outside hackroms/ get a move suggestion.
  for (const item of cloned) {
    if (item.status !== 'verified' || !isModded(item.mod)) continue;
    item.reason = item.mod!.inHackFolder
      ? tStatic('app.scan.hackKeptReason')
      : tfStatic('app.scan.hackMoveReason', { dir: HACKROMS_DIR });
  }

  const groups = new Map<string, ScannedRomFile[]>();
  for (const item of cloned) {
    if (item.status !== 'verified' || isModded(item.mod)) continue;
    const discSuffix = item.discNumber ? `::disc_${item.discNumber}` : '';
    const gKey = `${item.consoleCode}::title::${item.comparisonKey}${discSuffix}`;
    const list = groups.get(gKey) || [];
    list.push(item);
    groups.set(gKey, list);
  }

  for (const group of groups.values()) {
    if (group.length <= 1) continue;
    let best = group[0];
    let bestScore = scoreRomCandidate(best, priorityList);

    for (let i = 1; i < group.length; i++) {
      const sc = scoreRomCandidate(group[i], priorityList);
      if (sc > bestScore) {
        bestScore = sc;
        best = group[i];
      }
    }

    for (const item of group) {
      if (item.id === best.id) {
        item.is1G1RWinner = true;
        item.status = 'verified';
        item.reason = tfStatic('app.scan.bestFolderReason', {
          count: group.length,
          region: best.region,
        });
      } else {
        item.is1G1RWinner = false;
        item.status = 'duplicate_clone';
        item.keptId = best.id;
        item.reason = tfStatic('app.scan.dupFolderReason', {
          src: item.sourceSubfolder,
          best: best.sourceSubfolder,
        });
      }
    }
  }

  const winnersByConsole = new Map<string, ScannedRomFile[]>();
  for (const item of cloned) {
    if (item.status !== 'verified' || isModded(item.mod)) continue;
    const arr = winnersByConsole.get(item.consoleCode) || [];
    arr.push(item);
    winnersByConsole.set(item.consoleCode, arr);
  }

  for (const list of winnersByConsole.values()) {
    // Слова названий считаем один раз на ром, а не на каждую пару (на 13 тыс. ромов это минуты).
    // Title words are computed once per ROM, not per pair (minutes on 13k ROMs).
    const lowTitles = list.map((x) => x.cleanTitle.trim().toLowerCase());
    const tokenSets = list.map((x) => new Set(tokenizeNormalized(x.cleanTitle)));
    for (let a = 0; a < list.length; a++) {
      const itemA = list[a];
      if (itemA.status !== 'verified') continue;
      for (let b = a + 1; b < list.length; b++) {
        const itemB = list[b];
        if (itemB.status !== 'verified') continue;
        // Different discs of the same multi-disc game (e.g. Disc 1 vs Disc 2) must NEVER be deduplicated against each other
        if ((itemA.discNumber || 0) !== (itemB.discNumber || 0)) continue;
        if (
          areTitleSetsSameGame(
            lowTitles[a],
            lowTitles[b],
            itemA.comparisonKey,
            itemB.comparisonKey,
            tokenSets[a],
            tokenSets[b]
          )
        ) {
          if (scoreRomCandidate(itemB, priorityList) > scoreRomCandidate(itemA, priorityList)) {
            itemA.status = 'duplicate_clone';
            itemA.is1G1RWinner = false;
            itemA.keptId = itemB.id;
            itemA.reason = tfStatic('app.scan.repeatReason', { kept: itemB.fileName });
            break;
          } else {
            itemB.status = 'duplicate_clone';
            itemB.is1G1RWinner = false;
            itemB.keptId = itemA.id;
            itemB.reason = tfStatic('app.scan.repeatReason', { kept: itemA.fileName });
          }
        }
      }
    }
  }

  return cloned;
}

// Картинки рома по видам: локальные файлы и ссылки скраппера. / ROM images by kind: local files and scraper URLs.
function scannedRomMediaSet(r: ScannedRomFile): MediaSet | undefined {
  const set: MediaSet = { ...(r.localMedia || {}) };
  const remote = (url: string | undefined, fallback: keyof MediaSet) => {
    if (!url || url.startsWith('blob:')) return;
    const kind = classifyMediaUrl(url) || fallback;
    if (!set[kind]) set[kind] = url;
  };
  remote(r.scrapedBoxArtUrl, 'boxart');
  remote(r.scrapedSnapUrl, 'snap');
  remote(r.scrapedMarqueeUrl, 'marquee');
  return Object.keys(set).length > 0 ? set : undefined;
}

function expandMultiDiscScannedRoms(items: ScannedRomFile[]): ScannedRomFile[] {
  const expanded: ScannedRomFile[] = [];
  for (const item of items) {
    if (item.isMultiDisc && Array.isArray(item.discs) && item.discs.length > 0) {
      for (const d of item.discs) {
        expanded.push({
          ...d,
          scrapedBoxArtUrl: d.scrapedBoxArtUrl || item.scrapedBoxArtUrl,
          scrapedSnapUrl: d.scrapedSnapUrl || item.scrapedSnapUrl,
          scrapedMarqueeUrl: d.scrapedMarqueeUrl || item.scrapedMarqueeUrl,
          scrapedVideoUrl: d.scrapedVideoUrl || item.scrapedVideoUrl,
          localMedia: d.localMedia || item.localMedia,
          manualFile: d.manualFile || item.manualFile,
          manualRel: d.manualRel || item.manualRel,
        });
      }
    } else {
      expanded.push(item);
    }
  }
  return expanded;
}

function collapseMultiDiscScannedRoms(
  items: ScannedRomFile[],
  cfg: FilenameConstructorConfig
): ScannedRomFile[] {
  const passthrough: ScannedRomFile[] = [];
  const groups = new Map<string, ScannedRomFile[]>();

  for (const item of items) {
    if (item.isMultiDisc && Array.isArray(item.discs) && item.discs.length > 1) {
      passthrough.push(item);
      continue;
    }
    const parsedDisc =
      item.discNumber != null
        ? item.discNumber
        : extractDiscNumberAndBaseTitle(item.fileName).discNumber;

    if (item.status !== 'verified' || parsedDisc == null) {
      passthrough.push(item);
      continue;
    }

    const normReg = normalizeRegionTag(item.region, item.isRussian);
    const gKey = `${item.consoleCode}::${item.comparisonKey}::${item.isRussian ? 'RUS' : normReg}`;
    const arr = groups.get(gKey) || [];
    arr.push({ ...item, discNumber: parsedDisc });
    groups.set(gKey, arr);
  }

  const collapsed: ScannedRomFile[] = [...passthrough];
  for (const group of groups.values()) {
    if (group.length <= 1) {
      collapsed.push(group[0]);
      continue;
    }

    // Deduplicate same discNumber within group if needed, then sort Disc 1 -> Disc N
    const byDiscNum = new Map<number, ScannedRomFile>();
    for (const d of group) {
      const dn = d.discNumber || 1;
      if (!byDiscNum.has(dn)) {
        byDiscNum.set(dn, d);
      }
    }
    const sorted = Array.from(byDiscNum.values()).sort(
      (a, b) => (a.discNumber || 1) - (b.discNumber || 1)
    );
    if (sorted.length <= 1) {
      collapsed.push(...sorted);
      continue;
    }

    const first = sorted[0];
    const normReg = normalizeRegionTag(first.region, first.isRussian);
    const folderName = buildMultiDiscFolderName(first.cleanTitle, normReg, first.isRussian);
    const m3uName = `${folderName}.m3u`;

    // Apply constructor naming order if configured while ensuring (Disc N) + dedicated folder
    const { releaseYear } = inferGenreAndYear(first.cleanTitle, first.consoleCode);
    const meta = CONSOLE_CATALOG[first.consoleCode] || CONSOLE_CATALOG.psx;
    const baseStemByCfg = formatRomStemByConfig(
      {
        cleanTitle: first.cleanTitle,
        year: releaseYear || 1998,
        region: first.region,
        isRussian: first.isRussian,
        bitness: meta.generationShort,
        consoleCode: first.consoleCode,
        revision: first.revision,
        modTag: modTag(first.mod),
      },
      cfg
    );
    const effectiveFolderName =
      baseStemByCfg && baseStemByCfg.length >= 2 ? baseStemByCfg : folderName;
    const effectiveM3uName = `${effectiveFolderName}.m3u`;

    const updatedDiscs = sorted.map((d, idx) => {
      const dn = d.discNumber || idx + 1;
      const outExt = normalizeDiskOutputExt(d.extension);
      const discCanon = buildDiscTargetFilename(effectiveFolderName, dn, outExt);
      return {
        ...d,
        discNumber: dn,
        canonicalName: discCanon,
      };
    });

    const totalSize = updatedDiscs.reduce((sum, d) => sum + d.fileSize, 0);
    const boxArt =
      updatedDiscs.find((d) => d.scrapedBoxArtUrl)?.scrapedBoxArtUrl || first.scrapedBoxArtUrl;
    const videoUrl =
      updatedDiscs.find((d) => d.scrapedVideoUrl)?.scrapedVideoUrl || first.scrapedVideoUrl;
    const marqueeUrl =
      updatedDiscs.find((d) => d.scrapedMarqueeUrl)?.scrapedMarqueeUrl || first.scrapedMarqueeUrl;
    const snapUrl =
      updatedDiscs.find((d) => d.scrapedSnapUrl)?.scrapedSnapUrl || first.scrapedSnapUrl;

    collapsed.push({
      ...first,
      id: `multidisc_${first.consoleCode}_${first.comparisonKey}_${first.isRussian ? 'RUS' : normReg}`,
      fileName: updatedDiscs[0].fileName,
      canonicalName: effectiveM3uName,
      fileSize: totalSize,
      isMultiDisc: true,
      discCount: updatedDiscs.length,
      discNumber: null,
      multiDiscFolderName: effectiveFolderName,
      m3uFileName: effectiveM3uName,
      discs: updatedDiscs,
      scrapedBoxArtUrl: boxArt,
      scrapedVideoUrl: videoUrl,
      scrapedMarqueeUrl: marqueeUrl,
      scrapedSnapUrl: snapUrl,
      localMedia: updatedDiscs.find((d) => d.localMedia)?.localMedia || first.localMedia,
      manualFile: updatedDiscs.find((d) => d.manualFile)?.manualFile || first.manualFile,
      manualRel: updatedDiscs.find((d) => d.manualRel)?.manualRel || first.manualRel,
      mediaStatus: tfStatic('app.multi.inlineBadge', {
        discs: tfStatic('lib.multiDiscCount', { count: updatedDiscs.length }),
        path: `${effectiveFolderName}/${effectiveM3uName}`,
      }),
    });
  }

  return collapsed;
}

export function App() {
  const { lang, t, tf } = useI18n();
  const [selectedFolderName, setSelectedFolderName] = useState<string>('');
  const [rootDirHandle, setRootDirHandle] = useState<any>(null);
  const [roms, setRoms] = useState<ScannedRomFile[]>([]);
  const romsRef = useRef<ScannedRomFile[]>([]);
  // «Разбор доп. файлов»: ромы сеанса по id. / Extras sort: session ROMs by id.
  const extrasRomMapRef = useRef<{ src: ScannedRomFile[] | null; map: Map<string, ScannedRomFile> }>({ src: null, map: new Map() });
  // Открытая база и ромы сеанса, взятые из неё без скана (см. ensureSessionRoms).
  // The open database and session ROMs taken from it without a scan (see ensureSessionRoms).
  const activeDbRef = useRef<{ id: string; rows: UnifiedGameRow[]; builtin: boolean } | null>(null);
  const [sessionSource, setSessionSource] = useState<{ dbId: string; ids: Set<string> } | null>(null);
  const sessionSourceRef = useRef<{ dbId: string; ids: Set<string> } | null>(null);
  sessionSourceRef.current = sessionSource;
  const [lastScanMode, setLastScanMode] = useState<'append' | 'replace'>('append');
  const [scanRevision, setScanRevision] = useState<number>(0);
  const scanModeRef = useRef<'append' | 'replace'>('append');
  const [isScanning, setIsScanning] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [isRenamingNumbered, setIsRenamingNumbered] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  // Итог последнего скраппера по причинам промахов. / Last scraper run grouped by miss reason.
  const [scrapeReport, setScrapeReport] = useState<ScrapeReport | null>(null);
  const [isCleaningMedia, setIsCleaningMedia] = useState(false);
  const [isScanningPhantoms, setIsScanningPhantoms] = useState(false);
  const [isRepairingSd, setIsRepairingSd] = useState(false);
  const [sdRepairPlan, setSdRepairPlan] = useState<SdRepairPlan | null>(null);
  const [sdRepairLoading, setSdRepairLoading] = useState(false);
  const [themeTarget, setThemeTarget] = useState<{ catalog: 'oga' | 'onion' | 'spruce'; dir: any; path: string } | null>(null);
  const [isApplyingXml, setIsApplyingXml] = useState(false);
  // Проверка ромов (Инструменты). / ROM check (Tools).
  const [isCheckingRoms, setIsCheckingRoms] = useState(false);
  const [romCheckReport, setRomCheckReport] = useState<RomCheckReport | null>(null);
  const [romCheckProgress, setRomCheckProgress] = useState('');
  const [romCheckActionBusy, setRomCheckActionBusy] = useState(false);
  // Цели последней проверки (файлы, папки, пути) для действий «исправить / удалить / в папке».
  // Targets of the last check (files, folders, paths) for the fix / delete / show-in-folder actions.
  const romCheckTargetsRef = useRef(new Map<string, { target: RomCheckTarget; absPath: string | null }>());
  const [isProcessingBuffer, setIsProcessingBuffer] = useState(false);
  const [xmlModalOpen, setXmlModalOpen] = useState(false);
  const [progressPct, setProgressPct] = useState(0);

  const [filenameConfig, setFilenameConfig] = useState<FilenameConstructorConfig>(() =>
    loadFilenameConstructorConfig()
  );
  const filenameConfigRef = useRef<FilenameConstructorConfig>(filenameConfig);

  const [sortTargetDirHandle, setSortTargetDirHandle] = useState<any>(null);
  const [sortTargetFolderName, setSortTargetFolderName] = useState<string>('');

  const [sdTargetDirHandle, setSdTargetDirHandle] = useState<any>(null);
  const [sdTargetFolderName, setSdTargetFolderName] = useState<string>('');
  const [sdFirmwareId, setSdFirmwareId] = useState<SdRepairFirmwareId>(() => loadAppSettings().sdFirmwareId);

  const [bufferDirHandle, setBufferDirHandle] = useState<any>(null);
  const [bufferFolderName, setBufferFolderName] = useState<string>('');
  const [bufferScannedRoms, setBufferScannedRoms] = useState<ScannedRomFile[]>([]);
  const [combineTargetDirHandle, setCombineTargetDirHandle] = useState<any>(null);
  const [combineTargetFolderName, setCombineTargetFolderName] = useState<string>('');
  const [combineMoveMode, setCombineMoveMode] = useState<'move' | 'copy'>(() => loadAppSettings().combineMoveMode);
  const [combineDedup1G1R, setCombineDedup1G1R] = useState<boolean>(() => loadAppSettings().combineDedup1G1R);
  const [combineSortFolders, setCombineSortFolders] = useState<boolean>(() => loadAppSettings().combineSortFolders);
  const [combineAddToLibrary, setCombineAddToLibrary] = useState<boolean>(
    () => loadAppSettings().combineAddToLibrary
  );
  // Ром из буфера уже есть в библиотеке: общее решение и решения по строкам.
  // A buffer ROM is already in the library: the global choice and per-row choices.
  const [combineExistingPolicy, setCombineExistingPolicy] = useState<BufferExistingPolicy>(
    () => loadAppSettings().combineExistingPolicy
  );
  const [bufferPolicyOverrides, setBufferPolicyOverrides] = useState<Record<string, BufferExistingPolicy>>({});

  const stopRequestedRef = useRef<boolean>(false);
  // Сколько файлов BIOS сканер пропустил (не игры). / How many BIOS files the scan skipped (not games).
  const biosSkippedRef = useRef(0);
  // Системы, для которых в libretro-database нет DAT (не спрашиваем повторно в этой сессии).
  // Systems without a DAT in libretro-database (not asked again this session).
  const libretroDatUnsupportedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    romsRef.current = roms;
  }, [roms]);

  // tools/ единой папки → серверу, chdman ищется там первым. / Single-folder tools/ → server, chdman looked up there first.
  useEffect(() => startToolsDirSync(), []);

  useEffect(() => {
    filenameConfigRef.current = filenameConfig;
  }, [filenameConfig]);

  const [phantomModalOpen, setPhantomModalOpen] = useState(false);
  const [phantomFolders, setPhantomFolders] = useState<PhantomFolderCandidate[]>([]);
  const [isDeletingPhantoms, setIsDeletingPhantoms] = useState(false);

  const [catalogMode, setCatalogMode] = useState<
    'gen_then_console' | 'r36s_gen_direct' | 'r36s_flat_console'
  >(() => loadAppSettings().catalogMode);
  const [priorityPreset, setPriorityPreset] = useState<string>(() => loadAppSettings().priorityPreset);
  const [autoScrapeAfterSort, setAutoScrapeAfterSort] = useState(() => loadAppSettings().autoScrapeAfterSort);
  const [scrapeShortVideos, setScrapeShortVideos] = useState(() => loadAppSettings().scrapeShortVideos);
  // Окно перед скраппером: типы медиа и повтор прошлых промахов; ids — выбранная область.
  // Pre-scrape window: media types and retrying misses; ids is the chosen scope.
  const [deleteJunkPermanently, setDeleteJunkPermanently] = useState(
    () => loadAppSettings().deleteJunkPermanently
  );
  // Окно «Что изменится» перед раскладкой и 1G1R: ждём ответа пользователя (null = отмена).
  // "What will change" window before sorting and 1G1R: waits for the user's answer (null = cancel).
  const [filePlan, setFilePlan] = useState<FilePlan | null>(null);
  const filePlanResolveRef = useRef<((choice: FileOpsPlanChoice | null) => void) | null>(null);
  const askFilePlan = (plan: FilePlan) =>
    new Promise<FileOpsPlanChoice | null>((resolve) => {
      filePlanResolveRef.current?.(null);
      filePlanResolveRef.current = resolve;
      setFilePlan(plan);
    });
  const answerFilePlan = useCallback((choice: FileOpsPlanChoice | null) => {
    const resolve = filePlanResolveRef.current;
    filePlanResolveRef.current = null;
    setFilePlan(null);
    resolve?.(choice);
  }, []);
  const [autoGroupMultiDisc, setAutoGroupMultiDisc] = useState(() => loadAppSettings().autoGroupMultiDisc);
  const autoGroupMultiDiscRef = useRef<boolean>(autoGroupMultiDisc);
  useEffect(() => {
    autoGroupMultiDiscRef.current = autoGroupMultiDisc;
  }, [autoGroupMultiDisc]);

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'verified' | 'duplicate_clone' | 'junk_bad_dump' | 'numbered'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [previewRom, setPreviewRom] = useState<ScannedRomFile | null>(null);

  const [activeMainTab, setActiveMainTab] = useState<
    'figma_studio' | 'library' | 'r36s_tools' | 'export_builder' | 'emulators'
  >('figma_studio');
  const [selectedFigmaConcept, setSelectedFigmaConcept] = useState<FigmaConceptId>(() =>
    conceptForViewMode(loadAppSettings().libraryView)
  );
  // Тема: выбор пользователя (светлая / тёмная / как в системе) + текущая тема ОС.
  // Theme: the user's choice (light / dark / same as system) + the current OS theme.
  const [themePref, setThemePref] = useState<AppSettings['theme']>(() => loadAppSettings().theme);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const isDarkMode = resolveDarkMode(themePref, systemPrefersDark);
  const [isNativeDesktopHost, setIsNativeDesktopHost] = useState<boolean>(false);

  useEffect(() => {
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return;
    }
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq?.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  // Сохранили окно «Настройки» — сразу применяем новые значения и в этом сеансе.
  // Settings saved — apply the new values to this session right away.
  useEffect(
    () =>
      subscribeAppSettings(() => {
        const s = loadAppSettings();
        setThemePref(s.theme);
        setSelectedFigmaConcept(conceptForViewMode(s.libraryView));
        setCatalogMode(s.catalogMode);
        setPriorityPreset(s.priorityPreset);
        setAutoScrapeAfterSort(s.autoScrapeAfterSort);
        setScrapeShortVideos(s.scrapeShortVideos);
        setDeleteJunkPermanently(s.deleteJunkPermanently);
        setAutoGroupMultiDisc(s.autoGroupMultiDisc);
        setCombineMoveMode(s.combineMoveMode);
        setCombineSortFolders(s.combineSortFolders);
        setCombineDedup1G1R(s.combineDedup1G1R);
        setCombineAddToLibrary(s.combineAddToLibrary);
        setCombineExistingPolicy(s.combineExistingPolicy);
        setSdFirmwareId(s.sdFirmwareId);
      }),
    []
  );

  useEffect(() => {
    let mounted = true;
    fetch('/api/native/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted) return;
        // Режим данных (установленная / портабельная / отдельный профиль) для индикатора.
        // Data mode (installed / portable / separate profile) for the indicator.
        applyNativeStatus(data);
        if (data?.nativeDesktop === true) {
          setIsNativeDesktopHost(true);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const currentSystemViewMode: 'presentation' | 'compact' | 'editor' =
    selectedFigmaConcept === 'concept_a_sidebar'
      ? 'presentation'
      : selectedFigmaConcept === 'concept_b_split'
      ? 'compact'
      : 'editor';

  const handleSetSystemViewMode = (mode: 'presentation' | 'compact' | 'editor') => {
    if (mode === 'presentation') setSelectedFigmaConcept('concept_a_sidebar');
    else if (mode === 'compact') setSelectedFigmaConcept('concept_b_split');
    else setSelectedFigmaConcept('concept_c_workbench');
  };

  const [toolsSubTab, setToolsSubTab] = useState<'flash_and_xml' | 'combain'>('flash_and_xml');
  const [isSyncingDb, setIsSyncingDb] = useState(false);
  const [dbState, setDbState] = useState<PersistentDbState>({
    version: APP_VERSION,
    masterLibraryPath: 'D:/AegisROM_MasterLibrary',
    sdCardMountPath: 'E:/EASYROMS',
    bufferZonePath: 'D:/AegisROM_MasterLibrary/_Combain_Inbox',
    lastSyncedAt: new Date().toISOString(),
    preferredRegionOrder: ['Russia', 'USA', 'Europe', 'Japan'],
    emulatorCustomPaths: {},
    starredEmulatorsByConsole: {
      nes: 'retroarch_fceumm',
      snes: 'retroarch_snes9x',
      genesis: 'retroarch_genesis_plus_gx',
      gba: 'mgba_standalone',
      psx: 'duckstation',
      ps2: 'pcsx2',
      ps3: 'rpcs3',
      switch: 'ryujinx',
      xbox: 'xemu',
    },
    records: [],
  });

  // Always-current DB state for long async chains (setup wizard: scan -> transfer -> save),
  // where closures would otherwise see the state from the render they started in.
  const dbStateRef = useRef<PersistentDbState>(dbState);
  useEffect(() => {
    dbStateRef.current = dbState;
  }, [dbState]);

  const [downloadStatus, setDownloadStatus] = useState<string>('');

  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  // Хаки, которые 1G1R предлагает перенести в hackroms/. / Hacks that 1G1R offers to move into hackroms/.
  const [hackMoveCandidates, setHackMoveCandidates] = useState<HackMoveCandidate[]>([]);
  const [logs, setLogs] = useState<string[]>(() => [
    tStatic('app.init.log1'),
    tStatic('app.init.log2'),
    tStatic('app.init.log3'),
  ]);

  const [libraryDirHandle, setLibraryDirHandle] = useState<any>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const importLibraryFileInputRef = useRef<HTMLInputElement | null>(null);
  const [currentActionText, setCurrentActionText] = useState<string>('');
  const [pendingRestoreHandles, setPendingRestoreHandles] = useState<
    Array<{ key: string; folderName: string }>
  >([]);

  const isAnyProcessRunning =
    isScanning ||
    isOrganizing ||
    isRenamingNumbered ||
    isScraping ||
    isCleaningMedia ||
    isRepairingSd ||
    isApplyingXml ||
    isCheckingRoms ||
    isProcessingBuffer;

  // Какие задачи идут сейчас и можно ли запустить новую (src/utils/taskConflicts.ts). Конфликт —
  // сообщение «Занято: идёт X» в строке состояния и журнале, а не молчаливый выход.
  // Which tasks are running and whether a new one may start (src/utils/taskConflicts.ts). A conflict
  // shows "Busy: X is running" in the status line and the log instead of silently returning.
  const runningTasks: Record<RunningTask, boolean> = {
    scan: isScanning,
    organize: isOrganizing,
    rename: isRenamingNumbered,
    applyXml: isApplyingXml,
    scrape: isScraping,
    cleanMedia: isCleaningMedia,
    checkRoms: isCheckingRoms,
    sdRepair: isRepairingSd,
    buffer: isProcessingBuffer,
  };
  const reportBusy = (kind: TaskKind): boolean => {
    const blocker = findBlockingTask(kind, runningTasks);
    if (!blocker) return false;
    const msg = tf('task.busy', { task: t(taskLabelKey(blocker)) });
    setCurrentActionText(msg);
    addLog(msg);
    return true;
  };

  const handleEmergencyStop = () => {
    stopRequestedRef.current = true;
    // Immediately unlock all UI state flags so buttons never stay disabled after clicking STOP!
    setIsScanning(false);
    setIsOrganizing(false);
    setIsRenamingNumbered(false);
    setIsScraping(false);
    setIsCleaningMedia(false);
    setIsRepairingSd(false);
    setIsApplyingXml(false);
    setIsCheckingRoms(false);
    setIsProcessingBuffer(false);
    setIsScanningPhantoms(false);
    const stopMsg = t('status.stoppedByUser');
    setCurrentActionText(stopMsg);
    addLog(stopMsg);
  };

  const addLog = (msg: string) => {
    const ts = new Date().toLocaleTimeString(getActiveLocale(), { hour12: false });
    // 1000 строк: при 250 ошибки из начала длинного скраппера вытеснялись итогами.
    // 1000 lines: with 250, errors from the start of a long scrape were pushed out by the summary.
    setLogs((prev) => [...prev.slice(-1000), `[${ts}] ${msg}`]);
  };

  // Необработанные ошибки окна раньше уходили только в консоль браузера, и в журнале их не было.
  // Unhandled window errors used to go only to the browser console and never reached the journal.
  const addLogRef = useRef(addLog);
  addLogRef.current = addLog;
  useEffect(() => {
    let last = '';
    let lastAt = 0;
    const report = (reason: unknown) => {
      const msg = describeAppError(reason);
      if (!msg || /ResizeObserver loop/i.test(msg)) return;
      const now = Date.now();
      if (msg === last && now - lastAt < 3000) return;
      last = msg;
      lastAt = now;
      addLogRef.current(tf('journal.err.app', { msg }));
    };
    const onError = (e: ErrorEvent) => report(e.error || e.message);
    const onRejection = (e: PromiseRejectionEvent) => report(e.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Задача закончилась: строка «⏳ Дозагрузка [2/117]» больше не висит как «готово», в строке
  // состояния и в шапке журнала — последняя запись журнала (итог или ошибка).
  // A task ended: "⏳ Downloading [2/117]" no longer hangs as "done"; the status line and the
  // journal header show the latest log entry (the summary or an error).
  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (wasRunningRef.current && !isAnyProcessRunning) setCurrentActionText('');
    wasRunningRef.current = isAnyProcessRunning;
  }, [isAnyProcessRunning]);

  // Bumped whenever a library/scan folder handle becomes usable, so an already opened DB
  // re-resolves its local covers and videos without a rescan.
  const [mediaAccessVersion, setMediaAccessVersion] = useState(0);
  const restoreInFlightRef = useRef(false);

  const applyGrantedHandle = (rec: StoredDirHandleRecord) => {
    if (rec.key === AEGIS_ROOT_HANDLE_KEY) {
      // Единая папка: включается, только если выбрана в настройках. / Single folder: only when chosen in Settings.
      if (loadAppSettings().storageMode === 'unified' && getActiveStorageLayout()?.root !== rec.handle) {
        void openStorageLayout(rec.handle).then((layout) => {
          if (!layout) return;
          // Восстановление при запуске: выбранные вручную папки не перезаписываем.
          // Restore on start: folders picked by hand are not overwritten.
          layoutRestoringRef.current = true;
          try {
            setActiveStorageLayout(layout);
          } finally {
            layoutRestoringRef.current = false;
          }
        });
      }
      return;
    }
    if (rec.key === 'library_root') {
      setLibraryDirHandle(rec.handle);
      setRootDirHandle((prev: any) => prev || rec.handle);
      setSelectedFolderName((prev) => prev || rec.folderName);
      // «Отдельные папки»: библиотека из aegisrom_db.json папки библиотеки. В единой папке её
      // загрузит включение раскладки (base/). / Separate folders: the library comes from the library
      // folder's file. In single-folder mode the layout switch-on loads it from base/.
      if (loadAppSettings().storageMode !== 'unified') void loadLibraryFromFolder(rec.handle);
    } else if (rec.key === 'scan_root') {
      setRootDirHandle(rec.handle);
      setSelectedFolderName(rec.folderName);
    } else if (rec.key === 'sort_target') {
      setSortTargetDirHandle(rec.handle);
      setSortTargetFolderName(rec.folderName);
    } else if (rec.key === 'sd_target') {
      setSdTargetDirHandle(rec.handle);
      setSdTargetFolderName(rec.folderName);
    } else if (rec.key === 'buffer_source') {
      setBufferDirHandle(rec.handle);
      setBufferFolderName(rec.folderName);
    } else if (rec.key === 'combine_target') {
      setCombineTargetDirHandle(rec.handle);
      setCombineTargetFolderName(rec.folderName);
    }
  };

  // Library first: it is the folder covers and videos are read from.
  const HANDLE_PRIORITY = [AEGIS_ROOT_HANDLE_KEY, 'library_root', 'scan_root', 'sort_target', 'combine_target', 'sd_target', 'buffer_source'];
  const sortHandleRecords = (records: StoredDirHandleRecord[]) =>
    [...records].sort((a, b) => {
      const ia = HANDLE_PRIORITY.indexOf(a.key);
      const ib = HANDLE_PRIORITY.indexOf(b.key);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

  /**
   * Re-grants every saved folder. With allowPrompt the browser shows its permission dialog
   * (needs a user gesture). Chrome/Edge offer "Allow on every visit" there, after which the
   * folders open silently on every launch. One prompt per distinct folder: handles that point
   * to the same directory (library_root and scan_root usually do) share the grant.
   */
  const restoreSavedFolderPermissions = async (allowPrompt: boolean) => {
    const records = sortHandleRecords(await listAllSavedDirectoryHandles());
    const stillPrompt: Array<{ key: string; folderName: string }> = [];
    const grantedNames: string[] = [];
    const grantedHandles: any[] = [];
    let mediaRootGranted = false;

    for (const rec of records) {
      let perm = await checkOrRequestHandlePermission(rec.handle, 'readwrite', false);
      if (perm === 'prompt' && allowPrompt) {
        let sameAsGranted = false;
        for (const g of grantedHandles) {
          try {
            if (typeof g.isSameEntry === 'function' && (await g.isSameEntry(rec.handle))) {
              sameAsGranted = true;
              break;
            }
          } catch {}
        }
        // Same directory already granted: the re-query above should have returned granted;
        // don't open a second dialog for it.
        if (!sameAsGranted) {
          perm = await checkOrRequestHandlePermission(rec.handle, 'readwrite', true);
        }
      }
      if (perm === 'granted') {
        applyGrantedHandle(rec);
        grantedHandles.push(rec.handle);
        grantedNames.push(rec.folderName);
        if (rec.key === 'library_root' || rec.key === 'scan_root' || rec.key === AEGIS_ROOT_HANDLE_KEY) mediaRootGranted = true;
      } else if (perm === 'prompt') {
        stillPrompt.push({ key: rec.key, folderName: rec.folderName });
      }
    }

    setPendingRestoreHandles(stillPrompt);
    if (mediaRootGranted) setMediaAccessVersion((v) => v + 1);
    return { grantedNames: Array.from(new Set(grantedNames)), stillPrompt };
  };

  // Restore persisted FileSystemDirectoryHandles from IndexedDB on launch
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { grantedNames, stillPrompt } = await restoreSavedFolderPermissions(false);
      if (!mounted) return;
      // Доступа к папке библиотеки ещё нет: на экране копия из кеша, файл папки загрузится после доступа.
      // No access to the library folder yet: the screen shows the cache copy; the folder file loads once access is given.
      const waitLib = stillPrompt.find((h) => h.key === AEGIS_ROOT_HANDLE_KEY || h.key === 'library_root');
      if (waitLib) addLog(tf('core.lib.cacheLog', { name: waitLib.folderName }));
      const legacy = await listLegacyBrowserFolderNames();
      if (mounted && legacy.length > 0) addLog(tf('app.perm.legacyBrowserFolders', { names: legacy.join(', ') }));
      if (grantedNames.length > 0) {
        addLog(tf('app.perm.restoredLog', { names: grantedNames.join(', ') }));
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // ==========================================================================
  // Единая папка (utils/storageLayout.ts) / single-folder storage mode
  // ==========================================================================
  const layoutRestoringRef = useRef(false);
  useEffect(
    () =>
      subscribeStorageLayout(() => {
        const layout = getActiveStorageLayout();
        if (!layout) {
          addLog(t('storage.offLog'));
          return;
        }
        const restoring = layoutRestoringRef.current;
        const roms = layout.dirs.roms;
        const rootName = layout.root.name;
        addLog(tf('storage.activatedLog', { name: rootName }));
        void (async () => {
          // Ромы, библиотека, сортировка и комбайн смотрят в roms/. При восстановлении — только если пусто.
          // ROMs, library, sorting and combine point at roms/. On restore only where nothing is saved.
          // При восстановлении оставляем только папки внутри этой единой папки: сохранённые
          // ссылки на старое место (прошлая база, источник мастера) заменяются на roms/.
          // On restore only folders inside this single folder are kept: saved links to an old
          // location (the previous library, the wizard source) are replaced with roms/.
          const keys = ['library_root', 'scan_root', 'sort_target', 'combine_target'];
          let keptInside = 0;
          for (const key of keys) {
            if (restoring) {
              const rec = await loadDirectoryHandleRecord(key);
              if (rec?.handle && (await isInsideActiveLayout(rec.handle))) {
                keptInside++;
                continue;
              }
              if (rec?.handle) addLog(tf('core.layout.relinkLog', { key, from: rec.folderName, to: `${rootName}/roms` }));
            }
            await saveDirectoryHandle(key, roms, roms.name);
            applyGrantedHandle({ key, folderName: roms.name, handle: roms, updatedAt: new Date().toISOString() });
          }
          setPendingRestoreHandles((prev) => prev.filter((h) => !keys.includes(h.key)));
          if (!restoring || keptInside < keys.length) {
            setLibraryDirHandle(roms);
            setRootDirHandle(roms);
            setSelectedFolderName(roms.name);
          }
          // Следы старых ошибок в корне (лишний aegisrom_db.json, пустые images/videos/marquees).
          // Traces of old bugs in the root (a stray aegisrom_db.json, empty images/videos/marquees).
          try {
            const tidy = await tidyLayoutRoot(layout);
            if (tidy.movedDb) addLog(tf('core.layout.movedDbLog', { name: rootName, file: tidy.movedDb }));
            if (tidy.removedDirs.length) addLog(tf('core.layout.removedDirsLog', { list: tidy.removedDirs.join(', ') }));
            if (tidy.keptDirs.length) addLog(tf('core.layout.keptDirsLog', { list: tidy.keptDirs.join(', ') }));
          } catch {}
          // Библиотека — из base/aegisrom_db.json этой папки. / The library comes from this folder's base/aegisrom_db.json.
          await loadLibraryFromFolder(roms);
          // BIOS: папка bios/, если своя ещё не выбрана. / BIOS: bios/ unless one is already chosen.
          if (layout.dirs.bios && !(await loadDirectoryHandleRecord(BIOS_HANDLE_KEY))) {
            await saveDirectoryHandle(BIOS_HANDLE_KEY, layout.dirs.bios, layout.dirs.bios.name);
          }
          setMediaAccessVersion((v) => v + 1);
          // Хеши: data/ ↔ папка DAT приложения. / Hashes: data/ ↔ the app DAT folder.
          try {
            const res = await syncDatsWithLayout();
            if (res.imported > 0) addLog(tf('storage.datSyncLog', { count: res.imported }));
          } catch {}
        })();
      }),
    []
  );

  const handleRestoreSavedFolderPermissions = async () => {
    if (restoreInFlightRef.current) return;
    restoreInFlightRef.current = true;
    try {
      const { grantedNames } = await restoreSavedFolderPermissions(true);
      if (grantedNames.length > 0) {
        const msg = tf('app.perm.grantedLog', { names: grantedNames.join(', ') });
        setCurrentActionText(msg);
        addLog(msg);
      }
    } finally {
      restoreInFlightRef.current = false;
    }
  };

  // The browser only shows the permission dialog inside a user gesture. While saved folders
  // still wait for permission, the first click or key press anywhere in the app asks for them,
  // so covers load right after opening a DB instead of after a trip to Tools.
  const pendingRestoreCount = pendingRestoreHandles.length;
  useEffect(() => {
    if (pendingRestoreCount === 0) return;
    const onGesture = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.key === 'Escape' || e.repeat)) return;
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      void handleRestoreSavedFolderPermissions();
    };
    window.addEventListener('click', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    return () => {
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
    };
  }, [pendingRestoreCount]);

  // Версии медиа рома (utils/mediaVersions.ts): папка консоли и имя, под которым лежат картинки.
  // Сначала ром сеанса (есть handle), затем папка библиотеки + relativePath.
  // A ROM's media versions: its console folder and media stem. A session ROM first (it has a
  // handle), then the library folder + relativePath.
  const resolveRowMediaDir = async (row: UnifiedGameRow): Promise<{ dir: any; stems: string[] } | null> => {
    const stemOf = (name?: string) => String(name || '').replace(/\.[^/.]+$/, '').trim();
    const multi = Boolean(row.isMultiDisc || (row.discs && row.discs.length > 1));
    const session = romsRef.current.find((x) => x.id === row.id);
    if (session && (session.targetDirHandle || session.parentHandle)) {
      const stem =
        session.isMultiDisc && session.multiDiscFolderName ? session.multiDiscFolderName.trim() : stemOf(session.fileName);
      return { dir: session.targetDirHandle || session.parentHandle, stems: [stem] };
    }
    const parts = String(row.relativePath || '').split(/[\\/]/).filter(Boolean);
    const fileStem = multi ? parts[parts.length - 2] || '' : stemOf(parts[parts.length - 1]);
    const stems = Array.from(
      new Set(
        [fileStem, multi ? row.multiDiscFolderName || row.cleanFile : stemOf(row.cleanFile), multi ? '' : stemOf(row.oldFile)]
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      )
    );
    if (row.parentHandle && !multi) return { dir: row.parentHandle, stems };
    const base = romsRootFor(libraryDirHandle || rootDirHandle);
    if (!base || parts.length < 2) return null;
    const dirParts = parts.slice(0, multi ? -2 : -1);
    const walk = async (segs: string[]) => {
      let d = base;
      for (const p of segs) d = await d.getDirectoryHandle(p);
      return d;
    };
    try {
      return { dir: await walk(dirParts), stems };
    } catch {}
    // relativePath может начинаться с имени самой папки. / relativePath may start with the folder's own name.
    if (dirParts[0] && dirParts[0] === base.name) {
      try {
        return { dir: await walk(dirParts.slice(1)), stems };
      } catch {}
    }
    return null;
  };

  // Папка медиа рома (ядро путей): media/<путь от roms/> единой папки или папка рома.
  // A ROM's media folder (path core): the single-folder media/<path under roms/> or the ROM folder.
  const resolveRowMediaHome = async (row: UnifiedGameRow): Promise<{ dir: any; stems: string[] } | null> => {
    const loc = await resolveRowMediaDir(row);
    if (!loc) return null;
    return { dir: await mediaHomeFor(loc.dir), stems: loc.stems };
  };

  // «Медиа игры» в карточке: все файлы рома в images/, marquees/, videos/, manuals/ и media/<вид>/.
  // Ссылки blob: прошлой игры отзываются при выборе следующей.
  // "Game media" in the card: every file of the ROM in the layout folders and media/<kind>/.
  // The previous game's blob: URLs are revoked when the next one is picked.
  const gameMediaUrlsRef = useRef<string[]>([]);
  const handleLoadGameMedia = async (row: UnifiedGameRow): Promise<GameMediaItem[] | null> => {
    for (const u of gameMediaUrlsRef.current) URL.revokeObjectURL(u);
    gameMediaUrlsRef.current = [];
    const loc = await resolveRowMediaDir(row).catch(() => null);
    if (!loc) return null;
    const stems = Array.from(new Set([...loc.stems, row.title].filter(Boolean)));
    // Ядро путей: медиа в media/<путь от roms/> единой папки и (старое) рядом с ромом.
    // Раньше искалось только рядом с ромом, поэтому «Медиа игры» было пустым при видимой обложке.
    // Path core: media in the single-folder media/<path under roms/> and (old) next to the ROM.
    // Only the ROM folder used to be searched, so "Game media" was empty while the cover showed.
    const found: Awaited<ReturnType<typeof listGameMediaInDir<File>>> = [];
    const seenMedia = new Set<string>();
    for (const dir of await mediaSearchDirsFor(loc.dir)) {
      for (const f of await listGameMediaInDir<File>(dir, stems)) {
        const key = `${f.kind}::${f.name}`.toLowerCase();
        if (seenMedia.has(key)) continue;
        seenMedia.add(key);
        found.push(f);
      }
    }
    // Большие файлы нативного окна — LazyFile, не Blob: тогда пусть ответит Go (/api/native/fs/game-media).
    // Large native-window files are LazyFile, not Blob: then Go answers instead.
    if (found.some((f) => !(f.file instanceof Blob))) return null;
    return found.map((f) => {
      const url = URL.createObjectURL(f.file);
      gameMediaUrlsRef.current.push(url);
      return { kind: f.kind, name: f.name, url, size: f.file.size };
    });
  };

  const handleLoadMediaVersions = async (row: UnifiedGameRow): Promise<MediaVersionsView | null> => {
    const loc = await resolveRowMediaHome(row);
    if (!loc) return null;
    const mf = await loadMediaVersionsManifest(loc.dir);
    const stem = loc.stems.find((s) => mf.items[s]) || loc.stems[0];
    const view: MediaVersionsView = { stem, slots: {} };
    const entry = mf.items[stem];
    if (!entry) return view;
    for (const slot of VERSION_SLOTS) {
      const e = entry[slot];
      if (!e) continue;
      const urls: Record<string, string> = {};
      for (const v of e.versions) {
        const f = await readMediaVersionFile(loc.dir, v);
        if (f) urls[v.id] = URL.createObjectURL(f);
      }
      view.slots[slot] = { entry: e, urls };
    }
    return view;
  };

  // Выбор пользователя: основной файл переписан, ссылка рома обновлена. / A user's pick: the main file is rewritten.
  const handleSelectMediaVersion = async (
    row: UnifiedGameRow,
    slot: VersionSlot,
    id: string | null
  ): Promise<string | null> => {
    const loc = await resolveRowMediaHome(row);
    if (!loc) {
      addLog(t('mv.noFolder'));
      return null;
    }
    const mf = await loadMediaVersionsManifest(loc.dir);
    const stem = loc.stems.find((s) => mf.items[s]) || loc.stems[0];
    const res = await selectMediaVersion(loc.dir, stem, slot, id);
    if (!res.file) return null;
    const active = res.manifest.items[stem]?.[slot]?.active || '';
    addLog(tf(id ? 'mv.selectLog' : 'mv.unpinLog', { title: row.title, slot: t(`mv.slot.${slot}`), id: active.toUpperCase() }));
    return URL.createObjectURL(res.file);
  };

  // Hydrates expired blob: URLs / missing covers & videos when opening an existing DB file (.json) without re-scanning
  const handleResolveMediaForDbRows = async (
    rows: UnifiedGameRow[],
    libraryPathHint?: string,
    // По клику пользователя можно спросить доступ к сохранённой папке. / On a user click, folder access may be asked.
    interactive = false
  ): Promise<UnifiedGameRow[]> => {
    if (!rows || rows.length === 0) return rows;

    const cleanedRows = rows.map((r) => ({
      ...r,
      boxArtUrl: isDeadOrLocalBlobUrl(r.boxArtUrl) ? undefined : r.boxArtUrl,
      videoUrl: isDeadOrLocalBlobUrl(r.videoUrl) ? undefined : r.videoUrl,
    }));

    // 1. Локальные медиа через Go (/api/native/fs/resolve-media): картинки по видам, как у Библиотеки.
    // Один обход папки на запрос, поэтому отправляем все строки сразу.
    // 1. Local media via Go: images by kind, like the Library. One folder walk per request, so all rows go at once.
    const afterNative = [...cleanedRows];
    if (isNativeDesktopHost) {
      try {
        const resp = await fetch('/api/native/fs/resolve-media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            libraryPath: libraryPathHint || dbState.masterLibraryPath || selectedFolderName,
            // media/ единой папки повторяет дерево roms/. / The single-folder media/ mirrors roms/.
            mediaRoots: [layoutDir('media')?.path].filter((p): p is string => typeof p === 'string' && p !== ''),
            items: cleanedRows.map((r) => ({
              id: r.id,
              title: r.title,
              oldFile: r.oldFile,
              cleanFile: r.cleanFile,
              // Путь рома: медиа берётся из его папки консоли. / ROM path: media comes from its console folder.
              relativePath: r.relativePath,
            })),
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          const map = new Map<string, { boxArtUrl?: string; videoUrl?: string; media?: MediaSet; kinds?: string[] }>();
          for (const it of data?.results || []) {
            map.set(it.id, it);
          }
          for (let i = 0; i < afterNative.length; i++) {
            const m = map.get(afterNative[i].id);
            if (!m) continue;
            const row = afterNative[i];
            const media = m.media ? { ...(stripBlobMedia(row.media) || {}), ...m.media } : row.media;
            afterNative[i] = {
              ...row,
              media,
              boxArtUrl: (m.media ? preferredCoverUrl(media || {}) : undefined) || m.boxArtUrl || row.boxArtUrl,
              videoUrl: m.videoUrl || row.videoUrl,
              // Виды медиа для фильтра «Медиа» (фон, карты, носитель…). / Media kinds for the "Media" filter.
              mediaKinds: m.kinds && m.kinds.length ? m.kinds : row.mediaKinds,
            };
          }
        }
      } catch {}
    }

    // 2. Check Browser IndexedDB saved FileSystemDirectoryHandle if permission is granted
    let activeHandle = libraryDirHandle || rootDirHandle;
    if (!activeHandle) {
      const savedRec = await findSavedHandleMatchingPath(
        libraryPathHint || selectedFolderName || dbState.masterLibraryPath
      );
      if (savedRec) {
        const perm = await checkOrRequestHandlePermission(savedRec.handle, 'read', interactive);
        if (perm === 'granted') {
          activeHandle = savedRec.handle;
        }
      }
    }

    if (activeHandle) {
      try {
        const mediaIdx = await collectLocalMediaFromHandle(activeHandle, 5, [layoutDir('media')]);
        const CHUNK_SIZE = 350;
        for (let i = 0; i < afterNative.length; i++) {
          const r = afterNative[i];
          const oldStem = (r.oldFile || '').replace(/\.[^/.]+$/, '').toLowerCase();
          const cleanStem = (r.cleanFile || '').replace(/\.[^/.]+$/, '').toLowerCase();
          const titleNorm = r.title.toLowerCase().replace(/[^a-z0-9а-яё]/gi, '');

          let imgFile: File | undefined;
          let vidFile: File | undefined;
          const stemKeys = [oldStem, cleanStem, r.title.toLowerCase(), titleNorm];
          // Сначала медиа из папки консоли рома (иерархия папок), потом по одному имени.
          // Media from the ROM's console folder first (folder hierarchy), then by name alone.
          const romRel = r.relativePath || r.oldFile || '';
          const scopedHit = await mediaIdx.scoped.lookup(stemKeys, romRel, readImageSize);
          imgFile = scopedHit.image;
          vidFile = scopedHit.video;
          if (!romRel) {
            for (const k of stemKeys) {
              if (!k) continue;
              if (!imgFile && mediaIdx.imagesByStem.has(k)) imgFile = mediaIdx.imagesByStem.get(k);
              if (!vidFile && mediaIdx.videosByStem.has(k)) vidFile = mediaIdx.videosByStem.get(k);
            }
          }
          // Картинки по видам; обложкой становится боксарт. / Images by kind; box art becomes the cover.
          let media: MediaSet | undefined = stripBlobMedia(r.media);
          if (imgFile) {
            const files = Object.keys(scopedHit.kinds).length
              ? scopedHit.kinds
              : await mediaIdx.kinds.lookup(stemKeys, readImageSize);
            const local: MediaSet = {};
            const urlOf = new Map<File, string>();
            for (const kind of MEDIA_KINDS) {
              const f = files[kind];
              if (!f) continue;
              let u = urlOf.get(f);
              if (!u) {
                u = URL.createObjectURL(f);
                urlOf.set(f, u);
              }
              local[kind] = u;
            }
            if (Object.keys(local).length > 0) media = { ...(media || {}), ...local };
          }
          // Все виды медиа игры (фон, карты, носитель, Steam grid…) для фильтра «Медиа».
          // All media kinds of the game (fan art, maps, cartridge, Steam grid…) for the "Media" filter.
          const foundKinds = lookupMediaKinds(mediaIdx, [...stemKeys, r.title]);
          if (foundKinds.length) {
            afterNative[i] = {
              ...afterNative[i],
              mediaKinds: Array.from(new Set([...(afterNative[i].mediaKinds || []), ...foundKinds])),
            };
          }
          // Мануал (PDF) рядом с ромом или в media/manuals. / A manual next to the ROM or in media/manuals.
          if (mediaIdx.manualsByStem.size > 0) {
            let manual: { file: File; path: string } | undefined;
            for (const k of [oldStem, cleanStem, r.title.toLowerCase(), titleNorm]) {
              if (k && !manual) manual = mediaIdx.manualsByStem.get(k);
            }
            if (manual) {
              afterNative[i] = { ...afterNative[i], manualFile: manual.file, manualRel: manual.path };
            }
          }
          if (imgFile || vidFile) {
            const cover = media ? preferredCoverUrl(media) : undefined;
            afterNative[i] = {
              ...afterNative[i],
              media,
              boxArtUrl: cover || (imgFile ? URL.createObjectURL(imgFile) : r.boxArtUrl),
              videoUrl: vidFile ? URL.createObjectURL(vidFile) : r.videoUrl,
            };
          }
          // Yield to event loop every 350 items on large DBs so UI stays completely responsive
          if (i > 0 && i % CHUNK_SIZE === 0) {
            await new Promise((res) => setTimeout(res, 0));
          }
        }
      } catch {}
    }

    // Раньше здесь шёл запрос /api/r36s/scrape-batch (индекс и обложки libretro) для первых 80 строк
    // при каждом открытии и прокрутке базы, без действия пользователя. Теперь медиа из сети
    // берёт только скраппер по кнопке. / The /api/r36s/scrape-batch call (libretro index and covers)
    // for the first 80 rows used to run on every database open and scroll without a user action.
    // Online media now comes only from the scraper button.
    return afterNative;
  };

  // ---------------------------------------------------------------------------------------------
  // Файл библиотеки в папке пользователя (ядро: core/libraryFile.ts + core/storage.ts).
  // Папка файла = libraryDbDirFor(папка библиотеки): base/ единой папки или сама папка.
  // Пока доступа к папке нет, показывается копия из кеша приложения. Как только доступ есть,
  // библиотека читается из файла (он главный), а изменения базы папки (db_scanned_live) пишутся
  // в него с задержкой. Пока файл папки не прочитан, в него ничего не пишется, чтобы старый кеш
  // не затёр новую базу.
  // The library file in the user's folder. Until folder access exists, the app cache copy shows.
  // With access the library is read from the file (it wins), and changes to the folder database
  // (db_scanned_live) are written back with a delay. Nothing is written before the folder file is
  // read, so an old cache never overwrites a new library.
  // ---------------------------------------------------------------------------------------------
  const FOLDER_DB_ID = 'db_scanned_live';
  const [folderDatabase, setFolderDatabase] = useState<{
    payload: any;
    pathHint: string;
    folderName: string;
    nonce: number;
  } | null>(null);
  /** Папка файла библиотеки, уже прочитанная в этом сеансе (в неё можно писать). / The library file folder read this session. */
  const libraryFileDirRef = useRef<{ dir: any; label: string } | null>(null);
  const libraryWriteTimerRef = useRef<number | null>(null);
  const libraryLoadingRef = useRef<any>(null);

  const writeLibraryFileNow = async (): Promise<boolean> => {
    const target = libraryFileDirRef.current;
    const active = activeDbRef.current;
    if (!target || !active || active.builtin || active.id !== FOLDER_DB_ID) return false;
    try {
      await writeLibraryFile(
        target.dir,
        buildLibraryFile({
          name: target.label,
          libraryPath: target.label,
          rows: active.rows,
          manualEdits: exportManualEdits(),
          manualGroups: exportManualGroups(),
          state: dbStateRef.current,
        })
      );
      return true;
    } catch (e) {
      addLog(tf('core.lib.writeFailLog', { dir: target.label, err: String((e as any)?.message || e) }));
      return false;
    }
  };

  function scheduleLibraryFileWrite() {
    if (!libraryFileDirRef.current) return;
    if (libraryWriteTimerRef.current) window.clearTimeout(libraryWriteTimerRef.current);
    libraryWriteTimerRef.current = window.setTimeout(() => {
      libraryWriteTimerRef.current = null;
      void writeLibraryFileNow();
    }, 4000);
  }

  /**
   * Читает библиотеку из папки (libraryDir — папка библиотеки или roms/ единой папки) и делает
   * её текущей. После этого изменения пишутся в этот файл.
   * Reads the library from the folder and makes it current. Changes then go to this file.
   */
  const loadLibraryFromFolder = async (libraryDir: any): Promise<'loaded' | 'empty' | 'none'> => {
    if (!libraryDir) return 'none';
    const dir = libraryDbDirFor(libraryDir);
    const layout = getActiveStorageLayout();
    const label = layout ? `${layout.root.name}/base` : libraryDir.name;
    const prev = libraryFileDirRef.current;
    let same = false;
    try {
      same = Boolean(prev && (prev.dir === dir || (await prev.dir.isSameEntry?.(dir))));
    } catch {}
    if (same || libraryLoadingRef.current === dir) return 'none';
    libraryLoadingRef.current = dir;
    let file: Awaited<ReturnType<typeof readLibraryFile>> = null;
    try {
      file = await readLibraryFile(dir);
    } finally {
      libraryLoadingRef.current = null;
    }
    libraryFileDirRef.current = { dir, label };
    setLibraryFileLabel(`${label}/aegisrom_db.json`);
    if (file?.state && Array.isArray(file.state.records)) {
      const nextState = { ...dbStateRef.current, ...file.state } as PersistentDbState;
      dbStateRef.current = nextState;
      setDbState(nextState);
    }
    if (file?.rows && file.rows.length > 0) {
      setFolderDatabase({
        payload: file.raw,
        pathHint: `${label}/aegisrom_db.json`,
        folderName: layout ? layout.root.name : libraryDir.name,
        nonce: Date.now(),
      });
      // Ромы сеанса от прежней базы больше не годятся. / Session ROMs of the previous library no longer apply.
      sessionSourceRef.current = null;
      setSessionSource(null);
      romsRef.current = [];
      setRoms([]);
      addLog(tf('core.lib.loadedLog', { dir: label, count: file.rows.length }));
      return 'loaded';
    }
    addLog(tf('core.lib.noFileLog', { dir: label }));
    // Файла с играми нет: текущая база папки запишется туда. / No file with games: the folder database is written there.
    scheduleLibraryFileWrite();
    return 'empty';
  };

  useEffect(() => {
    let mounted = true;
    fetch('/api/db/state')
      .then((r) => r.json())
      .then((data: PersistentDbState) => {
        if (mounted && data && Array.isArray(data.records)) {
          setDbState(data);
        }
      })
      .catch(() => {
        try {
          const cached =
            localStorage.getItem('aegisrom_v0_5_db') ||
            localStorage.getItem('aegisrom_v5_db');
          if (cached && mounted) {
            setDbState(JSON.parse(cached));
          }
        } catch {}
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleUpdateDbState = async (next: PersistentDbState) => {
    dbStateRef.current = next;
    setDbState(next);
    if ((next.records?.length || 0) <= 400) {
      try {
        localStorage.setItem('aegisrom_v0_5_db', JSON.stringify(next));
      } catch {}
    }
    try {
      await fetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: next }),
      });
    } catch {}
  };

  const handleSyncDatabase = async () => {
    if (isSyncingDb) return;
    setIsSyncingDb(true);
    try {
      const updated: PersistentDbState = {
        ...dbState,
        lastSyncedAt: new Date().toISOString(),
      };
      const resp = await fetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: updated }),
      });
      const data = await resp.json();
      if (data?.state) {
        setDbState(data.state);
      } else {
        setDbState(updated);
      }
      addLog(
        tf('app.db.deltaSyncLog', { count: dbState.records.length })
      );
    } catch {
      addLog(t('app.db.cacheSyncLog'));
    } finally {
      setIsSyncingDb(false);
    }
  };

  const handleResetSeedDatabase = async () => {
    setIsSyncingDb(true);
    try {
      const resp = await fetch('/api/db/reset-seed', { method: 'POST' });
      const data = await resp.json();
      if (data?.state) {
        setDbState(data.state);
        addLog(
          tf('app.db.restoredLog', { count: data.state.records.length })
        );
      }
    } catch {}
    setIsSyncingDb(false);
  };

  const syncScannedRomsIntoDb = (
    deduplicated: ScannedRomFile[],
    folderTitle: string,
    replaceAll = false
  ) => {
    const dbState = dbStateRef.current;
    const winners = deduplicated.filter((r) => r.status === 'verified');
    if (winners.length === 0 && !replaceAll) return;

    const existingByKey = new Map<string, PersistentRomRecord>();
    const existingById = new Map<string, string>();

    if (!replaceAll) {
      for (const rec of dbState.records) {
        const k = `${rec.consoleCode}::${rec.comparisonKey}`;
        existingByKey.set(k, rec);
        existingById.set(rec.id, k);
      }
    }

    for (const w of winners) {
      const extMeta = EXTENDED_CONSOLE_CATALOG[w.consoleCode] || EXTENDED_CONSOLE_CATALOG.psx;
      const { genre, releaseYear } = inferGenreAndYear(w.cleanTitle, w.consoleCode);
      const discSuffix = !w.isMultiDisc && w.discNumber ? `::disc_${w.discNumber}` : '';
      const key = `${w.consoleCode}::${w.comparisonKey}${discSuffix}`;

      // Prune any previous record referencing this exact ROM ID under an old key (prevents DB doubling after rename/sort!)
      const scanId = `scan_${w.id}`;
      const oldKeyForId = existingById.get(scanId) || existingById.get(w.id);
      if (oldKeyForId && oldKeyForId !== key) {
        existingByKey.delete(oldKeyForId);
      }
      const prev = existingByKey.get(key);

      const boxArtUrl =
        w.scrapedBoxArtUrl ||
        prev?.boxArtUrl ||
        `https://thumbnails.libretro.com/${encodeURIComponent(
          extMeta.libretroSystem
        )}/Named_Boxarts/${encodeURIComponent(w.cleanTitle)}.png`;

      existingByKey.set(key, {
        id: prev?.id || scanId,
        title: w.cleanTitle,
        cleanTitle: w.cleanTitle,
        comparisonKey: w.comparisonKey,
        consoleCode: w.consoleCode,
        generationShort:
          extMeta.generationShort === 'Handheld'
            ? tStatic('cat.portableGen')
            : extMeta.generationShort,
        bitness: extMeta.bitness,
        genre: prev?.genre || genre,
        releaseYear: prev?.releaseYear || releaseYear,
        region: w.region,
        language: w.isRussian ? 'RUS' : w.region === 'Japan' ? 'JPN' : 'ENG',
        isRussian: w.isRussian,
        fileName: w.canonicalName,
        masterPath: `${dbState.masterLibraryPath}/${w.consoleCode}/${w.canonicalName}`,
        sdCardPath: `${folderTitle}/${w.relativePath}`,
        sdCardFileName: w.fileName,
        sdCardRegion: w.region,
        sdCardLanguage: w.isRussian ? 'RUS' : w.region === 'Japan' ? 'JPN' : 'ENG',
        hasUpgradeCandidate: w.isNumberedName,
        upgradeSelected: w.isNumberedName,
        upgradeReason: w.isNumberedName
          ? tf('app.db.upgradeNumberedReason', {
              old: w.fileName,
              next: w.canonicalName,
            })
          : undefined,
        fileSize: w.fileSize,
        crc32: w.headerlessCrc32,
        dependencies: [w.canonicalName],
        preferredEmulatorId:
          dbState.starredEmulatorsByConsole[w.consoleCode] || extMeta.defaultEmulatorId,
        boxArtUrl,
        lastSyncedAt: new Date().toISOString(),
      });
    }

    const nextState: PersistentDbState = {
      ...dbState,
      sdCardMountPath: folderTitle || dbState.sdCardMountPath,
      lastSyncedAt: new Date().toISOString(),
      records: Array.from(existingByKey.values()),
    };
    handleUpdateDbState(nextState);
  };

  const getPriorityArray = (preset: string): string[] => {
    switch (preset) {
      case 'usa_first':
        return ['USA', 'Europe', 'Russia', 'Japan', 'World'];
      case 'eur_first':
        return ['Europe', 'USA', 'Russia', 'Japan', 'World'];
      case 'jpn_first':
        return ['Japan', 'USA', 'Europe', 'Russia', 'World'];
      default:
        return ['Russia', 'USA', 'Europe', 'Japan', 'World'];
    }
  };

  const handlePriorityChange = (newPreset: string) => {
    setPriorityPreset(newPreset);
    if (roms.length > 0) {
      const expanded = expandMultiDiscScannedRoms(roms);
      const deduped = deduplicateAcrossSubfolders(expanded, getPriorityArray(newPreset));
      const collapsed = collapseMultiDiscScannedRoms(deduped, filenameConfigRef.current);
      romsRef.current = collapsed;
      setRoms(collapsed);
      addLog(t('app.db.reDedupLog'));
    }
  };

  const handleDownloadExe = () => {
    setDownloadStatus(t('app.download.setupStart'));
    addLog(t('app.download.setupDoneLog'));
    setTimeout(() => {
      setDownloadStatus(t('app.download.setupDoneStatus'));
    }, 800);
  };

  const handleDownloadZip = () => {
    setDownloadStatus(t('app.download.zipStart'));
    addLog(t('app.download.zipDoneLog'));
    setTimeout(() => {
      setDownloadStatus(t('app.download.zipDoneStatus'));
    }, 800);
  };

  const parseCueFileReferences = (cueText: string): string[] => {
    const refs: string[] = [];
    const seen = new Set<string>();
    const quotedRe = /^\s*FILE\s+"([^"]+)"/gim;
    let m: RegExpExecArray | null;
    while ((m = quotedRe.exec(cueText)) !== null) {
      const raw = m[1].replace(/\\/g, '/').split('/').pop()?.trim();
      if (raw && !seen.has(raw.toLowerCase())) {
        seen.add(raw.toLowerCase());
        refs.push(raw);
      }
    }
    if (refs.length === 0) {
      const unquotedRe = /^\s*FILE\s+(\S+)\s+(?:BINARY|MOTOROLA|AIFF|WAVE|MP3)/gim;
      while ((m = unquotedRe.exec(cueText)) !== null) {
        const raw = m[1].replace(/\\/g, '/').split('/').pop()?.trim();
        if (raw && !seen.has(raw.toLowerCase())) {
          seen.add(raw.toLowerCase());
          refs.push(raw);
        }
      }
    }
    return refs;
  };

  interface DiscoveredScanEntry {
    file: File;
    relPath: string;
    parentHandle: any;
    gamelistMap?: Map<string, string>;
    companionFiles?: File[];
    cueText?: string;
    pairedFormatExt?: string;
  }

  // Pairs optical disc descriptors (.cue, .ccd, .mds, .gdi) with their actual track images (.bin, .img, .iso, .mdf, .sub, .wav)
  // so 1 KB descriptors never appear alone and track images aren't duplicated as separate games.
  const pairDiscCueAndTrackFiles = async (
    entries: DiscoveredScanEntry[]
  ): Promise<DiscoveredScanEntry[]> => {
    const byFolder = new Map<string, DiscoveredScanEntry[]>();
    for (const entry of entries) {
      const slash = entry.relPath.lastIndexOf('/');
      const folderKey = slash !== -1 ? entry.relPath.slice(0, slash).toLowerCase() : '';
      const arr = byFolder.get(folderKey) || [];
      arr.push(entry);
      byFolder.set(folderKey, arr);
    }

    const claimedTrackRelPaths = new Set<string>();

    for (const folderEntries of byFolder.values()) {
      const trackCandidates = folderEntries.filter((e) => {
        const ln = e.file.name.toLowerCase();
        return (
          ln.endsWith('.bin') ||
          ln.endsWith('.img') ||
          ln.endsWith('.iso') ||
          ln.endsWith('.raw') ||
          ln.endsWith('.wav') ||
          ln.endsWith('.sub') ||
          ln.endsWith('.mdf')
        );
      });
      const byExactName = new Map<string, DiscoveredScanEntry>();
      for (const tc of trackCandidates) {
        byExactName.set(tc.file.name.toLowerCase(), tc);
      }

      // 1. Pair .cue sheets with .bin / .img / .iso / .wav (+ claim sibling CloneCD .ccd/.sub if same stem)
      const cueEntries = folderEntries.filter((e) => e.file.name.toLowerCase().endsWith('.cue'));
      for (const cueEntry of cueEntries) {
        let cueText = '';
        try {
          cueText = await cueEntry.file.text();
        } catch {}
        cueEntry.cueText = cueText;

        const refs = parseCueFileReferences(cueText);
        const matchedTracks: File[] = [];
        const matchedSet = new Set<string>();

        for (const refName of refs) {
          const hit = byExactName.get(refName.toLowerCase());
          if (hit && !matchedSet.has(hit.relPath)) {
            matchedTracks.push(hit.file);
            matchedSet.add(hit.relPath);
            claimedTrackRelPaths.add(hit.relPath);
          }
        }

        const cueStem = cueEntry.file.name.replace(/\.cue$/i, '').toLowerCase();
        if (matchedTracks.length === 0) {
          const stemTracks = trackCandidates
            .filter((tc) => {
              if (claimedTrackRelPaths.has(tc.relPath)) return false;
              const tName = tc.file.name.toLowerCase();
              if (tName.endsWith('.sub')) return false;
              const tStem = tName.replace(/\.[^/.]+$/, '');
              return (
                tStem === cueStem ||
                tStem.startsWith(`${cueStem} (track`) ||
                tStem.startsWith(`${cueStem}_track`)
              );
            })
            .sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true }));

          for (const st of stemTracks) {
            matchedTracks.push(st.file);
            claimedTrackRelPaths.add(st.relPath);
          }
        }

        // Attach sibling .ccd/.sub of the same stem (CloneCD bundles often include both .cue and .ccd alongside .img)
        for (const sibling of folderEntries) {
          if (claimedTrackRelPaths.has(sibling.relPath)) continue;
          const sLow = sibling.file.name.toLowerCase();
          const sStem = sLow.replace(/\.[^/.]+$/, '');
          if (sStem === cueStem && (sLow.endsWith('.ccd') || sLow.endsWith('.sub'))) {
            claimedTrackRelPaths.add(sibling.relPath);
            if (matchedTracks.length > 0) {
              matchedTracks.push(sibling.file);
            }
          }
        }

        if (matchedTracks.length > 0) {
          cueEntry.companionFiles = matchedTracks;
          const primaryName = matchedTracks[0].name.toLowerCase();
          cueEntry.pairedFormatExt = primaryName.endsWith('.img')
            ? '.img+.cue'
            : primaryName.endsWith('.iso')
            ? '.iso+.cue'
            : '.bin+.cue';
        }
      }

      // 2. Pair standalone CloneCD .ccd (when no .cue claimed it) -> .img + .sub
      const ccdEntries = folderEntries.filter(
        (e) => e.file.name.toLowerCase().endsWith('.ccd') && !claimedTrackRelPaths.has(e.relPath)
      );
      for (const ccdEntry of ccdEntries) {
        const stem = ccdEntry.file.name.replace(/\.ccd$/i, '').toLowerCase();
        const imgMatch = trackCandidates.find(
          (tc) =>
            !claimedTrackRelPaths.has(tc.relPath) &&
            tc.file.name.toLowerCase() === `${stem}.img`
        );
        const subMatch = trackCandidates.find(
          (tc) =>
            !claimedTrackRelPaths.has(tc.relPath) &&
            tc.file.name.toLowerCase() === `${stem}.sub`
        );
        if (imgMatch) {
          const comps = [imgMatch.file];
          claimedTrackRelPaths.add(imgMatch.relPath);
          if (subMatch) {
            comps.push(subMatch.file);
            claimedTrackRelPaths.add(subMatch.relPath);
          }
          ccdEntry.companionFiles = comps;
          ccdEntry.pairedFormatExt = '.ccd+.img';
          ccdEntry.cueText = `FILE "${imgMatch.file.name}" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n`;
        }
      }

      // 3. Pair Alcohol 120% .mds + .mdf
      const mdsEntries = folderEntries.filter(
        (e) => e.file.name.toLowerCase().endsWith('.mds') && !claimedTrackRelPaths.has(e.relPath)
      );
      for (const mdsEntry of mdsEntries) {
        const stem = mdsEntry.file.name.replace(/\.mds$/i, '').toLowerCase();
        const mdfMatch = trackCandidates.find(
          (tc) =>
            !claimedTrackRelPaths.has(tc.relPath) &&
            tc.file.name.toLowerCase() === `${stem}.mdf`
        );
        if (mdfMatch) {
          claimedTrackRelPaths.add(mdfMatch.relPath);
          mdsEntry.companionFiles = [mdfMatch.file];
          mdsEntry.pairedFormatExt = '.mdf+.mds';
          mdsEntry.cueText = `FILE "${mdfMatch.file.name}" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n`;
        }
      }

      // 4. Pair Dreamcast .gdi + track01.bin / track02.raw / ...
      const gdiEntries = folderEntries.filter((e) => e.file.name.toLowerCase().endsWith('.gdi'));
      for (const gdiEntry of gdiEntries) {
        try {
          const gdiTxt = await gdiEntry.file.text();
          const gdiRefs: string[] = [];
          for (const line of gdiTxt.split(/\r?\n/)) {
            const m = line.match(/"([^"]+\.(?:bin|raw|iso))"/i) || line.match(/\s([^\s"]+\.(?:bin|raw|iso))\s+\d+\s*$/i);
            if (m && m[1]) gdiRefs.push(m[1].replace(/\\/g, '/').split('/').pop()!.trim());
          }
          const matchedGdi: File[] = [];
          for (const rName of gdiRefs) {
            const hit = byExactName.get(rName.toLowerCase());
            if (hit && !claimedTrackRelPaths.has(hit.relPath)) {
              claimedTrackRelPaths.add(hit.relPath);
              matchedGdi.push(hit.file);
            }
          }
          if (matchedGdi.length > 0) {
            gdiEntry.companionFiles = matchedGdi;
            gdiEntry.pairedFormatExt = '.gdi';
          }
        } catch {}
      }
    }

    // 5. Absorb .m3u playlist files when any of their referenced discs already exist in the scan
    // so scanning an organized multi-disc folder never creates an extra bogus 1 KB ROM row.
    const allDiscNames = new Set(entries.map((e) => e.file.name.toLowerCase()));
    const m3uEntries = entries.filter((e) => e.file.name.toLowerCase().endsWith('.m3u'));
    for (const m3uEntry of m3uEntries) {
      try {
        const m3uTxt = await m3uEntry.file.text();
        const refs = parseM3uPlaylistLines(m3uTxt);
        const matchesExistingDisc = refs.some((ref) => {
          const base = ref.split('/').pop()?.toLowerCase() || '';
          return base && allDiscNames.has(base);
        });
        if (matchesExistingDisc || refs.length > 0) {
          claimedTrackRelPaths.add(m3uEntry.relPath);
        }
      } catch {}
    }

    return entries.filter((e) => !claimedTrackRelPaths.has(e.relPath));
  };

  // Патчи из patch/: BPS и UPS хранят CRC32 исходника и результата, по ним связываем ромы и патчи.
  // Patches from patch/: BPS and UPS store source and target CRC32, used to link ROMs and patches.
  const linkScannedPatches = async (
    inspected: ScannedRomFile[],
    patchFiles: Array<{ file: File; relPath: string }>,
    // Файл с данными рома по relativePath: для ромов больше 16 МБ считаем полный CRC32.
    // ROM payload file by relativePath: ROMs over 16 MB get a full CRC32.
    payloadByRel?: Map<string, File>
  ) => {
    if (patchFiles.length === 0) return;
    const patchRefs: PatchFileRef[] = [];
    for (const p of patchFiles) {
      try {
        if (p.file.size > 64 * 1024 * 1024) continue;
        const info = readPatchInfo(new Uint8Array(await p.file.arrayBuffer()));
        if (!info) continue;
        patchRefs.push({
          name: p.file.name,
          relativePath: p.relPath,
          sourceCrc32: info.sourceCrc32,
          targetCrc32: info.targetCrc32,
          sourceSize: info.sourceSize,
          targetSize: info.targetSize,
        });
      } catch {}
    }
    let fullHashed = 0;
    for (let k = 0; k < inspected.length; k++) {
      const it = inspected[k];
      if (!it.mod) continue;
      const crcs: Array<string | undefined> = [it.crc32, it.headerlessCrc32];
      const payload = payloadByRel?.get(it.relativePath);
      if (payload && needsFullCrcForPatches(payload.size, patchRefs)) {
        try {
          const full = await computeRomCrc(payload);
          crcs.push(full.crc, full.headerless);
          fullHashed++;
        } catch {}
      }
      inspected[k] = {
        ...it,
        mod: linkPatchesToRom(it.mod, crcs, patchRefs),
      };
    }
    if (fullHashed > 0) addLog(tf('app.scan.patchFullCrc', { count: fullHashed }));
    addLog(tf('app.scan.patchesFound', { count: patchRefs.length }));
  };

  const inspectFileObject = async (
    file: File,
    relativePath: string,
    parentHandle?: any,
    gamelistMap?: Map<string, string>,
    companionFiles?: File[],
    cueText?: string,
    pairedFormatExt?: string
  ): Promise<ScannedRomFile | null> => {
    const dotIdx = file.name.lastIndexOf('.');
    if (dotIdx === -1) return null;
    const rawExt = file.name.slice(dotIdx).toLowerCase();
    if (!EXT_TO_DEFAULT_CONSOLE[rawExt]) return null;

    const hasCompanions = Array.isArray(companionFiles) && companionFiles.length > 0;
    const isPairedOpticalSet =
      hasCompanions && (rawExt === '.cue' || rawExt === '.ccd' || rawExt === '.mds' || rawExt === '.gdi');
    const effectiveExt = isPairedOpticalSet ? pairedFormatExt || '.bin+.cue' : rawExt;
    const payloadFile = isPairedOpticalSet ? companionFiles[0] : file;
    const payloadExt = isPairedOpticalSet
      ? payloadFile.name.toLowerCase().endsWith('.img')
        ? '.img'
        : '.bin'
      : rawExt;
    const combinedFileSize = isPairedOpticalSet
      ? file.size + companionFiles.reduce((sum, cf) => sum + cf.size, 0)
      : file.size;

    const hashLimit = Math.min(payloadFile.size, 16 * 1024 * 1024);
    const crcKind = payloadExt === '.nes' ? 'nes' : payloadExt === '.smc' || payloadExt === '.sfc' ? 'snes' : '';
    // Своё окно: CRC считает Go с диска (с кешем), байты рома в окно не идут. Иначе — как раньше.
    // Native window: Go computes the CRC from disk (cached), no ROM bytes reach the window. Else as before.
    const fromGo = await nativeScanCrc(payloadFile, hashLimit, crcKind);
    let crc32: string;
    let headerlessCrc32: string;
    if (fromGo) {
      crc32 = fromGo.crc;
      headerlessCrc32 = fromGo.headerless;
    } else {
      const buf = await payloadFile.slice(0, hashLimit).arrayBuffer();
      const bytes = new Uint8Array(buf);
      crc32 = computeCRC32Hex(bytes, 0);

      let skip = 0;
      if (
        crcKind === 'nes' &&
        bytes.length >= 16 &&
        bytes[0] === 0x4e &&
        bytes[1] === 0x45 &&
        bytes[2] === 0x53 &&
        bytes[3] === 0x1a
      ) {
        skip = 16;
      } else if (crcKind === 'snes' && bytes.length % 1024 === 512 && bytes.length > 512) {
        skip = 512;
      }
      headerlessCrc32 = skip > 0 ? computeCRC32Hex(bytes, skip) : crc32;
    }

    // Файл BIOS (по базе хешей libretro или в папке BIOS) — не игра, в базу не пишем.
    // A BIOS file (libretro hash database or a BIOS folder) is not a game: not added to the database.
    if (
      !isPairedOpticalSet &&
      (isInBiosDir(relativePath) ||
        (payloadFile.size <= hashLimit && isKnownBiosFile(file.name, file.size, crc32)))
    ) {
      biosSkippedRef.current += 1;
      return null;
    }

    const consoleCode = detectConsoleFromPathAndExt(relativePath, payloadExt);
    const meta = CONSOLE_CATALOG[consoleCode] || CONSOLE_CATALOG.nes;
    const localizedGenShort =
      meta.generationShort === 'Handheld' ? tStatic('cat.portableGen') : meta.generationShort;
    const { sourceSubfolder, isRusFolder, isTopFolder } = analyzeSubfolderContext(relativePath);
    const isRussian = RUS_TAG_REGEX.test(file.name) || isRusFolder;

    let extractedInternalTitle = '';
    let extractedSource: TitleSource | undefined;
    const lowerName = file.name.toLowerCase();
    const baseNoExt = lowerName.replace(/\.[^/.]+$/, '');
    const coreNumKey = extractCoreNumberKey(file.name);

    if (gamelistMap) {
      extractedInternalTitle =
        gamelistMap.get(lowerName) ||
        gamelistMap.get(baseNoExt) ||
        (coreNumKey ? gamelistMap.get(coreNumKey) || gamelistMap.get(`${coreNumKey}${rawExt}`) : '') ||
        '';
      if (extractedInternalTitle) extractedSource = 'gamelist';
    }

    const fileDiscInfo = extractDiscNumberAndBaseTitle(file.name);
    const filenameClean = extractCleanTitle(fileDiscInfo.baseNameWithoutDisc || file.name);
    const prelimNumbered = isNumberedRomFilename(file.name, extractedInternalTitle, false);
    if (!extractedInternalTitle && prelimNumbered) {
      if (FACTORY_NUMBER_TO_TITLE_MAP[baseNoExt]) {
        extractedInternalTitle = FACTORY_NUMBER_TO_TITLE_MAP[baseNoExt];
      } else if (coreNumKey && FACTORY_NUMBER_TO_TITLE_MAP[coreNumKey]) {
        extractedInternalTitle = FACTORY_NUMBER_TO_TITLE_MAP[coreNumKey];
      }
      if (extractedInternalTitle) extractedSource = 'factory';
    }
    // Only fall back to binary ROM headers when the filename is numbered/opaque (never overwrite clean human-readable filenames with 12-char uppercase cart codes!)
    // Порог был «меньше 3 букв»: «E.T.», «P.O.W» и подобные уходили в заголовок рома и получали мусор
    // вроде «)6el». Теперь заголовок нужен, только если в имени файла названия нет совсем.
    // The threshold was "fewer than 3 letters": "E.T." and the like fell back to the ROM header and got
    // junk such as ")6el". The header is now used only when the file name carries no title at all.
    const filenameHasTitle = canBuildNameFromTitle(filenameClean, isNumericTitleWithTags(baseNoExt));
    if (!extractedInternalTitle && (prelimNumbered || !filenameHasTitle)) {
      const rawBinTitle = await extractInternalBinaryRomTitle(
        payloadFile,
        payloadExt,
        consoleCode
      );
      if (rawBinTitle) {
        extractedInternalTitle = prettifyBinaryHeaderTitle(rawBinTitle);
        if (extractedInternalTitle) extractedSource = 'header';
      }
    }

    const titleDiscInfo = extractedInternalTitle
      ? extractDiscNumberAndBaseTitle(extractedInternalTitle)
      : { discNumber: null, discTag: '', baseNameWithoutDisc: '' };
    const discNumber = fileDiscInfo.discNumber ?? titleDiscInfo.discNumber;

    const numbered = isNumberedRomFilename(file.name, extractedInternalTitle, false);
    const region = parseRegion(extractedInternalTitle || file.name, isRussian);
    const revision = parseRevision(file.name);
    const usesExtractedTitle = Boolean(
      extractedInternalTitle && (prelimNumbered || !filenameHasTitle || gamelistMap)
    );
    const cleanTitle = usesExtractedTitle
      ? extractCleanTitle(titleDiscInfo.baseNameWithoutDisc || extractedInternalTitle)
      : filenameClean;
    const titleSource: TitleSource = usesExtractedTitle && extractedSource ? extractedSource : 'filename';
    const titleNote =
      numbered && !extractedInternalTitle ? t('title.note.numberedNotFound') : '';
    const comparisonKey = buildComparisonKey(cleanTitle);

    let canonExt = rawExt;
    if (rawExt === '.smc') canonExt = '.sfc';
    if (rawExt === '.gen' || rawExt === '.smd') canonExt = '.md';

    const hasValidAlphabeticTitle = canBuildNameFromTitle(
      cleanTitle,
      !usesExtractedTitle && isNumericTitleWithTags(baseNoExt)
    );

    const { releaseYear } = inferGenreAndYear(cleanTitle, consoleCode);
    const mod = detectRomMod(file.name, relativePath);
    let canonicalName = file.name;
    if (hasValidAlphabeticTitle) {
      canonicalName = formatRomFilenameByConfig(
        {
          cleanTitle,
          year: releaseYear || 1998,
          region,
          isRussian,
          bitness: localizedGenShort,
          consoleCode,
          extension: canonExt,
          revision,
          modTag: modTag(mod),
        },
        filenameConfigRef.current
      );
      if (discNumber !== null) {
        canonicalName = buildDiscTargetFilename(
          canonicalName.replace(/\.[^/.]+$/, ''),
          discNumber,
          canonExt
        );
      }
    }

    const isJunk = JUNK_REGEX.test(file.name);
    const titleForArt = extractedInternalTitle
      ? extractCleanTitle(titleDiscInfo.baseNameWithoutDisc || extractedInternalTitle)
      : cleanTitle;
    const defaultBoxArtUrl = hasValidAlphabeticTitle
      ? `https://thumbnails.libretro.com/${encodeURIComponent(
          meta.libretroSystem
        )}/Named_Boxarts/${encodeURIComponent(titleForArt)} (USA).png`
      : undefined;

    const cueMissingBinNote =
      (rawExt === '.cue' || rawExt === '.ccd' || rawExt === '.mds') && !hasCompanions
        ? tf('app.scan.noPairWarning', { ext: rawExt })
        : '';

    const setBadge = effectiveExt.replace(/^\./, '');

    return {
      id: `${relativePath}_${combinedFileSize}_${crc32}`,
      relativePath,
      sourceSubfolder,
      fileName: file.name,
      cleanTitle,
      extractedInternalTitle,
      isNumberedName: numbered,
      comparisonKey,
      canonicalName,
      extension: effectiveExt,
      consoleCode,
      generationFolder: meta.generationFolder,
      generationShort: localizedGenShort,
      fileSize: combinedFileSize,
      crc32,
      headerlessCrc32,
      region,
      isRussian,
      isFromTopFolder: isTopFolder,
      revision,
      status: isJunk ? 'junk_bad_dump' : 'verified',
      is1G1RWinner: !isJunk,
      reason: isJunk ? t('app.scan.badDumpReason') : t('app.scan.keep1g1rReason'),
      scrapedBoxArtUrl: defaultBoxArtUrl,
      discNumber,
      mediaStatus: cueMissingBinNote
        ? cueMissingBinNote
        : extractedInternalTitle
        ? tf('app.scan.recognizedMedia', {
            paired: isPairedOpticalSet
              ? ` (${setBadge} · ${companionFiles.length})`
              : '',
            title: extractedInternalTitle,
          })
        : numbered
        ? t('app.scan.numberedStatus')
        : isPairedOpticalSet
        ? tf('app.scan.setReadyStatus', {
            badge: setBadge,
            count: companionFiles.length,
          })
        : t('app.scan.readyToScrape'),
      fileObj: file,
      companionFiles,
      cueText,
      parentHandle,
      titleSource,
      titleNote,
      mod,
    };
  };

  // Картинки и видео из images/, videos/, media/* и т. п. В индекс идёт путь файла, чтобы ром брал
  // медиа из своей папки консоли (иерархия папок), а не первое попавшееся с тем же именем.
  // Images and videos from images/, videos/, media/*… The file path goes into the index so a ROM takes
  // media from its own console folder (folder hierarchy), not the first file with the same name.
  const registerLocalMediaFile = (
    file: File,
    index: ScanMediaIndex<File>,
    dirName: string | undefined,
    relPath: string
  ) => {
    const dot = file.name.lastIndexOf('.');
    if (dot === -1) return;
    const ext = file.name.slice(dot).toLowerCase();
    const isImg = ['.png', '.jpg', '.jpeg', '.bmp', '.webp'].includes(ext);
    const isVid = ['.mp4', '.webm', '.mkv'].includes(ext);
    if (!isImg && !isVid) return;
    // Фон, карты, картридж, мануалы (папки Skraper) — не обложки. / Fan art, maps, cartridges, manuals: not covers.
    if (isImg && (isNonCoverDir(dirName) || isNonCoverMediaFile(file.name, dirName))) return;

    let stem = file.name.slice(0, dot).trim();
    const suffixes = [
      '-image',
      '-thumb',
      '-boxart',
      '-marquee',
      '-video',
      '-snap',
      '_image',
      '_thumb',
      '_video',
    ];
    for (const sfx of suffixes) {
      if (stem.toLowerCase().endsWith(sfx)) {
        stem = stem.slice(0, stem.length - sfx.length).trim();
        break;
      }
    }

    const keys = new Set<string>();
    keys.add(stem.toLowerCase());
    const coreKey = extractCoreNumberKey(stem);
    if (coreKey) keys.add(coreKey.toLowerCase());
    const compKey = buildComparisonKey(extractCleanTitle(stem));
    if (compKey && compKey.length >= 2) keys.add(compKey);

    index.add(keys, file.name, dirName, relPath, file, isVid);
  };

  // Мануал (PDF из manuals/, media/manuals/ или с суффиксом -manual) под ключами имени рома.
  // A manual (PDF from manuals/, media/manuals/ or with a -manual suffix) under the ROM name keys.
  const registerManualFile = (file: File, relPath: string, manuals: ManualIndex<File>): boolean => {
    const parts = relPath.split('/');
    if (!isManualFile(file.name, parts.slice(0, -1).join('/'))) return false;
    const stem = manualStem(file.name);
    const keys = [stem.toLowerCase()];
    const coreKey = extractCoreNumberKey(stem);
    if (coreKey) keys.push(coreKey.toLowerCase());
    const compKey = buildComparisonKey(extractCleanTitle(stem));
    if (compKey && compKey.length >= 2) keys.push(compKey);
    manuals.add(keys, file, relPath);
    return true;
  };

  const attachLocalMediaToRom = async (
    rom: ScannedRomFile,
    index: ScanMediaIndex<File>,
    manuals?: ManualIndex<File>
  ): Promise<ScannedRomFile> => {
    const baseNoExt = rom.fileName.replace(/\.[^/.]+$/, '').trim().toLowerCase();
    const coreKey = extractCoreNumberKey(rom.fileName)?.toLowerCase();
    const candidateKeys = [
      baseNoExt,
      coreKey,
      rom.cleanTitle.toLowerCase(),
      rom.comparisonKey,
    ].filter(Boolean) as string[];

    // Медиа из области папок рома (консоль, подпапка, зеркало в media/). / Media from the ROM's folder scope.
    const match = index.size > 0
      ? await index.lookup(candidateKeys, rom.relativePath || rom.fileName, readImageSize)
      : { kinds: {} as Partial<Record<MediaKind, File>>, image: undefined, video: undefined };
    const matchedImgFile: File | undefined = match.image;
    const matchedVidFile: File | undefined = match.video;

    let boxArtUrl = rom.scrapedBoxArtUrl;
    let videoUrl = rom.scrapedVideoUrl;
    let mediaStatus = rom.mediaStatus;
    let localMedia: MediaSet | undefined;
    let coverFromKinds = false;

    // Картинки по видам: боксарт, скриншот, баннер… Обложкой берём боксарт, а не первую попавшуюся.
    // Images by kind: box art, screenshot, banner… The cover is box art, not the first image found.
    if (Object.keys(match.kinds).length > 0) {
      const files = match.kinds;
      const set: MediaSet = {};
      const urlOf = new Map<File, string>();
      for (const kind of MEDIA_KINDS) {
        const f = files[kind];
        if (!f) continue;
        let u = urlOf.get(f);
        if (!u) {
          u = URL.createObjectURL(f);
          urlOf.set(f, u);
        }
        set[kind] = u;
      }
      if (Object.keys(set).length > 0) {
        localMedia = set;
        const cover = preferredCoverUrl(set);
        if (cover) {
          boxArtUrl = cover;
          coverFromKinds = true;
        }
      }
    }

    if (matchedImgFile && !coverFromKinds) {
      boxArtUrl = URL.createObjectURL(matchedImgFile);
    }
    if (matchedVidFile) {
      videoUrl = URL.createObjectURL(matchedVidFile);
    }
    if (matchedImgFile && matchedVidFile) {
      mediaStatus = t('app.scan.localMediaBoth');
    } else if (matchedImgFile) {
      mediaStatus = t('app.scan.localMediaCover');
    } else if (matchedVidFile) {
      mediaStatus = t('app.scan.localMediaVideo');
    }

    const manual = manuals && manuals.size > 0 ? manuals.lookup(candidateKeys) : undefined;

    return {
      ...rom,
      scrapedBoxArtUrl: boxArtUrl,
      scrapedVideoUrl: videoUrl,
      localMedia,
      mediaStatus,
      ...(manual ? { manualFile: manual.file, manualRel: manual.relPath } : {}),
    };
  };

  // Найти медиа в папке библиотеки (и в media/ единой папки) для ромов сеанса без своей картинки.
  // Нужна после мастера: ромы и медиа переложены, а у строк остались старые ссылки.
  // Finds media in the library folder (and the single-folder media/) for session ROMs without a local
  // image. Used after the wizard: ROMs and media were moved, rows still had old links.
  const attachFolderMediaToSession = async (root: any) => {
    const list = romsRef.current;
    if (!root || list.length === 0) return;
    const isLocal = (u?: string) => Boolean(u && (u.startsWith('blob:') || u.includes('/api/native/')));
    if (list.every((r) => isLocal(r.scrapedBoxArtUrl))) return;
    try {
      const idx = await collectLocalMediaFromHandle(root, 6, [layoutDir('media')]);
      if (idx.scoped.size === 0) return;
      let changed = 0;
      const next: ScannedRomFile[] = [];
      for (const r of list) {
        if (isLocal(r.scrapedBoxArtUrl)) {
          next.push(r);
          continue;
        }
        const withMedia = await attachLocalMediaToRom(r, idx.scoped);
        if (withMedia.scrapedBoxArtUrl !== r.scrapedBoxArtUrl || withMedia.scrapedVideoUrl !== r.scrapedVideoUrl) changed++;
        next.push(withMedia);
      }
      if (changed === 0) return;
      romsRef.current = next;
      setRoms(next);
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(next, root.name, false);
    } catch {}
  };

  // Automatically resolves official Libretro BoxArt covers and Archive.org .mp4 short gameplay videos
  // right after scanning a folder so images & videos immediately appear in the Library and Inspector!
  const autoEnrichMediaFromBatchScraper = async (
    scannedList: ScannedRomFile[],
    folderTitle: string
  ) => {
    if (scannedList.length === 0) return;
    try {
      setCurrentActionText(
        tf('app.scan.enriching', { count: scannedList.length })
      );
      const payload = scannedList.slice(0, 250).map((w) => {
        const meta = CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.psx;
        return {
          id: w.id,
          cleanTitle: w.extractedInternalTitle
            ? extractCleanTitle(w.extractedInternalTitle)
            : w.cleanTitle,
          comparisonKey: w.comparisonKey,
          region: w.region,
          libretroSystem: meta.libretroSystem,
          archiveVideoId: meta.archiveVideoId,
        };
      });

      const resp = await fetch('/api/r36s/scrape-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payload }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const matchMap = new Map<string, any>();
      for (const res of data.results || []) {
        matchMap.set(res.id, res);
      }
      if (matchMap.size === 0) return;

      let enrichedImages = 0;
      let enrichedVideos = 0;

      const enrichedById = new Map<string, ScannedRomFile>();

      const updatedBatch = scannedList.map((r) => {
        const m = matchMap.get(r.id);
        if (!m) return r;
        // Локальный файл: blob: или чтение через Go (/api/native/…). / A local file: blob: or a read via Go.
        const isLocalUrl = (u?: string) => Boolean(u && (u.startsWith('blob:') || u.includes('/api/native/')));
        const hasLocalBlobImg = isLocalUrl(r.scrapedBoxArtUrl);
        const hasLocalBlobVid = isLocalUrl(r.scrapedVideoUrl);

        const nextBoxArt = hasLocalBlobImg ? r.scrapedBoxArtUrl : m.boxArtUrl || r.scrapedBoxArtUrl;
        const nextVideo = hasLocalBlobVid ? r.scrapedVideoUrl : m.videoUrl || r.scrapedVideoUrl;

        if (nextBoxArt) enrichedImages++;
        if (nextVideo) enrichedVideos++;

        const enrichedItem: ScannedRomFile = {
          ...r,
          scrapedBoxArtUrl: nextBoxArt,
          scrapedSnapUrl: m.snapUrl || r.scrapedSnapUrl,
          scrapedMarqueeUrl: m.marqueeUrl || r.scrapedMarqueeUrl,
          scrapedVideoUrl: nextVideo,
          mediaStatus:
            nextBoxArt && nextVideo
              ? t('app.scan.mediaBoth')
              : nextBoxArt
              ? t('app.scan.mediaCovered')
              : r.mediaStatus,
        };
        enrichedById.set(enrichedItem.id, enrichedItem);
        return enrichedItem;
      });

      const mergedFinal =
        romsRef.current.length > 0
          ? romsRef.current.map((existing) => enrichedById.get(existing.id) || existing)
          : updatedBatch;

      romsRef.current = mergedFinal;
      setRoms(mergedFinal);
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(mergedFinal, folderTitle, false);
      const doneEnrichMsg = tf('app.scan.enrichedDone', {
        covers: enrichedImages,
        videos: enrichedVideos,
      });
      setCurrentActionText(doneEnrichMsg);
      addLog(doneEnrichMsg);
    } catch {}
  };

  // Выбор главного пути к Библиотеке (где хранятся xml, db, roms, images, videos)

  /**
   * Папка, выбранная пользователем, через ядро путей. Если это единая папка (есть метка),
   * она включается (режим «Единая папка», корень сохраняется), а работать дальше надо в её roms/.
   * A folder the user picked, through the path core. A single folder (with the marker) is switched
   * on (single-folder mode, root saved), and work continues in its roms/.
   */
  const adoptPickedFolder = async (picked: any): Promise<any> => {
    const { dir, layout } = await resolvePickedFolder(picked);
    if (layout && getActiveStorageLayout()?.root !== layout.root) {
      await saveDirectoryHandle(AEGIS_ROOT_HANDLE_KEY, layout.root, layout.root.name);
      const mode = layout.marker?.catalogMode;
      updateAppSettings({ storageMode: 'unified', ...(mode ? { catalogMode: mode as any } : {}) });
      setActiveStorageLayout(layout);
    }
    return dir;
  };

  const handleSelectLibraryPath = async () => {
    if (reportBusy('libraryPick')) return;

    const win = window as any;
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const pickedHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
        // Ядро путей: корень единой папки (или папка с её меткой) → её roms/, раскладка включается.
        // Path core: a single-folder root (or a folder with its marker) → its roms/, the layout is switched on.
        const dirHandle = await adoptPickedFolder(pickedHandle);
        if (dirHandle !== pickedHandle) addLog(tf('storage.redirectLog', { name: pickedHandle.name }));
        await saveDirectoryHandle('library_root', dirHandle, dirHandle.name);
        await saveDirectoryHandle('scan_root', dirHandle, dirHandle.name);
        setPendingRestoreHandles((prev) =>
          prev.filter((h) => h.key !== 'library_root' && h.key !== 'scan_root')
        );
        setLibraryDirHandle(dirHandle);
        if (!rootDirHandle) {
          setRootDirHandle(dirHandle);
        }
        setSelectedFolderName(dirHandle.name);
        setMediaAccessVersion((v) => v + 1);
        // Папки images/marquees/videos/roms здесь больше не создаются: медиа кладёт ядро путей
        // туда, где ему место, и только когда есть что класть.
        // images/marquees/videos/roms are no longer created here: the path core puts media where
        // it belongs, and only when there is something to put.

        const newLibPath = tf('app.lib.pathBadge', { name: dirHandle.name });
        const nextDb: PersistentDbState = {
          ...dbStateRef.current,
          masterLibraryPath: dirHandle.name,
          sdCardMountPath: dirHandle.name,
          lastSyncedAt: new Date().toISOString(),
        };
        await handleUpdateDbState(nextDb);
        // Библиотека из файла этой папки (base/ единой папки). / The library from this folder's file.
        const fromFile = await loadLibraryFromFolder(dirHandle);
        if (fromFile === 'loaded') addLog(tf('app.lib.loadedFromDirLog', { dir: dirHandle.name, count: activeDbRef.current?.rows.length || 0 }));
        addLog(tf('app.lib.pathSelectedLog', { path: newLibPath }));

        // База уже есть: выбор папки только выдаёт доступ (обложки, операции), без полного скана.
        // Ромы для операций потом берутся из базы (ensureSessionRoms). Скан только для новой библиотеки.
        // A database already exists: picking the folder only grants access (covers, operations),
        // no full scan. Operations later take ROMs from the database. Scan only for a new library.
        const active = activeDbRef.current;
        const hasDb =
          fromFile === 'loaded' ||
          (nextDb.records?.length || 0) > 0 ||
          Boolean(active && !active.builtin && active.rows.length > 0);
        if (hasDb) {
          const msg = tf('app.lib.accessOnlyLog', { name: dirHandle.name });
          setCurrentActionText(msg);
          addLog(msg);
          return;
        }

        // Новая библиотека: сканируем ромы и локальные обложки/видео внутри выбранной папки
        // New library: scan ROMs and local covers/videos inside the chosen folder
        await scanDirectoryHandleRecursively(dirHandle);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    fallbackInputRef.current?.click();
  };

  // Импорт базы данных (.json), списка игр (.xml) в Библиотеку
  const handleImportLibraryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    let importedCount = 0;
    const importedRoms: ScannedRomFile[] = [...roms];

    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase();
      try {
        const text = await file.text();
        if (lower.endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (parsed?.manualEdits) {
            const n = importManualEdits(parsed.manualEdits);
            if (n > 0) addLog(tf('ed.importedLog', { count: n }));
          }
          if (parsed?.manualGroups) importManualGroups(parsed.manualGroups);
          if (parsed && Array.isArray(parsed.records)) {
            await handleUpdateDbState({
              ...dbState,
              ...parsed,
              lastSyncedAt: new Date().toISOString(),
            });
            for (const rec of parsed.records as PersistentRomRecord[]) {
              const meta = CONSOLE_CATALOG[rec.consoleCode] || CONSOLE_CATALOG.psx;
              importedRoms.push({
                id: rec.id || `imp_${rec.fileName}_${importedRoms.length}`,
                relativePath: rec.sdCardPath || rec.fileName,
                sourceSubfolder: rec.consoleCode,
                fileName: rec.sdCardFileName || rec.fileName,
                cleanTitle: rec.cleanTitle || rec.title,
                extractedInternalTitle: rec.title,
                isNumberedName: false,
                comparisonKey: rec.comparisonKey || buildComparisonKey(rec.title),
                canonicalName: rec.fileName,
                extension: rec.fileName.slice(rec.fileName.lastIndexOf('.')) || '.chd',
                consoleCode: rec.consoleCode || 'psx',
                generationFolder: meta.generationFolder,
                generationShort:
                  (rec.generationShort || meta.generationShort) === 'Handheld'
                    ? t('cat.portableGen')
                    : rec.generationShort || meta.generationShort,
                fileSize: rec.fileSize || 350 * 1024 * 1024,
                crc32: rec.crc32 || 'A1B2C3D4',
                headerlessCrc32: rec.crc32 || 'A1B2C3D4',
                region: rec.region || 'RUS',
                isRussian: Boolean(rec.isRussian),
                isFromTopFolder: false,
                revision: '',
                status: 'verified',
                is1G1RWinner: true,
                reason: t('app.lib.importedJsonReason'),
                scrapedBoxArtUrl: rec.boxArtUrl,
                mediaStatus: t('app.lib.importedJsonStatus'),
              });
              importedCount++;
            }
          }
        } else if (lower.endsWith('.xml')) {
          const xmlMap = parseGamelistXmlString(text);
          xmlMap.forEach((gameTitle, romKey) => {
            if (!romKey.includes('.')) return;
            const clean = extractCleanTitle(gameTitle);
            const ext = romKey.slice(romKey.lastIndexOf('.')) || '.chd';
            const consoleCode = EXT_TO_DEFAULT_CONSOLE[ext] || 'psx';
            const meta = CONSOLE_CATALOG[consoleCode] || CONSOLE_CATALOG.psx;
            importedRoms.push({
              id: `xml_${romKey}_${importedRoms.length}`,
              relativePath: romKey,
              sourceSubfolder: consoleCode,
              fileName: romKey,
              cleanTitle: clean,
              extractedInternalTitle: gameTitle,
              isNumberedName: false,
              comparisonKey: buildComparisonKey(clean),
              canonicalName: `${clean}${ext}`,
              extension: ext,
              consoleCode,
              generationFolder: meta.generationFolder,
              generationShort:
                meta.generationShort === 'Handheld'
                  ? t('cat.portableGen')
                  : meta.generationShort,
              fileSize: 400 * 1024 * 1024,
              crc32: 'XMLMATCH',
              headerlessCrc32: 'XMLMATCH',
              region: 'USA',
              isRussian: false,
              isFromTopFolder: false,
              revision: '',
              status: 'verified',
              is1G1RWinner: true,
              reason: t('app.lib.importedXmlReason'),
              scrapedBoxArtUrl: `https://thumbnails.libretro.com/${encodeURIComponent(
                meta.libretroSystem
              )}/Named_Boxarts/${encodeURIComponent(clean)} (USA).png`,
              mediaStatus: tf('app.lib.importedXmlStatus', { title: gameTitle }),
            });
            importedCount++;
          });
        }
      } catch (err) {
        addLog(tf('app.lib.importErrLog', { file: file.name, err: String(err) }));
      }
    }

    if (importedCount > 0) {
      const expandedImp = expandMultiDiscScannedRoms(importedRoms);
      const dedup = deduplicateAcrossSubfolders(expandedImp, getPriorityArray(priorityPreset));
      const collapsedImp = collapseMultiDiscScannedRoms(dedup, filenameConfigRef.current);
      romsRef.current = collapsedImp;
      setRoms(collapsedImp);
      syncScannedRomsIntoDb(collapsedImp, dbState.masterLibraryPath);
      addLog(tf('app.lib.importDoneLog', { count: importedCount }));
      await autoEnrichMediaFromBatchScraper(collapsedImp, dbState.masterLibraryPath);
    }
    e.target.value = '';
  };

  // Экспорт Библиотеки (сохранение aegisrom_db.json и gamelist.xml в папку Библиотеки и скачивание резервной копии)
  const handleExportLibrary = async () => {
    const activeHandle = libraryDirHandle || rootDirHandle;
    const exportRecords = roms.length > 0 ? roms : [];

    // Формируем gamelist.xml по текущим играм Библиотеки
    const xmlLines: string[] = ['<?xml version="1.0" encoding="utf-8"?>', '<gameList>'];
    if (exportRecords.length > 0) {
      for (const r of exportRecords.filter((x) => x.status === 'verified')) {
        const stem = r.canonicalName.replace(/\.[^/.]+$/, '');
        xmlLines.push('\t<game>');
        xmlLines.push(`\t\t<path>./${escapeXml(r.canonicalName)}</path>`);
        xmlLines.push(
          `\t\t<name>${escapeXml(getManualEdit(romManualEditKey(r))?.title || r.extractedInternalTitle || r.cleanTitle)}</name>`
        );
        xmlLines.push(`\t\t<image>./images/${escapeXml(stem)}-image.png</image>`);
        xmlLines.push(`\t\t<marquee>./marquees/${escapeXml(stem)}-marquee.png</marquee>`);
        xmlLines.push(`\t\t<video>./videos/${escapeXml(stem)}-video.mp4</video>`);
        xmlLines.push('\t</game>');
      }
    } else {
      for (const rec of dbState.records) {
        const stem = rec.fileName.replace(/\.[^/.]+$/, '');
        xmlLines.push('\t<game>');
        xmlLines.push(`\t\t<path>./${escapeXml(rec.fileName)}</path>`);
        xmlLines.push(`\t\t<name>${escapeXml(rec.title)}</name>`);
        xmlLines.push(`\t\t<image>./images/${escapeXml(stem)}-image.png</image>`);
        xmlLines.push(`\t\t<video>./videos/${escapeXml(stem)}-video.mp4</video>`);
        xmlLines.push('\t</game>');
      }
    }
    xmlLines.push('</gameList>');
    const xmlContent = xmlLines.join('\n');
    const jsonContent = JSON.stringify(
      {
        ...dbState,
        exportedAt: new Date().toISOString(),
        totalRoms: roms.length || dbState.records.length,
        manualEdits: exportManualEdits(),
        manualGroups: exportManualGroups(),
      },
      null,
      2
    );

    if (activeHandle) {
      try {
        // Файл библиотеки пишет ядро (с играми), а не только состояние. / The core writes the library file (with games).
        if (!libraryFileDirRef.current) {
          libraryFileDirRef.current = { dir: libraryDbDirFor(activeHandle), label: activeHandle.name };
          setLibraryFileLabel(`${activeHandle.name}/aegisrom_db.json`);
        }
        await writeLibraryFileNow();

        const xmlFh = await activeHandle.getFileHandle('gamelist.xml', { create: true });
        const xmlW = await xmlFh.createWritable();
        await xmlW.write(xmlContent);
        await xmlW.close();

        addLog(tf('app.lib.exportDirectLog', { dir: activeHandle.name }));
      } catch {}
    }

    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegisrom_library_db.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);

    const xmlBlob = new Blob([xmlContent], { type: 'application/xml;charset=utf-8' });
    const xmlUrl = URL.createObjectURL(xmlBlob);
    const xmlA = document.createElement('a');
    xmlA.href = xmlUrl;
    xmlA.download = 'gamelist.xml';
    document.body.appendChild(xmlA);
    xmlA.click();
    xmlA.remove();
    setTimeout(() => URL.revokeObjectURL(xmlUrl), 3000);

    addLog(
      tf('app.lib.exportDoneLog', {
        path: selectedFolderName || dbState.masterLibraryPath,
      })
    );
  };

  const mergeRomsIncremental = (
    prevRoms: ScannedRomFile[],
    incomingRoms: ScannedRomFile[]
  ): ScannedRomFile[] => {
    const byIdentity = new Map<string, ScannedRomFile>();
    const makeKey = (r: ScannedRomFile) =>
      `${r.consoleCode}::${r.fileName.toLowerCase()}::${r.fileSize}::${r.crc32}`;

    for (const prev of expandMultiDiscScannedRoms(prevRoms)) {
      byIdentity.set(makeKey(prev), prev);
    }
    for (const inc of expandMultiDiscScannedRoms(incomingRoms)) {
      const k = makeKey(inc);
      const existing = byIdentity.get(k);
      if (existing) {
        byIdentity.set(k, {
          ...existing,
          ...inc,
          scrapedBoxArtUrl: inc.scrapedBoxArtUrl || existing.scrapedBoxArtUrl,
          scrapedVideoUrl: inc.scrapedVideoUrl || existing.scrapedVideoUrl,
        });
      } else {
        byIdentity.set(k, inc);
      }
    }

    const deduped = deduplicateAcrossSubfolders(
      Array.from(byIdentity.values()),
      getPriorityArray(priorityPreset)
    );
    return collapseMultiDiscScannedRoms(deduped, filenameConfigRef.current);
  };

  const handleSelectAndScanFolder = async (mode: 'append' | 'replace' = 'replace') => {
    if (reportBusy('scan')) return;
    scanModeRef.current = mode;
    setLastScanMode(mode);

    const win = window as any;
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await adoptPickedFolder(await win.showDirectoryPicker({ mode: 'readwrite' }));
        await saveDirectoryHandle('scan_root', dirHandle, dirHandle.name);
        setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'scan_root'));
        if (mode === 'replace' || !rootDirHandle) {
          setRootDirHandle(dirHandle);
          setSelectedFolderName(dirHandle.name);
        }
        if (!libraryDirHandle) {
          await saveDirectoryHandle('library_root', dirHandle, dirHandle.name);
          setLibraryDirHandle(dirHandle);
        }
        await scanDirectoryHandleRecursively(dirHandle, mode);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    fallbackInputRef.current?.click();
  };

  const handleAddFolderToLibrary = async () => {
    await handleSelectAndScanFolder('append');
  };

  // Scan an external USB drive or folder strictly for Sync & Discrepancies comparison (without modifying active Library)
  const scanExternalSourceForDiff = async (): Promise<{
    sourceName: string;
    rows: UnifiedGameRow[];
  } | null> => {
    const win = window as any;
    let discovered: DiscoveredScanEntry[] = [];
    let sourceName = t('app.extFolderDefault');

    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const extHandle = await win.showDirectoryPicker({ mode: 'read' });
        sourceName = extHandle.name || t('app.extFolderDefault');
        addLog(tf('app.ext.sourceFoundLog', { name: sourceName }));

        const walkExt = async (dirHandle: any, prefix: string) => {
          let localGamelist: Map<string, string> | undefined;
          try {
            const glHandle = await dirHandle.getFileHandle('gamelist.xml');
            const glFile = await glHandle.getFile();
            localGamelist = parseGamelistXmlString(await glFile.text());
          } catch {}

          for await (const entry of dirHandle.values()) {
            if (entry.name.startsWith('.')) continue;
            const lower = entry.name.toLowerCase();
            if (entry.kind === 'directory') {
              if (isBiosDirName(entry.name)) continue;
              if (
                [
                  'images',
                  'videos',
                  'marquees',
                  'snap',
                  'boxart',
                  'downloaded_images',
                  'download_images',
                  '_duplicates_1g1r',
                  '_baddumps_junk',
                  'system volume information',
                  '$recycle.bin',
                ].includes(lower)
              ) {
                continue;
              }
              const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
              await walkExt(entry, rel);
            } else if (entry.kind === 'file') {
              const dot = entry.name.lastIndexOf('.');
              const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
              const relCandidate = prefix ? `${prefix}/${entry.name}` : entry.name;
              const isPortScript = ext === '.sh' && relCandidate.toLowerCase().includes('port');
              if (EXT_TO_DEFAULT_CONSOLE[ext] || isPortScript) {
                const file = await getScanFile(entry);
                discovered.push({
                  file,
                  relPath: relCandidate,
                  parentHandle: dirHandle,
                  gamelistMap: localGamelist,
                });
              }
            }
          }
        };

        const rootLow = sourceName.toLowerCase();
        await walkExt(extHandle, CONSOLE_CATALOG[rootLow] ? sourceName : '');
      } catch (err: any) {
        if (err?.name === 'AbortError') return null;
      }
    }

    if (discovered.length === 0 && typeof win.showDirectoryPicker !== 'function') {
      const files = await new Promise<File[]>((resolve) => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.setAttribute('webkitdirectory', 'true');
        inp.setAttribute('directory', 'true');
        inp.onchange = () => resolve(Array.from(inp.files || []));
        inp.click();
      });
      if (files.length === 0) return null;
      const firstRel = (files[0] as any).webkitRelativePath || files[0].name;
      sourceName = firstRel.includes('/') ? firstRel.split('/')[0] : t('app.extFolderDefault');
      for (const f of files) {
        const dot = f.name.lastIndexOf('.');
        const ext = dot !== -1 ? f.name.slice(dot).toLowerCase() : '';
        if (!EXT_TO_DEFAULT_CONSOLE[ext]) continue;
        const rel = (f as any).webkitRelativePath || f.name;
        discovered.push({ file: f, relPath: rel, parentHandle: undefined });
      }
    }

    if (discovered.length === 0) {
      addLog(tf('app.ext.noRomsLog', { name: sourceName }));
      return { sourceName, rows: [] };
    }

    const paired = await pairDiscCueAndTrackFiles(discovered);
    const inspected: ScannedRomFile[] = [];
    for (const entry of paired) {
      const item = await inspectFileObject(
        entry.file,
        entry.relPath,
        entry.parentHandle,
        entry.gamelistMap,
        entry.companionFiles,
        entry.cueText,
        entry.pairedFormatExt
      );
      if (item) inspected.push(item);
    }

    const collapsedDiff = collapseMultiDiscScannedRoms(inspected, filenameConfigRef.current);
    const rows = collapsedDiff.map(convertScannedRomToUnifiedRow);
    addLog(tf('app.ext.doneLog', { name: sourceName, count: rows.length }));
    return { sourceName, rows };
  };

  const scanDirectoryHandleRecursively = async (
    pickedRootHandle: any,
    mode: 'append' | 'replace' = scanModeRef.current
  ) => {
    stopRequestedRef.current = false;
    // Единая папка: скан идёт по roms/, медиа читается из media/. / Single folder: scan roms/, read media from media/.
    const rootHandle = await scanRootFor(pickedRootHandle);
    const scanLayout = getActiveStorageLayout();
    if (mode === 'replace') {
      // Полный скан заменяет ромы, взятые из базы. / A full scan replaces ROMs taken from the database.
      sessionSourceRef.current = null;
      setSessionSource(null);
    }
    setIsScanning(true);
    setProgressPct(5);
    const startScanMsg =
      mode === 'append'
        ? tf('app.scan.appending', { name: rootHandle.name })
        : tf('app.scan.scanning', { name: rootHandle.name });
    setCurrentActionText(startScanMsg);
    addLog(startScanMsg);

    const discovered: Array<{
      file: File;
      relPath: string;
      parentHandle: any;
      gamelistMap?: Map<string, string>;
    }> = [];
    const localMedia = new ScanMediaIndex<File>();
    const localManuals = new ManualIndex<File>();
    // Файлы патчей из папок patch/. / Patch files from patch/ folders.
    const discoveredPatches: Array<{ file: File; relPath: string }> = [];
    // Сохранения (.srm, .sav, .state…) по папкам: имена в нижнем регистре.
    // Saves (.srm, .sav, .state…) per folder: lower-case names.
    const saveNamesByDir = new Map<string, Set<string>>();

    const rootFolderTitle = rootHandle.name.toLowerCase();
    const prefixStart = CONSOLE_CATALOG[rootFolderTitle] ? rootHandle.name : '';
    // Пропущенные папки BIOS (для журнала). / Skipped BIOS folders (for the log).
    const biosDirsSkipped: string[] = [];
    biosSkippedRef.current = 0;

    // relPath — путь папки медиа от папки скана (для мануалов). / relPath: the media folder path from the scan folder.
    async function walkMediaFolderHandle(mediaDirHandle: any, relPath: string) {
      try {
        for await (const mEntry of mediaDirHandle.values()) {
          if (stopRequestedRef.current) break;
          if (mEntry.kind === 'file') {
            try {
              const mFile = await getScanFile(mEntry);
              if (registerManualFile(mFile, `${relPath}/${mEntry.name}`, localManuals)) continue;
              registerLocalMediaFile(mFile, localMedia, mediaDirHandle.name, `${relPath}/${mEntry.name}`);
            } catch {}
          }
        }
      } catch {}
    }

    async function walkHandle(dirHandle: any, prefix: string) {
      if (stopRequestedRef.current) return;
      setCurrentActionText(tf('app.scan.walkingDir', { dir: prefix || dirHandle.name }));
      let localGamelist: Map<string, string> | undefined;
      try {
        const glHandle = await dirHandle.getFileHandle('gamelist.xml');
        const glFile = await glHandle.getFile();
        const xmlText = await glFile.text();
        localGamelist = parseGamelistXmlString(xmlText);
      } catch {}

      for await (const entry of dirHandle.values()) {
        if (stopRequestedRef.current) break;
        if (entry.name.startsWith('.')) continue;
        const lowerName = entry.name.toLowerCase();
        if (entry.kind === 'directory') {
          // Папка BIOS (в том числе bios/ рядом с roms/) — не игры, не заходим.
          // A BIOS folder (including bios/ next to roms/) holds no games: not walked.
          if (isBiosDirName(entry.name)) {
            biosDirsSkipped.push(prefix ? `${prefix}/${entry.name}` : entry.name);
            continue;
          }
          // Единая папка: bios, media, base и другие служебные папки как игры не сканируются.
          // Single folder: bios, media, base and other service folders are not scanned as games.
          if (scanLayout && !prefix && isLayoutServiceDirName(lowerName)) continue;
          const mediaRel = prefix ? `${prefix}/${entry.name}` : entry.name;
          // Skraper: <консоль>/media/images, media/videos, media/manuals… — обходим каждую подпапку.
          // Skraper: <console>/media/images, media/videos, media/manuals… — walk every subfolder.
          // Внутри может быть любая иерархия: media/<вид>/, media/<консоль>/<вид>/ (единая папка
          // без активного режима), downloaded_media/<консоль>/covers (ES-DE) — обходим всё дерево.
          // Any hierarchy may sit inside: media/<kind>/, media/<console>/<kind>/, ES-DE
          // downloaded_media/<console>/covers — walk the whole tree.
          if (MEDIA_CONTAINER_DIRS.has(lowerName)) {
            await walkLayoutMedia(entry, mediaRel, 0);
            continue;
          }
          if (
            OFFICIAL_R36S_MEDIA_DIRS.has(lowerName) ||
            Boolean(PHANTOM_MEDIA_DIR_KEYS[lowerName]) ||
            [
              'images',
              'videos',
              'marquees',
              'snap',
              'boxart',
              'downloaded_images',
              'download_images',
              'banners',
              'screenshots',
              'logos',
            ].includes(lowerName)
          ) {
            await walkLayoutMedia(entry, mediaRel, 0);
            continue;
          }
          if (
            [
              '_duplicates_1g1r',
              '_baddumps_junk',
              '_quarantine_1g1r_clones',
              'system volume information',
              '$recycle.bin',
            ].includes(lowerName)
          ) {
            continue;
          }
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          await walkHandle(entry, rel);
        } else if (entry.kind === 'file') {
          const dot = entry.name.lastIndexOf('.');
          const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
          const relCandidate = prefix ? `${prefix}/${entry.name}` : entry.name;
          const isPortScript = ext === '.sh' && relCandidate.toLowerCase().includes('port');
          if (looksLikeSaveFile(entry.name) && !EXT_TO_DEFAULT_CONSOLE[ext]) {
            const key = prefix.toLowerCase();
            const set = saveNamesByDir.get(key) || new Set<string>();
            set.add(entry.name.toLowerCase());
            saveNamesByDir.set(key, set);
          } else if (isPatchFileName(entry.name) && isInPatchFolder(relCandidate)) {
            try {
              discoveredPatches.push({ file: await getScanFile(entry), relPath: relCandidate });
            } catch {}
          } else if (EXT_TO_DEFAULT_CONSOLE[ext] || isPortScript) {
            const file = await getScanFile(entry);
            discovered.push({
              file,
              relPath: relCandidate,
              parentHandle: dirHandle,
              gamelistMap: localGamelist,
            });
          } else if (
            ['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.mp4', '.webm'].includes(ext)
          ) {
            try {
              const mFile = await getScanFile(entry);
              registerLocalMediaFile(mFile, localMedia, dirHandle.name, relCandidate);
            } catch {}
          } else if (ext === '.pdf') {
            try {
              registerManualFile(await getScanFile(entry), relCandidate, localManuals);
            } catch {}
          }
        }
      }
    }

    // media/ единой папки повторяет дерево roms/: обходим всё. / media/ mirrors roms/: walk all of it.
    async function walkLayoutMedia(dirHandle: any, relPath: string, depth: number) {
      if (stopRequestedRef.current || depth > 6) return;
      await walkMediaFolderHandle(dirHandle, relPath);
      try {
        for await (const sub of dirHandle.values()) {
          if (stopRequestedRef.current) break;
          if (sub.kind === 'directory' && !sub.name.startsWith('.') && !isBiosDirName(sub.name)) {
            await walkLayoutMedia(sub, relPath ? `${relPath}/${sub.name}` : sub.name, depth + 1);
          }
        }
      } catch {}
    }

    try {
      await walkHandle(rootHandle, prefixStart);
      if (scanLayout?.dirs.media && (await isSameDirHandle(rootHandle, scanLayout.dirs.roms))) {
        await walkLayoutMedia(scanLayout.dirs.media, '', 0);
      }
      if (stopRequestedRef.current) {
        addLog(t('app.scan.stoppedLog'));
        return;
      }
      if (biosDirsSkipped.length > 0) {
        addLog(
          tf('app.scan.biosDirsSkippedLog', {
            count: biosDirsSkipped.length,
            dirs: biosDirsSkipped.slice(0, 5).join(', ') + (biosDirsSkipped.length > 5 ? ', …' : ''),
          })
        );
      }

      const pairedDiscovered = await pairDiscCueAndTrackFiles(discovered);
      const pairedCueCount = pairedDiscovered.filter((d) => d.companionFiles && d.companionFiles.length > 0).length;
      const foundMsg = tf('app.scan.foundSummary', {
        name: rootHandle.name,
        total: pairedDiscovered.length,
        paired: pairedCueCount > 0 ? tf('app.scan.pairedNote', { count: pairedCueCount }) : '',
        covers: localMedia.imageCount,
        videos: localMedia.videoCount,
      });
      setCurrentActionText(foundMsg);
      addLog(foundMsg);

      // По 4 рома одновременно: в своём окне CRC считает Go с диска, окно только ждёт ответы.
      // Порядок результатов прежний. Прогресс обновляется не чаще 4 раз в секунду, чтобы
      // перерисовка большого окна не отнимала время у скана.
      // 4 ROMs at a time: in the native window Go computes CRCs from disk, the window only waits.
      // Result order is unchanged. Progress updates at most 4 times a second so redrawing the big
      // window does not eat into the scan.
      const total = pairedDiscovered.length;
      let lastUiAt = 0;
      const pool = await runPool(
        pairedDiscovered,
        4,
        async (entry) => {
          const item = await inspectFileObject(
            entry.file,
            entry.relPath,
            entry.parentHandle,
            entry.gamelistMap,
            entry.companionFiles,
            entry.cueText,
            entry.pairedFormatExt
          );
          return item ? await attachLocalMediaToRom(item, localMedia, localManuals) : null;
        },
        {
          shouldStop: () => stopRequestedRef.current,
          onDone: (done, idx) => {
            const now = Date.now();
            if (done !== total && now - lastUiAt < 250) return;
            lastUiAt = now;
            setCurrentActionText(
              tf('app.scan.analyzing', { i: done, total, file: pairedDiscovered[idx].file.name })
            );
            setProgressPct(Math.round((done / Math.max(1, total)) * 100));
          },
        }
      );
      if (pool.stopped) addLog(tf('app.scan.stoppedAtLog', { i: pool.done, total }));
      const inspected: ScannedRomFile[] = pool.results.filter((r): r is ScannedRomFile => Boolean(r));

      await linkScannedPatches(inspected, discoveredPatches, payloadFilesByRel(pairedDiscovered));
      if (biosSkippedRef.current > 0) {
        addLog(tf('app.scan.biosFilesSkippedLog', { count: biosSkippedRef.current }));
      }

      // Сохранения рядом с ромами: число видов у каждой игры и итог в журнал.
      // Saves next to ROMs: how many kinds each game has, plus a log summary.
      if (saveNamesByDir.size > 0) {
        let gamesWithSaves = 0;
        let saveFiles = 0;
        for (const it of inspected) {
          const rel = it.relativePath || it.fileName;
          const dirKey = (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '').toLowerCase();
          const n = countSavesForRom(saveNamesByDir.get(dirKey), it.fileName);
          if (n > 0) {
            it.saveCount = n;
            gamesWithSaves++;
            saveFiles += n;
          }
        }
        if (gamesWithSaves > 0) addLog(tf('sv.scanFound', { games: gamesWithSaves, files: saveFiles }));
      }

      const deduplicatedIncoming = deduplicateAcrossSubfolders(
        inspected,
        getPriorityArray(priorityPreset)
      );
      let nextRoms =
        mode === 'append' && romsRef.current.length > 0
          ? mergeRomsIncremental(romsRef.current, deduplicatedIncoming)
          : collapseMultiDiscScannedRoms(deduplicatedIncoming, filenameConfigRef.current);

      // When appending a folder into an active Library and autoGroupMultiDisc is enabled,
      // automatically place multi-disc sets into their own subfolder + .m3u inside the Library root!
      let autoGroupedCount = 0;
      const destLibRoot =
        libraryDirHandle || (rootDirHandle && rootDirHandle !== rootHandle ? rootDirHandle : null);
      if (mode === 'append' && autoGroupMultiDiscRef.current && destLibRoot && destLibRoot !== rootHandle) {
        const updatedList = [...nextRoms];
        for (let idx = 0; idx < updatedList.length; idx++) {
          const r = updatedList[idx];
          if (r.status !== 'verified' || !r.isMultiDisc || !r.discs || r.discs.length < 2) continue;
          const hasAnyFile = r.discs.some((d) => Boolean(d.fileObj));
          if (!hasAnyFile) continue;
          try {
            const consoleTarget = await resolveConsoleTargetDirHandle(destLibRoot, r);
            const groupedItem = await writeMultiDiscSetToConsoleDir(
              r,
              consoleTarget.dirHandle,
              consoleTarget.subPath,
              false
            );
            updatedList[idx] = groupedItem;
            await writeGamelistXmlToHandle(
              consoleTarget.dirHandle,
              updatedList.filter(
                (x) =>
                  x.status === 'verified' &&
                  x.consoleCode === r.consoleCode &&
                  (x.targetDirHandle || x.parentHandle) === consoleTarget.dirHandle
              )
            );
            autoGroupedCount++;
          } catch {}
        }
        nextRoms = updatedList;
      }

      romsRef.current = nextRoms;
      setRoms(nextRoms);
      setLastScanMode(mode);
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(nextRoms, rootHandle.name, mode === 'replace');

      const multiDiscGamesCount = nextRoms.filter((r) => r.isMultiDisc && r.status === 'verified').length;
      const numberedCount = deduplicatedIncoming.filter((r) => r.isNumberedName).length;
      const scanDoneMsg = `✔ ${
        mode === 'append'
          ? tf('app.scan.appendedStatus', {
              name: rootHandle.name,
              added: deduplicatedIncoming.length,
              total: nextRoms.length,
              grouped:
                autoGroupedCount > 0
                  ? tf('app.scan.groupedNote', { count: autoGroupedCount })
                  : '',
              numbered: numberedCount,
            })
          : tf('app.scan.verifiedStatus', {
              verified: nextRoms.filter((r) => r.status === 'verified').length,
              multi:
                multiDiscGamesCount > 0
                  ? tf('app.scan.multiDiscNote', { count: multiDiscGamesCount })
                  : '',
              numbered: numberedCount,
            })
      }`;
      setCurrentActionText(scanDoneMsg);
      addLog(scanDoneMsg);
      await autoEnrichMediaFromBatchScraper(nextRoms, rootHandle.name);
    } catch (err) {
      addLog(tf('app.scan.errLog', { err: String(err) }));
    } finally {
      setIsScanning(false);
      setProgressPct(100);
    }
  };

  const handleFallbackDirectoryInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const mode = scanModeRef.current;
    stopRequestedRef.current = false;
    setIsScanning(true);
    if (mode === 'replace') {
      setRootDirHandle(null);
    }
    setProgressPct(5);

    const files = Array.from(fileList);
    const firstRel = (files[0] as any).webkitRelativePath || files[0].name;
    const rootName = firstRel.includes('/') ? firstRel.split('/')[0] : t('app.scan.defaultSelectedFolder');
    if (mode === 'replace' || !selectedFolderName) {
      setSelectedFolderName(rootName);
    }
    const fbStartMsg = tf('app.scan.subFilesCount', {
      prefix:
        mode === 'append'
          ? tf('app.scan.subAdding', { name: rootName })
          : tf('app.scan.subScanning', { name: rootName }),
      count: files.length,
    });
    setCurrentActionText(fbStartMsg);
    addLog(fbStartMsg);

    const gamelistByFolder = new Map<string, Map<string, string>>();
    const localMedia = new ScanMediaIndex<File>();
    const localManuals = new ManualIndex<File>();

    for (const f of files) {
      const lowerName = f.name.toLowerCase();
      if (lowerName === 'gamelist.xml') {
        const rel = (f as any).webkitRelativePath || f.name;
        const slash = rel.lastIndexOf('/');
        const folderKey = slash !== -1 ? rel.slice(0, slash).toLowerCase() : '';
        try {
          const txt = await f.text();
          gamelistByFolder.set(folderKey, parseGamelistXmlString(txt));
        } catch {}
      } else {
        const dot = lowerName.lastIndexOf('.');
        const ext = dot !== -1 ? lowerName.slice(dot) : '';
        if (ext === '.pdf') {
          registerManualFile(f, (f as any).webkitRelativePath || f.name, localManuals);
        } else if (['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.mp4', '.webm'].includes(ext)) {
          const relMedia = (f as any).webkitRelativePath || f.name;
          const relParts = relMedia.split('/');
          registerLocalMediaFile(f, localMedia, relParts.length > 1 ? relParts[relParts.length - 2] : '', relMedia);
        }
      }
    }

    const rawDiscovered: DiscoveredScanEntry[] = [];
    const fallbackPatches: Array<{ file: File; relPath: string }> = [];
    biosSkippedRef.current = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dot = f.name.lastIndexOf('.');
      const ext = dot !== -1 ? f.name.slice(dot).toLowerCase() : '';
      const rel = (f as any).webkitRelativePath || f.name;
      const isPortScript = ext === '.sh' && rel.toLowerCase().includes('port');
      if (isPatchFileName(f.name) && isInPatchFolder(rel)) {
        fallbackPatches.push({ file: f, relPath: rel });
        continue;
      }
      if (!EXT_TO_DEFAULT_CONSOLE[ext] && !isPortScript) continue;
      const lowerRel = rel.toLowerCase();
      if (isInBiosDir(rel)) continue;
      if (
        lowerRel.includes('/_duplicates_1g1r/') ||
        lowerRel.includes('/_baddumps_junk/') ||
        lowerRel.includes('/images/') ||
        lowerRel.includes('/download_images/') ||
        lowerRel.includes('/downloaded_images/') ||
        lowerRel.includes('/marquees/') ||
        lowerRel.includes('/banners/') ||
        lowerRel.includes('/videos/')
      ) {
        continue;
      }
      const slash = rel.lastIndexOf('/');
      const folderKey = slash !== -1 ? rel.slice(0, slash).toLowerCase() : '';
      rawDiscovered.push({
        file: f,
        relPath: rel,
        parentHandle: undefined,
        gamelistMap: gamelistByFolder.get(folderKey),
      });
    }

    const pairedDiscovered = await pairDiscCueAndTrackFiles(rawDiscovered);
    const inspected: ScannedRomFile[] = [];
    for (let i = 0; i < pairedDiscovered.length; i++) {
      if (stopRequestedRef.current) {
        addLog(
          tf('app.scan.stoppedAtLog', { i, total: pairedDiscovered.length })
        );
        break;
      }
      const entry = pairedDiscovered[i];
      const item = await inspectFileObject(
        entry.file,
        entry.relPath,
        undefined,
        entry.gamelistMap,
        entry.companionFiles,
        entry.cueText,
        entry.pairedFormatExt
      );
      if (item) {
        inspected.push(
          await attachLocalMediaToRom(item, localMedia, localManuals)
        );
      }
      if (i % 5 === 0 || i === pairedDiscovered.length - 1) {
        setProgressPct(Math.round(((i + 1) / Math.max(1, pairedDiscovered.length)) * 100));
      }
    }

    await linkScannedPatches(inspected, fallbackPatches, payloadFilesByRel(pairedDiscovered));
    if (biosSkippedRef.current > 0) {
      addLog(tf('app.scan.biosFilesSkippedLog', { count: biosSkippedRef.current }));
    }

    const deduplicatedIncoming = deduplicateAcrossSubfolders(
      inspected,
      getPriorityArray(priorityPreset)
    );
    const nextRoms =
      mode === 'append' && romsRef.current.length > 0
        ? mergeRomsIncremental(romsRef.current, deduplicatedIncoming)
        : collapseMultiDiscScannedRoms(deduplicatedIncoming, filenameConfigRef.current);

    romsRef.current = nextRoms;
    setRoms(nextRoms);
    setLastScanMode(mode);
    setScanRevision((n) => n + 1);
    syncScannedRomsIntoDb(nextRoms, rootName, mode === 'replace');
    setIsScanning(false);
    setProgressPct(100);
    addLog(
      `✔ ${
        mode === 'append'
          ? tf('app.scan.subAddedDone', {
              name: rootName,
              added: deduplicatedIncoming.length,
              total: nextRoms.length,
            })
          : tf('app.scan.subVerifiedDone', { total: nextRoms.length })
      }`
    );
    await autoEnrichMediaFromBatchScraper(nextRoms, rootName);
    e.target.value = '';
  };

  const handleRenameNumberedRoms = async () => {
    if (roms.length === 0 || reportBusy('rename')) return;

    stopRequestedRef.current = false;
    setIsRenamingNumbered(true);
    setProgressPct(10);
    const startRenMsg = t('app.rename.numStartStatus');
    setCurrentActionText(startRenMsg);
    addLog(startRenMsg);

    let renamedCount = 0;
    let skippedUnresolvedCount = 0;
    let skipped007Count = 0;
    const updatedRoms = [...roms];
    // Подробно пишем в журнал первые пропуски, остальные — одной строкой (причина есть в карточке игры).
    const SKIP_LOG_LIMIT = 30;
    const markUnresolved = (idx: number, note: string) => {
      skippedUnresolvedCount++;
      updatedRoms[idx] = { ...updatedRoms[idx], titleNote: note };
      if (skippedUnresolvedCount <= SKIP_LOG_LIMIT) {
        addLog(tf('app.rename.skipLog', { file: updatedRoms[idx].fileName, reason: note }));
      }
    };

    // КРИТИЧЕСКИЙ ФИКС v4.3.1: Отслеживаем занятые имена файлов в каждой папке, чтобы НИКОГДА не переименовать 2 файла в одно и то же имя!
    const usedNamesInDir = new Map<string, Set<string>>();
    for (const item of updatedRoms) {
      const dKey = item.sourceSubfolder.toLowerCase();
      const set = usedNamesInDir.get(dKey) || new Set<string>();
      set.add(item.fileName.toLowerCase());
      usedNamesInDir.set(dKey, set);
    }

    try {
      for (let i = 0; i < updatedRoms.length; i++) {
        if (stopRequestedRef.current) {
          addLog(tf('app.rename.numStoppedLog', { i, total: updatedRoms.length }));
          break;
        }

        const r = updatedRoms[i];
        const baseNoExt = r.fileName.replace(/\.[^/.]+$/, '').trim();
        const lowerBaseNoExt = baseNoExt.toLowerCase();

        // Защита от зацикливания для уже переименованных игр про Агента 007
        if (
          isJamesBond007Game(baseNoExt) &&
          baseNoExt.length > 5 &&
          !PURE_NUMBERED_ROM_REGEX.test(baseNoExt)
        ) {
          const m = baseNoExt.match(PREFIXED_SEQ_ROM_REGEX);
          if (!m || m[1] === '7' || baseNoExt.startsWith('007')) {
            skipped007Count++;
            continue;
          }
        }

        const isTarget = r.isNumberedName || Boolean(r.extractedInternalTitle);
        if (!isTarget) continue;

        let realTitle = r.extractedInternalTitle;
        let realSource: TitleSource | undefined = realTitle ? r.titleSource : undefined;
        if (!realTitle && FACTORY_NUMBER_TO_TITLE_MAP[lowerBaseNoExt]) {
          realTitle = FACTORY_NUMBER_TO_TITLE_MAP[lowerBaseNoExt];
          realSource = 'factory';
        }
        let headerTried = false;
        if (!realTitle && (r.companionFiles?.[0] || r.fileObj)) {
          headerTried = true;
          const payload = r.companionFiles?.[0] || r.fileObj!;
          const payloadExt = r.companionFiles?.length ? '.bin' : r.extension;
          realTitle = await extractInternalBinaryRomTitle(payload, payloadExt, r.consoleCode);
          if (realTitle) realSource = 'header';
        }
        if (!realTitle) {
          const stripped = stripLeadingIndexExcept007(baseNoExt).trim();
          const strippedNoTags = stripped.replace(/\[.*?\]|\(.*?\)/g, '').trim();
          const letters = (strippedNoTags.match(/[a-zA-Zа-яА-ЯёЁ]/g) || []).length;
          if (letters >= 2 && stripped.toLowerCase() !== lowerBaseNoExt) {
            realTitle = stripped;
            realSource = 'index-strip';
          }
        }

        // Если для файла не найдено настоящее буквенное название игры — ПРОПУСКАЕМ его, НИКОГДА не переименовывая в пустое имя без номера!
        if (!realTitle) {
          markUnresolved(
            i,
            headerTried
              ? t('title.note.numberedNotFound')
              : t('title.note.noFileAccess')
          );
          continue;
        }
        if (
          PURE_NUMBERED_ROM_REGEX.test(realTitle) ||
          realTitle.toLowerCase().includes('notgame') ||
          realTitle.toLowerCase().includes('pas un jeu')
        ) {
          markUnresolved(i, tf('title.note.badTitle', { title: realTitle }));
          continue;
        }

        const cleanReal = extractCleanTitle(realTitle);
        const letterCheck = (cleanReal.match(/[a-zA-Zа-яА-ЯёЁ]/g) || []).length;
        if (letterCheck < 2 || PURE_NUMBERED_ROM_REGEX.test(cleanReal)) {
          markUnresolved(i, tf('title.note.badTitle', { title: realTitle }));
          continue;
        }

        const metaForRom = inferGenreAndYear(cleanReal, r.consoleCode);
        let safeBase = formatRomStemByConfig(
          {
            cleanTitle: cleanReal,
            consoleCode: r.consoleCode,
            bitness: CONSOLE_CATALOG[r.consoleCode]?.generationShort,
            region: r.region,
            isRussian: r.isRussian,
            year: metaForRom.releaseYear,
            modTag: modTag(r.mod),
          },
          filenameConfig
        );

        const dKey = r.sourceSubfolder.toLowerCase();
        const dirSet = usedNamesInDir.get(dKey) || new Set<string>();
        const outExt = normalizeDiskOutputExt(r.extension);
        let newFileName = `${safeBase}${outExt}`;

        if (newFileName.toLowerCase() === r.fileName.toLowerCase()) continue;

        // Если такое имя уже занято другим файлом (например, два диска или два региона одной игры), добавляем [000593], чтобы не было конфликта!
        if (dirSet.has(newFileName.toLowerCase())) {
          safeBase = `${safeBase} [${baseNoExt}]`;
          newFileName = `${safeBase}${outExt}`;
        }
        dirSet.delete(r.fileName.toLowerCase());
        dirSet.add(newFileName.toLowerCase());
        usedNamesInDir.set(dKey, dirSet);

        const oldBaseNoExt = r.fileName.replace(/\.[^/.]+$/, '');

        if (rootDirHandle && r.parentHandle && r.fileObj) {
          try {
            const rawBuf = await r.fileObj.arrayBuffer();
            const newFh = await r.parentHandle.getFileHandle(newFileName, { create: true });
            const writable = await newFh.createWritable();
            await writable.write(rawBuf);
            await writable.close();
            await r.parentHandle.removeEntry(r.fileName);

            // Сохранения (.srm, .sav, .state…) и их история едут за ромом (utils/saveFiles.ts).
            // Saves (.srm, .sav, .state…) and their history follow the ROM (utils/saveFiles.ts).
            await carryRomSaves(r.parentHandle, r.parentHandle, oldBaseNoExt, safeBase);
            // Единая папка: медиа лежит в media/<путь папки рома>. / Single folder: media lives in media/<ROM folder path>.
            const romMediaHome = await mediaHomeFor(r.parentHandle);
            // Версии медиа (.aegis-media) тоже. / Media versions (.aegis-media) too.
            await carryMediaVersions(romMediaHome, romMediaHome, oldBaseNoExt, safeBase).catch(() => false);

            // В заводском XML R36S обложки, -marquee.png и -thumb.png лежат внутри папки images/!
            const mediaPairs: Array<{ folder: string; suffixes: string[] }> = [
              {
                folder: 'images',
                suffixes: [
                  '.png',
                  '-image.png',
                  '-thumb.png',
                  '-marquee.png',
                  '.bmp',
                  '.jpg',
                  '-image.jpg',
                ],
              },
              { folder: 'marquees', suffixes: ['-marquee.png', '.png'] },
              { folder: 'videos', suffixes: ['-video.mp4', '.mp4'] },
            ];

            for (const mp of mediaPairs) {
              try {
                const mDir = await romMediaHome.getDirectoryHandle(mp.folder);
                for (const sfx of mp.suffixes) {
                  try {
                    const oldMediaHandle = await mDir.getFileHandle(`${oldBaseNoExt}${sfx}`);
                    await copyFileHandle(oldMediaHandle, mDir, `${safeBase}${sfx}`);
                    await mDir.removeEntry(`${oldBaseNoExt}${sfx}`);
                  } catch {}
                }
              } catch {}
            }
            // Медиа и мануалы Skraper в media/* тоже едут за ромом. / Skraper media and manuals in media/* follow the ROM.
            await renameRomMediaInContainers(romMediaHome, oldBaseNoExt, safeBase);
          } catch {}
        }

        updatedRoms[i] = {
          ...r,
          fileName: newFileName,
          cleanTitle: cleanReal,
          extractedInternalTitle: realTitle,
          isNumberedName: false,
          comparisonKey: buildComparisonKey(cleanReal),
          canonicalName: newFileName,
          mediaStatus: tf('app.rename.itemStatus', { name: safeBase }),
          titleSource: realSource || r.titleSource,
          titleNote: '',
        };
        renamedCount++;
        addLog(`${t('app.rename.logPrefix')} ${r.fileName} -> ${newFileName}`);
        setProgressPct(Math.round(((i + 1) / updatedRoms.length) * 100));
      }

      const reDeduplicated = deduplicateAcrossSubfolders(
        updatedRoms,
        getPriorityArray(priorityPreset)
      );
      setRoms(reDeduplicated);

      if (rootDirHandle && renamedCount > 0 && !stopRequestedRef.current) {
        // Группы по папке на диске (utils/dirGroups.ts). / Groups per folder on disk.
        const consoleGroups = await groupByDirHandle(
          reDeduplicated.filter((r) => r.status === 'verified'),
          (r) => r.targetDirHandle || r.parentHandle
        );
        for (const [cHandle, cRoms] of consoleGroups) {
          await writeGamelistXmlToHandle(cHandle, cRoms);
        }
      }

      if (skippedUnresolvedCount > SKIP_LOG_LIMIT) {
        addLog(tf('app.rename.skipMore', { count: skippedUnresolvedCount - SKIP_LOG_LIMIT }));
      }
      addLog(
        tf('app.rename.numDoneMsg', {
          renamed: renamedCount,
          skipped: skippedUnresolvedCount,
          kept007: skipped007Count,
        })
      );
    } catch (err) {
      addLog(tf('app.rename.numErrLog', { err: String(err) }));
    } finally {
      setIsRenamingNumbered(false);
      setProgressPct(100);
    }
  };

  // Применение выбранных галочками сопоставлений из единого окна переименования (XML + Заголовки)
  const handleApplyXmlMappings = async (
    selectedMappings: SelectableXmlMapping[],
    sourceXmlLabel: string
  ) => {
    if (selectedMappings.length === 0 || isApplyingXml) return;

    stopRequestedRef.current = false;
    setIsApplyingXml(true);
    setProgressPct(5);
    const startXmlMsg = tf('app.rename.xmlStartMsg', {
      source: sourceXmlLabel,
      count: selectedMappings.length,
    });
    setCurrentActionText(startXmlMsg);
    addLog(startXmlMsg);

    const mapByLowerFile = new Map<string, SelectableXmlMapping>();
    const mapByCoreKey = new Map<string, SelectableXmlMapping>();
    for (const m of selectedMappings) {
      mapByLowerFile.set(m.actualDiskFileName.toLowerCase(), m);
      mapByLowerFile.set(m.fileName.toLowerCase(), m);
      mapByLowerFile.set(m.stem.toLowerCase(), m);
      if (m.coreNumberKey) {
        mapByCoreKey.set(m.coreNumberKey, m);
      }
    }

    let renamedInFolder = 0;

    try {
      if (rootDirHandle) {
        for (let i = 0; i < selectedMappings.length; i++) {
          if (stopRequestedRef.current) {
            addLog(
              tf('app.rename.xmlStoppedLog', { i, total: selectedMappings.length })
            );
            break;
          }
          const m = selectedMappings[i];
          setCurrentActionText(
            tf('app.rename.xmlProg', {
              i: i + 1,
              total: selectedMappings.length,
              src: m.actualDiskFileName,
              dst: m.proposedFileName,
            })
          );
          if (i % 10 === 0) {
            setProgressPct(Math.round(((i + 1) / selectedMappings.length) * 90));
          }

          // Try finding the file under actualDiskFileName (e.g. "000001 (World).chd"), or "000001.chd"
          const candidateNames = Array.from(
            new Set([
              m.actualDiskFileName,
              m.fileName,
              `${m.coreNumberKey} (World)${m.ext || '.chd'}`,
              `${m.stem} (World)${m.ext || '.chd'}`,
            ])
          );

          let foundDiskName = '';
          let oldRomHandle: any = null;
          for (const cand of candidateNames) {
            try {
              oldRomHandle = await rootDirHandle.getFileHandle(cand);
              foundDiskName = cand;
              break;
            } catch {}
          }

          if (!oldRomHandle || !foundDiskName) continue;

          try {
            const sameName = foundDiskName.toLowerCase() === m.proposedFileName.toLowerCase();
            if (!sameName) {
              if (typeof oldRomHandle.move === 'function') {
                await oldRomHandle.move(rootDirHandle, m.proposedFileName);
              } else {
                const romFile = await oldRomHandle.getFile();
                const newRomHandle = await rootDirHandle.getFileHandle(m.proposedFileName, {
                  create: true,
                });
                const rw = await newRomHandle.createWritable();
                await romFile.stream().pipeTo(rw);
                await rootDirHandle.removeEntry(foundDiskName);
              }
            }
            renamedInFolder++;

            // Сохранения рядом с ромом едут за ним. / Saves next to the ROM follow it.
            try {
              await carryRomSaves(
                rootDirHandle,
                rootDirHandle,
                foundDiskName.replace(/\.[^/.]+$/, ''),
                m.proposedFileName.replace(/\.[^/.]+$/, '')
              );
              await carryMediaVersions(
                rootDirHandle,
                rootDirHandle,
                foundDiskName.replace(/\.[^/.]+$/, ''),
                m.proposedFileName.replace(/\.[^/.]+$/, '')
              );
            } catch {}

            const mediaCandidateStems = Array.from(
              new Set([
                m.stem,
                m.coreNumberKey,
                foundDiskName.replace(/\.[^/.]+$/, ''),
              ].filter(Boolean))
            );

            try {
              const imgDir = await rootDirHandle.getDirectoryHandle('images');
              for (const oldSt of mediaCandidateStems) {
                for (const sfx of ['.png', '-image.png', '-marquee.png', '-thumb.png', '.bmp', '.jpg']) {
                  try {
                    const oldImg = await imgDir.getFileHandle(`${oldSt}${sfx}`);
                    await copyFileHandle(oldImg, imgDir, `${m.proposedBaseName}${sfx}`);
                    if (`${oldSt}${sfx}`.toLowerCase() !== `${m.proposedBaseName}${sfx}`.toLowerCase()) {
                      await imgDir.removeEntry(`${oldSt}${sfx}`);
                    }
                  } catch {}
                }
              }
            } catch {}

            try {
              const vidDir = await rootDirHandle.getDirectoryHandle('videos');
              for (const oldSt of mediaCandidateStems) {
                for (const sfx of ['-video.mp4', '.mp4']) {
                  try {
                    const oldVid = await vidDir.getFileHandle(`${oldSt}${sfx}`);
                    await copyFileHandle(oldVid, vidDir, `${m.proposedBaseName}${sfx}`);
                    if (`${oldSt}${sfx}`.toLowerCase() !== `${m.proposedBaseName}${sfx}`.toLowerCase()) {
                      await vidDir.removeEntry(`${oldSt}${sfx}`);
                    }
                  } catch {}
                }
              }
            } catch {}
            // Медиа и мануалы Skraper в media/*. / Skraper media and manuals in media/*.
            for (const oldSt of mediaCandidateStems) {
              await renameRomMediaInContainers(rootDirHandle, oldSt, m.proposedBaseName);
            }
          } catch {}
        }
      }

      if (romsRef.current.length > 0) {
        const nextRoms = romsRef.current.map((r) => {
          const baseLower = r.fileName.replace(/\.[^/.]+$/, '').toLowerCase();
          const coreKey = extractCoreNumberKey(r.fileName);
          const matched =
            mapByLowerFile.get(r.fileName.toLowerCase()) ||
            mapByLowerFile.get(baseLower) ||
            (coreKey ? mapByCoreKey.get(coreKey) : undefined);
          if (!matched) return r;
          const newNameWithCurrentExt = `${matched.proposedBaseName}${r.extension}`;
          return {
            ...r,
            fileName: newNameWithCurrentExt,
            cleanTitle: matched.proposedBaseName,
            extractedInternalTitle: matched.name,
            isNumberedName: false,
            comparisonKey: buildComparisonKey(matched.proposedBaseName),
            canonicalName: newNameWithCurrentExt,
            mediaStatus: tf('app.rename.itemStatus', { name: matched.proposedBaseName }),
          };
        });
        romsRef.current = nextRoms;
        setRoms(nextRoms);
        setLastScanMode('replace');
        setScanRevision((n) => n + 1);
        syncScannedRomsIntoDb(nextRoms, selectedFolderName || dbState.masterLibraryPath, true);
      }

      addLog(
        tf('app.rename.xmlDoneMsg', {
          renamed: renamedInFolder,
          total: selectedMappings.length,
        })
      );
      setXmlModalOpen(false);
    } catch (err) {
      addLog(tf('app.rename.xmlErrLog', { err: String(err) }));
    } finally {
      setIsApplyingXml(false);
      setProgressPct(100);
    }
  };

  // Генерация готового .CMD скрипта для Windows (поддерживает и 000001.chd, и 000001 (World).chd)
  const handleExportBatForXmlMappings = (selectedMappings: SelectableXmlMapping[]) => {
    if (selectedMappings.length === 0) return;

    const lines: string[] = [
      '@echo off',
      'chcp 65001 >nul',
      'echo ============================================================================',
      `echo  ${tf('app.rename.xmlCmdHdrTitle', { count: selectedMappings.length })}`,
      `echo  ${t('app.rename.xmlCmdHdrSub')}`,
      'echo ============================================================================',
      'echo.',
      'if not exist "gamelist_factory_backup.xml" if exist "gamelist.xml" copy /y "gamelist.xml" "gamelist_factory_backup.xml" >nul',
      '',
    ];

    const xmlLines: string[] = ['<?xml version="1.0" encoding="utf-8"?>', '<gameList>'];

    for (const m of selectedMappings) {
      const oldStem = m.coreNumberKey || m.stem;
      const newStem = m.proposedBaseName;
      const ext = m.ext || '.chd';

      lines.push(`if exist "${m.actualDiskFileName}" (`);
      lines.push(`  echo [${t('app.rename.xmlCmdTag')}] "${m.actualDiskFileName}" -^> "${m.proposedFileName}"`);
      lines.push(`  ren "${m.actualDiskFileName}" "${m.proposedFileName}"`);
      lines.push(`)`);
      if (m.actualDiskFileName.toLowerCase() !== `${oldStem}${ext}`.toLowerCase()) {
        lines.push(`if exist "${oldStem}${ext}" ren "${oldStem}${ext}" "${m.proposedFileName}"`);
      }
      if (m.actualDiskFileName.toLowerCase() !== `${oldStem} (World)${ext}`.toLowerCase()) {
        lines.push(
          `if exist "${oldStem} (World)${ext}" ren "${oldStem} (World)${ext}" "${m.proposedFileName}"`
        );
      }

      // Сохранения и папка их истории .aegis-saves. / Saves and their history folder.
      for (const sfx of ['.srm', '.sav', '.rtc', '.state', '.state.auto', '_1.mcd', '_2.mcd']) {
        lines.push(`if exist "${oldStem}${sfx}" ren "${oldStem}${sfx}" "${newStem}${sfx}"`);
      }
      lines.push(`if exist ".aegis-saves\\${oldStem}" ren ".aegis-saves\\${oldStem}" "${newStem}"`);
      lines.push(`if exist "images\\${oldStem}.png" ren "images\\${oldStem}.png" "${newStem}.png"`);
      lines.push(`if exist "images\\${oldStem}.bmp" ren "images\\${oldStem}.bmp" "${newStem}.bmp"`);
      lines.push(
        `if exist "images\\${oldStem}-image.png" ren "images\\${oldStem}-image.png" "${newStem}-image.png"`
      );
      lines.push(
        `if exist "images\\${oldStem}-marquee.png" ren "images\\${oldStem}-marquee.png" "${newStem}-marquee.png"`
      );
      lines.push(
        `if exist "images\\${oldStem}-thumb.png" ren "images\\${oldStem}-thumb.png" "${newStem}-thumb.png"`
      );
      lines.push(
        `if exist "videos\\${oldStem}-video.mp4" ren "videos\\${oldStem}-video.mp4" "${newStem}-video.mp4"`
      );

      const imgExt = m.image.toLowerCase().endsWith('.bmp') ? '.bmp' : '.png';
      xmlLines.push('\t<game>');
      xmlLines.push(`\t\t<path>./${escapeXml(m.proposedFileName)}</path>`);
      xmlLines.push(`\t\t<name>${escapeXml(m.name)}</name>`);
      if (m.genre) xmlLines.push(`\t\t<genre>${escapeXml(m.genre)}</genre>`);
      if (m.image) xmlLines.push(`\t\t<image>./images/${escapeXml(newStem)}${imgExt}</image>`);
      if (m.video) xmlLines.push(`\t\t<video>./videos/${escapeXml(newStem)}-video.mp4</video>`);
      if (m.marquee)
        xmlLines.push(`\t\t<marquee>./images/${escapeXml(newStem)}-marquee.png</marquee>`);
      if (m.thumbnail)
        xmlLines.push(`\t\t<thumbnail>./images/${escapeXml(newStem)}-thumb.png</thumbnail>`);
      xmlLines.push('\t</game>');
    }

    xmlLines.push('</gameList>');

    const xmlBlob = new Blob([xmlLines.join('\n')], { type: 'application/xml;charset=utf-8' });
    const xmlUrl = URL.createObjectURL(xmlBlob);
    const xmlA = document.createElement('a');
    xmlA.href = xmlUrl;
    xmlA.download = 'gamelist_renamed_v0.5.xml';
    document.body.appendChild(xmlA);
    xmlA.click();
    xmlA.remove();
    setTimeout(() => URL.revokeObjectURL(xmlUrl), 3000);

    lines.push(
      'if exist "gamelist_renamed_v0.5.xml" copy /y "gamelist_renamed_v0.5.xml" "gamelist.xml" >nul'
    );
    lines.push('echo.');
    lines.push(
      `echo ${tf('app.rename.xmlCmdFooterDone', { count: selectedMappings.length })}`
    );
    lines.push('pause');

    const batBlob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const batUrl = URL.createObjectURL(batBlob);
    const batA = document.createElement('a');
    batA.href = batUrl;
    batA.download = 'Rename_PSX_From_XML_v0.5.cmd';
    document.body.appendChild(batA);
    batA.click();
    batA.remove();
    setTimeout(() => URL.revokeObjectURL(batUrl), 3000);

    addLog(
      tf('app.rename.xmlCmdDownloaded', { count: selectedMappings.length })
    );
  };

  const handleRepairR36SSDCard = async (firmwareOverride?: string) => {
    const fw = (firmwareOverride || sdFirmwareId) as SdRepairFirmwareId;
    if (reportBusy('sdRepair')) return;
    const profile = getSdFirmwareProfile(fw);
    const activeSdHandle = sdTargetDirHandle || rootDirHandle;
    setSdRepairLoading(true);
    setSdRepairPlan(null);
    try {
      const plan = await buildSdRepairPlan(profile, activeSdHandle ? handleSdWriter(activeSdHandle) : null);
      setSdRepairPlan(plan);
      if (plan.checked) {
        const sum = summarizeSdPlan(plan);
        addLog(
          tf('sd.log.planned', {
            fw: t(`tools.sd.fw.${fw}`),
            create: sum.toCreateSystem.length + sum.toCreateConsoles.length,
            warn: sum.warnings.length,
            ok: sum.okCount,
          })
        );
      }
    } catch (err) {
      addLog(tf('app.sd.repairErrLog', { label: t(`tools.sd.fw.${fw}`), err: String(err) }));
    } finally {
      setSdRepairLoading(false);
    }
  };

  // Каталог тем: папку тем находим без учёта регистра, если её нет, создаём (только её).
  // Theme catalog: find the themes folder case-insensitively, create it (only it) if missing.
  const handleOpenThemeCatalog = async () => {
    const profile = getSdFirmwareProfile(sdRepairPlan?.firmware || sdFirmwareId);
    const activeSdHandle = sdTargetDirHandle || rootDirHandle;
    if (!profile.themes || !activeSdHandle) return;
    try {
      const writer = handleSdWriter(activeSdHandle);
      await applySdRepairPlan(writer, [profile.themes.dir]);
      let dir: any = activeSdHandle;
      for (const seg of profile.themes.dir.split('/')) {
        let next: any = null;
        for await (const e of dir.values()) {
          if (e.kind === 'directory' && String(e.name).toLowerCase() === seg.toLowerCase()) {
            next = e;
            break;
          }
        }
        if (!next) throw new Error(`no folder: ${profile.themes.dir}`);
        dir = next;
      }
      setThemeTarget({ catalog: profile.themes.catalog, dir, path: `${activeSdHandle.name}/${profile.themes.dir}` });
    } catch (err) {
      addLog(tf('app.sd.repairErrLog', { label: t(`tools.sd.fw.${profile.id}`), err: String(err) }));
    }
  };

  const handleDownloadSdRepairCmd = (paths: string[]) => {
    const fw = sdRepairPlan?.firmware || sdFirmwareId;
    const fwName = t(`tools.sd.fw.${fw}`);
    const text = buildSdRepairCmd(paths, {
      title: tf('sd.cmd.title', { fw: fwName }),
      promptDrive: t('app.sd.cmdPromptDrive'),
      step: t('sd.cmd.step'),
      done: t('app.sd.cmdDone'),
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Repair_SD_${fw}.cmd`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  };

  const handleApplySdRepair = async (sel: SdRepairSelection) => {
    const plan = sdRepairPlan;
    const activeSdHandle = sdTargetDirHandle || rootDirHandle;
    if (!plan || !activeSdHandle || isRepairingSd) return;
    const profile = getSdFirmwareProfile(plan.firmware);
    const fwName = t(`tools.sd.fw.${plan.firmware}`);
    setIsRepairingSd(true);
    setProgressPct(15);
    setCurrentActionText(tf('app.sd.repairStartStatus', { label: fwName }));
    addLog(tf('app.sd.repairStartLog', { label: fwName }));

    let restoredRoms = 0;
    let cleanedWinJunk = 0;

    const ensureNestedDir = async (base: any, relPath: string) => {
      let cur = base;
      for (const seg of relPath.split('/').filter(Boolean)) {
        cur = await cur.getDirectoryHandle(seg, { create: true });
      }
      return cur;
    };

    try {
      // 1. Недостающие папки: только создание. / Missing folders: create only.
      if (sel.paths.length > 0) {
        const res = await applySdRepairPlan(handleSdWriter(activeSdHandle), sel.paths);
        for (const f of res.failed) addLog(tf('sd.log.failed', { path: f.path, err: f.error }));
        addLog(
          tf('sd.log.done', {
            fw: fwName,
            created: res.created.length,
            skipped: res.skipped.length,
            failed: res.failed.length,
          })
        );
      }
      setProgressPct(50);

      // 2. Старые шаги, только по галочке. / Old steps, only when ticked.
      const isSingleConsoleRoot = Boolean(CONSOLE_CATALOG[activeSdHandle.name.toLowerCase()]);
      const wrapperPrefixes = ['organized', '1_8bit', '2_16bit', '3_portable', '4_32_64bit', '_duplicates_1g1r'];

      async function rescueFromWrapperDir(dirHandle: any, relPrefix: string) {
        for await (const entry of dirHandle.values()) {
          const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
          if (entry.kind === 'directory') {
            await rescueFromWrapperDir(entry, rel);
          } else if (entry.kind === 'file') {
            const dot = entry.name.lastIndexOf('.');
            const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
            if (EXT_TO_DEFAULT_CONSOLE[ext]) {
              try {
                const consoleCode = detectConsoleFromPathAndExt(rel, ext);
                const destRel = profile.romsDir ? `${profile.romsDir}/${consoleCode}` : consoleCode;
                const destConsoleHandle = isSingleConsoleRoot
                  ? activeSdHandle
                  : await ensureNestedDir(activeSdHandle, destRel);
                if (typeof entry.move === 'function') {
                  await entry.move(destConsoleHandle, entry.name);
                } else {
                  await copyFileHandle(entry, destConsoleHandle, entry.name);
                  await dirHandle.removeEntry(entry.name);
                }
                restoredRoms++;
              } catch {}
            }
          }
        }
      }

      if (sel.rescueRoms || sel.cleanJunk) {
        for await (const entry of activeSdHandle.values()) {
          const lower = entry.name.toLowerCase();
          if (entry.kind === 'directory') {
            if (sel.rescueRoms && wrapperPrefixes.some((p) => lower.startsWith(p))) {
              await rescueFromWrapperDir(entry, entry.name);
              try {
                await activeSdHandle.removeEntry(entry.name, { recursive: true });
              } catch {}
            } else if (sel.cleanJunk && (lower === 'system volume information' || lower === '$recycle.bin')) {
              try {
                await activeSdHandle.removeEntry(entry.name, { recursive: true });
                cleanedWinJunk++;
              } catch {}
            }
          } else if (entry.kind === 'file' && sel.cleanJunk) {
            if (['thumbs.db', 'desktop.ini', 'indexervolumeguid', '._.ds_store', '.ds_store'].includes(lower)) {
              try {
                await activeSdHandle.removeEntry(entry.name);
                cleanedWinJunk++;
              } catch {}
            }
          }
        }
        const doneMsg = tf('app.sd.repairDoneMsg', {
          label: fwName,
          dirs: sel.paths.length,
          roms: restoredRoms,
          junk: cleanedWinJunk,
        });
        setCurrentActionText(doneMsg);
        addLog(doneMsg);
      } else {
        setCurrentActionText(tf('sd.log.done', { fw: fwName, created: sel.paths.length, skipped: 0, failed: 0 }));
      }

      setSdRepairPlan(null);
      if (restoredRoms > 0) {
        await scanDirectoryHandleRecursively(activeSdHandle, 'replace');
      }
    } catch (err) {
      addLog(tf('app.sd.repairErrLog', { label: fwName, err: String(err) }));
    } finally {
      setIsRepairingSd(false);
      setProgressPct(100);
    }
  };

  const handleScanPhantomFolders = async () => {
    if (isScanningPhantoms || isDeletingPhantoms) return;

    if (!rootDirHandle) {
      const demoPhantoms: PhantomFolderCandidate[] = [
        {
          id: 'phantom_1',
          relPath: 'psx/download_images',
          folderName: 'download_images',
          parentConsole: 'psx',
          categoryReason: t(PHANTOM_MEDIA_DIR_KEYS['download_images']),
          fileCount: 142,
          totalSizeBytes: 38 * 1024 * 1024,
          checked: true,
        },
        {
          id: 'phantom_2',
          relPath: 'gba/download_images',
          folderName: 'download_images',
          parentConsole: 'gba',
          categoryReason: t(PHANTOM_MEDIA_DIR_KEYS['download_images']),
          fileCount: 95,
          totalSizeBytes: 21 * 1024 * 1024,
          checked: true,
        },
        {
          id: 'phantom_3',
          relPath: 'snes/downloaded_images',
          folderName: 'downloaded_images',
          parentConsole: 'snes',
          categoryReason: t(PHANTOM_MEDIA_DIR_KEYS['downloaded_images']),
          fileCount: 64,
          totalSizeBytes: 14 * 1024 * 1024,
          checked: true,
        },
      ];
      setPhantomFolders(demoPhantoms);
      setPhantomModalOpen(true);
      addLog(t('app.phan.modalOpenedLog'));
      return;
    }

    setIsScanningPhantoms(true);
    addLog(t('app.phan.scanStartStatus'));

    const found: PhantomFolderCandidate[] = [];

    async function walkPhantomDirs(dirHandle: any, relPrefix: string) {
      for await (const entry of dirHandle.values()) {
        if (entry.kind !== 'directory' || entry.name.startsWith('.')) continue;
        const lower = entry.name.toLowerCase();
        if (lower === '_duplicates_1g1r' || lower === '_baddumps_junk') continue;

        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

        if (OFFICIAL_R36S_MEDIA_DIRS.has(lower)) continue;

        if (PHANTOM_MEDIA_DIR_KEYS[lower]) {
          let fCount = 0;
          let totalBytes = 0;
          for await (const sub of entry.values()) {
            if (sub.kind === 'file') {
              fCount++;
              try {
                totalBytes += await fileSizeOf(sub);
              } catch {}
            }
          }
          found.push({
            id: rel,
            relPath: rel,
            folderName: entry.name,
            parentConsole: relPrefix || rootDirHandle.name,
            categoryReason: t(PHANTOM_MEDIA_DIR_KEYS[lower]),
            fileCount: fCount,
            totalSizeBytes: totalBytes,
            checked: true,
            parentDirHandle: dirHandle,
          });
          continue;
        }

        // Никогда не предлагаем удалить системные и консольные папки R36S (даже если они пустые!)
        if (PROTECTED_R36S_DIRS.has(lower) || SD_SYSTEM_FOLDER_NAMES.has(lower)) {
          await walkPhantomDirs(entry, rel);
          continue;
        }

        let hasRoms = false;
        let fCount = 0;
        let totalBytes = 0;
        for await (const sub of entry.values()) {
          if (sub.kind === 'file') {
            fCount++;
            const dot = sub.name.lastIndexOf('.');
            const ext = dot !== -1 ? sub.name.slice(dot).toLowerCase() : '';
            if (EXT_TO_DEFAULT_CONSOLE[ext]) {
              hasRoms = true;
            }
            try {
              totalBytes += await fileSizeOf(sub);
            } catch {}
          }
        }

        if (!hasRoms && fCount === 0) {
          found.push({
            id: rel,
            relPath: rel,
            folderName: entry.name,
            parentConsole: relPrefix || rootDirHandle.name,
            categoryReason: t('app.phan.emptyReason'),
            fileCount: 0,
            totalSizeBytes: 0,
            checked: true,
            parentDirHandle: dirHandle,
          });
        } else {
          await walkPhantomDirs(entry, rel);
        }
      }
    }

    try {
      await walkPhantomDirs(rootDirHandle, '');
      setPhantomFolders(found);
      setPhantomModalOpen(true);
      addLog(tf('app.phan.scanDoneMsg', { count: found.length }));
    } catch (err) {
      addLog(tf('app.phan.scanErrLog', { err: String(err) }));
    } finally {
      setIsScanningPhantoms(false);
    }
  };

  const handleTogglePhantomCheck = (id: string) => {
    setPhantomFolders((prev) =>
      prev.map((p) => (p.id === id ? { ...p, checked: !p.checked } : p))
    );
  };

  const handleSelectAllPhantoms = (selectAll: boolean) => {
    setPhantomFolders((prev) => prev.map((p) => ({ ...p, checked: selectAll })));
  };

  const handleDeleteSelectedPhantoms = async () => {
    const selected = phantomFolders.filter((p) => p.checked);
    if (selected.length === 0 || isDeletingPhantoms) return;

    setIsDeletingPhantoms(true);
    setCurrentActionText(tf('app.phan.delStartStatus', { count: selected.length }));
    let rescuedImages = 0;
    let deletedDirs = 0;

    try {
      for (const item of selected) {
        if (!item.parentDirHandle) {
          deletedDirs++;
          continue;
        }
        try {
          const phantomHandle = await item.parentDirHandle.getDirectoryHandle(item.folderName);
          const validImagesHandle = await item.parentDirHandle.getDirectoryHandle('images', {
            create: true,
          });

          for await (const entry of phantomHandle.values()) {
            if (entry.kind !== 'file') continue;
            const dot = entry.name.lastIndexOf('.');
            const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
            if (['.png', '.jpg', '.jpeg'].includes(ext)) {
              let existsInValid = false;
              try {
                await validImagesHandle.getFileHandle(entry.name);
                existsInValid = true;
              } catch {}
              if (!existsInValid) {
                await copyFileHandle(entry, validImagesHandle, entry.name);
                rescuedImages++;
              }
            }
          }

          await item.parentDirHandle.removeEntry(item.folderName, { recursive: true });
          deletedDirs++;
          addLog(tf('app.phan.removedDirLog', { path: item.relPath }));
        } catch {}
      }

      setPhantomFolders((prev) => prev.filter((p) => !p.checked));
      addLog(
        tf('app.phan.delDoneMsg', {
          dirs: deletedDirs,
          rescued: rescuedImages,
        })
      );
      if (phantomFolders.filter((p) => !p.checked).length === 0) {
        setPhantomModalOpen(false);
      }
    } catch (err) {
      addLog(tf('app.phan.delErrLog', { err: String(err) }));
    } finally {
      setIsDeletingPhantoms(false);
    }
  };

  const computeCanonicalNameForRom = (
    r: ScannedRomFile,
    cfg: FilenameConstructorConfig = filenameConfigRef.current
  ): string => {
    const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
    const baseTitle = r.cleanTitle || extractCleanTitle(r.fileName);
    // Название-число («1942») берём, если его подтвердил DAT / точный поиск или в имени есть тег региона.
    // A numeric title ("1942") is used when a DAT / exact search confirmed it or the name has a region tag.
    const numericConfirmed =
      /^(dat|libretro-exact)/.test(r.titleSource || '') ||
      isNumericTitleWithTags(stripFileExtension(r.fileName));
    if (!canBuildNameFromTitle(baseTitle, numericConfirmed)) return r.fileName;

    const { releaseYear } = inferGenreAndYear(baseTitle, r.consoleCode);
    let outExt = normalizeDiskOutputExt(r.extension);
    if (outExt === '.smc') outExt = '.sfc';
    if (outExt === '.gen' || outExt === '.smd') outExt = '.md';

    return formatRomFilenameByConfig(
      {
        cleanTitle: baseTitle,
        year: releaseYear || 1998,
        region: r.region,
        isRussian: r.isRussian,
        bitness: meta.generationShort,
        consoleCode: r.consoleCode,
        extension: outExt,
        revision: r.revision,
        modTag: modTag(r.mod),
      },
      cfg
    );
  };

  const updateRomWithFilenameConfig = (
    r: ScannedRomFile,
    cfg: FilenameConstructorConfig
  ): ScannedRomFile => {
    if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
      const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
      const { releaseYear } = inferGenreAndYear(r.cleanTitle, r.consoleCode);
      const baseStem = formatRomStemByConfig(
        {
          cleanTitle: r.cleanTitle,
          year: releaseYear || 1998,
          region: r.region,
          isRussian: r.isRussian,
          bitness: meta.generationShort,
          consoleCode: r.consoleCode,
          revision: r.revision,
          modTag: modTag(r.mod),
        },
        cfg
      );
      const folderName =
        baseStem && baseStem.length >= 2
          ? baseStem
          : buildMultiDiscFolderName(
              r.cleanTitle,
              normalizeRegionTag(r.region, r.isRussian),
              r.isRussian
            );
      const m3uName = `${folderName}.m3u`;
      return {
        ...r,
        multiDiscFolderName: folderName,
        m3uFileName: m3uName,
        canonicalName: m3uName,
        discs: r.discs.map((d, idx) => ({
          ...d,
          canonicalName: buildDiscTargetFilename(
            folderName,
            d.discNumber || idx + 1,
            normalizeDiskOutputExt(d.extension)
          ),
        })),
      };
    }
    const baseName = computeCanonicalNameForRom(r, cfg);
    if (r.discNumber != null) {
      return {
        ...r,
        canonicalName: buildDiscTargetFilename(
          baseName.replace(/\.[^/.]+$/, ''),
          r.discNumber,
          normalizeDiskOutputExt(r.extension)
        ),
      };
    }
    return {
      ...r,
      canonicalName: baseName,
    };
  };

  const handleChangeFilenameConfig = (nextConfig: FilenameConstructorConfig) => {
    setFilenameConfig(nextConfig);
    filenameConfigRef.current = nextConfig;
    saveFilenameConstructorConfig(nextConfig);

    if (romsRef.current.length > 0) {
      setRoms((prev) => prev.map((r) => updateRomWithFilenameConfig(r, nextConfig)));
    }
    if (bufferScannedRoms.length > 0) {
      setBufferScannedRoms((prev) => prev.map((r) => updateRomWithFilenameConfig(r, nextConfig)));
    }
  };

  // Схема папок консолей: одна функция для ромов и медиа (utils/catalogLayout.ts). Режим читается
  // из настроек в момент вызова: мастер меняет его прямо перед переносом, а замыкание держало
  // старое значение (ромы ложились по старой схеме). В «Единой папке» обёртки Organized нет.
  // Console folder layout: one function for ROMs and media (utils/catalogLayout.ts). The mode is
  // read from settings at call time: the wizard changes it right before the transfer, and the
  // closure held the old value. No Organized wrapper in single-folder mode.
  const consoleFolderSegments = (consoleCode: string, generationFolder: string, mode?: CatalogMode): string[] =>
    catalogSegments(
      mode || loadAppSettings().catalogMode,
      consoleCode,
      generationFolder || (CONSOLE_CATALOG[consoleCode] || CONSOLE_CATALOG.psx).generationFolder,
      Boolean(getActiveStorageLayout())
    );

  const resolveFolderPathForCatalogMode = (consoleCode: string, generationFolder: string, mode?: CatalogMode): string =>
    consoleFolderSegments(consoleCode, generationFolder, mode).join('/');

  const resolveConsoleTargetDirHandle = async (
    baseRootHandle: any,
    r: ScannedRomFile
  ): Promise<{ dirHandle: any; subPath: string }> => {
    // Ядро путей: корень единой папки → её roms/ (папки консолей не создаются рядом с media/, base/…).
    // Path core: the single-folder root → its roms/ (console folders never land next to media/, base/…).
    baseRootHandle = await scanRootFor(baseRootHandle);
    const segs = consoleFolderSegments(r.consoleCode, r.generationFolder);
    if (segs.length === 1 && baseRootHandle.name.toLowerCase() === r.consoleCode) {
      return { dirHandle: baseRootHandle, subPath: r.consoleCode };
    }
    let dirHandle = baseRootHandle;
    for (const seg of segs) dirHandle = await dirHandle.getDirectoryHandle(seg, { create: true });
    return { dirHandle, subPath: segs.join('/') };
  };

  // Строка плана для дубля или плохого дампа: куда уйдёт копия и какой файл останется.
  // Plan row for a duplicate or bad dump: where the backup goes and which file stays.
  const dupPlanItem = (
    r: ScannedRomFile,
    byId: ReadonlyMap<string, ScannedRomFile>
  ): FilePlanItem => {
    const junk = r.status === 'junk_bad_dump';
    const backupName = `${r.fileName.replace(/\.[^/.]+$/, '')}_${(r.headerlessCrc32 || '').slice(0, 6)}${normalizeDiskOutputExt(r.extension)}`;
    return {
      kind: junk ? 'junk' : 'dup',
      from: r.relativePath || r.fileName,
      backupTo: `${junk ? JUNK_BACKUP_DIR : DUP_BACKUP_DIR}/${r.consoleCode}/${backupName}`,
      kept: junk ? undefined : resolveKeptPath(r, byId),
      bytes: (r.fileSize || 0) + (r.companionFiles || []).reduce((n, f) => n + (f.size || 0), 0),
    };
  };

  // План раскладки без записи на диск: папки консолей ищутся без создания.
  // Sort plan without writing to disk: console folders are looked up without creating them.
  const buildSortPlan = async (
    root: any,
    list: ScannedRomFile[],
    renameUsingConstructor: boolean
  ): Promise<FilePlan> => {
    const byId = new Map(list.map((r) => [r.id, r] as const));
    const dirCache = new Map<string, any | null>();
    const findDir = async (segs: string[]): Promise<any | null> => {
      const key = segs.join('/').toLowerCase();
      if (dirCache.has(key)) return dirCache.get(key)!;
      let h: any = root;
      try {
        for (const seg of segs) h = await h.getDirectoryHandle(seg);
      } catch {
        h = null;
      }
      dirCache.set(key, h);
      return h;
    };
    const items: FilePlanItem[] = [];
    let inPlace = 0;
    for (const r of list) {
      if (r.status !== 'verified') {
        if (r.parentHandle && r.fileObj) items.push(dupPlanItem(r, byId));
        continue;
      }
      const hasFiles =
        (r.parentHandle && r.fileObj) || (r.isMultiDisc && r.discs?.some((d) => d.parentHandle && d.fileObj));
      if (!hasFiles) continue;
      let segs = consoleFolderSegments(r.consoleCode, r.generationFolder);
      if (segs.length === 1 && String(root.name).toLowerCase() === r.consoleCode) segs = [];
      const toHackDir = isModded(r.mod) && !r.isMultiDisc;
      if (toHackDir) segs = [...segs, HACKROMS_DIR];
      const targetPath = segs.join('/');
      const bytes = r.fileSize || 0;
      if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
        items.push({ kind: 'multiDisc', from: r.relativePath || r.fileName, to: targetPath ? `${targetPath}/` : '/', bytes });
        continue;
      }
      const desired = renameUsingConstructor ? computeCanonicalNameForRom(r) : r.fileName;
      const newName = desired.replace(/[<>:"/\\|?*]/g, '_').trim();
      const targetDir = await findDir(segs);
      const sameDir = Boolean(targetDir) && (await isSameDirHandle(r.parentHandle, targetDir));
      const kind = moveKind(sameDir, newName === r.fileName);
      if (!kind) {
        inPlace++;
        continue;
      }
      items.push({ kind, from: r.relativePath || r.fileName, to: targetPath ? `${targetPath}/${newName}` : newName, bytes });
    }
    const followUps: FilePlanFollowUp[] = ['orphanMedia'];
    if (autoScrapeAfterSort) {
      followUps.push('scrape');
      if (scrapeShortVideos) followUps.push('videos');
    }
    return {
      op: 'sort',
      root: root.name,
      items,
      inPlace,
      followUps,
      keepBackup: !deleteJunkPermanently,
    };
  };

  const handleSelectSortTargetFolder = async () => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') {
      addLog(t('app.sort.browserNoWriteLog'));
      return;
    }
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
      await saveDirectoryHandle('sort_target', handle, handle.name);
      setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'sort_target'));
      setSortTargetDirHandle(handle);
      setSortTargetFolderName(handle.name);
      addLog(tf('app.sort.folderSelectedLog', { name: handle.name }));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        addLog(tf('app.sort.folderErrLog', { err: String(err) }));
      }
    }
  };

  const handleApplySortRulesInFolder = async (renameUsingConstructor = true) => {
    if (reportBusy('organize')) return;

    let activeTargetHandle = sortTargetDirHandle || rootDirHandle || libraryDirHandle;
    const win = window as any;

    // If user hasn't picked any folder yet, immediately prompt them right here!
    if (!activeTargetHandle && typeof win.showDirectoryPicker === 'function') {
      try {
        activeTargetHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
        setSortTargetDirHandle(activeTargetHandle);
        setSortTargetFolderName(activeTargetHandle.name);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (activeTargetHandle) {
      // If active target handle differs from scanned rootDirHandle or roms are empty, scan it first
      let workingRoms = romsRef.current;
      // Папка библиотеки и база уже есть: ромы из базы, без полного скана.
      // Library folder and database exist: ROMs from the database, no full scan.
      const sameAsLibrary = !sortTargetDirHandle || sortTargetDirHandle === rootDirHandle;
      if (workingRoms.length === 0 && sameAsLibrary && activeDbRef.current && !activeDbRef.current.builtin) {
        if (await ensureSessionRoms()) {
          await nextFrame();
          return latestOpsRef.current.handleApplySortRulesInFolder(renameUsingConstructor);
        }
      }
      if (workingRoms.length === 0 || (sortTargetDirHandle && sortTargetDirHandle !== rootDirHandle)) {
        setRootDirHandle(activeTargetHandle);
        setSelectedFolderName(activeTargetHandle.name);
        await scanDirectoryHandleRecursively(activeTargetHandle, 'replace');
        workingRoms = romsRef.current;
      }

      if (workingRoms.length === 0) {
        addLog(tf('app.sort.noRomsInDirLog', { name: activeTargetHandle.name }));
        return;
      }

      const expandedWorking = expandMultiDiscScannedRoms(workingRoms);
      const reDeduped = deduplicateAcrossSubfolders(
        expandedWorking,
        getPriorityArray(priorityPreset)
      );
      const collapsedReady = collapseMultiDiscScannedRoms(reDeduped, filenameConfigRef.current).map(
        (r) =>
          renameUsingConstructor
            ? updateRomWithFilenameConfig(r, filenameConfigRef.current)
            : r
      );
      // Сначала показываем, что изменится; без подтверждения на диске ничего не трогаем.
      // Show what will change first; nothing on disk is touched without confirmation.
      setCurrentActionText(t('plan.planning'));
      const plan = await buildSortPlan(activeTargetHandle, collapsedReady, renameUsingConstructor);
      const choice = await askFilePlan(plan);
      if (!choice) {
        const msg = t('plan.cancelledLog');
        setCurrentActionText(msg);
        addLog(msg);
        return;
      }
      romsRef.current = collapsedReady;
      setRoms(collapsedReady);
      await handleOrganizeCatalog(activeTargetHandle, collapsedReady, renameUsingConstructor, !choice.keepBackup);
      return;
    }

    // Fallback when browser lacks FS Access API
    if (romsRef.current.length > 0) {
      generateWindowsCatalogBatScript(
        romsRef.current.map((r) => ({
          ...r,
          canonicalName: renameUsingConstructor ? computeCanonicalNameForRom(r) : r.fileName,
        }))
      );
    } else {
      fallbackInputRef.current?.click();
    }
  };

  const isSameDirHandle = async (a: any, b: any): Promise<boolean> => {
    if (!a || !b) return false;
    if (a === b) return true;
    try {
      if (typeof a.isSameEntry === 'function') {
        return Boolean(await a.isSameEntry(b));
      }
    } catch {}
    return String(a.name || '').toLowerCase() === String(b.name || '').toLowerCase() && false;
  };

  const tryFastMoveFile = async (
    srcDirHandle: any,
    fileName: string,
    destDirHandle: any,
    newFileName: string
  ): Promise<boolean> => {
    if (!srcDirHandle || !destDirHandle) return false;
    try {
      const fh = await srcDirHandle.getFileHandle(fileName);
      if (typeof fh?.move === 'function') {
        if (await isSameDirHandle(srcDirHandle, destDirHandle)) {
          await fh.move(newFileName);
        } else {
          await fh.move(destDirHandle, newFileName);
        }
        return true;
      }
    } catch {}
    return false;
  };

  // Повторный запуск мастера: файл с тем же именем и размером уже на месте — не копируем заново.
  // Setup wizard re-run: a file with the same name and size is already in place, no second copy.
  const resumeSkipPlacedRef = useRef(false);
  const resumeSkippedRef = useRef(0);
  const streamWriteFileToDir = async (
    file: File,
    destDirHandle: any,
    newFileName: string
  ) => {
    if (resumeSkipPlacedRef.current && (await fileAlreadyPlaced(destDirHandle, newFileName, file.size))) {
      resumeSkippedRef.current++;
      return;
    }
    const newFh = await destDirHandle.getFileHandle(newFileName, { create: true });
    const writable = await newFh.createWritable();
    if (typeof file.stream === 'function') {
      await file.stream().pipeTo(writable);
    } else {
      await writable.write(await file.arrayBuffer());
      await writable.close();
    }
  };

  const writeRomWithCompanionsToDir = async (
    r: ScannedRomFile,
    targetDirHandle: any,
    safeNewName: string,
    allowFastMove = false
  ) => {
    if (!r.fileObj) return;
    const isPaired = Array.isArray(r.companionFiles) && r.companionFiles.length > 0;
    const stem = safeNewName.replace(/\.[^/.]+$/, '');

    if (isPaired && r.cueText && safeNewName.toLowerCase().endsWith('.cue')) {
      let updatedCue = r.cueText;
      for (let idx = 0; idx < r.companionFiles!.length; idx++) {
        const compFile = r.companionFiles![idx];
        const compExt = compFile.name.slice(compFile.name.lastIndexOf('.')).toLowerCase() || '.bin';
        const newCompName =
          r.companionFiles!.length === 1
            ? `${stem}${compExt}`
            : `${stem} (Track ${String(idx + 1).padStart(2, '0')})${compExt}`;

        const movedComp =
          allowFastMove &&
          r.parentHandle &&
          (await tryFastMoveFile(r.parentHandle, compFile.name, targetDirHandle, newCompName));
        if (!movedComp) {
          await streamWriteFileToDir(compFile, targetDirHandle, newCompName);
          if (allowFastMove && r.parentHandle) {
            try {
              await r.parentHandle.removeEntry(compFile.name);
            } catch {}
          }
        }

        const escapedOld = compFile.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        updatedCue = updatedCue.replace(new RegExp(escapedOld, 'gi'), newCompName);
      }

      const cueFh = await targetDirHandle.getFileHandle(safeNewName, { create: true });
      const cueWritable = await cueFh.createWritable();
      await cueWritable.write(updatedCue);
      await cueWritable.close();
      if (
        allowFastMove &&
        r.parentHandle &&
        (!(await isSameDirHandle(r.parentHandle, targetDirHandle)) ||
          r.fileName.toLowerCase() !== safeNewName.toLowerCase())
      ) {
        try {
          await r.parentHandle.removeEntry(r.fileName);
        } catch {}
      }
      return;
    }

    if (allowFastMove && !isPaired && r.parentHandle) {
      const movedFast = await tryFastMoveFile(
        r.parentHandle,
        r.fileName,
        targetDirHandle,
        safeNewName
      );
      if (movedFast) return;
    }

    await streamWriteFileToDir(r.fileObj, targetDirHandle, safeNewName);

    if (isPaired) {
      for (const compFile of r.companionFiles!) {
        const movedComp =
          allowFastMove &&
          r.parentHandle &&
          (await tryFastMoveFile(r.parentHandle, compFile.name, targetDirHandle, compFile.name));
        if (!movedComp) {
          await streamWriteFileToDir(compFile, targetDirHandle, compFile.name);
          if (allowFastMove && r.parentHandle) {
            try {
              await r.parentHandle.removeEntry(compFile.name);
            } catch {}
          }
        }
      }
    }

    if (
      allowFastMove &&
      r.parentHandle &&
      (!(await isSameDirHandle(r.parentHandle, targetDirHandle)) ||
        r.fileName.toLowerCase() !== safeNewName.toLowerCase())
    ) {
      try {
        await r.parentHandle.removeEntry(r.fileName);
      } catch {}
    }
  };

  // Places all discs of a multi-disc game into <consoleDirHandle>/<multiDiscFolderName>/ + generates <multiDiscFolderName>.m3u
  const writeMultiDiscSetToConsoleDir = async (
    r: ScannedRomFile,
    consoleDirHandle: any,
    consoleSubPath: string,
    moveSourceFiles: boolean,
    renameUsingConstructor = true
  ): Promise<ScannedRomFile> => {
    const discsList = r.discs && r.discs.length > 0 ? r.discs : [r];
    const normReg = normalizeRegionTag(r.region, r.isRussian);
    const folderName = (
      r.multiDiscFolderName || buildMultiDiscFolderName(r.cleanTitle, normReg, r.isRussian)
    )
      .replace(/[<>:"/\\|?*]/g, '_')
      .trim();
    const m3uName = `${folderName}.m3u`;

    const gameSubDir = await consoleDirHandle.getDirectoryHandle(folderName, { create: true });
    const m3uDiscFilenames: string[] = [];
    const updatedDiscs: ScannedRomFile[] = [];

    for (let idx = 0; idx < discsList.length; idx++) {
      const d = discsList[idx];
      const discNum = d.discNumber || idx + 1;
      const outExt = normalizeDiskOutputExt(d.extension);
      const discTargetName = (
        renameUsingConstructor
          ? buildDiscTargetFilename(folderName, discNum, outExt)
          : d.fileName
      )
        .replace(/[<>:"/\\|?*]/g, '_')
        .trim();

      if (d.fileObj) {
        const sameSubDir = await isSameDirHandle(d.parentHandle, gameSubDir);
        if (!sameSubDir || d.fileName !== discTargetName) {
          await writeRomWithCompanionsToDir(d, gameSubDir, discTargetName, moveSourceFiles);
        }
      }

      m3uDiscFilenames.push(discTargetName);
      updatedDiscs.push({
        ...d,
        discNumber: discNum,
        fileName: discTargetName,
        canonicalName: discTargetName,
        sourceSubfolder: `${consoleSubPath}/${folderName}`,
        relativePath: `${consoleSubPath}/${folderName}/${discTargetName}`,
        parentHandle: gameSubDir,
        targetDirHandle: gameSubDir,
      });
    }

    const m3uFh = await gameSubDir.getFileHandle(m3uName, { create: true });
    const m3uW = await m3uFh.createWritable();
    await m3uW.write(generateM3uPlaylistText(m3uDiscFilenames));
    await m3uW.close();

    return {
      ...r,
      fileName: updatedDiscs[0]?.fileName || r.fileName,
      canonicalName: m3uName,
      isMultiDisc: true,
      discCount: updatedDiscs.length,
      multiDiscFolderName: folderName,
      m3uFileName: m3uName,
      discs: updatedDiscs,
      sourceSubfolder: `${consoleSubPath}/${folderName}`,
      relativePath: `${consoleSubPath}/${folderName}/${m3uName}`,
      parentHandle: gameSubDir,
      targetDirHandle: consoleDirHandle,
      mediaStatus: tf('app.multi.statusBadge', {
        discs: tf('lib.multiDiscCount', { count: updatedDiscs.length }),
        path: `${folderName}/${m3uName}`,
      }),
    };
  };

  // 1-click button: move/group all multi-disc games into their own dedicated subfolder + .m3u
  const handleGroupMultiDiscFolders = async () => {
    if (reportBusy('organize')) return;
    const currentRoms = romsRef.current;
    const multiItems = currentRoms.filter(
      (r) => r.status === 'verified' && r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1
    );

    if (multiItems.length === 0) {
      addLog(t('app.multi.noneLog'));
      return;
    }

    let activeRoot = rootDirHandle || libraryDirHandle || sortTargetDirHandle;
    const win = window as any;
    if (!activeRoot && typeof win.showDirectoryPicker === 'function') {
      try {
        activeRoot = await win.showDirectoryPicker({ mode: 'readwrite' });
        setRootDirHandle(activeRoot);
        setSelectedFolderName(activeRoot.name);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (!activeRoot) {
      generateWindowsCatalogBatScript(multiItems);
      return;
    }

    stopRequestedRef.current = false;
    setIsOrganizing(true);
    setProgressPct(10);
    setCurrentActionText(tf('app.multi.startStatus', { count: multiItems.length }));
    addLog(tf('app.multi.startLog', { count: multiItems.length }));

    try {
      const updatedRoms = [...currentRoms];
      const touchedConsoleHandles = new Set<any>();
      let groupedGames = 0;
      let groupedDiscs = 0;

      for (let mIdx = 0; mIdx < multiItems.length; mIdx++) {
        if (stopRequestedRef.current) break;
        const r = multiItems[mIdx];
        const globalIdx = updatedRoms.findIndex((x) => x.id === r.id);
        if (globalIdx === -1) continue;

        setCurrentActionText(
          `📁 [${mIdx + 1}/${multiItems.length}] ${r.cleanTitle} (${tf('lib.multiDiscCount', {
            count: r.discs?.length || 2,
          })}) ➔ ${r.multiDiscFolderName}/`
        );
        setProgressPct(Math.max(12, Math.round(((mIdx + 1) / multiItems.length) * 90)));

        const { dirHandle: consoleDirHandle, subPath } = await resolveConsoleTargetDirHandle(
          activeRoot,
          r
        );
        const grouped = await writeMultiDiscSetToConsoleDir(
          r,
          consoleDirHandle,
          subPath,
          true,
          true
        );
        updatedRoms[globalIdx] = grouped;
        touchedConsoleHandles.add(consoleDirHandle);
        groupedGames++;
        groupedDiscs += grouped.discs?.length || 2;
        addLog(
          tf('app.multi.packedLog', {
            title: grouped.cleanTitle,
            discs: grouped.discs?.length || 2,
            path: `${subPath}/${grouped.multiDiscFolderName}/${grouped.m3uFileName}`,
          })
        );
      }

      for (const cHandle of touchedConsoleHandles) {
        const cRoms = updatedRoms.filter(
          (x) => x.status === 'verified' && (x.targetDirHandle || x.parentHandle) === cHandle
        );
        await writeGamelistXmlToHandle(cHandle, cRoms);
      }

      romsRef.current = updatedRoms;
      setRoms(updatedRoms);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(updatedRoms, activeRoot.name, true);

      const doneMsg = tf('app.multi.doneMsg', { games: groupedGames, discs: groupedDiscs });
      setCurrentActionText(doneMsg);
      addLog(doneMsg);
    } catch (err) {
      addLog(tf('app.multi.errLog', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  // Helper to move companion files (saves via utils/saveFiles.ts, images/, marquees/, videos/) on rename without blocking UI
  const renameMediaAndSavesForRom = async (
    srcConsoleDir: any,
    destConsoleDir: any,
    oldBaseNoExt: string,
    newBaseNoExt: string
  ) => {
    if (!srcConsoleDir || !destConsoleDir) return;
    if (oldBaseNoExt.toLowerCase() === newBaseNoExt.toLowerCase()) {
      if (await isSameDirHandle(srcConsoleDir, destConsoleDir)) return;
    }

    // Сохранения и их история: копия в историю, при конфликте остаётся более новое.
    // Saves and their history: copied into history first; on conflict the newer one stays current.
    try {
      await carryMediaVersions(
        await mediaHomeFor(srcConsoleDir),
        await mediaHomeFor(destConsoleDir, { create: true }),
        oldBaseNoExt,
        newBaseNoExt
      ).catch(() => false);
      const moved = await carryRomSaves(srcConsoleDir, destConsoleDir, oldBaseNoExt, newBaseNoExt);
      if (moved.moved > 0) {
        addLog(
          tf(moved.conflicts > 0 ? 'sv.carryConflictLog' : 'sv.carryLog', {
            from: oldBaseNoExt,
            to: newBaseNoExt,
            count: moved.moved,
          })
        );
      }
    } catch {}

    const mediaPairs: Array<{ folder: string; suffixes: string[] }> = [
      {
        folder: 'images',
        suffixes: ['.png', '-image.png', '-thumb.png', '-marquee.png', '.bmp', '.jpg', '-image.jpg'],
      },
      { folder: 'marquees', suffixes: ['-marquee.png', '.png'] },
      { folder: 'videos', suffixes: ['-video.mp4', '.mp4'] },
    ];

    // Единая папка: медиа переезжает внутри media/, ромы — внутри roms/. / Single folder: media moves inside media/.
    const srcMediaHome = await mediaHomeFor(srcConsoleDir);
    const destMediaHome = await mediaHomeFor(destConsoleDir, { create: true });
    for (const mp of mediaPairs) {
      try {
        const srcMedia = await srcMediaHome.getDirectoryHandle(mp.folder);
        const destMedia =
          (await isSameDirHandle(srcMediaHome, destMediaHome))
            ? srcMedia
            : await destMediaHome.getDirectoryHandle(mp.folder, { create: true });
        for (const sfx of mp.suffixes) {
          const oldName = `${oldBaseNoExt}${sfx}`;
          const newName = `${newBaseNoExt}${sfx}`;
          if (oldName.toLowerCase() === newName.toLowerCase() && srcMedia === destMedia) continue;
          const moved = await tryFastMoveFile(srcMedia, oldName, destMedia, newName);
          if (!moved) {
            try {
              const oldF = await (await srcMedia.getFileHandle(oldName)).getFile();
              await streamWriteFileToDir(oldF, destMedia, newName);
              await srcMedia.removeEntry(oldName);
            } catch {}
          }
        }
      } catch {}
    }
  };

  // 1G1R и замена версии (JP → RU): сохранения убранного дубля переезжают к оставленной версии.
  // Если оставленную не найти, они уезжают вместе с дублем в карантин (fallbackDir).
  // 1G1R and version replacement: a removed duplicate's saves move to the kept version,
  // or along with the duplicate into quarantine when the kept one is unknown.
  const carryDuplicateSaves = async (
    r: ScannedRomFile,
    pool: ScannedRomFile[],
    fallback?: { dir: any; base: string }
  ) => {
    if (!r.parentHandle) return;
    const kept = r.keptId ? pool.find((x) => x.id === r.keptId) : undefined;
    try {
      if (kept && kept.parentHandle && kept.fileName) {
        const c = await carryRomSaves(r.parentHandle, kept.parentHandle, romStem(r.fileName), romStem(kept.fileName));
        if (c.moved > 0 || c.conflicts > 0) {
          addLog(tf('sv.keptLog', { from: r.fileName, to: kept.fileName, count: c.moved }));
        }
        return;
      }
      if (fallback?.dir) {
        await carryRomSaves(r.parentHandle, fallback.dir, romStem(r.fileName), fallback.base);
      }
    } catch {}
  };

  const handleOrganizeCatalog = async (
    overrideRootHandle?: any,
    overrideRoms?: ScannedRomFile[],
    renameUsingConstructor = true,
    deletePermanently = deleteJunkPermanently
  ) => {
    const activeRoms = overrideRoms || romsRef.current;
    const activeRoot = overrideRootHandle || rootDirHandle;
    if (activeRoms.length === 0 || isOrganizing || isScraping || isCleaningMedia) return;

    if (activeRoot) {
      stopRequestedRef.current = false;
      setIsOrganizing(true);
      setProgressPct(5);
      const startOrgMsg = tf('app.sort.startMsg', { name: activeRoot.name, mode: catalogMode });
      setCurrentActionText(startOrgMsg);
      addLog(startOrgMsg);
      let moved = 0;
      let skippedInPlace = 0;
      let removedDups = 0;
      const newUndoBatch: UndoAction[] = [];
      const updatedRoms = [...activeRoms];
      const consoleDirCache = new Map<string, { dirHandle: any; subPath: string }>();

      const getCachedConsoleDir = async (r: ScannedRomFile) => {
        const cacheKey = `${r.generationFolder}::${r.consoleCode}`;
        const hit = consoleDirCache.get(cacheKey);
        if (hit) return hit;
        const resolved = await resolveConsoleTargetDirHandle(activeRoot, r);
        try {
          // Папки медиа: рядом с ромами или в media/ единой папки. / Media folders: next to ROMs or in media/.
          const mediaHome = await mediaHomeFor(resolved.dirHandle, { create: true });
          await mediaHome.getDirectoryHandle('images', { create: true });
          await mediaHome.getDirectoryHandle('marquees', { create: true });
          await mediaHome.getDirectoryHandle('videos', { create: true });
        } catch {}
        consoleDirCache.set(cacheKey, resolved);
        return resolved;
      };

      try {
        for (let i = 0; i < updatedRoms.length; i++) {
          if (stopRequestedRef.current) break;
          const r = updatedRoms[i];
          if (r.status === 'verified' || !r.parentHandle || !r.fileObj) continue;

          if (deletePermanently) {
            await carryDuplicateSaves(r, updatedRoms);
            try {
              await r.parentHandle.removeEntry(r.fileName);
              for (const cf of r.companionFiles || []) {
                try {
                  await r.parentHandle.removeEntry(cf.name);
                } catch {}
              }
              removedDups++;
              addLog(tf('app.sort.delJunkLog', { path: r.relativePath }));
            } catch {}
            continue;
          }

          const qFolder =
            r.status === 'junk_bad_dump' ? '_BadDumps_Junk' : '_Duplicates_1G1R';
          const qRoot = await activeRoot.getDirectoryHandle(qFolder, { create: true });
          const targetDirHandle = await qRoot.getDirectoryHandle(r.consoleCode, { create: true });

          const dupFileName = `${r.fileName.replace(/\.[^/.]+$/, '')}_${r.headerlessCrc32.slice(
            0,
            6
          )}${normalizeDiskOutputExt(r.extension)}`;
          await carryDuplicateSaves(r, updatedRoms, { dir: targetDirHandle, base: romStem(dupFileName) });
          await writeRomWithCompanionsToDir(r, targetDirHandle, dupFileName, true);

          newUndoBatch.push({
            fromDirHandle: targetDirHandle,
            fromName: dupFileName,
            toDirHandle: r.parentHandle,
            toName: r.fileName,
            fileData: new ArrayBuffer(0),
          });
          removedDups++;
          addLog(
            tf('app.sort.movedDupLog', {
              path: r.relativePath,
              target: `${qFolder}/${r.consoleCode}`,
            })
          );
        }

        const verifiedIndices = updatedRoms
          .map((item, idx) => ({ item, idx }))
          .filter(
            (x) =>
              x.item.status === 'verified' &&
              ((x.item.parentHandle && x.item.fileObj) ||
                (x.item.isMultiDisc && x.item.discs?.some((d) => d.parentHandle && d.fileObj)))
          );

        for (let v = 0; v < verifiedIndices.length; v++) {
          if (stopRequestedRef.current) break;
          const i = verifiedIndices[v].idx;
          const r = updatedRoms[i];

          const consoleTarget = await getCachedConsoleDir(r);
          let targetDirHandle = consoleTarget.dirHandle;
          let targetSubPath = consoleTarget.subPath;
          // Хаки и переводы раскладываются в <консоль>/hackroms/. / Hacks and translations go to <console>/hackroms/.
          const toHackDir = isModded(r.mod) && !r.isMultiDisc;
          if (toHackDir) {
            targetDirHandle = await targetDirHandle.getDirectoryHandle(HACKROMS_DIR, { create: true });
            targetSubPath = `${targetSubPath}/${HACKROMS_DIR}`;
          }
          const movedMod = toHackDir && r.mod ? { ...r.mod, inHackFolder: true } : r.mod;

          // Multi-disc game -> place all discs inside dedicated subfolder + create .m3u playlist
          if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
            if (v % 3 === 0 || v === verifiedIndices.length - 1) {
              setCurrentActionText(
                tf('app.sort.multiDiscProg', {
                  i: v + 1,
                  total: verifiedIndices.length,
                  title: r.cleanTitle,
                })
              );
              setProgressPct(Math.round(((v + 1) / Math.max(1, verifiedIndices.length)) * 90));
            }
            const grouped = await writeMultiDiscSetToConsoleDir(
              r,
              targetDirHandle,
              targetSubPath,
              true,
              renameUsingConstructor
            );
            updatedRoms[i] = grouped;
            moved += grouped.discs?.length || r.discs.length;
            continue;
          }

          const desiredName = renameUsingConstructor
            ? computeCanonicalNameForRom(r)
            : r.fileName;
          const safeNewName = desiredName.replace(/[<>:"/\\|?*]/g, '_').trim();

          if (v % 10 === 0 || v === verifiedIndices.length - 1) {
            setCurrentActionText(
              tf('app.sort.sortingProg', {
                i: v + 1,
                total: verifiedIndices.length,
                file: safeNewName,
              })
            );
            setProgressPct(Math.round(((v + 1) / Math.max(1, verifiedIndices.length)) * 90));
          }

          const inSameDir = await isSameDirHandle(r.parentHandle, targetDirHandle);
          const sameNameExact = safeNewName === r.fileName;

          if (inSameDir && sameNameExact) {
            skippedInPlace++;
            updatedRoms[i] = {
              ...r,
              fileName: safeNewName,
              canonicalName: safeNewName,
              sourceSubfolder: targetSubPath,
              relativePath: `${targetSubPath}/${safeNewName}`,
              parentHandle: targetDirHandle,
              targetDirHandle,
              mod: movedMod,
            };
            continue;
          }

          const oldStem = r.fileName.replace(/\.[^/.]+$/, '');
          const newStem = safeNewName.replace(/\.[^/.]+$/, '');

          await writeRomWithCompanionsToDir(r, targetDirHandle, safeNewName, true);
          await renameMediaAndSavesForRom(r.parentHandle, targetDirHandle, oldStem, newStem);

          newUndoBatch.push({
            fromDirHandle: targetDirHandle,
            fromName: safeNewName,
            toDirHandle: r.parentHandle,
            toName: r.fileName,
            fileData: new ArrayBuffer(0),
          });
          moved++;

          updatedRoms[i] = {
            ...r,
            fileName: safeNewName,
            canonicalName: safeNewName,
            sourceSubfolder: targetSubPath,
            relativePath: `${targetSubPath}/${safeNewName}`,
            parentHandle: targetDirHandle,
            targetDirHandle,
            mod: movedMod,
          };
        }

        // Only keep verified/active items when deleteJunkPermanently or duplicates removed so DB does not retain ghosts
        const cleanedRoms = updatedRoms.filter(
          (r) => r.status === 'verified' || !deletePermanently
        );

        // Write updated gamelist.xml for each target console folder
        // Группы по папке на диске (utils/dirGroups.ts). / Groups per folder on disk.
        const consoleGroups = await groupByDirHandle(
          cleanedRoms.filter((r) => r.status === 'verified'),
          (r) => r.targetDirHandle || r.parentHandle
        );
        for (const [cHandle, cRoms] of consoleGroups) {
          await writeGamelistXmlToHandle(cHandle, cRoms);
        }

        romsRef.current = cleanedRoms;
        setRoms(cleanedRoms);
        // Critical fix: use 'replace' mode so sorting/organizing replaces the active DB entries instead of doubling them!
        setLastScanMode('replace');
        setScanRevision((n) => n + 1);
        setUndoStack(newUndoBatch);
        syncScannedRomsIntoDb(cleanedRoms, activeRoot.name, true);
        const orgDoneMsg = tf('app.sort.doneMsg', {
          moved,
          skipped: skippedInPlace,
          removed: removedDups,
        });
        setCurrentActionText(orgDoneMsg);
        addLog(orgDoneMsg);

        await handleCleanOrphanedMediaInternal(activeRoot);
      } catch (err) {
        addLog(tf('app.sort.errLog', { err: String(err) }));
      } finally {
        setIsOrganizing(false);
        setProgressPct(100);
      }

      if (autoScrapeAfterSort) {
        await handleScrapeR36SMedia(updatedRoms);
      }
      return;
    }

    if (autoScrapeAfterSort) {
      await handleScrapeR36SMedia(activeRoms, true);
    } else {
      generateWindowsCatalogBatScript(activeRoms);
    }
  };

  // =========================================================================
  // 1G1R: ТОЛЬКО ОТБОР ДУБЛЕЙ (без сортировки, переименования и скрапинга)
  // =========================================================================
  const handleRun1G1R = async (onlyIds?: string[]) => {
    if (reportBusy('organize')) return;
    const activeRoms = romsRef.current;
    // Область: дубли считаем по всей библиотеке, а переносим только выбранные.
    // Scope: duplicates are found across the whole library, only the chosen ones are moved.
    const scopeIds = onlyIds ? expandScopeIds(activeRoms, onlyIds) : null;
    if (activeRoms.length === 0) {
      const msg = t('app.g1r.noRoms');
      setCurrentActionText(msg);
      addLog(msg);
      return;
    }
    const activeRoot = rootDirHandle;
    if (!activeRoot) {
      const msg = t('app.g1r.noFolder');
      setCurrentActionText(msg);
      addLog(msg);
      return;
    }

    // Сначала только находим дубли и показываем список: на диске ничего не меняется до подтверждения.
    // First only find duplicates and show the list: nothing changes on disk until confirmed.
    // Пересчитываем дубли по текущей библиотеке: статусы могли устареть после переименований.
    const expanded = expandMultiDiscScannedRoms(activeRoms);
    const deduped = deduplicateAcrossSubfolders(expanded, getPriorityArray(priorityPreset));
    const losers = deduped.filter((r) => r.status !== 'verified' && (!scopeIds || scopeIds.has(r.id)));
    const keptCount = deduped.length - losers.length;
    const dedupedById = new Map(deduped.map((r) => [r.id, r] as const));
    const choice = await askFilePlan({
      op: 'g1r',
      root: activeRoot.name,
      items: losers.map((r) => dupPlanItem(r, dedupedById)),
      inPlace: 0,
      followUps: [],
      keepBackup: !deleteJunkPermanently,
    });
    if (losers.length === 0) {
      const msg = tf('plan.noDupsLog', { root: activeRoot.name });
      setCurrentActionText(msg);
      addLog(msg);
      return;
    }
    if (!choice) {
      const msg = t('plan.cancelledLog');
      setCurrentActionText(msg);
      addLog(msg);
      return;
    }
    const deletePermanently = !choice.keepBackup;

    stopRequestedRef.current = false;
    setIsOrganizing(true);
    setProgressPct(0);
    const startMsg = tf('app.g1r.start', { name: activeRoot.name });
    setCurrentActionText(startMsg);
    addLog(startMsg);

    let moved = 0;
    let noAccess = 0;
    let failed = 0;
    const newUndoBatch: UndoAction[] = [];
    const movedIds = new Set<string>();
    const touchedDirs = new Set<any>();

    try {

      for (let i = 0; i < losers.length; i++) {
        if (stopRequestedRef.current) break;
        const r = losers[i];
        setCurrentActionText(
          tf('app.g1r.progress', { i: i + 1, total: losers.length, file: r.fileName })
        );
        setProgressPct(Math.round(((i + 1) / Math.max(1, losers.length)) * 95));

        if (!r.parentHandle || !r.fileObj) {
          noAccess++;
          addLog(tf('app.g1r.noAccessLog', { path: r.relativePath || r.fileName }));
          continue;
        }

        try {
          if (deletePermanently) {
            await carryDuplicateSaves(r, deduped);
            await r.parentHandle.removeEntry(r.fileName);
            for (const cf of r.companionFiles || []) {
              try {
                await r.parentHandle.removeEntry(cf.name);
              } catch {}
            }
            addLog(tf('app.sort.delJunkLog', { path: r.relativePath }));
          } else {
            const qFolder =
              r.status === 'junk_bad_dump' ? '_BadDumps_Junk' : '_Duplicates_1G1R';
            const qRoot = await activeRoot.getDirectoryHandle(qFolder, { create: true });
            const targetDirHandle = await qRoot.getDirectoryHandle(r.consoleCode, {
              create: true,
            });
            const dupFileName = `${r.fileName.replace(/\.[^/.]+$/, '')}_${r.headerlessCrc32.slice(
              0,
              6
            )}${normalizeDiskOutputExt(r.extension)}`;
            await carryDuplicateSaves(r, deduped, { dir: targetDirHandle, base: romStem(dupFileName) });
            await writeRomWithCompanionsToDir(r, targetDirHandle, dupFileName, true);
            newUndoBatch.push({
              fromDirHandle: targetDirHandle,
              fromName: dupFileName,
              toDirHandle: r.parentHandle,
              toName: r.fileName,
              fileData: new ArrayBuffer(0),
            });
            addLog(
              tf('app.sort.movedDupLog', {
                path: r.relativePath,
                target: `${qFolder}/${r.consoleCode}`,
              })
            );
          }
          moved++;
          movedIds.add(r.id);
          touchedDirs.add(r.parentHandle);
        } catch (err) {
          failed++;
          addLog(tf('app.g1r.errItemLog', { path: r.relativePath || r.fileName, err: String(err) }));
        }
      }

      // Убранные файлы больше не лежат в библиотеке: убираем их из списка.
      const remaining = collapseMultiDiscScannedRoms(
        deduped.filter((r) => !movedIds.has(r.id)),
        filenameConfigRef.current
      );

      // gamelist.xml переписываем только в папках, откуда что-то ушло.
      const byConsoleHandle = new Map<any, ScannedRomFile[]>();
      for (const r of remaining) {
        if (r.status !== 'verified') continue;
        const h = r.targetDirHandle || r.parentHandle;
        if (!h || !touchedDirs.has(h)) continue;
        const arr = byConsoleHandle.get(h) || [];
        arr.push(r);
        byConsoleHandle.set(h, arr);
      }
      for (const [cHandle, cRoms] of byConsoleHandle.entries()) {
        await writeGamelistXmlToHandle(cHandle, cRoms);
      }

      romsRef.current = remaining;
      setRoms(remaining);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      if (newUndoBatch.length > 0) setUndoStack(newUndoBatch);
      syncScannedRomsIntoDb(remaining, activeRoot.name, true);

      const doneMsg = tf(stopRequestedRef.current ? 'app.g1r.stopped' : 'app.g1r.done', {
        found: losers.length,
        moved,
        kept: keptCount,
        noAccess,
        failed,
      });
      setCurrentActionText(doneMsg);
      addLog(doneMsg);

      // Хаки и переводы не удаляем как дубли, а предлагаем перенести в hackroms/.
      // Hacks and translations are not removed as duplicates; we offer to move them into hackroms/.
      if (!stopRequestedRef.current) {
        const hackCandidates = remaining.filter(
          (r) =>
            r.status === 'verified' &&
            isModded(r.mod) &&
            !r.mod!.inHackFolder &&
            !r.isMultiDisc &&
            r.parentHandle &&
            r.fileObj
        );
        if (hackCandidates.length > 0) {
          addLog(tf('app.g1r.hacksFound', { count: hackCandidates.length, dir: HACKROMS_DIR }));
          setHackMoveCandidates(
            hackCandidates.map((r) => {
              const dir = r.relativePath.includes('/')
                ? r.relativePath.slice(0, r.relativePath.lastIndexOf('/'))
                : '';
              return {
                id: r.id,
                fileName: r.fileName,
                relativePath: r.relativePath,
                targetPath: `${dir ? `${dir}/` : ''}${HACKROMS_DIR}/`,
                description: describeRomMod(r.mod, tf),
              };
            })
          );
        }
      }
    } catch (err) {
      addLog(tf('app.g1r.errLog', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  // Перенос выбранных хаков в hackroms/ рядом с ромом (в папке консоли).
  // Moves the chosen hacks into hackroms/ next to the ROM (inside the console folder).
  const handleMoveHacksToHackroms = async (ids: string[]) => {
    if (reportBusy('organize') || ids.length === 0) return;
    const idSet = new Set(ids);
    setIsOrganizing(true);
    setProgressPct(0);
    let moved = 0;
    let failed = 0;
    const newUndoBatch: UndoAction[] = [];
    const touchedDirs = new Set<any>();
    const updated = [...romsRef.current];
    try {
      const targets = updated
        .map((r, idx) => ({ r, idx }))
        .filter((x) => idSet.has(x.r.id) && x.r.parentHandle && x.r.fileObj);
      for (let k = 0; k < targets.length; k++) {
        if (stopRequestedRef.current) break;
        const { r, idx } = targets[k];
        setCurrentActionText(
          tf('app.g1r.progress', { i: k + 1, total: targets.length, file: r.fileName })
        );
        setProgressPct(Math.round(((k + 1) / Math.max(1, targets.length)) * 95));
        try {
          const hackDir = await r.parentHandle.getDirectoryHandle(HACKROMS_DIR, { create: true });
          await writeRomWithCompanionsToDir(r, hackDir, r.fileName, true);
          const stem = r.fileName.replace(/\.[^/.]+$/, '');
          await renameMediaAndSavesForRom(r.parentHandle, hackDir, stem, stem);
          newUndoBatch.push({
            fromDirHandle: hackDir,
            fromName: r.fileName,
            toDirHandle: r.parentHandle,
            toName: r.fileName,
            fileData: new ArrayBuffer(0),
          });
          touchedDirs.add(r.parentHandle);
          const dir = r.relativePath.includes('/')
            ? r.relativePath.slice(0, r.relativePath.lastIndexOf('/'))
            : '';
          const sub = `${dir ? `${dir}/` : ''}${HACKROMS_DIR}`;
          let fileObj = r.fileObj;
          try {
            fileObj = await (await hackDir.getFileHandle(r.fileName)).getFile();
          } catch {}
          updated[idx] = {
            ...r,
            parentHandle: hackDir,
            targetDirHandle: hackDir,
            fileObj,
            sourceSubfolder: sub,
            relativePath: `${sub}/${r.fileName}`,
            reason: t('app.scan.hackKeptReason'),
            mod: r.mod ? { ...r.mod, inHackFolder: true } : r.mod,
          };
          moved++;
          addLog(tf('app.sort.movedDupLog', { path: r.relativePath, target: sub }));
        } catch (err) {
          failed++;
          addLog(tf('app.g1r.errItemLog', { path: r.relativePath || r.fileName, err: String(err) }));
        }
      }

      // gamelist.xml в исходных папках больше не должен ссылаться на перенесённые файлы.
      // gamelist.xml in the source folders must no longer list the moved files.
      for (const h of touchedDirs) {
        const left = updated.filter(
          (x) => x.status === 'verified' && (x.targetDirHandle || x.parentHandle) === h
        );
        await writeGamelistXmlToHandle(h, left);
      }

      romsRef.current = updated;
      setRoms(updated);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      if (newUndoBatch.length > 0) setUndoStack(newUndoBatch);
      if (rootDirHandle) syncScannedRomsIntoDb(updated, rootDirHandle.name, true);
      const msg = tf('app.g1r.hacksMoved', { moved, failed, dir: HACKROMS_DIR });
      setCurrentActionText(msg);
      addLog(msg);
    } finally {
      setHackMoveCandidates([]);
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  // =========================================================================
  // BUFFER AUTO-PROCESSOR (АВТО-РАЗБОР БУФЕРНОЙ ПАПКИ + КОНСТРУКТОР ИМЁН)
  // =========================================================================
  // Inspect + 1G1R-dedupe raw buffer entries (shared by the Combain tool and the setup wizard).
  const inspectBufferEntries = async (entries: DiscoveredScanEntry[]): Promise<ScannedRomFile[]> => {
    const paired = await pairDiscCueAndTrackFiles(entries);
    const inspected: ScannedRomFile[] = [];
    for (const e of paired) {
      if (stopRequestedRef.current) break;
      const item = await inspectFileObject(
        e.file,
        e.relPath,
        e.parentHandle,
        e.gamelistMap,
        e.companionFiles,
        e.cueText,
        e.pairedFormatExt
      );
      if (item) inspected.push(item);
    }
    return collapseMultiDiscScannedRoms(
      deduplicateAcrossSubfolders(inspected, getPriorityArray(priorityPreset)),
      filenameConfigRef.current
    );
  };

  // Walk a buffer folder handle and collect ROM entries (skips quarantine and media folders).
  const walkBufferDirHandle = async (handle: any): Promise<DiscoveredScanEntry[]> => {
    const entries: DiscoveredScanEntry[] = [];
    const walkBuf = async (dh: any, prefix: string) => {
      let glMap: Map<string, string> | undefined;
      try {
        const glH = await dh.getFileHandle('gamelist.xml');
        glMap = parseGamelistXmlString(await (await glH.getFile()).text());
      } catch {}
      for await (const entry of dh.values()) {
        if (stopRequestedRef.current) return;
        if (entry.name.startsWith('.')) continue;
        if (entry.kind === 'directory') {
          const low = entry.name.toLowerCase();
          if (['_duplicates_1g1r', '_baddumps_junk', 'images', 'videos', 'marquees'].includes(low)) continue;
          if (isBiosDirName(entry.name)) continue;
          await walkBuf(entry, prefix ? `${prefix}/${entry.name}` : entry.name);
        } else if (entry.kind === 'file') {
          const dot = entry.name.lastIndexOf('.');
          const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
          if (EXT_TO_DEFAULT_CONSOLE[ext]) {
            const file = await getScanFile(entry);
            entries.push({
              file,
              relPath: prefix ? `${prefix}/${entry.name}` : entry.name,
              parentHandle: dh,
              gamelistMap: glMap,
            });
          }
        }
      }
    };
    await walkBuf(handle, '');
    return entries;
  };

  const handleSelectBufferFolder = async () => {
    if (reportBusy('bufferPick')) return;
    const win = window as any;

    const processDiscoveredBuffer = async (
      entries: DiscoveredScanEntry[],
      folderTitle: string,
      dirHandle: any
    ) => {
      if (!dirHandle) stopRequestedRef.current = false;
      const deduped = await inspectBufferEntries(entries);
      setBufferDirHandle(dirHandle);
      setBufferFolderName(folderTitle);
      setBufferScannedRoms(deduped);
      setBufferPolicyOverrides({});
      addLog(
        tf('app.buf.scannedLog', {
          name: folderTitle,
          total: deduped.length,
          uniq: deduped.filter((x) => x.status === 'verified').length,
        })
      );
    };

    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
        await saveDirectoryHandle('buffer_source', handle, handle.name);
        setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'buffer_source'));
        stopRequestedRef.current = false;
        const entries = await walkBufferDirHandle(handle);
        await processDiscoveredBuffer(entries, handle.name, handle);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    // Fallback input directory picker
    const files = await new Promise<File[]>((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.multiple = true;
      inp.setAttribute('webkitdirectory', 'true');
      inp.setAttribute('directory', 'true');
      inp.onchange = () => resolve(Array.from(inp.files || []));
      inp.click();
    });
    if (files.length === 0) return;
    const firstRel = (files[0] as any).webkitRelativePath || files[0].name;
    const folderTitle = firstRel.includes('/')
      ? firstRel.split('/')[0]
      : t('app.bufferFolderDefault');
    const entries: DiscoveredScanEntry[] = [];
    for (const f of files) {
      const dot = f.name.lastIndexOf('.');
      const ext = dot !== -1 ? f.name.slice(dot).toLowerCase() : '';
      if (!EXT_TO_DEFAULT_CONSOLE[ext]) continue;
      entries.push({
        file: f,
        relPath: (f as any).webkitRelativePath || f.name,
        parentHandle: undefined,
      });
    }
    await processDiscoveredBuffer(entries, folderTitle, null);
  };

  const handleSelectCombineTargetFolder = async () => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') {
      addLog(t('app.buf.needCmdLog'));
      return;
    }
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
      await saveDirectoryHandle('combine_target', handle, handle.name);
      setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'combine_target'));
      setCombineTargetDirHandle(handle);
      setCombineTargetFolderName(handle.name);
      addLog(tf('app.buf.targetSelectedLog', { name: handle.name }));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        addLog(tf('app.buf.targetErrLog', { err: String(err) }));
      }
    }
  };

  const bufferPreviewItems: BufferRomPreviewItem[] = useMemo(() => {
    const sourceList = bufferScannedRoms.length > 0 ? bufferScannedRoms : roms;
    const isFromBuffer = bufferScannedRoms.length > 0;
    const libraryIndex = indexLibraryMatches(roms);

    return sourceList.map((r) => {
      const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
      const { releaseYear } = inferGenreAndYear(r.cleanTitle, r.consoleCode);
      const proposedName = computeCanonicalNameForRom(r, filenameConfig);
      const targetFolder = combineSortFolders
        ? resolveFolderPathForCatalogMode(r.consoleCode, meta.generationFolder)
        : t('cat.rootFolder');

      const libMatch = isFromBuffer ? libraryIndex.get(libraryMatchKey(r)) : undefined;
      const existingPolicy = libMatch
        ? resolveExistingPolicy(r.id, bufferPolicyOverrides, combineExistingPolicy)
        : undefined;
      const actionKind = bufferActionKind({
        status: r.status,
        dedup1G1R: combineDedup1G1R,
        deleteJunkPermanently,
        matchesLibrary: !!libMatch,
        policy: existingPolicy || combineExistingPolicy,
      });
      // Клон без 1G1R пишется как обычный ром. / A clone without 1G1R is written like a normal ROM.
      const actionLabel = t(`buf.kind.${actionKind}`);

      return {
        id: r.id,
        originalFileName: r.fileName,
        relativePath: r.relativePath,
        cleanTitle: r.cleanTitle,
        year: releaseYear || 1998,
        region: normalizeRegionTag(r.region, r.isRussian),
        bitness: meta.generationShort,
        consoleCode: r.consoleCode.toUpperCase(),
        extension: r.extension,
        revision: r.revision,
        proposedFileName: proposedName,
        targetFolderRelPath: targetFolder,
        actionLabel,
        actionKind,
        isDuplicateOrJunk: r.status !== 'verified' || actionKind === 'keep_old',
        fileSize: r.fileSize,
        crc32: r.headerlessCrc32,
        existingPath: libMatch ? libMatch.relativePath || libMatch.fileName : undefined,
        existingPolicy,
      };
    });
  }, [bufferScannedRoms, roms, filenameConfig, catalogMode, combineSortFolders, combineDedup1G1R, deleteJunkPermanently, combineExistingPolicy, bufferPolicyOverrides, lang]);

  const bufferActionTotals = useMemo(() => summarizeBufferActions(bufferPreviewItems), [bufferPreviewItems]);

  const handleDownloadBufferCmdScript = () => {
    const sourceList = bufferScannedRoms.length > 0 ? bufferScannedRoms : roms;
    if (sourceList.length === 0) {
      addLog(t('app.buf.needFolderLog'));
      return;
    }

    const lines: string[] = [
      '@echo off',
      'chcp 65001 >nul',
      'echo ============================================================================',
      `echo  ${tf('app.buf.cmdTitle', { count: sourceList.length })}`,
      'echo ============================================================================',
      '',
    ];

    // «Оставить старый» в скрипте тоже пропускается. / "Keep the old one" is skipped in the script too.
    const cmdLibIndex = bufferScannedRoms.length > 0 ? indexLibraryMatches(roms) : new Map<string, ScannedRomFile>();
    for (const r of sourceList) {
      if (
        r.status === 'verified' &&
        cmdLibIndex.has(libraryMatchKey(r)) &&
        resolveExistingPolicy(r.id, bufferPolicyOverrides, combineExistingPolicy) === 'keep_old'
      )
        continue;
      const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
      const winRel = r.relativePath.replace(/\//g, '\\');
      if (r.status !== 'verified' && combineDedup1G1R) {
        if (deleteJunkPermanently) {
          lines.push(`if exist "${winRel}" del /f /q "${winRel}"`);
        } else {
          const qDir = `_Duplicates_1G1R\\${r.consoleCode}`;
          lines.push(`if not exist "${qDir}" mkdir "${qDir}"`);
          lines.push(`if exist "${winRel}" move /y "${winRel}" "${qDir}\\${r.fileName}" >nul`);
        }
        continue;
      }

      if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
        const folderName = (
          r.multiDiscFolderName ||
          buildMultiDiscFolderName(r.cleanTitle, normalizeRegionTag(r.region, r.isRussian), r.isRussian)
        )
          .replace(/[<>:"/\\|?*]/g, '_')
          .trim();
        const m3uName = `${folderName}.m3u`;
        const destBase = combineSortFolders
          ? resolveFolderPathForCatalogMode(r.consoleCode, meta.generationFolder).replace(/\//g, '\\')
          : '.';
        const gameDir = destBase === '.' ? folderName : `${destBase}\\${folderName}`;
        lines.push(`if not exist "${gameDir}" mkdir "${gameDir}"`);
        const opCmd = combineMoveMode === 'move' ? 'move /y' : 'copy /y';
        const discEchoes: string[] = [];
        for (let di = 0; di < r.discs.length; di++) {
          const d = r.discs[di];
          const dWinRel = d.relativePath.replace(/\//g, '\\');
          const discFile = buildDiscTargetFilename(
            folderName,
            d.discNumber || di + 1,
            normalizeDiskOutputExt(d.extension)
          ).replace(/[<>:"/\\|?*]/g, '_');
          lines.push(`if exist "${dWinRel}" ${opCmd} "${dWinRel}" "${gameDir}\\${discFile}" >nul`);
          discEchoes.push(discFile);
        }
        lines.push(`(`);
        for (const fn of discEchoes) {
          lines.push(`  echo ${fn}`);
        }
        lines.push(`) > "${gameDir}\\${m3uName}"`);
        continue;
      }

      const newName = computeCanonicalNameForRom(r, filenameConfig);
      const destDir = combineSortFolders
        ? resolveFolderPathForCatalogMode(r.consoleCode, meta.generationFolder).replace(/\//g, '\\')
        : '.';
      if (destDir !== '.') {
        lines.push(`if not exist "${destDir}" mkdir "${destDir}"`);
      }
      const opCmd = combineMoveMode === 'move' ? 'move /y' : 'copy /y';
      lines.push(
        `if exist "${winRel}" ${opCmd} "${winRel}" "${destDir === '.' ? newName : `${destDir}\\${newName}`}" >nul`
      );
    }

    lines.push(`echo ${t('app.buf.cmdDone')}`);
    lines.push('pause');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AutoSort_Buffer_AegisROM.cmd';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    addLog(tf('app.buf.cmdDownloadedLog', { count: sourceList.length }));
  };

  /**
   * Combain: copy/move buffer ROMs into the library, sorted by console and renamed.
   * `override` lets the setup wizard run it in one async chain with explicit inputs
   * instead of state that has not re-rendered yet.
   */
  const combineMoveModeState = combineMoveMode;
  const combineDedup1G1RState = combineDedup1G1R;
  const combineSortFoldersState = combineSortFolders;
  const combineAddToLibraryState = combineAddToLibrary;
  const filenameConfigState = filenameConfig;
  const handleRunBufferAutoProcess = async (override?: {
    sourceList: ScannedRomFile[];
    targetHandle: any;
    moveMode: 'move' | 'copy';
    filenameConfig?: FilenameConstructorConfig;
    sourceName?: string;
    /** Переносить медиа рома из исходной папки. / Carry the ROM's media from the source folder. */
    carryMedia?: boolean;
    /** Не копировать заново то, что уже на месте. / Skip files already in place. */
    resume?: boolean;
    /** Ром уже есть в хранилище и отличается: что делать (мастер спрашивает один раз). Одинаковые пропускаются. /
     *  A ROM already in the storage that differs: what to do (the wizard asks once). Identical ones are skipped. */
    existingPolicy?: BufferExistingPolicy;
    /** Какие слоты медиа переносить (выбор в мастере). / Media slots to carry (wizard selection). */
    mediaSlots?: ReadonlySet<MediaSlot>;
    /** Фон, карты, мануалы и прочие виды сверх 4 слотов. / Fan art, maps, manuals and other extra kinds. */
    extraMediaKinds?: ReadonlySet<GameMediaKind>;
    /** Переносить сейвы рома (по умолчанию да). / Carry the ROM's saves (yes by default). */
    carrySaves?: boolean;
    /** Хаки и переводы — в <консоль>/hackroms/. / Hacks and translations into <console>/hackroms/. */
    hacksToHackroms?: boolean;
  }): Promise<{ moved: number; dups: number; media: number; resumed: number } | void> => {
    if (!override && reportBusy('buffer')) return;
    const sourceList =
      override?.sourceList ??
      (bufferScannedRoms.length > 0 ? bufferScannedRoms : romsRef.current);
    const combineMoveMode = override?.moveMode ?? combineMoveModeState;
    const combineDedup1G1R = override ? true : combineDedup1G1RState;
    const combineSortFolders = override ? true : combineSortFoldersState;
    const combineAddToLibrary = override ? true : combineAddToLibraryState;
    const filenameConfig = override?.filenameConfig ?? filenameConfigState;

    if (sourceList.length === 0) {
      if (override) return;
      await handleSelectBufferFolder();
      return;
    }

    const activeTargetHandle =
      override?.targetHandle ||
      combineTargetDirHandle ||
      sortTargetDirHandle ||
      libraryDirHandle ||
      rootDirHandle;

    if (!activeTargetHandle) {
      handleDownloadBufferCmdScript();
      return;
    }

    stopRequestedRef.current = false;
    setIsProcessingBuffer(true);
    setProgressPct(5);
    const startBufMsg = tf('app.buf.startMsg', {
      src: override
        ? override.sourceName || t('app.bufferFolderDefault')
        : bufferFolderName || selectedFolderName || t('app.bufferFolderDefault'),
      count: sourceList.length,
      dst: activeTargetHandle.name,
    });
    setCurrentActionText(startBufMsg);
    addLog(startBufMsg);

    const processedWinners: ScannedRomFile[] = [];
    let movedOrCopied = 0;
    let quarantinedDups = 0;
    let removedFromBuffer = 0;
    // Совпадения с библиотекой: только при разборе буфера (не для мастера настройки).
    // Library matches: only when sorting the buffer (not for the setup wizard).
    // Мастер: сверка с тем, что уже лежит в хранилище (скан хранилища перед этим). / Wizard: match against the storage scan.
    const checkLibrary = override ? Boolean(override.existingPolicy) : bufferScannedRoms.length > 0;
    let alreadySame = 0;
    const libraryIndex = checkLibrary ? indexLibraryMatches(romsRef.current) : new Map<string, ScannedRomFile>();
    const keptInBuffer: ScannedRomFile[] = [];
    const replacedOldIds = new Set<string>();
    let keptOld = 0;
    let replacedCount = 0;
    let keptBoth = 0;
    // Имена в папке назначения, чтобы «оставить оба» не затёр файл. / Names in a folder, so "keep both" never overwrites.
    const dirNamesCache = new Map<any, Set<string>>();
    const dirNames = async (dir: any): Promise<Set<string>> => {
      let set = dirNamesCache.get(dir);
      if (!set) {
        set = new Set<string>();
        try {
          for await (const entry of dir.values()) set.add(String(entry.name).toLowerCase());
        } catch {}
        dirNamesCache.set(dir, set);
      }
      return set;
    };
    // Где лежат файлы старой копии в библиотеке. / Where the old library copy's files are.
    const locateOldFiles = async (old: ScannedRomFile): Promise<{ dir: any; names: string[] }[]> => {
      const parts = old.isMultiDisc && Array.isArray(old.discs) && old.discs.length > 0 ? old.discs : [old];
      const out: { dir: any; names: string[] }[] = [];
      for (const part of parts) {
        const hit = await resolveRomForLaunch({
          relativePath: part.relativePath,
          parentHandle: part.parentHandle,
          altNames: [part.fileName],
        });
        if (!hit) continue;
        const names = [hit.file.name, ...(hit.companionFiles || []).map((f) => f.name)];
        if (part === parts[0] && old.isMultiDisc && old.m3uFileName) names.push(old.m3uFileName);
        out.push({ dir: hit.dir, names });
      }
      return out;
    };
    // Удаляет старые файлы, кроме только что записанных поверх них. / Deletes old files except those just written over.
    const removeOldFiles = async (
      old: { dir: any; names: string[] }[],
      newDir: any,
      newNames: string[]
    ): Promise<string | null> => {
      const fresh = new Set(newNames.map((n) => n.toLowerCase()));
      let firstErr: string | null = null;
      for (const part of old) {
        const sameDir = await isSameDirHandle(part.dir, newDir);
        for (const name of part.names) {
          if (sameDir && fresh.has(name.toLowerCase())) continue;
          try {
            await part.dir.removeEntry(name);
          } catch (err) {
            if (!firstErr) firstErr = String(err);
          }
        }
      }
      return firstErr;
    };
    // Имена файлов, которые writeRomWithCompanionsToDir пишет для рома. / File names the writer produces.
    const writtenNamesFor = (r: ScannedRomFile, name: string): string[] => {
      const out = [name];
      const comps = r.companionFiles || [];
      if (comps.length > 0 && r.cueText && name.toLowerCase().endsWith('.cue')) {
        const stem = name.replace(/\.[^/.]+$/, '');
        comps.forEach((c, idx) => {
          const ext = c.name.slice(c.name.lastIndexOf('.')).toLowerCase() || '.bin';
          out.push(comps.length === 1 ? `${stem}${ext}` : `${stem} (Track ${String(idx + 1).padStart(2, '0')})${ext}`);
        });
      }
      return out;
    };

    // Медиа из исходной папки (мастер): индекс папки строится один раз. / Source media (wizard): one index per folder.
    const carryMedia = Boolean(override?.carryMedia);
    const mediaNorm = (n: string) => buildComparisonKey(extractCleanTitle(n));
    const srcMediaIdx = new Map<any, LocalConsoleIndex | null>();
    const extraKinds = override?.extraMediaKinds;
    const srcExtraIdx = new Map<any, ExtraMediaIndex | null>();
    const carrySaves = override?.carrySaves !== false;
    let mediaCopied = 0;
    let mediaGames = 0;
    let mediaSkipped = 0;
    const carryMediaFor = async (srcDir: any, srcStem: string, title: string, destHome: any, newStem: string) => {
      if (!carryMedia || !srcDir || !destHome) return;
      try {
        let idx = srcMediaIdx.get(srcDir);
        if (idx === undefined) {
          idx = await buildLocalConsoleIndex(srcDir, mediaNorm).catch(() => null);
          if (idx && idx.mediaFiles === 0 && idx.fromGamelist === 0) idx = null;
          srcMediaIdx.set(srcDir, idx);
        }
        let copied = 0;
        if (idx && (!override?.mediaSlots || override.mediaSlots.size > 0)) {
          const res = await carryRomMedia(
            idx,
            srcStem,
            title,
            mediaNorm,
            destHome,
            newStem,
            override?.existingPolicy || 'keep_old',
            override?.mediaSlots
          );
          mediaSkipped += res.skipped;
          copied += res.copied;
        }
        // Фон, карты, мануалы и т. п. — если выбраны. / Fan art, maps, manuals etc. when selected.
        if (extraKinds && extraKinds.size > 0) {
          let ex = srcExtraIdx.get(srcDir);
          if (ex === undefined) {
            ex = await buildExtraMediaIndex(srcDir, extraKinds, () => stopRequestedRef.current).catch(() => null);
            srcExtraIdx.set(srcDir, ex);
          }
          const res = await carryExtraMedia(ex, srcStem, title, destHome, newStem, override?.existingPolicy || 'keep_old');
          mediaSkipped += res.skipped;
          copied += res.copied;
        }
        if (copied > 0) {
          mediaCopied += copied;
          mediaGames++;
        }
      } catch {}
    };
    resumeSkippedRef.current = 0;
    resumeSkipPlacedRef.current = Boolean(override?.resume);
    const destDirCache = new Map<string, any>();
    const destMediaCache = new Map<string, any>();
    const sameMediaCache = new Map<any, any>();

    try {
      for (let i = 0; i < sourceList.length; i++) {
        if (stopRequestedRef.current) break;
        const r = sourceList[i];
        setCurrentActionText(
          tf('app.buf.itemProg', {
            i: i + 1,
            total: sourceList.length,
            file: r.fileName,
          })
        );
        setProgressPct(Math.max(8, Math.round(((i + 1) / sourceList.length) * 90)));

        if (!r.fileObj) continue;

        if (r.status !== 'verified' && combineDedup1G1R) {
          if (deleteJunkPermanently) {
            if (combineMoveMode === 'move' && r.parentHandle) {
              try {
                await r.parentHandle.removeEntry(r.fileName);
                removedFromBuffer++;
              } catch {}
            }
            quarantinedDups++;
            continue;
          }

          const qFolder = r.status === 'junk_bad_dump' ? '_BadDumps_Junk' : '_Duplicates_1G1R';
          const qRoot = await activeTargetHandle.getDirectoryHandle(qFolder, { create: true });
          const qConsole = await qRoot.getDirectoryHandle(r.consoleCode, { create: true });
          const dupName = `${r.fileName.replace(/\.[^/.]+$/, '')}_${r.headerlessCrc32.slice(0, 6)}${normalizeDiskOutputExt(r.extension)}`;
          await writeRomWithCompanionsToDir(r, qConsole, dupName);

          if (combineMoveMode === 'move' && r.parentHandle) {
            try {
              await r.parentHandle.removeEntry(r.fileName);
              for (const cf of r.companionFiles || []) {
                try {
                  await r.parentHandle.removeEntry(cf.name);
                } catch {}
              }
              removedFromBuffer++;
            } catch {}
          }
          quarantinedDups++;
          continue;
        }

        const libMatch = checkLibrary ? libraryIndex.get(libraryMatchKey(r)) : undefined;
        const sameInStorage = Boolean(libMatch && override && isSameRomContent(r, libMatch));
        const policy: BufferExistingPolicy | null = libMatch
          ? override?.existingPolicy || resolveExistingPolicy(r.id, bufferPolicyOverrides, combineExistingPolicy)
          : null;
        const oldPath = libMatch ? libMatch.relativePath || libMatch.fileName : '';

        if (policy === 'keep_old' && !sameInStorage) {
          keptOld++;
          keptInBuffer.push(r);
          addLog(tf('buf.log.keptOld', { file: r.fileName, old: oldPath }));
          continue;
        }

        // Старые файлы ищем до записи нового. / Find the old files before writing the new one.
        const oldFiles = policy === 'replace' && libMatch && !sameInStorage ? await locateOldFiles(libMatch) : [];

        const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
        const relFolder = combineSortFolders
          ? resolveFolderPathForCatalogMode(r.consoleCode, meta.generationFolder)
          : '';

        // Тот же файл уже в хранилище — не копируем, только докладываем недостающее медиа.
        // Медиа идёт туда, где ром лежит на самом деле, а не в папку новой схемы: иначе ром
        // оставался в roms/<консоль>, а медиа уезжало в media/Organized/… (и пустые папки).
        // The same file is already in the storage: no copy, only missing media is added. Media goes
        // where the ROM really is, not into the new layout's folder: before, the ROM stayed in
        // roms/<console> while media went to media/Organized/… (plus empty folders).
        if (sameInStorage && libMatch) {
          alreadySame++;
          const multi = Boolean(libMatch.isMultiDisc && libMatch.multiDiscFolderName);
          const libDir = libMatch.targetDirHandle || libMatch.parentHandle;
          let home = libDir ? sameMediaCache.get(libDir) : undefined;
          if (libDir && !home) {
            home = await mediaHomeFor(libDir, { create: true });
            sameMediaCache.set(libDir, home);
          }
          if (!home) {
            // Папка рома неизвестна — по схеме. / ROM folder unknown: by the layout.
            let d = activeTargetHandle;
            for (const seg of relFolder.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
            home = await mediaHomeFor(d, { create: true });
          }
          await carryMediaFor(
            (r.isMultiDisc && r.discs?.[0]?.parentHandle) || r.parentHandle,
            romStem((r.isMultiDisc && r.discs?.[0]?.fileName) || r.fileName),
            r.cleanTitle,
            home,
            multi ? libMatch.multiDiscFolderName! : romStem(libMatch.fileName)
          );
          continue;
        }


        // Одна и та же папка консоли — один и тот же объект: по нему ниже группируется gamelist.xml.
        // Раньше на каждый ром получался новый объект папки, и gamelist.xml переписывался по разу
        // на каждый ром с проверкой всех прошлых записей — на 13 тыс. ромов это часы на 90 %.
        // The same console folder is the same object: gamelist.xml is grouped by it below. Before,
        // every ROM got a new folder object and gamelist.xml was rewritten once per ROM, checking
        // every earlier entry each time: hours at 90 % on 13k ROMs.
        let destDirHandle = destDirCache.get(relFolder);
        let destMediaHome = destMediaCache.get(relFolder);
        if (!destDirHandle || !destMediaHome) {
          destDirHandle = activeTargetHandle;
          for (const seg of relFolder.split('/').filter(Boolean)) {
            destDirHandle = await destDirHandle.getDirectoryHandle(seg, { create: true });
          }
          destMediaHome = await mediaHomeFor(destDirHandle, { create: true });
          await destMediaHome.getDirectoryHandle('images', { create: true });
          await destMediaHome.getDirectoryHandle('marquees', { create: true });
          await destMediaHome.getDirectoryHandle('videos', { create: true });
          destDirCache.set(relFolder, destDirHandle);
          destMediaCache.set(relFolder, destMediaHome);
        }

        if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
          let setToWrite = r;
          if (policy === 'keep_both') {
            const baseFolder = (
              r.multiDiscFolderName ||
              buildMultiDiscFolderName(r.cleanTitle, normalizeRegionTag(r.region, r.isRussian), r.isRussian)
            )
              .replace(/[<>:"/\\|?*]/g, '_')
              .trim();
            const taken = await dirNames(destDirHandle);
            const freeFolder = uniqueSiblingName(baseFolder, (n) => taken.has(n));
            taken.add(freeFolder.toLowerCase());
            setToWrite = { ...r, multiDiscFolderName: freeFolder };
          }
          setCurrentActionText(
            tf('buf.itemPath', {
              i: i + 1,
              total: sourceList.length,
              from: fileLocation(r.parentHandle, r.fileName),
              to: fileLocation(destDirHandle, setToWrite.multiDiscFolderName || ''),
            })
          );
          const grouped = await writeMultiDiscSetToConsoleDir(
            setToWrite,
            destDirHandle,
            relFolder || t('cat.rootFolder'),
            combineMoveMode === 'move',
            true
          );
          await carryMediaFor(
            r.discs[0]?.parentHandle || r.parentHandle,
            romStem(r.discs[0]?.fileName || r.fileName),
            r.cleanTitle,
            destMediaHome,
            grouped.multiDiscFolderName || romStem(grouped.m3uFileName || grouped.fileName)
          );
          movedOrCopied += grouped.discs?.length || r.discs.length;
          if (combineMoveMode === 'move') {
            removedFromBuffer += grouped.discs?.length || r.discs.length;
          }
          addLog(
            tf('app.buf.logMultiDisc', {
              title: grouped.cleanTitle,
              discs: tf('lib.discShort', { count: grouped.discs?.length || 2 }),
              path: grouped.relativePath,
            })
          );
          if (policy === 'replace' && libMatch) {
            const gameDir = grouped.discs?.[0]?.parentHandle || destDirHandle;
            const fresh = [
              ...(grouped.discs || []).flatMap((d) => writtenNamesFor(d, d.fileName)),
              grouped.m3uFileName || '',
            ].filter(Boolean);
            if (oldFiles.length === 0) {
              addLog(tf('buf.log.replaceOldMissing', { dst: grouped.relativePath, old: oldPath }));
            } else {
              const err = await removeOldFiles(oldFiles, gameDir, fresh);
              addLog(
                err
                  ? tf('buf.log.replaceOldFailed', { dst: grouped.relativePath, old: oldPath, err })
                  : tf('buf.log.replaced', { old: oldPath, dst: grouped.relativePath })
              );
            }
            replacedOldIds.add(libMatch.id);
            replacedCount++;
          } else if (policy === 'keep_both') {
            keptBoth++;
            addLog(tf('buf.log.keptBoth', { dst: grouped.relativePath }));
          }
          processedWinners.push(grouped);
          continue;
        }

        // Хаки и переводы — в <консоль>/hackroms/ (правило проекта). / Hacks and translations into <console>/hackroms/.
        let romRelFolder = relFolder;
        const toHackDir = Boolean(override?.hacksToHackroms && isModded(r.mod));
        if (toHackDir) {
          destDirHandle = await destDirHandle.getDirectoryHandle(HACKROMS_DIR, { create: true });
          romRelFolder = relFolder ? `${relFolder}/${HACKROMS_DIR}` : HACKROMS_DIR;
        }

        let newFileName = computeCanonicalNameForRom(r, filenameConfig);
        if (policy === 'keep_both') {
          const taken = await dirNames(destDirHandle);
          newFileName = uniqueSiblingName(newFileName, (n) => taken.has(n));
          for (const n of writtenNamesFor(r, newFileName)) taken.add(n.toLowerCase());
        }
        setCurrentActionText(
          tf('buf.itemPath', {
            i: i + 1,
            total: sourceList.length,
            from: fileLocation(r.parentHandle, r.fileName),
            to: fileLocation(destDirHandle, newFileName),
          })
        );
        // Новый файл пишется первым; старый удаляется только после успешной записи.
        // The new file is written first; the old one is deleted only after a successful write.
        await writeRomWithCompanionsToDir(r, destDirHandle, newFileName);
        await carryMediaFor(r.parentHandle, romStem(r.fileName), r.cleanTitle, destMediaHome, romStem(newFileName));
        // Сохранения из буфера едут в библиотеку вместе с ромом (копией или переносом, как сам ром).
        // Saves from the buffer go to the library with the ROM (copied or moved, like the ROM).
        if (carrySaves) {
          // Рядом с ромом и в его подпапках saves/ и states/. / Next to the ROM and in its saves/, states/ subfolders.
          const saveSrcs: any[] = [r.parentHandle];
          if (override && r.parentHandle) {
            for (const sub of ['saves', 'states', 'savestates']) {
              try {
                saveSrcs.push(await r.parentHandle.getDirectoryHandle(sub));
              } catch {}
            }
          }
          for (const srcDir of saveSrcs) {
            try {
              await carryRomSaves(srcDir, destDirHandle, romStem(r.fileName), romStem(newFileName), {
                mode: combineMoveMode === 'move' ? 'move' : 'copy',
              });
            } catch {}
          }
        }

        if (
          combineMoveMode === 'move' &&
          r.parentHandle &&
          (r.parentHandle !== destDirHandle || r.fileName.toLowerCase() !== newFileName.toLowerCase())
        ) {
          try {
            await r.parentHandle.removeEntry(r.fileName);
            for (const cf of r.companionFiles || []) {
              try {
                await r.parentHandle.removeEntry(cf.name);
              } catch {}
            }
            removedFromBuffer++;
          } catch {}
        }

        movedOrCopied++;
        const nextPath = romRelFolder ? `${romRelFolder}/${newFileName}` : newFileName;
        addLog(
          tf('app.buf.logToLib', {
            src: fileLocation(r.parentHandle, r.fileName),
            dst: fileLocation(destDirHandle, newFileName),
          })
        );

        if (policy === 'replace' && libMatch) {
          if (oldFiles.length === 0) {
            addLog(tf('buf.log.replaceOldMissing', { dst: nextPath, old: oldPath }));
          } else {
            // Сохранения старой копии переезжают к новой. / The old copy's saves move to the new one.
            for (const part of oldFiles) {
              if (
                (await isSameDirHandle(part.dir, destDirHandle)) &&
                romStem(part.names[0]).toLowerCase() === romStem(newFileName).toLowerCase()
              )
                continue;
              try {
                await carryRomSaves(part.dir, destDirHandle, romStem(part.names[0]), romStem(newFileName), {
                  mode: 'move',
                });
              } catch {}
            }
            const err = await removeOldFiles(oldFiles, destDirHandle, writtenNamesFor(r, newFileName));
            addLog(
              err
                ? tf('buf.log.replaceOldFailed', { dst: nextPath, old: oldPath, err })
                : tf('buf.log.replaced', { old: oldPath, dst: nextPath })
            );
          }
          replacedOldIds.add(libMatch.id);
          replacedCount++;
        } else if (policy === 'keep_both') {
          keptBoth++;
          addLog(tf('buf.log.keptBoth', { dst: nextPath }));
        }

        processedWinners.push({
          ...r,
          fileName: newFileName,
          canonicalName: newFileName,
          sourceSubfolder: romRelFolder || t('cat.rootFolder'),
          relativePath: nextPath,
          parentHandle: destDirHandle,
          targetDirHandle: destDirHandle,
          mod: toHackDir && r.mod ? { ...r.mod, inHackFolder: true } : r.mod,
          mediaStatus: tf('app.buf.statusResolved', { file: newFileName }),
        });
      }

      // После последнего файла шаги идут с прогрессом 90→99 % и записью в журнал, у каждого свой
      // предел времени: если шаг не ответил, он пропускается с предупреждением, а не висит молча.
      // After the last file the steps run with 90→99 % progress and a log line each, every one with
      // its own time limit: a step that does not answer is skipped with a warning instead of hanging.
      const phase = async <T,>(label: string, pct: number, limitMs: number, fn: () => Promise<T>): Promise<T | undefined> => {
        setProgressPct(pct);
        setCurrentActionText(tf('buf.phase.running', { step: label }));
        const started = Date.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timedOut = Symbol('timeout');
        try {
          const res = await Promise.race([
            fn(),
            new Promise<typeof timedOut>((resolve) => {
              timer = setTimeout(() => resolve(timedOut), limitMs);
            }),
          ]);
          if (res === timedOut) {
            addLog(tf('buf.phase.timeout', { step: label, min: Math.round(limitMs / 60000) }));
            return undefined;
          }
          addLog(tf('buf.phase.done', { step: label, sec: Math.round((Date.now() - started) / 100) / 10 }));
          return res as T;
        } catch (err) {
          addLog(tf('buf.phase.failed', { step: label, err: String(err) }));
          return undefined;
        } finally {
          if (timer) clearTimeout(timer);
        }
      };
      // Отдаём ход интерфейсу, чтобы прогресс перерисовался. / Let the UI repaint the progress.
      const yieldUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

      // Write updated gamelist.xml per target console folder
      // Группы по папке на диске (utils/dirGroups.ts). / Groups per folder on disk.
      const consoleFolders = await groupByDirHandle(processedWinners, (pw) => pw.targetDirHandle || pw.parentHandle);
      let gamelistIdx = 0;
      for (const [cHandle, cRoms] of consoleFolders) {
        if (stopRequestedRef.current) break;
        gamelistIdx++;
        await phase(
          tf('buf.phase.gamelist', { i: gamelistIdx, total: consoleFolders.length, folder: dirLocation(cHandle) }),
          90 + Math.round((gamelistIdx / Math.max(1, consoleFolders.length)) * 5),
          // Минута на папку плюс секунда на каждые 20 ромов. / A minute per folder plus a second per 20 ROMs.
          60000 + cRoms.length * 50,
          () => writeGamelistXmlToHandle(cHandle, cRoms)
        );
      }

      // Заменённые старые копии убираем из списка библиотеки. / Drop replaced old copies from the library list.
      if (replacedOldIds.size > 0) {
        const kept = romsRef.current.filter((x) => !replacedOldIds.has(x.id));
        romsRef.current = kept;
        if (!(combineAddToLibrary && processedWinners.length > 0)) {
          setRoms(kept);
          setScanRevision((n) => n + 1);
          syncScannedRomsIntoDb(kept, activeTargetHandle.name, false);
        }
      }

      if (combineAddToLibrary && processedWinners.length > 0) {
        await phase(t('buf.phase.library'), 96, 10 * 60000, async () => {
          await yieldUi();
          const merged =
            romsRef.current.length > 0
              ? mergeRomsIncremental(romsRef.current, processedWinners)
              : processedWinners;
          romsRef.current = merged;
          setRoms(merged);
          setLastScanMode('append');
          setScanRevision((n) => n + 1);
          syncScannedRomsIntoDb(merged, activeTargetHandle.name, false);
        });
      }

      // В режиме «переместить» в списке остаются только пропущенные (они лежат в буфере).
      // In move mode only the skipped ones stay listed (they are still in the buffer).
      if (!override && combineMoveMode === 'move' && bufferScannedRoms.length > 0) {
        setBufferScannedRoms(keptInBuffer);
      }

      addLog(
        tf('app.buf.doneMsg', {
          moved: movedOrCopied,
          dups: quarantinedDups,
          cleaned: removedFromBuffer,
        })
      );
      if (keptOld + replacedCount + keptBoth > 0) {
        addLog(tf('buf.doneExtra', { kept: keptOld, replaced: replacedCount, both: keptBoth }));
      }
      if (alreadySame > 0) addLog(tf('buf.alreadySame', { count: alreadySame }));
      if (carryMedia) addLog(tf('buf.mediaCarried', { files: mediaCopied, games: mediaGames, skipped: mediaSkipped }));
      if (override?.resume && resumeSkippedRef.current > 0) {
        addLog(tf('buf.resumeSkipped', { count: resumeSkippedRef.current }));
      }

      if (autoScrapeAfterSort && processedWinners.length > 0 && !stopRequestedRef.current) {
        await phase(t('buf.phase.enrich'), 98, 3 * 60000, () =>
          autoEnrichMediaFromBatchScraper(processedWinners, activeTargetHandle.name)
        );
      }
    } catch (err) {
      addLog(tf('app.buf.errLog', { err: String(err) }));
    } finally {
      resumeSkipPlacedRef.current = false;
      setIsProcessingBuffer(false);
      setProgressPct(100);
    }
    return { moved: movedOrCopied, dups: quarantinedDups, media: mediaCopied, resumed: resumeSkippedRef.current };
  };

  // ==========================================================================
  // Мастер первоначальной настройки / first-run setup wizard (roadmap 0.5.8)
  // ==========================================================================
  const [setupWizardOpen, setSetupWizardOpen] = useState(false);
  const [setupWizardKey, setSetupWizardKey] = useState(0);
  const setupHandlesRef = useRef<Record<SetupFolderKind, any>>({
    library: null,
    storage: null,
    own: null,
  });
  const [setupFolders, setSetupFolders] = useState<Record<SetupFolderKind, string | null>>({
    library: null,
    storage: null,
    own: null,
  });
  const [setupOwnConflict, setSetupOwnConflict] = useState(false);
  const [setupRun, setSetupRun] = useState<SetupRunState | null>(null);
  const [setupTourOpen, setSetupTourOpen] = useState(false);
  const [navigateRequest, setNavigateRequest] = useState<{
    target: TourTarget;
    nonce: number;
  } | null>(null);
  const setupRunningRef = useRef(false);
  // Ответ на вопрос «ром уже в хранилище». / Answer to the "ROM already in the storage" question.
  const setupAskResolveRef = useRef<((p: BufferExistingPolicy | null) => void) | null>(null);
  // Ответ «что переносить» (галочки после анализа папки-источника). / Answer to "what to carry".
  const setupPickResolveRef = useRef<((sel: CarryCategory[] | null) => void) | null>(null);
  const setupFsSupported =
    typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';

  const markSetupDone = () => {
    try {
      localStorage.setItem(SETUP_DONE_STORAGE_KEY, new Date().toISOString());
    } catch {}
  };

  // First launch: open the wizard unless this install already has a library
  // (saved folder handles or cached DB records from an earlier version).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (localStorage.getItem(SETUP_DONE_STORAGE_KEY)) return;
      } catch {
        return;
      }
      let existing = false;
      try {
        const raw = localStorage.getItem('aegisrom_v0_5_db');
        if (raw && (JSON.parse(raw)?.records?.length || 0) > 0) existing = true;
      } catch {}
      if (!existing) {
        try {
          existing = (await listAllSavedDirectoryHandles()).length > 0;
        } catch {}
      }
      if (cancelled) return;
      if (existing) markSetupDone();
      else setSetupWizardOpen(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenSetupWizard = () => {
    if (setupRunningRef.current) return;
    const storage = sortTargetDirHandle || combineTargetDirHandle || null;
    setupHandlesRef.current = { library: libraryDirHandle || null, storage, own: null };
    setSetupFolders({
      library: libraryDirHandle?.name || null,
      storage: storage?.name || null,
      own: null,
    });
    setSetupOwnConflict(false);
    setSetupWizardKey((k) => k + 1);
    setSetupWizardOpen(true);
  };

  // True when the two folders are the same or one lies inside the other.
  const areDirHandlesOverlapping = async (a: any, b: any): Promise<boolean> => {
    if (!a || !b) return false;
    try {
      if (typeof a.isSameEntry === 'function' && (await a.isSameEntry(b))) return true;
    } catch {}
    try {
      if (typeof a.resolve === 'function' && (await a.resolve(b)) !== null) return true;
      if (typeof b.resolve === 'function' && (await b.resolve(a)) !== null) return true;
    } catch {}
    return false;
  };

  const handleSetupPickFolder = async (kind: SetupFolderKind): Promise<SetupPickResult> => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') return { ok: false };
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite', id: `aegis-setup-${kind}` });
      setupHandlesRef.current = { ...setupHandlesRef.current, [kind]: handle };
      setSetupFolders((prev) => ({ ...prev, [kind]: handle.name }));
      const { storage, own } = setupHandlesRef.current;
      setSetupOwnConflict(await areDirHandlesOverlapping(storage, own));
      return { ok: true };
    } catch (err: any) {
      if (err?.name === 'AbortError') return { ok: false };
      return { ok: false, error: String(err?.message || err) };
    }
  };

  const handleSetupClearFolder = (kind: SetupFolderKind) => {
    setupHandlesRef.current = { ...setupHandlesRef.current, [kind]: null };
    setSetupFolders((prev) => ({ ...prev, [kind]: null }));
    if (kind === 'own' || kind === 'storage') setSetupOwnConflict(false);
  };

  const handleSetupLater = () => {
    markSetupDone();
    setSetupWizardOpen(false);
  };

  const updateSetupStage = (id: SetupStage['id'], patch: Partial<SetupStage>) => {
    setSetupRun((prev) =>
      prev
        ? { ...prev, stages: prev.stages.map((st) => (st.id === id ? { ...st, ...patch } : st)) }
        : prev
    );
  };

  const handleSetupStop = () => {
    handleEmergencyStop();
    setupAskResolveRef.current?.(null);
    setupPickResolveRef.current?.(null);
    setupRelayoutResolveRef.current?.(null);
    setSetupRun((prev) =>
      prev
        ? {
            ...prev,
            stopped: true,
            stages: prev.stages.map((st) =>
              st.status === 'pending' || st.status === 'running'
                ? { ...st, status: 'skipped' as const }
                : st
            ),
          }
        : prev
    );
  };

  const handleTourNavigate = (target: TourTarget) => {
    setNavigateRequest({ target, nonce: Date.now() });
  };

  /**
   * Builds the library step by step with the existing tools:
   * library file -> scan ROM storage -> scan own ROMs -> copy/move + sort + rename -> save.
   * Runs in the background while the tour is shown.
   */
  const setupRelayoutResolveRef = useRef<((yes: boolean | null) => void) | null>(null);

  /** Перенос уже разложенного в схему мастера (roms/ и media/). / Move existing content into the wizard's layout. */
  const runSetupRelayout = async (result: SetupWizardResult, storage: any, stopped: () => boolean) => {
    const unified = result.storageMode === 'unified' && Boolean(result.layout);
    const mode: CatalogMode = unified ? result.catalogMode : loadAppSettings().catalogMode;
    const gens = [...new Set(Object.values(CONSOLE_CATALOG).map((m) => m.generationFolder))];
    const consoleOf = (name: string) => (CONSOLE_CATALOG[name.toLowerCase()] ? name.toLowerCase() : null);
    const target = (code: string) =>
      catalogSegments(mode, code, (CONSOLE_CATALOG[code] || CONSOLE_CATALOG.psx).generationFolder, unified);
    const roots: { label: string; dir: any }[] = [{ label: 'roms', dir: storage }];
    if (unified && result.layout?.dirs.media) roots.push({ label: 'media', dir: result.layout.dirs.media });
    updateSetupStage('relayout', { status: 'running' });
    try {
      const plans: { label: string; dir: any; plan: RelayoutItem[] }[] = [];
      let files = 0;
      const examples: string[] = [];
      for (const r of roots) {
        const plan = planRelayout(await findConsoleDirs(r.dir, consoleOf, gens), target);
        if (plan.length === 0) continue;
        plans.push({ ...r, plan });
        files += await countPlanFiles(r.dir, plan);
        for (const it of plan) {
          if (examples.length < 3) examples.push(`${r.label}/${it.from.join('/')} → ${r.label}/${it.to.join('/')}`);
        }
      }
      if (plans.length === 0) {
        // Пустые остатки старой схемы (Organized/ без файлов) убираем молча. / Empty leftovers go silently.
        for (const r of roots) await pruneEmptyWrappers(r.dir, gens);
        updateSetupStage('relayout', { status: 'skipped' });
        return;
      }
      const folders = plans.reduce((n, p) => n + p.plan.length, 0);
      setCurrentActionText(tf('setup.relayout.title', { folders }));
      const yes = await new Promise<boolean | null>((resolve) => {
        setupRelayoutResolveRef.current = resolve;
        setSetupRun((prev) => (prev ? { ...prev, relayout: { folders, files, examples } } : prev));
      });
      setupRelayoutResolveRef.current = null;
      setSetupRun((prev) => (prev ? { ...prev, relayout: undefined } : prev));
      if (yes === null || stopped()) return;
      if (!yes) {
        addLog(tf('setup.relayout.keptLog', { folders }));
        updateSetupStage('relayout', { status: 'skipped' });
        return;
      }
      const res = emptyRelayoutResult();
      for (const p of plans) {
        setCurrentActionText(tf('setup.relayout.running', { dir: dirLocation(p.dir) || `${p.label}/` }));
        // Строка статуса показывает текущий файл «откуда → куда», журнал — каждую папку.
        // The status line shows the current file "from → to", the log shows every folder.
        let lastStatus = 0;
        await applyRelayout(p.dir, p.plan, res, stopped, gens, {
          onFolder: (from, to) => addLog(tf('setup.relayout.folderLog', { from, to })),
          onFile: (from, to) => {
            const now = Date.now();
            if (now - lastStatus < 120) return;
            lastStatus = now;
            setCurrentActionText(tf('setup.relayout.fileStatus', { from, to }));
          },
        });
      }
      addLog(
        tf('setup.relayout.doneLog', {
          moved: res.moved,
          dups: res.dupDropped,
          conflicts: res.conflicts,
        })
      );
      if (res.conflicts > 0) addLog(tf('setup.relayout.conflictsLog', { list: res.conflictExamples.join(', ') }));
      updateSetupStage('relayout', {
        status: 'done',
        detail: tf('setup.relayout.detail', { moved: res.moved, dups: res.dupDropped, conflicts: res.conflicts }),
      });
    } catch (e: any) {
      updateSetupStage('relayout', { status: 'error', detail: String(e?.message || e) });
    }
  };

  const runInitialSetupPipeline = async (result: SetupWizardResult) => {
    if (setupRunningRef.current) return;
    let { library, storage } = setupHandlesRef.current;
    let own = setupOwnConflict ? null : setupHandlesRef.current.own;
    if (result.storageMode === 'unified' && result.layout) {
      // Единая папка: ромы и библиотека в roms/, файл библиотеки в base/. / Single folder: roms/ and base/.
      const layout = result.layout;
      library = storage = layout.dirs.roms;
      if (own && (await areDirHandlesOverlapping(layout.dirs.roms, own))) own = null;
      await saveDirectoryHandle(AEGIS_ROOT_HANDLE_KEY, layout.root, layout.root.name);
      updateAppSettings({ storageMode: 'unified', catalogMode: result.catalogMode });
      if (getActiveStorageLayout()?.root !== layout.root) setActiveStorageLayout(layout);
    } else if (result.storageMode === 'separate' && loadAppSettings().storageMode !== 'separate') {
      updateAppSettings({ storageMode: 'separate' });
      setActiveStorageLayout(null);
    }
    if (!library || !storage) return;
    setupRunningRef.current = true;
    setSetupWizardOpen(false);
    markSetupDone();
    try {
      localStorage.setItem(INSTALL_MODE_STORAGE_KEY, result.installMode);
    } catch {}

    setSetupRun({
      stages: [
        { id: 'library', status: 'pending' },
        { id: 'relayout', status: 'pending' },
        { id: 'scanStorage', status: 'pending' },
        { id: 'scanOwn', status: own ? 'pending' : 'skipped' },
        { id: 'transfer', status: own ? 'pending' : 'skipped' },
        { id: 'save', status: 'pending' },
      ],
      transferMode: result.ownMode,
      finished: false,
      stopped: false,
    });
    setSetupTourOpen(true);
    setNavigateRequest({ target: { tab: 'library' }, nonce: Date.now() });
    addLog(t('setup.log.start'));
    stopRequestedRef.current = false;
    const stopped = () => stopRequestedRef.current;
    // «Failed to fetch» от ядра — понятной фразой с операцией и путём. / A core "Failed to fetch" as a readable line.
    const errText = (e: any) =>
      isNativeNetworkError(e)
        ? tf('setup.err.network', { what: [e.aegisOp, e.aegisPath].filter(Boolean).join(' ') })
        : String(e?.message || e);
    const verifiedCount = () => romsRef.current.filter((r) => r.status === 'verified').length;

    let cfg = filenameConfigRef.current;
    if (result.renamePresetId) {
      const preset = FILENAME_CONSTRUCTOR_PRESETS.find((p) => p.id === result.renamePresetId);
      if (preset) {
        handleChangeFilenameConfig(preset.config);
        cfg = preset.config;
      }
    }

    try {
      // 1. Library file
      updateSetupStage('library', { status: 'running' });
      try {
        await saveDirectoryHandle('library_root', library, library.name);
        setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'library_root'));
        setLibraryDirHandle(library);
        setMediaAccessVersion((v) => v + 1);
        await handleUpdateDbState({
          ...dbStateRef.current,
          masterLibraryPath: library.name,
          sdCardMountPath: storage.name,
          lastSyncedAt: new Date().toISOString(),
        });
        // Файл библиотеки — там, где говорит ядро путей (base/ единой папки). Мастер собирает
        // библиотеку заново, поэтому старый файл не читается, а будет перезаписан в конце.
        // The library file goes where the path core says (base/ of the single folder). The wizard
        // rebuilds the library, so the old file is not read; it is rewritten at the end.
        const dbDir = libraryDbDirFor(library);
        const layoutNow = getActiveStorageLayout();
        libraryFileDirRef.current = { dir: dbDir, label: layoutNow ? `${layoutNow.root.name}/base` : library.name };
        setLibraryFileLabel(`${libraryFileDirRef.current.label}/aegisrom_db.json`);
        updateSetupStage('library', { status: 'done', detail: libraryFileDirRef.current.label });
      } catch (e) {
        updateSetupStage('library', { status: 'error', detail: errText(e) });
      }
      if (stopped()) return;

      // 1b. Уже разложенное по другой схеме (повторный запуск, смена «по консолям» ↔ «битность → консоль»,
      //     остатки Organized/): спрашиваем и переносим ромы и медиа в выбранную схему без дублей.
      // 1b. Content laid out by another scheme (re-run, flat ↔ generation, Organized/ leftovers): ask,
      //     then move ROMs and media into the chosen layout without duplicates.
      await runSetupRelayout(result, storage, stopped);
      if (stopped()) return;

      // 2. Scan the ROM storage (ROMs already there become the library)
      updateSetupStage('scanStorage', { status: 'running', detail: storage.name });
      for (const key of ['scan_root', 'sort_target', 'combine_target']) {
        await saveDirectoryHandle(key, storage, storage.name);
      }
      setPendingRestoreHandles((prev) =>
        prev.filter((h) => !['scan_root', 'sort_target', 'combine_target'].includes(h.key))
      );
      setRootDirHandle(storage);
      setSelectedFolderName(storage.name);
      setSortTargetDirHandle(storage);
      setSortTargetFolderName(storage.name);
      setCombineTargetDirHandle(storage);
      setCombineTargetFolderName(storage.name);
      scanModeRef.current = 'replace';
      await scanDirectoryHandleRecursively(storage, 'replace');
      if (stopped()) return;
      updateSetupStage('scanStorage', {
        status: 'done',
        detail: tf('setup.stage.found', { count: verifiedCount() }),
      });

      // 3-4. Own ROMs: scan, then copy/move into the storage sorted by console and renamed
      if (own) {
        updateSetupStage('scanOwn', { status: 'running', detail: own.name });
        let found: ScannedRomFile[] = [];
        let scanOwnFailed = false;
        try {
          await saveDirectoryHandle('buffer_source', own, own.name);
          setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'buffer_source'));
          setBufferDirHandle(own);
          setBufferFolderName(own.name);
          setIsScanning(true);
          setCurrentActionText(tf('app.scan.scanning', { name: own.name }));
          found = await inspectBufferEntries(await walkBufferDirHandle(own));
        } catch (e) {
          scanOwnFailed = true;
          updateSetupStage('scanOwn', { status: 'error', detail: errText(e) });
        } finally {
          setIsScanning(false);
        }
        if (stopped()) return;
        if (!scanOwnFailed) {
          updateSetupStage('scanOwn', {
            status: 'done',
            detail: tf('setup.stage.found', { count: found.length }),
          });
        }

        // 3a. Что переносить: обходим всю папку-источник, считаем виды файлов (количество, размер)
        //     и даём выбрать галочками. Без ответа мастер дальше не идёт.
        // 3a. What to carry: walk the whole source folder, count file kinds (count, size) and let the
        //     user tick what to carry. The wizard waits for the answer.
        let carrySel: Set<CarryCategory> | null = null;
        let looseFiles: Awaited<ReturnType<typeof inventorySourceFolder>>['loose'] = [];
        if (!scanOwnFailed && !stopped()) {
          setCurrentActionText(tf('carry.scanning', { name: own.name }));
          const isRomFile = (name: string) => {
            const dot = name.lastIndexOf('.');
            return dot >= 0 && Boolean(EXT_TO_DEFAULT_CONSOLE[name.slice(dot).toLowerCase()]);
          };
          const inv = await inventorySourceFolder(own, isRomFile, stopped).catch(() => null);
          if (stopped()) return;
          if (inv) {
            const romBytes = (r: ScannedRomFile) =>
              (r.isMultiDisc && r.discs?.length ? r.discs : [r]).reduce(
                (n, d) => n + (d.fileObj?.size || 0) + (d.companionFiles || []).reduce((m, c) => m + (c.size || 0), 0),
                0
              );
            addRomsToInventory(
              inv,
              found.map((r) => ({ hack: isModded(r.mod) && !r.isMultiDisc, bytes: romBytes(r), path: r.relativePath }))
            );
            const rows = inventoryRows(inv);
            const unified = result.storageMode === 'unified' && Boolean(result.layout);
            const files = rows.reduce((n, r) => n + r.count, 0);
            const bytes = rows.reduce((n, r) => n + r.bytes, 0);
            addLog(
              tf('carry.foundLog', {
                list: rows.map((r) => `${t(`carry.cat.${r.id}`)} ${r.count}`).join(', '),
              })
            );
            setCurrentActionText(t('carry.title'));
            const answer = await new Promise<CarryCategory[] | null>((resolve) => {
              setupPickResolveRef.current = resolve;
              setSetupRun((prev) => (prev ? { ...prev, pick: { rows, unified, source: own.name, files, bytes } } : prev));
            });
            setupPickResolveRef.current = null;
            setSetupRun((prev) => (prev ? { ...prev, pick: undefined } : prev));
            if (!answer || stopped()) return;
            carrySel = new Set<CarryCategory>(answer);
            carrySel.add('roms');
            looseFiles = inv.loose.filter((f) => carrySel!.has(f.category));
            addLog(tf('carry.selectedLog', { list: [...carrySel].map((c) => t(`carry.cat.${c}`)).join(', ') }));
            if (!carrySel.has('hacks')) found = found.filter((r) => !(isModded(r.mod) && !r.isMultiDisc));
          }
        }
        const wantCarry = (c: CarryCategory) => !carrySel || carrySel.has(c);

        // Ромы, которые уже есть в хранилище: одинаковые пропускаются молча, про отличающиеся
        // спрашиваем один раз до копирования. / ROMs already in the storage: identical ones are
        // skipped silently, for differing ones we ask once before copying.
        let existingPolicy: BufferExistingPolicy = 'keep_old';
        // Служебные папки (единая папка): BIOS → bios/, темы → themes/, эмуляторы → emuls/.
        // Service folders (single folder): BIOS, themes, emulators.
        const serviceDests: Partial<Record<ServiceKind, any>> =
          result.storageMode === 'unified' && result.layout
            ? Object.fromEntries(
                SERVICE_KINDS.filter((k) => wantCarry(k)).map((k) => [k, result.layout!.dirs[k]])
              )
            : {};
        let servicePlan: ServicePlanItem[] = [];
        if (Object.keys(serviceDests).length > 0 && !stopped()) {
          setCurrentActionText(t('buf.serviceScan'));
          servicePlan = await planServiceCarry(own, serviceDests, stopped).catch(() => []);
        }
        {
          const m = found.length > 0 ? countLibraryMatches(found, romsRef.current) : { same: 0, differ: 0, examples: [] as string[] };
          const svcSame = servicePlan.filter((x) => x.state === 'same').length;
          const svcDiffer = servicePlan.filter((x) => x.state === 'differ');
          if (m.same + svcSame > 0) addLog(tf('buf.ask.sameLog', { count: m.same + svcSame }));
          m.same += svcSame;
          m.differ += svcDiffer.length;
          for (const x of svcDiffer) if (m.examples.length < 3) m.examples.push(`${x.kind}/${[...x.segs, x.name].join('/')}`);
          if (m.differ > 0) {
            setCurrentActionText(tf('buf.ask.title', { count: m.differ }));
            const answer = await new Promise<BufferExistingPolicy | null>((resolve) => {
              setupAskResolveRef.current = resolve;
              setSetupRun((prev) => (prev ? { ...prev, ask: m } : prev));
            });
            setupAskResolveRef.current = null;
            setSetupRun((prev) => (prev ? { ...prev, ask: undefined } : prev));
            if (!answer || stopped()) return;
            existingPolicy = answer;
            addLog(tf('buf.ask.chosenLog', { count: m.differ, choice: t(`buf.ask.${answer}`) }));
          }
        }

        if (found.length > 0) {
          updateSetupStage('transfer', { status: 'running' });
          try {
            const res = await handleRunBufferAutoProcess({
              sourceList: found,
              targetHandle: storage,
              moveMode: result.ownMode,
              filenameConfig: cfg,
              sourceName: own.name,
              carryMedia: true,
              resume: true,
              existingPolicy,
              mediaSlots: carrySel ? selectedMediaSlots(carrySel) : undefined,
              extraMediaKinds: carrySel ? selectedExtraKinds(carrySel) : undefined,
              carrySaves: wantCarry('saves'),
              hacksToHackroms: true,
            });
            if (stopped()) return;
            updateSetupStage('transfer', {
              status: 'done',
              detail: res
                ? tf('setup.stage.placed', { count: res.moved, dups: res.dups }) +
                  (res.media > 0 ? tf('buf.stageMedia', { count: res.media }) : '')
                : '',
            });
          } catch (e) {
            updateSetupStage('transfer', { status: 'error', detail: errText(e) });
          }
        } else {
          updateSetupStage('transfer', { status: 'skipped' });
        }

        // BIOS, темы, эмуляторы из своей папки по плану выше. / BIOS, themes, emulators per the plan above.
        if (servicePlan.length > 0 && !stopped()) {
          setCurrentActionText(t('buf.serviceRunning'));
          try {
            const res = await applyServiceCarry(servicePlan, serviceDests, existingPolicy, stopped);
            let lastMsg = '';
            for (const kind of SERVICE_KINDS) {
              const r = res[kind];
              if (r.copied + r.same + r.replaced + r.keptOld + r.keptBoth === 0) continue;
              lastMsg = tf('buf.serviceCarried', {
                dir: `${kind}/`,
                copied: r.copied,
                same: r.same,
                replaced: r.replaced,
                kept: r.keptOld,
                both: r.keptBoth,
              });
              addLog(lastMsg);
            }
            if (lastMsg) setCurrentActionText(lastMsg);
          } catch (e) {
            addLog(tf('buf.phase.failed', { step: 'BIOS / themes / emuls', err: errText(e) }));
          }
        }

        // Патчи → <консоль>/patch/, читы → <консоль>/cheats/. Консоль — по ромам той же папки.
        // Patches → <console>/patch/, cheats → <console>/cheats/. The console comes from the ROMs nearby.
        if (looseFiles.length > 0 && !stopped()) {
          setCurrentActionText(t('carry.looseRunning'));
          const byDir = buildConsolesByDir(found);
          const res = emptyLooseResult();
          const dirCache = new Map<string, any>();
          for (const f of looseFiles) {
            if (stopped()) break;
            const rel = f.dirRel ? `${f.dirRel}/${f.name}` : f.name;
            const code = consoleForLooseFile(f.dirRel, byDir);
            if (!code) {
              res.unplaced.push(rel);
              continue;
            }
            const sub = f.category === 'patches' ? PATCH_DIR : 'cheats';
            const meta = CONSOLE_CATALOG[code] || CONSOLE_CATALOG.psx;
            const path = [...resolveFolderPathForCatalogMode(code, meta.generationFolder).split('/').filter(Boolean), sub];
            const key = path.join('/');
            try {
              let dir = dirCache.get(key);
              if (!dir) {
                dir = storage;
                for (const seg of path) dir = await dir.getDirectoryHandle(seg, { create: true });
                dirCache.set(key, dir);
              }
              await carryOneFile(f.handle, dir, f.name, existingPolicy, res);
            } catch (e) {
              addLog(tf('buf.phase.failed', { step: rel, err: errText(e) }));
            }
          }
          const msg = tf('carry.looseDone', {
            copied: res.copied,
            same: res.same,
            replaced: res.replaced,
            kept: res.keptOld,
            both: res.keptBoth,
          });
          addLog(msg);
          setCurrentActionText(msg);
          if (res.unplaced.length > 0) {
            addLog(
              tf('carry.looseUnplaced', {
                count: res.unplaced.length,
                list: res.unplaced.slice(0, 5).join(', ') + (res.unplaced.length > 5 ? '…' : ''),
              })
            );
          }
        }
      }
      if (stopped()) return;

      // Медиа, перенесённое из своей папки (media/ или images/ рядом с ромами), сразу к играм сеанса.
      // Media carried from the own folder (media/ or images/ next to ROMs) goes onto the session games.
      await attachFolderMediaToSession(storage);
      if (stopped()) return;

      // 5. Save the library file next to the chosen folder
      updateSetupStage('save', { status: 'running' });
      try {
        // Ждём, пока база папки получит ромы сеанса (обновляется через рендер), и пишем файл.
        // Wait until the folder database gets the session ROMs (updated through a render), then write.
        for (let i = 0; i < 4; i++) await nextFrame();
        if (!(await writeLibraryFileNow())) scheduleLibraryFileWrite();
        updateSetupStage('save', {
          status: 'done',
          detail: `${libraryFileDirRef.current?.label || library.name}/aegisrom_db.json`,
        });
      } catch (e) {
        updateSetupStage('save', { status: 'error', detail: errText(e) });
      }

      const count = verifiedCount();
      setSetupRun((prev) => (prev ? { ...prev, finished: true, gamesCount: count } : prev));
      addLog(tf('setup.log.done', { count }));
    } finally {
      setupRunningRef.current = false;
      if (stopRequestedRef.current) {
        addLog(t('setup.log.stopped'));
        setSetupRun((prev) =>
          prev
            ? {
                ...prev,
                stopped: true,
                stages: prev.stages.map((st) =>
                  st.status === 'pending' || st.status === 'running'
                    ? { ...st, status: 'skipped' as const }
                    : st
                ),
              }
            : prev
        );
      }
    }
  };

  const handleCleanOrphanedMedia = async () => {
    if (reportBusy('cleanMedia')) return;

    if (!rootDirHandle) {
      addLog(t('app.orphan.needDirLog'));
      return;
    }

    setIsCleaningMedia(true);
    setCurrentActionText(t('app.orphan.startStatus'));
    addLog(t('app.orphan.startLog'));
    try {
      const deletedCount = await handleCleanOrphanedMediaInternal(rootDirHandle);
      const orphanDone = tf('app.orphan.doneMsg', { count: deletedCount });
      setCurrentActionText(orphanDone);
      addLog(orphanDone);
    } catch (err) {
      addLog(tf('app.orphan.errLog', { err: String(err) }));
    } finally {
      setIsCleaningMedia(false);
    }
  };

  const handleCleanOrphanedMediaInternal = async (rootHandle: any): Promise<number> => {
    let deletedCount = 0;
    const mediaFolderNames = new Set([
      'images',
      'marquees',
      'banners',
      'videos',
      'snap',
      'boxart',
      'wheels',
    ]);
    const suffixes = [
      '-image',
      '-thumb',
      '-marquee',
      '-video',
      '-banner',
      '-boxart',
      '-snap',
      '-wheel',
      '-fanart',
    ];

    async function walkForMediaDirs(dirHandle: any) {
      const activeRomBases = new Set<string>();
      const activeRomNorms = new Set<string>();
      const subMediaHandles: Array<{ name: string; handle: any }> = [];
      const subDirHandles: any[] = [];

      for await (const entry of dirHandle.values()) {
        if (entry.name.startsWith('.')) continue;
        const lower = entry.name.toLowerCase();
        if (entry.kind === 'directory') {
          if (lower === '_duplicates_1g1r' || lower === '_baddumps_junk') continue;
          if (mediaFolderNames.has(lower)) {
            subMediaHandles.push({ name: entry.name, handle: entry });
          } else {
            subDirHandles.push(entry);
          }
        } else if (entry.kind === 'file') {
          const dot = entry.name.lastIndexOf('.');
          const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
          // Любой файл рядом считается ромом (не только известные расширения: .7z, .ws, .ngp…).
          // Any file here counts as a ROM, not only known extensions (.7z, .ws, .ngp…).
          if (EXT_TO_DEFAULT_CONSOLE[ext] || (ext && !['.xml', '.txt', '.cfg', '.srm', '.state', '.dat'].includes(ext))) {
            const base = entry.name.slice(0, dot).toLowerCase();
            activeRomBases.add(base);
            activeRomNorms.add(buildComparisonKey(extractCleanTitle(entry.name)));
          }
        }
      }
      // Папки многодисковых игр: медиа называется по имени папки.
      // Multi-disc game folders: media is named after the folder.
      for (const sub of subDirHandles) {
        activeRomBases.add(String(sub.name).toLowerCase());
        activeRomNorms.add(buildComparisonKey(extractCleanTitle(sub.name)));
      }
      // Медиа, на которое ссылается gamelist.xml, не сирота, даже если названо не по имени рома.
      // Раньше такое медиа удалялось после каждой сортировки.
      // Media referenced by gamelist.xml is not an orphan even if named differently; it used to be
      // deleted after every sort.
      const referencedMedia = new Set<string>();
      try {
        const gl = await (await (await dirHandle.getFileHandle('gamelist.xml')).getFile()).text();
        for (const e of parseGamelistEntries(gl)) {
          for (const k of ['image', 'thumbnail', 'marquee', 'video', 'fanart', 'wheel', 'boxart', 'screenshot']) {
            const v = (e.fields as Record<string, string | undefined>)[k];
            if (v) referencedMedia.add(unescapeXml(v).split(/[\\/]/).pop()!.toLowerCase());
          }
        }
      } catch {}

      for (const mFolder of subMediaHandles) {
        const toDelete: string[] = [];
        for await (const mEntry of mFolder.handle.values()) {
          if (mEntry.kind !== 'file') continue;
          const dot = mEntry.name.lastIndexOf('.');
          if (dot === -1) continue;
          const mExt = mEntry.name.slice(dot).toLowerCase();
          if (!['.png', '.jpg', '.jpeg', '.mp4', '.avi', '.mkv', '.gif'].includes(mExt)) {
            continue;
          }

          let stripped = mEntry.name.slice(0, dot);
          for (const sfx of suffixes) {
            if (stripped.toLowerCase().endsWith(sfx)) {
              stripped = stripped.slice(0, stripped.length - sfx.length);
              break;
            }
          }

          if (referencedMedia.has(mEntry.name.toLowerCase())) continue;
          const hasExactRom = activeRomBases.has(stripped.toLowerCase());
          const hasNormRom = activeRomNorms.has(buildComparisonKey(extractCleanTitle(stripped)));

          if (!hasExactRom && !hasNormRom) {
            toDelete.push(mEntry.name);
          }
        }

        for (const delName of toDelete) {
          try {
            await mFolder.handle.removeEntry(delName);
            deletedCount++;
            addLog(tf('app.orphan.removedFileLog', { folder: mFolder.name, file: delName }));
          } catch {}
        }
      }

      for (const subDir of subDirHandles) {
        await walkForMediaDirs(subDir);
      }
    }

    await walkForMediaDirs(rootHandle);
    return deletedCount;
  };

  // ---------------------------------------------------------------------------------------------
  // Ромы сеанса из базы без полного скана.
  // После перезапуска библиотека открыта из базы, а у операций (переименование, 1G1R, скраппер,
  // перенос) нет ссылок на файлы. Раньше для этого требовался полный скан с чтением и хешем
  // каждого файла (часы на большой библиотеке). Теперь берём всё из записей базы: названия,
  // консоли, CRC, регионы. С диска читаем только списки файлов в папках, где лежат ромы базы.
  //
  // Session ROMs from the database without a full scan.
  // After a restart the library comes from the database and operations (rename, 1G1R, scraper,
  // moves) have no file references. That used to need a full scan that reads and hashes every
  // file (hours on a big library). Now everything comes from the database records: titles,
  // consoles, CRC, regions. From disk only the file lists of folders holding database ROMs are read.
  // ---------------------------------------------------------------------------------------------

  const handleActiveDbChange = (id: string, rows: UnifiedGameRow[], builtin: boolean) => {
    activeDbRef.current = { id, rows, builtin };
    if (id === FOLDER_DB_ID) scheduleLibraryFileWrite();
    // Открыли другую базу: ромы сеанса от прежней больше не годятся.
    // Another database was opened: session ROMs from the previous one no longer apply.
    const src = sessionSourceRef.current;
    if (src && src.dbId !== id) {
      sessionSourceRef.current = null;
      setSessionSource(null);
      romsRef.current = [];
      setRoms([]);
    }
  };

  /** Папка библиотеки с разрешением: из сеанса или из сохранённых (запрос по жесту). */
  /** The library folder with permission: from the session or from saved handles (asked on a gesture). */
  const resolveLibraryRootWithPermission = async (): Promise<any> => {
    // Единая папка: ромы всегда в её roms/ (ядро путей), а не в сохранённой когда-то папке.
    // Single folder: ROMs always live in its roms/ (path core), not in a folder saved long ago.
    const layoutRoms = layoutDir('roms');
    if (layoutRoms) return layoutRoms;
    const live = rootDirHandle || libraryDirHandle;
    if (live) return live;
    for (const key of ['scan_root', 'library_root']) {
      const rec = await loadDirectoryHandleRecord(key);
      if (rec?.handle && (await checkOrRequestHandlePermission(rec.handle, 'readwrite', true)) === 'granted') {
        applyGrantedHandle(rec);
        setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== rec.key));
        setMediaAccessVersion((v) => v + 1);
        return rec.handle;
      }
    }
    return null;
  };

  /**
   * Файл рома для запуска игры из библиотеки: из папки рома или от папки библиотеки по пути
   * из базы. Доступ к папке запрашивается один раз (по клику), а не путь к файлу.
   * The ROM file for launching a library game: from the ROM's folder or from the library folder
   * by the database path. Folder access is asked once (on the click), not a file path.
   */
  const resolveRomForLaunch = async (req: {
    relativePath?: string;
    altNames?: string[];
    parentHandle?: any;
  }): Promise<LocatedRom | null> => {
    try {
      const fromParent = req.parentHandle
        ? await locateRomFile({ parentHandle: req.parentHandle, relativePath: req.relativePath, altNames: req.altNames })
        : null;
      if (fromParent) return fromParent;
      // Папка скана и папка библиотеки могут различаться: пробуем обе. / Scan and library folders may differ: try both.
      const live = [rootDirHandle, libraryDirHandle].filter((h, i, a) => h && a.indexOf(h) === i);
      for (const root of live) {
        const hit = await locateRomFile({ root, relativePath: req.relativePath, altNames: req.altNames });
        if (hit) return hit;
      }
      if (live.length) return null;
      const root = await resolveLibraryRootWithPermission();
      if (!root) return null;
      return await locateRomFile({ root, relativePath: req.relativePath, altNames: req.altNames });
    } catch {
      return null;
    }
  };

  const hydrateRomsFromDbRows = async (root: any, rows: UnifiedGameRow[]) => {
    // Папки, где по базе лежат ромы. / Folders that hold ROMs according to the database.
    const dirOf = (p: string) => {
      const s = p.replace(/\\/g, '/');
      const i = s.lastIndexOf('/');
      return i > 0 ? s.slice(0, i) : '';
    };
    const dirs = new Set<string>();
    for (const r of rows) {
      if (r.relativePath) dirs.add(dirOf(r.relativePath));
      for (const d of r.discs || []) if (d.relativePath) dirs.add(dirOf(d.relativePath));
    }

    // Путь записи может начинаться с имени корня (скан папки одной консоли).
    // A record path may start with the root name (scan of a single console folder).
    const dirCache = new Map<string, any>();
    dirCache.set('', root);
    const resolveDir = async (path: string): Promise<any> => {
      if (dirCache.has(path)) return dirCache.get(path);
      const slash = path.lastIndexOf('/');
      const parentPath = slash > 0 ? path.slice(0, slash) : '';
      const name = slash > 0 ? path.slice(slash + 1) : path;
      const parent = await resolveDir(parentPath);
      let h: any = null;
      if (parent) {
        try {
          h = await parent.getDirectoryHandle(name);
        } catch {
          if (parent === root && name.toLowerCase() === String(root.name).toLowerCase()) h = root;
        }
      }
      dirCache.set(path, h);
      return h;
    };

    const discovered: DiscoveredScanEntry[] = [];
    let walked = 0;
    for (const dir of dirs) {
      if (stopRequestedRef.current) break;
      walked++;
      if (walked % 5 === 0 || walked === dirs.size) {
        setCurrentActionText(tf('app.session.readingDirs', { i: walked, total: dirs.size, dir: dir || root.name }));
        setProgressPct(Math.round((walked / Math.max(1, dirs.size)) * 90));
      }
      const handle = await resolveDir(dir);
      if (!handle) continue;
      try {
        for await (const entry of handle.values()) {
          if (entry.kind !== 'file' || entry.name.startsWith('.')) continue;
          const dot = entry.name.lastIndexOf('.');
          const ext = dot !== -1 ? entry.name.slice(dot).toLowerCase() : '';
          const rel = dir ? `${dir}/${entry.name}` : entry.name;
          const isPortScript = ext === '.sh' && rel.toLowerCase().includes('port');
          if (!EXT_TO_DEFAULT_CONSOLE[ext] && !isPortScript) continue;
          try {
            // Без чтения байтов: в своём окне getFile() читал каждый ром до 32 МБ целиком в Blob —
            // перед каждой операцией это выглядело как полный перескан и забивало хранилище окна.
            // No byte reads: natively getFile() read every ROM up to 32 MB into a Blob — before
            // every operation that looked like a full rescan and filled the window's blob storage.
            discovered.push({ file: await getScanFile(entry), relPath: rel, parentHandle: handle });
          } catch {}
        }
      } catch {}
    }

    const paired = await pairDiscCueAndTrackFiles(discovered);
    const byPath = new Map<string, DiscoveredScanEntry>();
    for (const e of paired) byPath.set(e.relPath.replace(/\\/g, '/').toLowerCase(), e);
    const findEntry = (p?: string) => (p ? byPath.get(p.replace(/\\/g, '/').toLowerCase()) : undefined);

    const fromRow = (
      row: Pick<UnifiedGameRow, 'id' | 'title' | 'oldFile' | 'cleanFile' | 'crc32' | 'relativePath'> &
        Partial<UnifiedGameRow>,
      entry: DiscoveredScanEntry,
      parentRow: UnifiedGameRow
    ): ScannedRomFile => {
      const consoleCode = String(parentRow.consoleShort || '').toLowerCase();
      const meta = CONSOLE_CATALOG[consoleCode] || CONSOLE_CATALOG.psx;
      const relativePath = entry.relPath;
      const fileName = entry.file.name;
      const dot = fileName.lastIndexOf('.');
      const extension = entry.pairedFormatExt || (dot !== -1 ? fileName.slice(dot).toLowerCase() : '');
      const title = parentRow.title || extractCleanTitle(fileName);
      const region = String(parentRow.region || '');
      const isRussian = /\bRU(S)?\b/i.test(region);
      const { sourceSubfolder, isTopFolder } = analyzeSubfolderContext(relativePath);
      const fileSize =
        entry.file.size + (entry.companionFiles || []).reduce((s, f) => s + f.size, 0);
      const crc = String(row.crc32 || parentRow.crc32 || '');
      return {
        id: row.id,
        relativePath,
        sourceSubfolder,
        fileName,
        cleanTitle: title,
        extractedInternalTitle: title,
        isNumberedName: false,
        comparisonKey: buildComparisonKey(title),
        canonicalName: row.cleanFile || fileName,
        extension,
        consoleCode: CONSOLE_CATALOG[consoleCode] ? consoleCode : EXT_TO_DEFAULT_CONSOLE[extension] || consoleCode,
        generationFolder: meta.generationFolder,
        generationShort: parentRow.bitness || meta.generationShort,
        fileSize,
        crc32: String(parentRow.serial || crc),
        headerlessCrc32: crc,
        region,
        isRussian,
        isFromTopFolder: isTopFolder,
        revision: '',
        status: 'verified',
        is1G1RWinner: true,
        reason: t('app.session.fromDbReason'),
        scrapedBoxArtUrl: parentRow.boxArtUrl,
        scrapedVideoUrl: parentRow.videoUrl,
        mediaStatus: parentRow.status || '',
        discNumber: row.discNumber ?? null,
        fileObj: entry.file,
        companionFiles: entry.companionFiles,
        cueText: entry.cueText,
        parentHandle: entry.parentHandle,
        titleSource: parentRow.titleSource as TitleSource | undefined,
        titleNote: parentRow.titleNote,
        mod: detectRomMod(fileName, relativePath),
        dbRow: parentRow,
      };
    };

    const singles: ScannedRomFile[] = [];
    const multis: ScannedRomFile[] = [];
    let missing = 0;
    for (const row of rows) {
      if (row.isMultiDisc && Array.isArray(row.discs) && row.discs.length > 1) {
        const discs: ScannedRomFile[] = [];
        for (const d of row.discs) {
          const e = findEntry(d.relativePath);
          if (e) discs.push({ ...fromRow(d, e, row), discNumber: d.discNumber, canonicalName: d.cleanFile });
        }
        if (discs.length === 0) {
          missing++;
          continue;
        }
        multis.push({
          ...discs[0],
          id: row.id,
          canonicalName: row.m3uFileName || discs[0].canonicalName,
          fileSize: discs.reduce((s, d) => s + d.fileSize, 0),
          isMultiDisc: true,
          discCount: discs.length,
          multiDiscFolderName: row.multiDiscFolderName,
          m3uFileName: row.m3uFileName,
          discs,
          dbRow: row,
        });
        continue;
      }
      const e = findEntry(row.relativePath);
      if (!e) {
        missing++;
        continue;
      }
      singles.push(fromRow(row, e, row));
    }

    // Дубли и мусор считаем по данным базы, как после скана. / Duplicates and junk from DB data, as after a scan.
    const deduped = deduplicateAcrossSubfolders(singles, getPriorityArray(priorityPreset));
    return { roms: [...deduped, ...multis], missing, onDisk: discovered.length };
  };

  /**
   * Готовит ромы для операции. Если ромов в сеансе нет, берёт их из открытой базы, без скана.
   * Возвращает false, если операцию запускать не на чем.
   * Prepares ROMs for an operation. With no ROMs in the session, takes them from the open
   * database without a scan. Returns false when there is nothing to run on.
   */
  const ensureSessionRoms = async (): Promise<boolean> => {
    if (romsRef.current.some((r) => r.status === 'verified')) return true;
    const active = activeDbRef.current;
    if (!active || active.builtin || active.rows.length === 0) {
      const msg = t('app.session.noDb');
      setCurrentActionText(msg);
      addLog(msg);
      return false;
    }
    const root = await resolveLibraryRootWithPermission();
    if (!root) {
      const msg = t('app.scrape.needFolder');
      setCurrentActionText(msg);
      addLog(msg);
      return false;
    }
    stopRequestedRef.current = false;
    setIsScanning(true);
    setProgressPct(2);
    const startMsg = tf('app.session.start', { count: active.rows.length, name: root.name });
    setCurrentActionText(startMsg);
    addLog(startMsg);
    try {
      const { roms: hydrated, missing, onDisk } = await hydrateRomsFromDbRows(root, active.rows);
      if (stopRequestedRef.current) return false;
      // Только записи, найденные на диске: остальные база сохранит как есть.
      // Only records found on disk: the database keeps the others as they are.
      const src = { dbId: active.id, ids: new Set(hydrated.map((r) => r.id)) };
      sessionSourceRef.current = src;
      setSessionSource(src);
      romsRef.current = hydrated;
      setRoms(hydrated);
      const doneMsg = tf('app.session.done', { count: hydrated.length, missing, files: onDisk });
      setCurrentActionText(doneMsg);
      addLog(doneMsg);
      if (missing > 0) addLog(t('app.session.missingHint'));
      return hydrated.length > 0;
    } finally {
      setIsScanning(false);
      setProgressPct(100);
    }
  };

  // Последние версии обработчиков: после ensureSessionRoms состояние обновится на следующем
  // рендере, и операция должна увидеть новые ромы и папки, а не старое замыкание.
  // Latest handler versions: after ensureSessionRoms the state updates on the next render, and the
  // operation must see the new ROMs and folders, not a stale closure.
  const latestOpsRef = useRef<Record<string, (...args: any[]) => any>>({});
  const renderCountRef = useRef(0);
  // Ждём следующий рендер (до ~1 с), чтобы latestOpsRef указывал на обработчики с новым состоянием.
  // Wait for the next render (up to ~1 s) so latestOpsRef points at handlers with the new state.
  const nextFrame = async () => {
    const start = renderCountRef.current;
    for (let i = 0; i < 60 && renderCountRef.current === start; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 16));
    }
  };
  const runWithSessionRoms = async (name: string, ...args: any[]) => {
    if (reportBusy(SESSION_OP_KIND[name] || 'organize')) return;
    const hadRoms = romsRef.current.some((r) => r.status === 'verified');
    if (!hadRoms) {
      const ok = await ensureSessionRoms();
      if (!ok) return;
      await nextFrame();
    }
    return latestOpsRef.current[name]?.(...args);
  };

  // Скраппер из «Инструментов». После перезапуска библиотека открыта из базы, а ромов в сеансе нет:
  // ромы берутся из записей базы без полного скана (ensureSessionRoms). onlyIds сужает область.
  // Scraper from Tools. After a restart the library comes from the database and the session has no
  // ROMs: they are taken from database records without a full scan (ensureSessionRoms). onlyIds narrows the scope.
  const handleScrapeLibraryMedia = async (onlyIds?: string[], opts: ScrapeOptions | null = null) => {
    if (reportBusy('scrape')) return;
    const hasScanned = romsRef.current.some((r) => r.status === 'verified');
    const plan = planScrapeStart(hasScanned, true);
    if (plan !== 'scrape') {
      // Ромы берём из базы, без полного скана. / ROMs come from the database, without a full scan.
      if (!(await ensureSessionRoms())) return;
      await nextFrame();
      return latestOpsRef.current.handleScrapeLibraryMedia(onlyIds, opts);
    }
    const ids = onlyIds ? new Set(onlyIds) : null;
    const list = ids ? romsRef.current.filter((r) => ids.has(r.id)) : romsRef.current;
    if (ids && list.length === 0) {
      const msg = t('scope.emptyResult');
      setCurrentActionText(msg);
      addLog(msg);
      return;
    }
    await handleScrapeR36SMedia(list, false, romsRootFor(rootDirHandle || libraryDirHandle), opts);
  };

  // «Разбор доп. файлов» (Инструменты): ромы библиотеки и куда класть файлы. Ромов в сеансе нет —
  // берём записи базы без скана (ensureSessionRoms). / Extras sort: library ROMs and where files go.
  const extrasSortHost: ExtrasSortHost = {
    getRoms: async () => {
      if (!romsRef.current.some((r) => r.status === 'verified')) {
        if (!(await ensureSessionRoms())) return [];
        await nextFrame();
      }
      const list = [...romsRef.current].sort((a, b) => Number(b.status === 'verified') - Number(a.status === 'verified'));
      return list.map((r) => ({
        id: r.id,
        consoleCode: r.consoleCode,
        stem: (r.isMultiDisc && r.multiDiscFolderName ? r.multiDiscFolderName : r.fileName.replace(/\.[^/.]+$/, '')).trim(),
        title: r.cleanTitle || '',
        relativePath: r.relativePath || '',
      }));
    },
    isRomFile: (name: string) => {
      const dot = name.lastIndexOf('.');
      return dot >= 0 && Boolean(EXT_TO_DEFAULT_CONSOLE[name.slice(dot).toLowerCase()]);
    },
    hasService: (kind) => Boolean(layoutDir(kind)),
    mediaRoot: () => {
      const m = layoutDir('media');
      return m ? dirLabel(m) : '';
    },
    dest: {
      romDirFor: async (rom) => {
        // Поиск по id через карту: на всей библиотеке find на каждый ром — миллионы сравнений.
        // Lookup by id through a map: find per ROM over a whole library is millions of comparisons.
        if (extrasRomMapRef.current.src !== romsRef.current) {
          extrasRomMapRef.current = { src: romsRef.current, map: new Map(romsRef.current.map((x) => [x.id, x] as const)) };
        }
        const r = extrasRomMapRef.current.map.get(rom.id);
        if (!r) return null;
        if (r.targetDirHandle || r.parentHandle) return r.targetDirHandle || r.parentHandle;
        const hit = await resolveRomForLaunch({ relativePath: r.relativePath, parentHandle: r.parentHandle, altNames: [r.fileName] });
        return hit?.dir || null;
      },
      consoleDirFor: async (code, create) => {
        const root = layoutDir('roms') || rootDirHandle || libraryDirHandle;
        if (!root) return null;
        const meta = CONSOLE_CATALOG[code] || CONSOLE_CATALOG.psx;
        let dir = root;
        try {
          for (const seg of resolveFolderPathForCatalogMode(code, meta.generationFolder).split('/').filter(Boolean)) {
            dir = await dir.getDirectoryHandle(seg, create ? { create: true } : undefined);
          }
          return dir;
        } catch {
          return null;
        }
      },
      // Медиа — только в media/<путь от roms/> библиотеки, не рядом с ромом и не в старой базе.
      // Media goes only to the library media/<path under roms/>, never next to the ROM or into an old library.
      mediaHomeFor: (romDir, create) => mediaMirrorDirFor(romDir, create),
      isOutside: (romDir) => isOutsideLayoutRoms(romDir),
      serviceDir: (kind) => layoutDir(kind),
    },
  };

  // Проверка ромов: файлы на месте, не обрезаны, .cue/.m3u ссылаются на существующие файлы, CHD годятся
  // для консоли, BIOS есть. Ромов в сеансе нет — берём записи базы без скана; не найденные на диске
  // попадают в отчёт как ошибка «нет файла».
  // ROM check: files in place and complete, .cue/.m3u point to existing files, CHDs suit the console,
  // BIOS present. With no session ROMs, database records are used without a scan; records not found on
  // disk go into the report as a "missing file" error.
  const handleCheckRoms = async (onlyIds?: string[], deepChd = false) => {
    if (reportBusy('checkRoms')) return;
    const ids = onlyIds ? new Set(onlyIds) : null;
    let roms: ScannedRomFile[] = romsRef.current.filter((r) => r.status === 'verified');
    const missingTargets: RomCheckTarget[] = [];
    let checkRoot: any = romsRootFor(rootDirHandle || libraryDirHandle);
    stopRequestedRef.current = false;
    setIsCheckingRoms(true);
    setRomCheckProgress('');
    try {
      if (roms.length === 0) {
        const active = activeDbRef.current;
        if (!active || active.builtin || active.rows.length === 0) {
          const msg = t('rc.noRoms');
          setCurrentActionText(msg);
          addLog(msg);
          return;
        }
        const root = await resolveLibraryRootWithPermission();
        if (!root) {
          const msg = t('app.scrape.needFolder');
          setCurrentActionText(msg);
          addLog(msg);
          return;
        }
        checkRoot = root;
        const rows = ids ? active.rows.filter((r) => ids.has(r.id)) : active.rows;
        const { roms: hydrated } = await hydrateRomsFromDbRows(root, rows);
        roms = hydrated;
        const found = new Set(hydrated.map((r) => r.id));
        for (const row of rows) {
          if (found.has(row.id)) continue;
          missingTargets.push({
            id: row.id,
            title: row.title,
            console: String(row.consoleShort || '').toLowerCase(),
            relativePath: row.relativePath || row.oldFile || '',
            missing: true,
          });
        }
      } else if (ids) {
        roms = roms.filter((r) => ids.has(r.id));
      }
      const toTarget = (r: ScannedRomFile): RomCheckTarget => ({
        id: r.id,
        title: r.cleanTitle || r.fileName,
        console: String(r.consoleCode || '').toLowerCase(),
        relativePath: r.relativePath,
        file: (r.fileObj as unknown as NamedBlob) || null,
        companions: r.companionFiles as unknown as NamedBlob[] | undefined,
        cueText: r.cueText,
        parentHandle: r.parentHandle,
        discNumber: r.discNumber ?? undefined,
        discs: r.isMultiDisc && r.discs && r.discs.length > 1 ? r.discs.map(toTarget) : undefined,
      });
      const targets = [...roms.map(toTarget), ...missingTargets];
      if (targets.length === 0) {
        const msg = ids ? t('scope.emptyResult') : t('rc.noRoms');
        setCurrentActionText(msg);
        addLog(msg);
        return;
      }
      const verifyChd = async (file: NamedBlob, consoleCode: string, deep: boolean): Promise<ChdVerifyAnswer | null> => {
        const path = nativePathOf(file);
        const form = new FormData();
        if (path) form.append('path', path);
        // Окно Edge: пути нет. Для полной проверки отдаём сам файл, заголовок проверен на странице.
        // Edge window: no path. For the full check the file itself is sent; the header was checked on the page.
        else if (deep) form.append('file', file, file.name);
        else return null;
        form.append('console', consoleCode);
        if (deep) form.append('deep', '1');
        const resp = await fetch('/api/native/converter/verify', { method: 'POST', body: form });
        return resp.ok ? ((await resp.json()) as ChdVerifyAnswer) : null;
      };
      const signal = {
        get aborted() {
          return stopRequestedRef.current;
        },
      };
      const report = await runRomCheck(targets, {
        deepChd,
        verifyChd,
        signal,
        onProgress: (done, total, title) => {
          if (done % 10 !== 0 && done !== total) return;
          const msg = tf('rc.progress', { done, total, title });
          setRomCheckProgress(msg);
          setCurrentActionText(msg);
          setProgressPct(Math.round((done / Math.max(1, total)) * 100));
        },
      });
      // BIOS: по последней проверке раздела Среда → BIOS. / BIOS: from the last Environment → BIOS check.
      const consoles = new Set(report.results.map((r) => r.console));
      const needing = BIOS_GUIDE.filter((g) => g.need === 'required' && g.consoleKeys.some((k) => consoles.has(k)));
      const cache = loadBiosScanCache();
      if (needing.length > 0) {
        if (!cache) report.biosUnchecked = true;
        else {
          const bios = buildBiosReport(cache.files);
          report.biosMissing = bios.systems
            .filter((s) => s.status === 'missing' && needing.some((n) => n.id === s.system.id))
            .map((s) => s.system.name);
        }
      }
      // Что можно сделать с каждой игрой. / What can be done with each game.
      const byId = new Map(targets.map((tg) => [tg.id, tg] as const));
      const rootPath: string | null = checkRoot?.__aegisNativeFs && typeof checkRoot.path === 'string' ? checkRoot.path : null;
      const joinRoot = (rel: string) =>
        rootPath && rel ? `${rootPath.replace(/[\\/]+$/, '')}${rootPath.includes('\\') ? '\\' : '/'}${rel.replace(/^[\\/]+/, '')}` : null;
      const hasPath = (f: NamedBlob) => Boolean(nativePathOf(f));
      romCheckTargetsRef.current = new Map();
      for (const r of report.results) {
        const tg = byId.get(r.id);
        if (!tg) continue;
        const absPath = (tg.file && nativePathOf(tg.file)) || joinRoot(tg.relativePath);
        romCheckTargetsRef.current.set(r.id, { target: tg, absPath });
        if (r.level === 'ok') continue;
        const fixes = planFixes(tg, r, hasPath).map((op) => op.kind);
        if (fixes.length) r.fixes = [...new Set(fixes)];
        r.canReveal = Boolean(absPath);
        r.canDelete = Boolean(tg.file && !tg.missing && tg.parentHandle);
      }
      setRomCheckReport(report);
      const doneMsg = tf('rc.done', report.counts);
      setCurrentActionText(doneMsg);
      addLog(doneMsg);
    } finally {
      setIsCheckingRoms(false);
      setRomCheckProgress('');
      setProgressPct(100);
    }
  };

  // Действия по результатам проверки ромов. / Actions on ROM check results.
  const handleRomCheckAction = async (action: RomCheckAction, ids: string[]) => {
    if (romCheckActionBusy || isCheckingRoms) return;
    const items = ids
      .map((id) => ({ id, entry: romCheckTargetsRef.current.get(id) }))
      .filter((x): x is { id: string; entry: { target: RomCheckTarget; absPath: string | null } } => Boolean(x.entry));
    if (items.length === 0) return;

    if (action === 'reveal') {
      const p = items[0].entry.absPath;
      if (!p) return;
      try {
        const resp = await fetch('/api/native/romcheck/reveal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: p }),
        });
        if (!resp.ok) addLog(tf('rc.act.revealFailed', { path: p }));
      } catch {
        addLog(tf('rc.act.revealFailed', { path: p }));
      }
      return;
    }

    const outcomes = new Map<string, { state: 'fixed' | 'deleted' | 'error'; text: string }>();
    const fixText = (o: FixOutcome) => tf(`rc.fix.${o.code}`, { msg: '', n: 0, mode: '', ...(o.params || {}) }).trim();
    setRomCheckActionBusy(true);
    try {
      let i = 0;
      for (const { id, entry } of items) {
        i++;
        const tg = entry.target;
        setCurrentActionText(tf(action === 'fix' ? 'rc.act.fixing' : 'rc.act.deleting', { i, total: items.length, title: tg.title }));
        setProgressPct(Math.round((i / items.length) * 100));
        if (action === 'fix') {
          const res = romCheckReport?.results.find((r) => r.id === id);
          if (!res) continue;
          const ops = planFixes(tg, res, (f) => Boolean(nativePathOf(f)));
          if (ops.length === 0) continue;
          const texts: string[] = [];
          let ok = true;
          for (const op of ops) {
            const o = await runFix(op, (f) => nativePathOf(f));
            ok = ok && o.ok;
            texts.push(fixText(o));
          }
          const text = texts.join(' ');
          outcomes.set(id, { state: ok ? 'fixed' : 'error', text });
          addLog(`${tg.title}: ${text}`);
        } else {
          const files = await filesToDelete(tg);
          if (files.length === 0) continue;
          let done = false;
          let err = '';
          const paths = files.map((f) => (f.file ? nativePathOf(f.file) : null));
          // Свое окно: в корзину Windows через Go. / Own window: to the Windows Recycle Bin via Go.
          if (paths.every(Boolean)) {
            try {
              const resp = await fetch('/api/native/romcheck/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths }),
              });
              if (resp.ok) done = true;
              else if (resp.status !== 501) err = String((await resp.json().catch(() => null))?.error || resp.status);
            } catch (e: any) {
              err = String(e?.message || e);
            }
          }
          // Иначе удаляем через папку (без корзины). / Otherwise delete through the folder (no Recycle Bin).
          if (!done && !err) {
            try {
              for (const f of files) {
                if (!f.dir) continue;
                try {
                  await f.dir.removeEntry(f.name);
                } catch (e: any) {
                  if (e?.name !== 'NotFoundError') throw e;
                }
              }
              done = true;
            } catch (e: any) {
              err = String(e?.message || e);
            }
          }
          if (done) {
            const text = tf(isNativeFsEnabled() && paths.every(Boolean) ? 'rc.act.deletedTrash' : 'rc.act.deleted', { n: files.length });
            outcomes.set(id, { state: 'deleted', text });
            addLog(`${tg.title}: ${text}`);
          } else {
            const text = tf('rc.fix.failed', { msg: err });
            outcomes.set(id, { state: 'error', text });
            addLog(`${tg.title}: ${text}`);
          }
        }
      }
      if (action === 'delete') {
        // Удалённые ромы уходят из сеанса. / Deleted ROMs leave the session.
        const gone = new Set([...outcomes].filter(([, o]) => o.state === 'deleted').map(([id]) => id));
        if (gone.size) {
          romsRef.current = romsRef.current.filter((r) => !gone.has(r.id));
          setRoms(romsRef.current);
        }
      }
      setRomCheckReport((prev) =>
        prev
          ? {
              ...prev,
              results: prev.results.map((r) => {
                const o = outcomes.get(r.id);
                if (!o) return r;
                return { ...r, outcome: o, fixes: o.state === 'error' ? r.fixes : undefined, canDelete: o.state === 'deleted' ? false : r.canDelete };
              }),
            }
          : prev
      );
      const okCount = [...outcomes.values()].filter((o) => o.state !== 'error').length;
      const msg = tf('rc.act.summary', { ok: okCount, failed: outcomes.size - okCount });
      setCurrentActionText(msg);
      addLog(msg);
    } finally {
      setRomCheckActionBusy(false);
      setProgressPct(100);
    }
  };

  const handleScrapeR36SMedia = async (
    targetList: ScannedRomFile[] = romsRef.current,
    exportBatAfter = false,
    // Папка, только что найденная в этом же вызове: в state её ещё нет. / A folder found in this same call: not in state yet.
    rootOverride: any = null,
    // Типы медиа и повтор прошлых промахов (окно перед запуском). Без него — как раньше.
    // Media types and retrying past misses (the start dialog). Without it: the old behaviour.
    opts: ScrapeOptions | null = null
  ) => {
    // Ром вне хранилища: предупреждаем в журнале один раз за запуск. / A ROM outside the storage: warn once per run.
    let outsideWarned = false;
    // Без окна (автоскраппер после сортировки, редактор): типы как раньше, источники — последний выбор.
    // Without the dialog (auto-scrape after sorting, editor): old types, the last chosen sources.
    const runOpts = opts || {
      ...defaultScrapeOptions(scrapeShortVideos),
      sources: loadScrapeOptions(defaultScrapeOptions(scrapeShortVideos)).sources,
    };
    const wantVideo = runOpts.slots.includes('video');
    const wantedSlots = new Set<MediaSlot>(runOpts.slots);
    const winners = targetList.filter((r) => r.status === 'verified');
    if (winners.length === 0 || isScraping) return;

    stopRequestedRef.current = false;
    setIsScraping(true);
    setProgressPct(4);
    const startScrapeMsg = tf('app.scrape.auditing', {
      i: 0,
      total: winners.length,
      skipped: 0,
      stubs: 0,
    });
    setCurrentActionText(startScrapeMsg);
    addLog(startScrapeMsg);

    try {
      // Ромы, для которых медиа не нашлось раньше: по умолчанию не ищем их заново.
      // ROMs with no media found earlier are not searched again by default.
      // Источники этого запуска: какие включены, в каком порядке и доступны ли сейчас
      // (логин и лимит ScreenScraper, папка с готовыми медиа).
      // This run's sources: which are on, in what order, and whether they are available now.
      const ssState = await fetchSsQuota();
      const ssConfigured = ssState.configured;
      let localRoot: any = null;
      let localFolderName = '';
      try {
        const rec = await loadDirectoryHandleRecord(LOCAL_MEDIA_HANDLE_KEY);
        if (rec?.handle) {
          localFolderName = rec.libraryPathHint || rec.folderName;
          if ((await checkOrRequestHandlePermission(rec.handle, 'read', true)) === 'granted') localRoot = rec.handle;
          else addLog(t('scrape.src.localNoAccess'));
        }
      } catch {}
      const sourceStatus: SourceStatus = {
        local: localRoot ? 'ready' : 'no-folder',
        libretro: 'ready',
        screenscraper: ssStateOf(ssState),
      };
      const sourcePlan = planSources(runOpts.sources, sourceStatus);
      const sourceName = (id: ScrapeSourceId) => t(`scrape.src.${id}.name`);
      for (const sk of sourcePlan.skipped) {
        addLog(tf('scrape.src.runSkipped', { name: sourceName(sk.id), state: t(`scrape.src.state.${sk.state}`) }));
      }
      if (sourcePlan.run.length === 0) {
        const msg = t('scrape.src.nothingToRun');
        setCurrentActionText(msg);
        addLog(msg);
        return;
      }
      addLog(tf('scrape.src.runPlan', { list: sourcePlan.run.map(sourceName).join(' → ') }));
      const knownMisses = await fetchScrapeMisses();
      let skippedKnownMissCount = 0;

      // Phase 1: Smart Placeholder Audit on disk before scraping!
      const statsCache = new Map<string, FolderMediaSignatureStats>();
      const romsNeedingScrape: ScannedRomFile[] = [];
      const placeholderReasonsById = new Map<string, string>();
      // Аудит по ромам: какие слоты уже рабочие и не должны перекачиваться.
      // Per-ROM audit: which slots already work and must not be re-downloaded.
      const auditsById = new Map<string, RomMediaAuditResult>();
      // gamelist.xml каждой папки: обложки там могут называться не по имени рома.
      // Each folder's gamelist.xml: covers there may be named differently from the ROM.
      const gamelistIdxCache = new Map<any, Map<string, GamelistEntry>>();
      const gamelistIndexFor = async (dirHandle: any) => {
        let idx = gamelistIdxCache.get(dirHandle);
        if (!idx) {
          idx = new Map();
          try {
            const fh = await dirHandle.getFileHandle('gamelist.xml');
            idx = indexGamelistEntries(parseGamelistEntries(await (await fh.getFile()).text()));
          } catch {}
          gamelistIdxCache.set(dirHandle, idx);
        }
        return idx;
      };
      let skippedRealMediaCount = 0;
      let placeholderDetectedCount = 0;
      let missingMediaCount = 0;
      // Сколько из «нужно искать» без обложки, а сколько с обложкой, но без логотипа или видео.
      // Of those to search: how many lack box art, and how many have it but lack a logo or video.
      let needCoverCount = 0;

      for (let i = 0; i < winners.length; i++) {
        if (stopRequestedRef.current) break;
        const w = winners[i];
        if (skipKnownMiss(knownMisses[romManualEditKey(w)], runOpts.retryMisses, sourcePlan.run)) {
          skippedKnownMissCount++;
          continue;
        }
        const consoleDirHandle = w.targetDirHandle || w.parentHandle;

        if (consoleDirHandle) {
          const romBaseNoExt = (
            w.isMultiDisc && w.multiDiscFolderName
              ? w.multiDiscFolderName
              : w.fileName.replace(/\.[^/.]+$/, '')
          ).trim();
          const audit = await auditRomMediaOnDisk(
            await mediaHomeFor(consoleDirHandle),
            romBaseNoExt,
            w.cleanTitle,
            wantVideo,
            statsCache
          );
          // Медиа, на которое ссылается gamelist.xml, тоже считается рабочим.
          // Media referenced by gamelist.xml also counts as working.
          const glEntry = findGamelistEntry(
            await gamelistIndexFor(consoleDirHandle),
            w.isMultiDisc && w.m3uFileName ? w.m3uFileName : w.fileName
          );
          if (glEntry) {
            const imgRef = glEntry.fields.image || glEntry.fields.thumbnail;
            if (audit.image.status !== 'valid' && imgRef && (await relativeFileExists(consoleDirHandle, imgRef))) {
              audit.image = { status: 'valid', reason: 'gamelist.xml', fileName: unescapeXml(imgRef) };
            }
            const mqRef = glEntry.fields.marquee;
            if (audit.marquee.status !== 'valid' && mqRef && (await relativeFileExists(consoleDirHandle, mqRef))) {
              audit.marquee = { status: 'valid', reason: 'gamelist.xml', fileName: unescapeXml(mqRef) };
            }
            const vRef = glEntry.fields.video;
            if (audit.video.status !== 'valid' && vRef && (await relativeFileExists(consoleDirHandle, vRef))) {
              audit.video = { status: 'valid', reason: 'gamelist.xml', fileName: unescapeXml(vRef) };
            }
          }
          // «Всё на месте» — по выбранным типам медиа. / "All present" by the chosen media types.
          audit.isFullyValid = !needsScrape(audit, runOpts.slots);
          auditsById.set(w.id, audit);
          if (audit.isFullyValid) {
            skippedRealMediaCount++;
            // «Искать варианты лучше»: ром с рабочими картинками тоже ищем (utils/mediaVersions.ts).
            // "Look for better versions": a ROM with working images is searched too.
            if (runOpts.compareExisting) romsNeedingScrape.push(w);
            continue;
          }
          if (audit.image.status === 'placeholder' || audit.video.status === 'placeholder') {
            placeholderDetectedCount++;
          } else {
            missingMediaCount++;
          }
          placeholderReasonsById.set(w.id, audit.summaryReason);
          if (audit.image.status !== 'valid') needCoverCount++;
          romsNeedingScrape.push(w);
        } else {
          // URL-only session check: treat known tiny/dead URLs as needing scrape
          if (
            w.scrapedBoxArtUrl &&
            !isDeadOrLocalBlobUrl(w.scrapedBoxArtUrl) &&
            (!wantVideo || w.scrapedVideoUrl)
          ) {
            skippedRealMediaCount++;
          } else {
            missingMediaCount++;
            romsNeedingScrape.push(w);
          }
        }

        if (i % 15 === 0 || i === winners.length - 1) {
          setProgressPct(Math.max(5, Math.round(((i + 1) / winners.length) * 30)));
          setCurrentActionText(
            tf('app.scrape.auditing', {
              i: i + 1,
              total: winners.length,
              skipped: skippedRealMediaCount,
              stubs: placeholderDetectedCount,
            })
          );
        }
      }

      addLog(
        tf('app.scrape.auditSummary', {
          skipped: skippedRealMediaCount,
          stubs: placeholderDetectedCount,
          missing: missingMediaCount,
        })
      );
      if (skippedKnownMissCount > 0) addLog(tf('scrape.skippedKnownMisses', { count: skippedKnownMissCount }));
      if (romsNeedingScrape.length > 0) {
        addLog(
          tf('scrape.write.toSearch', {
            count: romsNeedingScrape.length,
            noCover: needCoverCount,
            hasCover: romsNeedingScrape.length - needCoverCount,
          })
        );
      }

      // Папка готовых медиа: кроме обложки, скриншота, логотипа и видео переносим фоны, карты,
      // мануалы, 3D-коробки, картриджи, steamgrid… (тот же код, что у мастера). Идёт для всех
      // ромов, даже если основные картинки уже есть. Патчи, читы, сейвы — «Разбор доп. файлов».
      // The ready-made media folder: besides the 4 core slots, fan art, maps, manuals, 3D boxes,
      // cartridges, steamgrid… are carried too (the wizard's code), for every ROM.
      if (localRoot && sourcePlan.run.includes('local') && !stopRequestedRef.current) {
        const extraKinds = new Set(EXTRA_MEDIA_KINDS);
        const extraIdx = new Map<string, ExtraMediaIndex | null>();
        let extraFiles = 0;
        let extraGames = 0;
        let extraSkipped = 0;
        for (let i = 0; i < winners.length; i++) {
          if (stopRequestedRef.current) break;
          const w = winners[i];
          const consoleDir = w.targetDirHandle || w.parentHandle;
          if (!consoleDir) continue;
          const meta = CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.nes;
          const names = [consoleDir?.name || '', w.consoleCode, meta.libretroSystem || ''].filter(Boolean);
          const key = names.join('|').toLowerCase();
          if (!extraIdx.has(key)) {
            let ex: ExtraMediaIndex | null = null;
            try {
              const dir = await findConsoleDir(localRoot, names);
              if (dir) ex = await buildExtraMediaIndex(dir, extraKinds, () => stopRequestedRef.current);
            } catch {}
            extraIdx.set(key, ex);
          }
          const ex = extraIdx.get(key);
          if (!ex || ex.files === 0) continue;
          const romStem = (
            w.isMultiDisc && w.multiDiscFolderName ? w.multiDiscFolderName : w.fileName.replace(/\.[^/.]+$/, '')
          ).trim();
          try {
            const res = await carryExtraMedia(ex, romStem, w.cleanTitle, await mediaHomeFor(consoleDir, { create: true }), romStem);
            extraSkipped += res.skipped;
            if (res.copied > 0) {
              extraFiles += res.copied;
              extraGames++;
            }
          } catch {}
          if (i % 50 === 0) setCurrentActionText(tf('scrape.src.localExtras', { folder: localFolderName, i: i + 1, total: winners.length }));
        }
        addLog(tf('scrape.src.localExtrasDone', { files: extraFiles, games: extraGames, same: extraSkipped }));
        addLog(t('scrape.src.localExtrasHint'));
      }

      if (romsNeedingScrape.length === 0) {
        const allOkMsg = tf('app.scrape.allOk', { count: skippedRealMediaCount });
        setCurrentActionText(allOkMsg);
        addLog(allOkMsg);
        return;
      }

      const payload = romsNeedingScrape.map((w) => {
        const meta = CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.nes;
        return {
          id: w.id,
          cleanTitle: w.cleanTitle,
          // Имя файла: после переименования по DAT совпадает с именем картинки Libretro.
          // File name: after a DAT rename it equals the Libretro image name.
          fileName: w.isMultiDisc ? w.multiDiscFolderName || w.m3uFileName || w.fileName : w.fileName,
          comparisonKey: w.comparisonKey,
          region: w.region,
          libretroSystem: meta.libretroSystem,
          archiveVideoId: meta.archiveVideoId,
        };
      });

      const matchMap = new Map<string, any>();
      // Результат источника: найденное заменяет промах, промах — только прежний промах
      // (причина берётся от последнего источника, который пробовали).
      // A source's result: a hit replaces a miss; a miss only replaces an earlier miss.
      const mergeSourceResult = (res: any) => {
        const prev = matchMap.get(res.id);
        if (isScrapeMatched(res) || !prev) {
          matchMap.set(res.id, res);
          return;
        }
        if (isScrapeMatched(prev)) return;
        // Номерное имя оставляем причиной «нет имени»: переименование по DAT ещё может помочь.
        // A numbered name stays "no title": a DAT rename can still help.
        if (missReasonOf(prev) !== 'no-title' && res.reasonCode !== 'ss-auth' && res.reasonCode !== 'ss-limit') {
          matchMap.set(res.id, { ...prev, reason: res.reason, reasonCode: res.reasonCode });
        }
      };
      const pendingRoms = () => romsNeedingScrape.filter((w) => !isScrapeMatched(matchMap.get(w.id)));
      const payloadById = new Map(payload.map((p) => [p.id, p] as const));

      const report: ScrapeReport = emptyScrapeReport(ssConfigured);
      report.looked = romsNeedingScrape.length;

      // Готовые медиа: индекс папки консоли строим один раз за запуск.
      // Ready-made media: each console folder is indexed once per run.
      const localIndexCache = new Map<string, LocalConsoleIndex | null>();
      const runLocal = async (list: ScannedRomFile[]) => {
        addLog(tf('scrape.src.localStart', { folder: localFolderName, count: list.length }));
        let found = 0;
        // Нашлись файлы, но только тех типов, что у рома уже есть: идём к следующему источнику.
        // Files found, but only of types the ROM already has: go on to the next source.
        let foundNothingNew = 0;
        for (let i = 0; i < list.length; i++) {
          if (stopRequestedRef.current) break;
          const w = list[i];
          const consoleDir = w.targetDirHandle || w.parentHandle;
          const meta = CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.nes;
          const names = [consoleDir?.name || '', w.consoleCode, meta.libretroSystem || ''].filter(Boolean);
          const cacheKey = names.join('|').toLowerCase();
          if (!localIndexCache.has(cacheKey)) {
            let idx: LocalConsoleIndex | null = null;
            try {
              const dir = await findConsoleDir(localRoot, names);
              if (dir) idx = await buildLocalConsoleIndex(dir, (n) => buildComparisonKey(extractCleanTitle(n)));
            } catch {}
            if (!idx) addLog(tf('scrape.src.localNoConsole', { folder: localFolderName, console: names[0] }));
            localIndexCache.set(cacheKey, idx);
          }
          const idx = localIndexCache.get(cacheKey);
          const romStem = (
            w.isMultiDisc && w.multiDiscFolderName ? w.multiDiscFolderName : w.fileName.replace(/\.[^/.]+$/, '')
          ).trim();
          const hit: LocalSlots | null = idx
            ? lookupLocalMedia(idx, romStem, w.cleanTitle, (n) => buildComparisonKey(extractCleanTitle(n)))
            : null;
          const usable = usefulSlots(
            neededSlots(slotsToDownload(auditsById.get(w.id) || null, wantVideo), wantedSlots),
            hit
          );
          if (hit && usable.length === 0) foundNothingNew++;
          if (hit && usable.length > 0) {
            found++;
            mergeSourceResult({
              id: w.id,
              matched: true,
              matchedCanonicalTitle: w.cleanTitle,
              titleSource: 'local',
              localFiles: hit,
            });
          } else {
            mergeSourceResult({
              id: w.id,
              matched: false,
              reasonCode: idx ? 'not-in-db' : 'no-system',
              reason: hit ? t('scrape.src.localNothingNew') : t('scrape.src.local.name'),
            });
          }
          if (i % 25 === 0) setCurrentActionText(tf('scrape.src.localStart', { folder: localFolderName, count: list.length - i }));
        }
        addLog(tf('scrape.src.localFound', { count: found }));
        if (foundNothingNew > 0) addLog(tf('scrape.src.localFoundNothingNew', { count: foundNothingNew }));
      };

      const runLibretro = async (list: ScannedRomFile[]) => {
        const resp = await fetch('/api/r36s/scrape-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: list.map((w) => payloadById.get(w.id)).filter(Boolean) }),
        });
        const data = await resp.json();
        for (const res of data.results || []) mergeSourceResult(res);
      };

      const runScreenScraper = async (ssMisses: ScannedRomFile[]) => {
        if (ssMisses.length > 0 && !stopRequestedRef.current) {
          addLog(tf('app.scrape.ssStart', { count: ssMisses.length }));
          const chunk = 5;
          for (let i = 0; i < ssMisses.length; i += chunk) {
            if (stopRequestedRef.current) break;
            setCurrentActionText(tf('app.scrape.ssLooking', { i: Math.min(i + chunk, ssMisses.length), total: ssMisses.length }));
            const items = ssMisses.slice(i, i + chunk).map((w) =>
              screenScraperItem(w, (CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.nes).libretroSystem)
            );
            let out: any = null;
            try {
              out = await (
                await fetch('/api/screenscraper/lookup', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ items }),
                })
              ).json();
            } catch {
              break;
            }
            for (const res of out?.results || []) mergeSourceResult(res);
            setProgressPct(30 + Math.round(((i + chunk) / ssMisses.length) * 20));
            if (out?.stop === 'ss-auth' || out?.stop === 'ss-limit') {
              report.ssStopped = out.stop;
              addLog(t(out.stop === 'ss-auth' ? 'app.scrape.ssStopAuth' : 'app.scrape.ssStopLimit'));
              break;
            }
          }
        }
      };

      for (const src of sourcePlan.run) {
        if (stopRequestedRef.current) break;
        const list = pendingRoms();
        if (list.length === 0) break;
        try {
          if (src === 'local') await runLocal(list);
          else if (src === 'libretro') await runLibretro(list);
          else await runScreenScraper(list);
        } catch (err) {
          addLog(`${sourceName(src)}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      const nextRoms = [...targetList];
      let downloadedMediaCount = 0;
      // Версии медиа: манифест каждой папки консоли читаем один раз и пишем в конце.
      // Media versions: each console folder's manifest is read once and written at the end.
      const versionManifests = new Map<any, MediaVersionsManifest>();
      const manifestFor = async (dir: any) => {
        let mf = versionManifests.get(dir);
        if (!mf) {
          mf = await loadMediaVersionsManifest(dir);
          versionManifests.set(dir, mf);
        }
        return mf;
      };
      const versionStats = { added: 0, replaced: 0 };
      const writeStats = emptyWriteStats();
      // Учёт «медиа нет» для следующих запусков. / "No media" record for the next runs.
      const missSet: Record<string, ScrapeMiss> = {};
      const missClear: string[] = [];

      // Счётчик — пройденные ромы, а не скачанные: раньше «[2/117]» стояло до конца, если медиа
      // нашлось у двух ромов, и выглядело как зависание. / The counter counts processed ROMs, not
      // downloaded ones: "[2/117]" used to stay to the end when only two ROMs got media.
      let processedCount = 0;
      const scrapeTotal = Math.max(1, nextRoms.filter((x) => matchMap.has(x.id)).length);
      // Ошибки записи по ромам — в журнал (первые 20), а не только числом в итоге.
      // Per-ROM write errors go to the journal (first 20), not only as a number in the summary.
      let failedRomLogs = 0;
      const MAX_FAILED_ROM_LOGS = 20;

      for (let i = 0; i < nextRoms.length; i++) {
        if (stopRequestedRef.current) break;
        const r = nextRoms[i];
        const m = matchMap.get(r.id);
        if (!m) continue;
        processedCount++;
        setCurrentActionText(
          tf('app.scrape.downloading', {
            i: processedCount,
            total: scrapeTotal,
            title: r.cleanTitle,
          })
        );

        const titleMatched = isScrapeMatched(m);
        // Название, заданное вручную в редакторе, скраппер не меняет. / The scraper keeps a title set in the editor.
        const officialTitle =
          getManualEdit(romManualEditKey(r))?.title || (titleMatched ? m.matchedCanonicalTitle : r.cleanTitle);
        const newCanonicalName = computeCanonicalNameForRom({ ...r, cleanTitle: officialTitle });
        const auditReason = placeholderReasonsById.get(r.id);

        // Качаем только слоты без рабочего файла и только для найденного названия.
        // Файл пишется лишь после проверки скачанного (saveRemoteMediaToHandle), так что
        // рабочее медиа не затирается, если замена не скачалась.
        // Download only slots without a working file, and only for a matched title.
        // A file is written only after the download is verified, so working media is never
        // overwritten by a failed replacement.
        const consoleDirHandle = r.targetDirHandle || r.parentHandle;
        const activeRoot = rootOverride || rootDirHandle || sdTargetDirHandle || libraryDirHandle;
        const hasDisk = Boolean(activeRoot && consoleDirHandle);
        const saved: Partial<Record<MediaSlot, boolean>> | null = hasDisk ? {} : null;
        let romVersionsAdded = 0;
        // Ядро путей: куда писать медиа этого рома. null — ром вне roms/ единой папки (старое место):
        // туда не пишем, иначе медиа уезжает обратно в старую базу.
        // Path core: where this ROM's media goes. null: the ROM is outside the single-folder roms/
        // (an old location); nothing is written there, or media would go back into the old library.
        const mediaOut = hasDisk && titleMatched ? await mediaWriteDirFor(consoleDirHandle) : null;
        if (hasDisk && titleMatched && !mediaOut && !outsideWarned) {
          outsideWarned = true;
          addLog(tf('core.media.outsideLog', { name: r.fileName, dir: consoleDirHandle?.name || '' }));
        }
        if (hasDisk && titleMatched && saved && mediaOut) {
          const slotAudit = auditsById.get(r.id) || null;
          const toDownload = slotsToDownload(slotAudit, wantVideo);
          // «Искать варианты лучше»: картинки ищем и для слотов с рабочим файлом (идут в версии).
          // "Look for better versions": images are fetched for slots with a working file too.
          if (runOpts.compareExisting) for (const sl of VERSION_SLOTS) toDownload.add(sl);
          const slots = neededSlots(toDownload, wantedSlots);
          const results: Partial<Record<MediaSlot, 'ok' | WriteFail>> = {};
          const romBaseNoExt = (
            r.isMultiDisc && r.multiDiscFolderName
              ? r.multiDiscFolderName
              : r.fileName.replace(/\.[^/.]+$/, '')
          ).trim();
          const dirFor = async (name: string) => {
            try {
              return await mediaOut.getDirectoryHandle(name, { create: true });
            } catch {
              return null;
            }
          };
          const jobs: Array<[MediaSlot, string | undefined, string, string, 'image' | 'video']> = [
            ['image', m.boxArtUrl, 'images', `${romBaseNoExt}-image.png`, 'image'],
            ['thumb', m.snapUrl, 'images', `${romBaseNoExt}-thumb.png`, 'image'],
            ['marquee', m.marqueeUrl, 'marquees', `${romBaseNoExt}-marquee.png`, 'image'],
            ['video', m.videoUrl, 'videos', `${romBaseNoExt}-video.mp4`, 'video'],
          ];
          const localFiles: LocalSlots | undefined = m.localFiles;
          const romCtx: MediaRomContext = {
            consoleCode: r.consoleCode,
            system: (CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.nes).libretroSystem,
            region: r.region,
            cleanTitle: officialTitle,
            fileStem: romBaseNoExt,
          };
          for (const [slot, url, folder, fileName, kind] of jobs) {
            const local = localFiles?.[slot];
            if ((!url && !local) || !slots.has(slot)) continue;
            // Картинки идут через версии: рабочая не затирается, найденная хранится как V2, V3…
            // Images go through versions: a working one is kept, a new find is stored as V2, V3…
            if (slot !== 'video') {
              const vslot = slot as VersionSlot;
              let buf: ArrayBuffer | null = null;
              try {
                if (local) {
                  // Ссылки-симлинки libretro-thumbnails проходятся до настоящей картинки.
                  // libretro-thumbnails symlink stubs are followed to the real image.
                  const read = await readLocalMedia(local);
                  if (read.viaLink && read.status === 'ok') writeStats.viaLink++;
                  if (read.status !== 'ok' || !read.buf) {
                    results[slot] = 'link-broken';
                    continue;
                  }
                  buf = read.buf;
                } else if (url) {
                  const resp = await fetch(mediaFetchUrl(url));
                  buf = resp.ok ? await resp.arrayBuffer() : null;
                }
              } catch {
                buf = null;
              }
              if (!buf) {
                results[slot] = 'io-error';
                continue;
              }
              if (!isFetchedMediaPayloadValid(buf, 'image', slot === 'thumb' ? MIN_SCREENSHOT_BYTES : undefined)) {
                results[slot] = 'rejected';
                continue;
              }
              const fromUrl = local ? undefined : url;
              const source: VersionSource =
                m.titleSource === 'local'
                  ? 'local'
                  : m.titleSource === 'screenscraper'
                  ? 'screenscraper'
                  : m.titleSource === 'libretro-fuzzy'
                  ? 'libretro-fuzzy'
                  : 'libretro';
              const primaryValid =
                (slot === 'marquee' ? slotAudit?.marquee.status : slotAudit?.image.status) === 'valid';
              try {
                const mediaDirHandle = mediaOut;
                const mf = await manifestFor(mediaDirHandle);
                const res = await offerMediaVersion(
                  mediaDirHandle,
                  mf,
                  romBaseNoExt,
                  vslot,
                  buf,
                  {
                    source,
                    system:
                      source === 'local' || source === 'screenscraper' ? romCtx.system : systemFromMediaUrl(fromUrl),
                    matchedName: local
                      ? local.path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '')
                      : source === 'screenscraper'
                      ? m.matchedCanonicalTitle
                      : nameFromMediaUrl(fromUrl),
                  },
                  romCtx,
                  { primaryValid }
                );
                if (res.added) {
                  versionStats.added++;
                  romVersionsAdded++;
                }
                if (res.replaced) versionStats.replaced++;
                if (res.active) saved[slot] = true;
                results[slot] = res.active || res.added || res.duplicate ? 'ok' : 'rejected';
              } catch {
                results[slot] = 'io-error';
              }
              continue;
            }
            const dh = await dirFor(folder);
            if (!dh) {
              results[slot] = 'io-error';
              continue;
            }
            // Сюда доходит только видео: картинки ушли в версии выше. / Only video gets here: images went to versions above.
            const minBytes: number | undefined = undefined;
            if (local) {
              // Готовый файл: расширение оставляем (jpg остаётся jpg), видео — только mp4.
              // A ready-made file keeps its extension (jpg stays jpg); video: mp4 only.
              const ext = (local.path.match(/\.[^./]+$/)?.[0] || '.png').toLowerCase();
              if (kind === 'video' && ext !== '.mp4') {
                results[slot] = 'rejected';
                continue;
              }
              const res = await copyLocalMediaToHandle(local, dh, fileName.replace(/\.[^.]+$/, ext), kind, minBytes);
              if (res.viaLink && res.status === 'ok') writeStats.viaLink++;
              results[slot] = res.status;
              saved[slot] = res.status === 'ok';
            } else if (url) {
              saved[slot] = await saveRemoteMediaToHandle(url, dh, fileName, kind, minBytes);
              results[slot] = saved[slot] ? 'ok' : 'io-error';
            }
          }
          const failedSlots = (Object.keys(results) as MediaSlot[]).filter((sl) => results[sl] !== 'ok');
          if (failedSlots.length > 0) {
            failedRomLogs++;
            if (failedRomLogs <= MAX_FAILED_ROM_LOGS) {
              addLog(
                tf('scrape.write.failedRom', {
                  title: r.cleanTitle || r.fileName,
                  slots: failedSlots
                    .map((sl) => `${t(`scrape.opts.slot.${sl}`)} (${t(`scrape.write.why.${results[sl]}`)})`)
                    .join(', '),
                })
              );
            }
          }
          recordRomWrite(
            writeStats,
            slots,
            usefulSlots(slots, {
              image: localFiles?.image || m.boxArtUrl,
              thumb: localFiles?.thumb || m.snapUrl,
              marquee: localFiles?.marquee || m.marqueeUrl,
              video: localFiles?.video || m.videoUrl,
            }),
            results
          );
        }

        const savedSlots = saved ? (Object.keys(saved) as MediaSlot[]).filter((k) => saved[k]) : [];
        const gotSomething = saved ? savedSlots.length > 0 : titleMatched;
        const missKey = romManualEditKey(r);
        if (!titleMatched) {
          report.missed[missReasonOf(m)]++;
          missSet[missKey] = {
            code: missReasonOf(m),
            at: Date.now(),
            title: r.cleanTitle,
            // ScreenScraper, остановленный логином или лимитом, не считаем опробованным.
            // ScreenScraper stopped by login or quota does not count as tried.
            source: sourcePlan.run.filter((x) => !(x === 'screenscraper' && report.ssStopped)).join('+'),
          };
        } else {
          if (gotSomething && knownMisses[missKey]) missClear.push(missKey);
          if (m.titleSource === 'screenscraper') report.screenscraper++;
          else if (m.titleSource === 'local') report.local++;
          else report.libretro++;
        }
        if (gotSomething) downloadedMediaCount++;

        nextRoms[i] = {
          ...r,
          ...mergeScrapedUrls(r, m, saved),
          cleanTitle: officialTitle,
          canonicalName: newCanonicalName,
          titleSource: titleMatched
            ? m.titleSource === 'local'
              ? r.titleSource
              : m.titleSource === 'libretro-fuzzy' || m.titleSource === 'screenscraper'
              ? m.titleSource
              : 'libretro-exact'
            : r.titleSource,
          titleNote: titleMatched ? '' : m.reason || r.titleNote,
          mediaStatus: !titleMatched
            ? tf('app.scrape.notMatchedStatus', { reason: m.reason || t('title.note.onlineNoMatch') })
            : saved && !gotSomething
            ? romVersionsAdded > 0
              ? tf('mv.status.added', { count: romVersionsAdded })
              : t('app.scrape.nothingSavedStatus')
            : auditReason
            ? tf('app.scrape.reDownloadedStatus', { reason: auditReason })
            : saved
            ? tf('app.scrape.savedStatus', { slots: savedSlots.join(', ') })
            : m.videoUrl
            ? '✔ images/ + marquees/ + videos/'
            : '✔ images/ + marquees/',
        };

        setProgressPct(30 + Math.round((processedCount / scrapeTotal) * 65));
      }
      if (failedRomLogs > MAX_FAILED_ROM_LOGS) {
        addLog(tf('scrape.write.failedMore', { count: failedRomLogs - MAX_FAILED_ROM_LOGS }));
      }

      for (const [dir, mf] of versionManifests) {
        try {
          await saveMediaVersionsManifest(dir, mf);
        } catch {}
      }
      if (versionStats.added > 0 || versionStats.replaced > 0) addLog(tf('mv.log.run', versionStats));

      // Скраппер по части библиотеки (редактор): вливаем результат в полный список, иначе остальные ромы пропадут.
      // Scraping part of the library (editor): merge back into the full list, or the other ROMs would vanish.
      const partial = targetList !== romsRef.current;
      const scrapedById = new Map(nextRoms.map((r) => [r.id, r] as const));
      const allRoms = partial ? romsRef.current.map((r) => scrapedById.get(r.id) || r) : nextRoms;
      const touchedHandles = new Set<any>(
        nextRoms.map((r) => r.targetDirHandle || r.parentHandle).filter(Boolean)
      );

      const activeRoot = rootOverride || rootDirHandle || sdTargetDirHandle || libraryDirHandle;
      if (activeRoot) {
        const byConsoleHandle = new Map<any, ScannedRomFile[]>();
        for (const r of allRoms) {
          if (r.status !== 'verified') continue;
          const h = r.targetDirHandle || r.parentHandle;
          if (!h || !touchedHandles.has(h)) continue;
          const arr = byConsoleHandle.get(h) || [];
          arr.push(r);
          byConsoleHandle.set(h, arr);
        }
        for (const [cHandle, cRoms] of byConsoleHandle.entries()) {
          await writeGamelistXmlToHandle(cHandle, cRoms);
        }
      }

      await saveScrapeMisses(missSet, missClear);

      romsRef.current = allRoms;
      setRoms(allRoms);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      addLog(
        tf('app.scrape.doneLog', {
          skipped: skippedRealMediaCount,
          downloaded: downloadedMediaCount,
        })
      );
      // Отчёт по причинам и подсказка следующего шага (кнопки — в блоке «Итог последнего скраппера»).
      // Report by reason and next-step hints (buttons are in the "Last scraper run" card).
      addLog(tf('app.scrape.reportFound', { libretro: report.libretro, ss: report.screenscraper }));
      if (report.local > 0) addLog(tf('scrape.src.reportLocal', { count: report.local }));
      // «Найдено» — это совпавшее название, а не записанный файл. Показываем разницу и причины.
      // "Found" is a matched title, not a written file. Show the gap and its reasons.
      const ws = writeStats;
      if (ws.written + ws.nothingNew + ws.failed > 0) {
        addLog(tf('scrape.write.summary', { written: ws.written, nothingNew: ws.nothingNew, failed: ws.failed }));
        if (ws.nothingNew > 0) {
          const lacked = (['image', 'marquee', 'video'] as MediaSlot[])
            .filter((sl) => ws.nothingNewLacked[sl] > 0)
            .map((sl) => `${t(`scrape.opts.slot.${sl}`)} — ${ws.nothingNewLacked[sl]}`)
            .join(', ');
          addLog(tf('scrape.write.nothingNew', { count: ws.nothingNew, lacked }));
        }
        if (ws.failed > 0) {
          addLog(
            tf('scrape.write.failed', {
              count: ws.failed,
              link: ws.failedBy['link-broken'],
              rejected: ws.failedBy.rejected,
              io: ws.failedBy['io-error'],
            })
          );
        }
        if (ws.viaLink > 0) addLog(tf('scrape.write.viaLink', { count: ws.viaLink }));
      }
      const missedTotal = totalMissed(report);
      if (missedTotal > 0) {
        addLog(
          tf('app.scrape.reportMissed', {
            total: missedTotal,
            noTitle: report.missed['no-title'],
            notInDb: report.missed['not-in-db'],
            network: report.missed.network,
            noSystem: report.missed['no-system'],
          })
        );
      }
      for (const step of nextScrapeSteps(report)) {
        if (step === 'rename') addLog(tf('app.scrape.hintRename', { count: report.missed['no-title'] }));
        else if (step === 'setup-screenscraper') addLog(t('app.scrape.hintSetupSs'));
        else if (step === 'retry') addLog(tf('app.scrape.hintRetry', { count: report.missed.network }));
      }
      setScrapeReport(report);

      if (exportBatAfter) {
        generateWindowsCatalogBatScript(nextRoms);
      }
    } catch (err) {
      addLog(tf('app.scrape.errLog', { err: String(err) }));
    } finally {
      setIsScraping(false);
      setProgressPct(100);
    }
  };

  // Копия готового файла из папки другой программы (источник «Готовые медиа»).
  // Copy a ready-made file from another program's folder (the "ready-made media" source).
  // Копия готового файла. Ссылки-симлинки из git-клона libretro-thumbnails проходим до настоящей картинки.
  // Copy a ready-made file. Symlink stubs from a libretro-thumbnails git clone are followed to the real image.
  const copyLocalMediaToHandle = async (
    src: LocalMediaEntry,
    dirHandle: any,
    fileName: string,
    kind: 'image' | 'video' = 'image',
    minImageBytes?: number
  ): Promise<{ status: 'ok' | WriteFail; viaLink: boolean }> => {
    let viaLink = false;
    try {
      const read = await readLocalMedia(src);
      viaLink = read.viaLink;
      if (read.status !== 'ok' || !read.buf) return { status: 'link-broken', viaLink };
      if (!isFetchedMediaPayloadValid(read.buf, kind, minImageBytes)) return { status: 'rejected', viaLink };
      const fh = await dirHandle.getFileHandle(fileName, { create: true });
      const writable = await fh.createWritable();
      await writable.write(read.buf);
      await writable.close();
      return { status: 'ok', viaLink };
    } catch {
      return { status: 'io-error', viaLink };
    }
  };

  const saveRemoteMediaToHandle = async (
    remoteUrl: string,
    dirHandle: any,
    fileName: string,
    kind: 'image' | 'video' = 'image',
    minImageBytes?: number
  ): Promise<boolean> => {
    if (!remoteUrl) return false;
    try {
      const resp = await fetch(mediaFetchUrl(remoteUrl));
      if (!resp.ok) return false;
      const buf = await resp.arrayBuffer();
      if (!isFetchedMediaPayloadValid(buf, kind, minImageBytes)) {
        return false; // Reject remote HTTP 1.5KB placeholder stub!
      }
      const fh = await dirHandle.getFileHandle(fileName, { create: true });
      const writable = await fh.createWritable();
      await writable.write(buf);
      await writable.close();
      return true;
    } catch {
      return false;
    }
  };

  // =========================================================================
  // ONLINE RENAME WITH CONSTRUCTOR + SD TARGET PICKER + MASS OPERATIONS
  // =========================================================================
  // Системы Libretro всех ромов библиотеки и текущего скана — для кнопки «Скачать DAT».
  // Libretro systems of all library and scanned ROMs — for the "Download DATs" button.
  const datSystems = useMemo(() => {
    const codes = new Set<string>();
    for (const r of roms) codes.add(r.consoleCode);
    for (const rec of dbState.records || []) if (rec?.consoleCode) codes.add(rec.consoleCode);
    return Array.from(
      new Set(Array.from(codes).map((c) => CONSOLE_CATALOG[c]?.libretroSystem).filter(Boolean) as string[])
    );
  }, [roms, dbState.records]);

  // Переименование многодисковой игры на месте: каждый диск (с .cue/.bin-дорожками) получает
  // имя «<Название> (Регион) (Disc N)», плейлист .m3u, который ссылался на старые имена,
  // переписывается под новые. Папку игры не переносим.
  // In-place rename of a multi-disc game: each disc (with its .cue/.bin tracks) gets
  // "<Title> (Region) (Disc N)", and the .m3u that listed the old names is rewritten.
  // The game folder is not moved.
  const renameMultiDiscInPlace = async (
    orig: ScannedRomFile,
    next: ScannedRomFile
  ): Promise<{ rom: ScannedRomFile; renamedDiscs: number }> => {
    const oldDiscs = orig.discs || [];
    const nextDiscs = next.discs || [];
    const parent = oldDiscs[0]?.parentHandle;
    let renamedDiscs = 0;
    const doneDiscs: ScannedRomFile[] = [];
    for (let i = 0; i < oldDiscs.length; i++) {
      const d = oldDiscs[i];
      const target = (nextDiscs[i]?.canonicalName || d.fileName).replace(/[<>:"/\\|?*]/g, '_').trim();
      if (d.parentHandle && d.fileObj && target && target.toLowerCase() !== d.fileName.toLowerCase()) {
        await writeRomWithCompanionsToDir(d, d.parentHandle, target, true);
        renamedDiscs++;
      }
      const slash = d.relativePath.lastIndexOf('/');
      doneDiscs.push({
        ...(nextDiscs[i] || d),
        fileName: target,
        canonicalName: target,
        relativePath: slash >= 0 ? `${d.relativePath.slice(0, slash)}/${target}` : target,
      });
    }

    // Старый .m3u ищем по содержимому: его имя после скана не известно.
    // The old .m3u is found by content: its name is not known after a scan.
    const newM3u = (next.m3uFileName || '').replace(/[<>:"/\\|?*]/g, '_').trim();
    if (parent && newM3u && renamedDiscs > 0) {
      const oldNames = new Set(oldDiscs.map((d) => d.fileName.toLowerCase()));
      const oldM3us: string[] = [];
      try {
        for await (const [name, h] of parent.entries()) {
          if (h.kind !== 'file' || !/\.m3u$/i.test(name)) continue;
          const text = await (await h.getFile()).text();
          if (text.split(/\r?\n/).some((l: string) => oldNames.has(l.trim().split(/[\\/]/).pop()?.toLowerCase() || ''))) {
            oldM3us.push(name);
          }
        }
      } catch {
        // каталог не перечисляется — просто не переписываем m3u / cannot list the folder
      }
      if (oldM3us.length > 0) {
        const fh = await parent.getFileHandle(newM3u, { create: true });
        const w = await fh.createWritable();
        await w.write(generateM3uPlaylistText(doneDiscs.map((d) => d.fileName)));
        await w.close();
        for (const old of oldM3us) {
          if (old.toLowerCase() === newM3u.toLowerCase()) continue;
          try {
            await parent.removeEntry(old);
          } catch {
            // ignore
          }
          const oldStem = old.replace(/\.[^/.]+$/, '');
          const newStem = newM3u.replace(/\.[^/.]+$/, '');
          await renameMediaAndSavesForRom(parent, parent, oldStem, newStem);
          if (orig.targetDirHandle && orig.targetDirHandle !== parent) {
            await renameMediaAndSavesForRom(orig.targetDirHandle, orig.targetDirHandle, oldStem, newStem);
          }
        }
      } else {
        // Без m3u медиа обычно названы по первому диску. / Without an m3u, media follow disc 1.
        const oldStem = oldDiscs[0].fileName.replace(/\.[^/.]+$/, '');
        const newStem = doneDiscs[0].fileName.replace(/\.[^/.]+$/, '');
        await renameMediaAndSavesForRom(parent, parent, oldStem, newStem);
      }
    }

    return {
      rom: {
        ...next,
        fileName: doneDiscs[0]?.fileName || next.fileName,
        discs: doneDiscs,
      },
      renamedDiscs,
    };
  };

  const handleOnlineRenameRoms = async (onlyIds?: string[]) => {
    const activeList = romsRef.current;
    if (activeList.length === 0 || reportBusy('rename')) return;
    const scopeIds = onlyIds ? expandScopeIds(activeList, onlyIds) : null;

    stopRequestedRef.current = false;
    setIsRenamingNumbered(true);
    setProgressPct(5);
    addLog(t('app.rename.onlineStart'));

    try {
      const targets = activeList.filter((r) => r.status === 'verified' && (!scopeIds || scopeIds.has(r.id)));
      const updated = [...activeList];
      let renamed = 0;
      const ONLINE_LOG_LIMIT = 30;
      let onlineExact = 0;
      let onlineFuzzy = 0;
      let onlineMissed = 0;

      const resolvedTitles = new Map<
        string,
        { title: string; source: TitleSource; region?: string; revision?: string; note?: string }
      >();
      const unresolvedReasons = new Map<string, string>();

      // 1. Сверка по хешу с DAT No-Intro / Redump — основной источник названия.
      // 1. Hash match against No-Intro / Redump DATs — the primary title source.
      let datHits = 0;
      const datMisses = new Map<string, string>();
      // Уточнённый статус хака по хешу. / Hack status refined by hash.
      const datMods = new Map<string, RomModInfo>();
      // 0. Для консолей без DAT — скачать DAT No-Intro / Redump из libretro-database.
      // Без DAT ромы с номерами и «кракозябрами» вместо имён не опознать: искать по имени нечего.
      // 0. Consoles without a DAT get No-Intro / Redump DATs from libretro-database.
      // Without a DAT, numbered and garbled names cannot be identified: there is no name to search.
      const neededSystems = Array.from(
        new Set(
          targets
            .map((r) => (CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.nes).libretroSystem)
            .filter((sys) => sys && !libretroDatUnsupportedRef.current.has(sys))
        )
      );
      try {
        const missing = systemsWithoutDat(await fetchDatStatus(), neededSystems);
        if (missing.length > 0) {
          const fetchingMsg = tf('app.rename.datFetching', { systems: missing.join(', ') });
          setCurrentActionText(fetchingMsg);
          addLog(fetchingMsg);
          const res = await fetchLibretroDats(missing);
          const failedNames: string[] = [];
          for (const f of res.failed) {
            // Без набора — системы нет в libretro-database, больше не спрашиваем.
            // No set means the system is not in libretro-database; do not ask again.
            if (!f.set) libretroDatUnsupportedRef.current.add(f.system);
            else failedNames.push(`${f.system} (${f.reason || '?'})`);
          }
          addLog(
            tf('app.rename.datFetched', {
              count: res.fetched.length,
              games: res.fetched.reduce((n, f) => n + (f.games || 0), 0),
              failed: failedNames.join(', ') || '—',
            })
          );
        }
      } catch (err) {
        addLog(tf('app.rename.datFetchErr', { err: String(err) }));
      }

      setCurrentActionText(t('app.rename.datStart'));
      const datResults = await lookupTitlesByHash(
        targets.map((r) => ({
          id: r.id,
          fileName: r.fileName,
          extension: r.extension,
          consoleCode: r.consoleCode,
          system: (CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.nes).libretroSystem,
          fileObj: r.fileObj,
          companionFiles: r.companionFiles,
          discs: r.discs,
        })),
        {
          shouldStop: () => stopRequestedRef.current,
          onProgress: (done, total, name) => {
            if (done % 10 === 0 || done === total) {
              setCurrentActionText(tf('app.rename.datHashing', { i: done, total, name }));
              setProgressPct(5 + Math.round((done / Math.max(1, total)) * 15));
            }
          },
        }
      );
      if (!datResults) {
        addLog(t('app.rename.datNone'));
      } else {
        for (const r of targets) {
          const m = datResults.get(r.id);
          if (m && r.mod) {
            // Хеш не врёт: совпал с чистым оригиналом — не хак; не нашёлся — ром изменён.
            // The hash is the truth: a clean original match means not a hack; no match means modified.
            // «Не найдено» засчитываем, только если DAT для системы был и хеш в нём не нашёлся.
            // Count a miss only when a DAT for the system was loaded and the hash was not in it.
            const realMiss = !m.matched && /hash not found/i.test(m.reason || '');
            const refined = refineModWithDat(r.mod, m.matched || realMiss ? m : null);
            if (refined !== r.mod) datMods.set(r.id, refined);
          }
          if (m?.matched && m.name) {
            const d = titleFromDatMatch(m, r.isRussian);
            if ((d.title.match(/[a-zA-Zа-яА-ЯёЁ0-9]/g) || []).length < 1) continue;
            resolvedTitles.set(r.id, {
              title: d.title,
              source: d.source,
              region: d.region,
              revision: d.revision,
              note: m.badDump ? t('title.note.datBadDump') : '',
            });
            datHits++;
          } else if (m?.reason) {
            datMisses.set(r.id, m.reason);
          }
        }
        addLog(tf('app.rename.datSummary', { found: datHits, total: targets.length }));
      }

      // 2. Остальное — поиск по названию в индексе Libretro, пачками по 120.
      // 2. The rest — title search in the Libretro index, in chunks of 120.
      // Нечитаемое название (номер, «кракозябры») по имени не ищем: нечёткий поиск по мусору
      // даёт чужую игру. Такие ромы опознаются только по хешу (DAT).
      // Unreadable titles (numbers, mojibake) are not searched by name: a fuzzy search on junk
      // returns a wrong game. Such ROMs can only be identified by hash (DAT).
      const searchTitleById = new Map<string, string>();
      for (const r of targets) {
        if (resolvedTitles.has(r.id)) continue;
        const q = [r.extractedInternalTitle, r.cleanTitle].find(
          (x) => x && isReadableTitle(extractCleanTitle(x)) && isPlausibleTitleText(extractCleanTitle(x))
        );
        if (q) searchTitleById.set(r.id, q);
        else unresolvedReasons.set(r.id, t('title.note.unreadableTitle'));
      }
      const onlineTargets = targets.filter((r) => searchTitleById.has(r.id));
      for (let start = 0; start < onlineTargets.length; start += 120) {
        if (stopRequestedRef.current) break;
        const slice = onlineTargets.slice(start, start + 120);
        try {
          const resp = await fetch('/api/r36s/scrape-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              items: slice.map((w) => {
                const meta = CONSOLE_CATALOG[w.consoleCode] || CONSOLE_CATALOG.nes;
                const q = searchTitleById.get(w.id) || w.cleanTitle;
                return {
                  id: w.id,
                  cleanTitle: q,
                  comparisonKey: q === w.cleanTitle ? w.comparisonKey : buildComparisonKey(extractCleanTitle(q)),
                  region: w.region,
                  libretroSystem: meta.libretroSystem,
                  archiveVideoId: meta.archiveVideoId,
                };
              }),
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            for (const res of data.results || []) {
              if (!res?.id) continue;
              // matched === false: сервер не нашёл название и вернул исходное — не выдаём его за найденное.
              if (res.matched !== false && res.matchedCanonicalTitle) {
                resolvedTitles.set(res.id, {
                  title: res.matchedCanonicalTitle,
                  source: res.titleSource === 'libretro-fuzzy' ? 'libretro-fuzzy' : 'libretro-exact',
                });
              } else {
                unresolvedReasons.set(res.id, res.reason || t('title.note.onlineNoMatch'));
              }
            }
          } else {
            const reason = tf('title.note.onlineHttpErr', { status: resp.status });
            for (const w of slice) unresolvedReasons.set(w.id, reason);
          }
        } catch (err) {
          const reason = tf('title.note.onlineNetErr', { err: String(err) });
          for (const w of slice) unresolvedReasons.set(w.id, reason);
        }
        setProgressPct(20 + Math.round(((start + slice.length) / Math.max(1, onlineTargets.length)) * 20));
      }

      for (let i = 0; i < updated.length; i++) {
        if (stopRequestedRef.current) break;
        const r = updated[i];
        if (r.status !== 'verified') continue;

        // Название из редактора важнее найденного онлайн. / A title set in the editor beats the online match.
        const userTitle = getManualEdit(romManualEditKey(r))?.title;
        const resolved = userTitle
          ? { title: userTitle, source: r.titleSource || ('filename' as TitleSource), note: '' }
          : resolvedTitles.get(r.id);
        const bestTitle = resolved?.title || r.cleanTitle;
        const datMiss = datMisses.get(r.id);
        const onlineMiss = unresolvedReasons.get(r.id) || '';
        const unresolvedNote = resolved
          ? resolved.note || ''
          : datMiss
            ? `DAT: ${datMiss}; ${onlineMiss || t('title.note.onlineNoMatch')}`
            : onlineMiss;
        if (!resolved) {
          onlineMissed++;
          if (onlineMissed <= ONLINE_LOG_LIMIT) {
            addLog(tf('app.rename.onlineSkipLog', { file: r.fileName, reason: unresolvedNote || t('title.note.onlineNoMatch') }));
          }
        } else if (resolved.source === 'libretro-fuzzy') {
          onlineFuzzy++;
        } else if (resolved.source === 'libretro-exact') {
          onlineExact++;
        }
        const newCandidate = updateRomWithFilenameConfig(
          {
            ...r,
            mod: datMods.get(r.id) || r.mod,
            cleanTitle: bestTitle,
            titleSource: resolved ? resolved.source : r.titleSource,
            region: resolved?.region || r.region,
            revision: resolved?.region ? resolved.revision || '' : r.revision,
          },
          filenameConfigRef.current
        );
        const safeNewName = newCandidate.canonicalName.replace(/[<>:"/\\|?*]/g, '_').trim();

        // Многодисковые игры раньше пропускались целиком: FFVIII (4 диска) так и оставался «FFVIII».
        // Multi-disc games used to be skipped entirely, so FFVIII (4 discs) kept its old name.
        const isMultiSet = Boolean(r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1);
        let multiResult: ScannedRomFile | null = null;
        if (isMultiSet) {
          try {
            const res = await renameMultiDiscInPlace(r, newCandidate);
            multiResult = res.rom;
            if (res.renamedDiscs > 0) renamed++;
          } catch (err) {
            addLog(tf('app.rename.onlineSkipLog', { file: r.fileName, reason: String(err) }));
          }
        } else if (safeNewName && safeNewName.toLowerCase() !== r.fileName.toLowerCase()) {
          if (r.parentHandle && r.fileObj) {
            const oldStem = r.fileName.replace(/\.[^/.]+$/, '');
            const newStem = safeNewName.replace(/\.[^/.]+$/, '');
            await writeRomWithCompanionsToDir(r, r.parentHandle, safeNewName, true);
            await renameMediaAndSavesForRom(r.parentHandle, r.parentHandle, oldStem, newStem);
          }
          renamed++;
        }

        updated[i] = {
          ...(multiResult || newCandidate),
          fileName: isMultiSet ? multiResult?.fileName || r.fileName : safeNewName,
          canonicalName: safeNewName,
          comparisonKey: buildComparisonKey(bestTitle),
          mediaStatus: tf('app.rename.ctorStatus', { name: safeNewName }),
          titleSource: resolved ? resolved.source : r.titleSource,
          titleNote: unresolvedNote,
        };

        if (i % 15 === 0 || i === updated.length - 1) {
          setCurrentActionText(
            tf('app.rename.renaming', { i: i + 1, total: updated.length, name: safeNewName })
          );
          setProgressPct(40 + Math.round(((i + 1) / Math.max(1, updated.length)) * 55));
        }
      }

      romsRef.current = updated;
      setRoms(updated);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(updated, selectedFolderName || dbState.masterLibraryPath, true);
      if (onlineMissed > ONLINE_LOG_LIMIT) {
        addLog(tf('app.rename.skipMore', { count: onlineMissed - ONLINE_LOG_LIMIT }));
      }
      addLog(
        tf('app.rename.onlineSummary', {
          exact: onlineExact,
          fuzzy: onlineFuzzy,
          missed: onlineMissed,
        })
      );
      addLog(tf('app.rename.onlineDone', { renamed, total: targets.length }));
    } catch (err) {
      addLog(tf('app.rename.onlineErr', { err: String(err) }));
    } finally {
      setIsRenamingNumbered(false);
      setProgressPct(100);
    }
  };

  const handleSelectSdFolder = async () => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') {
      fallbackInputRef.current?.click();
      return;
    }
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
      await saveDirectoryHandle('sd_target', handle, handle.name);
      setPendingRestoreHandles((prev) => prev.filter((h) => h.key !== 'sd_target'));
      setSdTargetDirHandle(handle);
      setSdTargetFolderName(handle.name);
      setRootDirHandle(handle);
      setSelectedFolderName(handle.name);
      await handleUpdateDbState({ ...dbState, sdCardMountPath: handle.name });
      addLog(tf('app.sd.selectedLog', { name: handle.name }));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        addLog(tf('app.sd.openErr', { err: String(err) }));
      }
    }
  };

  const handleScanSdFolder = async () => {
    let activeSd = sdTargetDirHandle;
    const win = window as any;
    if (!activeSd && typeof win.showDirectoryPicker === 'function') {
      try {
        activeSd = await win.showDirectoryPicker({ mode: 'readwrite' });
        await saveDirectoryHandle('sd_target', activeSd, activeSd.name);
        setSdTargetDirHandle(activeSd);
        setSdTargetFolderName(activeSd.name);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    if (activeSd) {
      setRootDirHandle(activeSd);
      setSelectedFolderName(activeSd.name);
      await scanDirectoryHandleRecursively(activeSd, 'replace');
    } else {
      fallbackInputRef.current?.click();
    }
  };

  const handleMassDeleteRoms = async (targetIds: string[]) => {
    if (targetIds.length === 0 || reportBusy('organize')) return;
    stopRequestedRef.current = false;
    setIsOrganizing(true);
    setProgressPct(5);
    const idSet = new Set(targetIds);
    const list = romsRef.current;
    let deletedFiles = 0;

    try {
      const remaining: ScannedRomFile[] = [];
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (!idSet.has(r.id)) {
          remaining.push(r);
          continue;
        }
        setCurrentActionText(
          tf('app.mass.deleting', {
            i: deletedFiles + 1,
            total: targetIds.length,
            file: r.fileName,
          })
        );
        if (r.parentHandle) {
          try {
            await r.parentHandle.removeEntry(r.fileName);
            for (const cf of r.companionFiles || []) {
              try {
                await r.parentHandle.removeEntry(cf.name);
              } catch {}
            }
          } catch {}
        }
        deletedFiles++;
        setProgressPct(Math.max(10, Math.round((deletedFiles / targetIds.length) * 95)));
      }

      romsRef.current = remaining;
      setRoms(remaining);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(remaining, selectedFolderName || dbState.masterLibraryPath, true);
      addLog(tf('app.mass.deleteDone', { count: deletedFiles }));
    } catch (err) {
      addLog(tf('app.mass.deleteErr', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  const handleMassMoveRoms = async (targetIds: string[]) => {
    if (targetIds.length === 0 || reportBusy('organize')) return;
    const win = window as any;
    let destRoot = combineTargetDirHandle;
    if (!destRoot && typeof win.showDirectoryPicker === 'function') {
      try {
        destRoot = await win.showDirectoryPicker({ mode: 'readwrite' });
        await saveDirectoryHandle('combine_target', destRoot, destRoot.name);
        setCombineTargetDirHandle(destRoot);
        setCombineTargetFolderName(destRoot.name);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    if (!destRoot) {
      addLog(t('app.mass.pickDest'));
      return;
    }

    stopRequestedRef.current = false;
    setIsOrganizing(true);
    setProgressPct(5);
    const idSet = new Set(targetIds);
    const list = romsRef.current;
    let movedCount = 0;

    try {
      const updated = [...list];
      for (let i = 0; i < updated.length; i++) {
        if (stopRequestedRef.current) break;
        const r = updated[i];
        if (!idSet.has(r.id)) continue;

        const { dirHandle: destConsoleDir, subPath } = await resolveConsoleTargetDirHandle(destRoot, r);
        setCurrentActionText(
          tf('app.mass.moving', {
            i: movedCount + 1,
            total: targetIds.length,
            file: r.fileName,
          })
        );

        if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
          updated[i] = await writeMultiDiscSetToConsoleDir(r, destConsoleDir, subPath, true, true);
        } else if (r.fileObj && r.parentHandle) {
          const oldStem = r.fileName.replace(/\.[^/.]+$/, '');
          await writeRomWithCompanionsToDir(r, destConsoleDir, r.fileName, true);
          await renameMediaAndSavesForRom(r.parentHandle, destConsoleDir, oldStem, oldStem);
          updated[i] = {
            ...r,
            sourceSubfolder: subPath,
            relativePath: `${subPath}/${r.fileName}`,
            parentHandle: destConsoleDir,
            targetDirHandle: destConsoleDir,
          };
        }
        movedCount++;
        setProgressPct(Math.max(10, Math.round((movedCount / targetIds.length) * 95)));
      }

      romsRef.current = updated;
      setRoms(updated);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(updated, destRoot.name, true);
      addLog(tf('app.mass.moveDone', { folder: destRoot.name, count: movedCount }));
    } catch (err) {
      addLog(tf('app.mass.moveErr', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  // ---------- Действия над одним ромом (полный вид игры) / Single-ROM actions (full game view) ----------
  // Ром сеанса или, без скана, найденный по записи базы (только эта запись, сеанс не меняется).
  // The session ROM or, without a scan, the one found by the database record (only this record; the session is untouched).
  const resolveRomForRow = async (row: UnifiedGameRow): Promise<{ rom: ScannedRomFile; inSession: boolean } | null> => {
    const session = romsRef.current.find((r) => r.id === row.id);
    if (session && (session.fileObj || session.discs?.length)) return { rom: session, inSession: true };
    const root = await resolveLibraryRootWithPermission();
    if (!root) return null;
    try {
      const { roms: found } = await hydrateRomsFromDbRows(root, [row]);
      const rom = found.find((r) => r.id === row.id) || found[0];
      return rom ? { rom, inSession: false } : null;
    } finally {
      setCurrentActionText('');
      setProgressPct(100);
    }
  };

  // Файлы рома по дискам (у многодисковой игры — каждый диск). / The ROM's files per disc (each disc for multi-disc).
  const romUnits = (r: ScannedRomFile): ScannedRomFile[] =>
    r.isMultiDisc && r.discs && r.discs.length > 1 ? r.discs : [r];

  const replaceSessionRom = (id: string, next: ScannedRomFile | null) => {
    if (!romsRef.current.some((r) => r.id === id)) return;
    const updated = next
      ? romsRef.current.map((r) => (r.id === id ? next : r))
      : romsRef.current.filter((r) => r.id !== id);
    romsRef.current = updated;
    setRoms(updated);
  };

  const handleRomRenameFile = async (row: UnifiedGameRow, rawStem: string): Promise<RomRowActionResult> => {
    if (reportBusy('organize')) return { ok: false, code: 'busy' };
    const newStem = sanitizeFileStem(rawStem);
    if (!newStem) return { ok: false, code: 'renameEmpty' };
    const found = await resolveRomForRow(row);
    if (!found) return { ok: false, code: 'noFile' };
    const r = found.rom;
    if (r.isMultiDisc && r.discs && r.discs.length > 1) return { ok: false, code: 'renameMulti' };
    const dir = r.parentHandle;
    if (!dir || !r.fileName) return { ok: false, code: 'noFolder' };
    const oldStem = stemOf(r.fileName);
    const companions = (r.companionFiles || []).map((f) => f.name);
    setIsOrganizing(true);
    try {
      const res = await renameRomInDir(dir, r.fileName, companions, newStem);
      if (!res.ok || !res.newName) return res;
      const newName = res.newName;
      await renameMediaAndSavesForRom(dir, dir, oldStem, newStem);
      await renamePreparedCopies(dir, oldStem, newStem);
      let fileObj = r.fileObj;
      try {
        fileObj = await (await dir.getFileHandle(newName)).getFile();
      } catch {}
      const companionFiles: File[] = [];
      for (const c of companions) {
        try {
          companionFiles.push(await (await dir.getFileHandle(companionNewName(c, oldStem, newStem))).getFile());
        } catch {}
      }
      let cueText = r.cueText;
      if (extOf(newName) === '.cue' && fileObj) {
        try {
          cueText = await fileObj.text();
        } catch {}
      }
      const cut = Math.max(r.relativePath.lastIndexOf('/'), r.relativePath.lastIndexOf('\\'));
      const relativePath = (cut >= 0 ? r.relativePath.slice(0, cut + 1) : '') + newName;
      replaceSessionRom(r.id, {
        ...r,
        fileName: newName,
        canonicalName: newName,
        relativePath,
        fileObj,
        companionFiles: companions.length ? companionFiles : r.companionFiles,
        cueText,
      });
      addLog(`✏ ${r.fileName} → ${newName}`);
      return { ...res, rowPatch: { oldFile: newName, cleanFile: newName, relativePath } };
    } catch (e: any) {
      return { ok: false, code: 'error', params: { msg: String(e?.message || e) } };
    } finally {
      setIsOrganizing(false);
    }
  };

  // Перенос в выбранную папку: ром, дорожки, медиа, сохранения и готовые копии.
  // Move into a chosen folder: the ROM, its tracks, media, saves and prepared copies.
  const handleRomMove = async (row: UnifiedGameRow): Promise<RomRowActionResult> => {
    if (reportBusy('organize')) return { ok: false, code: 'busy' };
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') return { ok: false, code: 'noPicker' };
    let dest: any;
    try {
      dest = await win.showDirectoryPicker({ mode: 'readwrite' });
    } catch {
      return { ok: false, code: 'cancelled' };
    }
    const found = await resolveRomForRow(row);
    if (!found) return { ok: false, code: 'noFile' };
    const r = found.rom;
    setIsOrganizing(true);
    try {
      let next: ScannedRomFile;
      if (r.isMultiDisc && r.discs && r.discs.length > 1) {
        next = await writeMultiDiscSetToConsoleDir(r, dest, dest.name, true, false);
      } else {
        if (!r.fileObj || !r.parentHandle) return { ok: false, code: 'noFile' };
        if (await isSameDirHandle(r.parentHandle, dest)) return { ok: false, code: 'moveSame' };
        const stem = stemOf(r.fileName);
        await writeRomWithCompanionsToDir(r, dest, r.fileName, true);
        await renameMediaAndSavesForRom(r.parentHandle, dest, stem, stem);
        for (const c of await listPreparedCopies(r.parentHandle, [stem])) {
          try {
            const src = await r.parentHandle.getDirectoryHandle(COPIES_DIR);
            const f: File = await (await src.getFileHandle(c.name)).getFile();
            await streamWriteFileToDir(f, await dest.getDirectoryHandle(COPIES_DIR, { create: true }), c.name);
            await src.removeEntry(c.name);
          } catch {}
        }
        let fileObj = r.fileObj;
        try {
          fileObj = await (await dest.getFileHandle(r.fileName)).getFile();
        } catch {}
        next = {
          ...r,
          fileObj,
          sourceSubfolder: dest.name,
          relativePath: `${dest.name}/${r.fileName}`,
          parentHandle: dest,
          targetDirHandle: dest,
        };
      }
      replaceSessionRom(r.id, next);
      addLog(tf('app.mass.moveDone', { folder: dest.name, count: 1 }));
      return {
        ok: true,
        code: 'moved',
        params: { folder: dest.name },
        rowPatch: { relativePath: next.relativePath, oldFile: next.fileName || r.fileName },
      };
    } catch (e: any) {
      return { ok: false, code: 'error', params: { msg: String(e?.message || e) } };
    } finally {
      setIsOrganizing(false);
    }
  };

  // Удаление с диска: в своём окне — в корзину, иначе через папку. Затем ром уходит из базы.
  // Delete from disk: to the Recycle Bin in the own window, otherwise through the folder. Then the ROM leaves the database.
  const handleRomDelete = async (row: UnifiedGameRow): Promise<RomRowActionResult> => {
    if (reportBusy('organize')) return { ok: false, code: 'busy' };
    const found = await resolveRomForRow(row);
    if (!found) return { ok: false, code: 'noFile' };
    const r = found.rom;
    const toTarget = (x: ScannedRomFile): RomCheckTarget => ({
      id: x.id,
      title: x.cleanTitle || x.fileName,
      console: String(x.consoleCode || '').toLowerCase(),
      relativePath: x.relativePath,
      file: (x.fileObj as unknown as NamedBlob) || null,
      companions: x.companionFiles as unknown as NamedBlob[] | undefined,
      cueText: x.cueText,
      parentHandle: x.parentHandle,
      discs: x.isMultiDisc && x.discs && x.discs.length > 1 ? x.discs.map(toTarget) : undefined,
    });
    const files = await filesToDelete(toTarget(r));
    if (files.length === 0) return { ok: false, code: 'noFile' };
    setIsOrganizing(true);
    try {
      const paths = files.map((f) => (f.file ? nativePathOf(f.file) : null));
      let done = false;
      let trash = false;
      if (paths.every(Boolean)) {
        try {
          const resp = await fetch('/api/native/romcheck/trash', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths }),
          });
          done = resp.ok;
          trash = resp.ok;
        } catch {}
      }
      if (!done) {
        for (const f of files) {
          if (!f.dir) continue;
          try {
            await f.dir.removeEntry(f.name);
          } catch (e: any) {
            if (e?.name !== 'NotFoundError') throw e;
          }
        }
        done = true;
      }
      replaceSessionRom(r.id, null);
      addLog(`🗑 ${r.cleanTitle || r.fileName}: ${files.length}`);
      return { ok: true, code: trash ? 'deletedTrash' : 'deleted', params: { n: files.length }, removed: true };
    } catch (e: any) {
      return { ok: false, code: 'error', params: { msg: String(e?.message || e) } };
    } finally {
      setIsOrganizing(false);
    }
  };

  const handleRomReveal = async (row: UnifiedGameRow): Promise<RomActionResult> => {
    const found = await resolveRomForRow(row);
    const unit = found ? romUnits(found.rom)[0] : null;
    const path = unit?.fileObj ? nativePathOf(unit.fileObj) : null;
    if (!path) return { ok: false, code: 'revealNoPath' };
    try {
      const resp = await fetch('/api/native/romcheck/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      return resp.ok ? { ok: true, code: 'revealed' } : { ok: false, code: 'revealNoPath' };
    } catch {
      return { ok: false, code: 'revealNoPath' };
    }
  };

  // Готовые копии: без поиска файла рома, только папка по записи базы. / Prepared copies: no ROM lookup, just the folder by the record.
  const handleRomListCopies = async (row: UnifiedGameRow): Promise<PreparedCopy[] | null> => {
    const session = romsRef.current.find((r) => r.id === row.id);
    const places: Array<{ dir: any; stems: string[] }> = [];
    if (session) {
      for (const u of romUnits(session)) if (u.parentHandle && u.fileName) places.push({ dir: u.parentHandle, stems: [stemOf(u.fileName)] });
    } else {
      const loc = await resolveRowMediaDir(row).catch(() => null);
      if (!loc) return null;
      const multi = Boolean(row.discs && row.discs.length > 1);
      if (multi) {
        const parts = String(row.relativePath || '').split(/[\\/]/).filter(Boolean);
        const stems = (row.discs || []).map((d) => stemOf(d.oldFile || '')).filter(Boolean);
        try {
          places.push({ dir: await loc.dir.getDirectoryHandle(parts[parts.length - 2]), stems });
        } catch {
          places.push({ dir: loc.dir, stems });
        }
      } else {
        const fileStem = stemOf(String(row.relativePath || row.oldFile || '').split(/[\\/]/).pop() || '');
        places.push({ dir: loc.dir, stems: Array.from(new Set([fileStem, ...loc.stems].filter(Boolean))) });
      }
    }
    const out: PreparedCopy[] = [];
    for (const p of places) out.push(...(await listPreparedCopies(p.dir, p.stems)));
    return out;
  };

  const handleRomDeleteCopy = async (row: UnifiedGameRow, name: string): Promise<RomActionResult> => {
    const found = await resolveRomForRow(row);
    if (!found) return { ok: false, code: 'noFile' };
    for (const u of romUnits(found.rom)) {
      if (u.parentHandle && (await removePreparedCopy(u.parentHandle, name))) {
        addLog(`🗑 ${COPIES_DIR}/${name}`);
        return { ok: true, code: 'copyDeleted', params: { name } };
      }
    }
    return { ok: false, code: 'noFile' };
  };

  // Копия рома в формате устройства: chdman (CD → .chd) или встроенная правка картриджа.
  // A device-format copy of the ROM: chdman (CD → .chd) or the built-in cartridge fix.
  const handleRomCreateCopy = async (row: UnifiedGameRow, targetExt: string): Promise<RomActionResult> => {
    if (reportBusy('organize')) return { ok: false, code: 'busy' };
    const ext = targetExt.toLowerCase();
    if (ext === '.chd') {
      if (!isNativeDesktopHost) return { ok: false, code: 'copyNeedsApp' };
      try {
        const st = await (await fetch('/api/native/converter/status', { cache: 'no-store' })).json();
        if (!st?.chdmanAvailable) return { ok: false, code: 'copyNoChdman' };
      } catch {
        return { ok: false, code: 'copyNeedsApp' };
      }
    }
    const found = await resolveRomForRow(row);
    if (!found) return { ok: false, code: 'noFile' };
    const r = found.rom;
    const units = romUnits(r);
    setIsOrganizing(true);
    setProgressPct(2);
    try {
      let made = 0;
      let bytes = 0;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const file = u.fileObj;
        const dir = u.parentHandle;
        if (!file || !dir) continue;
        const stem = stemOf(file.name);
        setCurrentActionText(`${stem}${ext} (${i + 1}/${units.length})`);
        setProgressPct(Math.round(((i + 0.5) / units.length) * 100));
        if (ext === '.chd') {
          const copiesDir = await dir.getDirectoryHandle(COPIES_DIR, { create: true });
          const form = new FormData();
          form.append('targetExt', '.chd');
          form.append('baseName', stem);
          form.append('console', String(r.consoleCode || '').toLowerCase());
          form.append('entryFile', file, file.name);
          for (const cf of u.companionFiles || []) form.append('companionFiles', cf, cf.name);
          // Своё окно: Go кладёт CHD сразу в папку копий. / Own window: Go puts the CHD straight into the copies folder.
          const diskOut = copiesDir?.__aegisNativeFs && typeof copiesDir.path === 'string' ? copiesDir.path : '';
          if (diskOut) form.append('outDir', diskOut);
          const resp = await fetch('/api/native/converter/chd', { method: 'POST', body: form });
          if (!resp.ok) {
            const txt = (await resp.text().catch(() => '')).slice(0, 400);
            return { ok: false, code: 'error', params: { msg: txt || String(resp.status) } };
          }
          const notes = resp.headers.get('X-Converter-Notes');
          if (notes) {
            try {
              addLog(`${stem}: ${decodeURIComponent(notes)}`);
            } catch {}
          }
          if (resp.headers.get('X-Output-Mode') === 'disk') {
            await resp.json().catch(() => null);
          } else {
            const blob = await resp.blob();
            const fh = await copiesDir.getFileHandle(`${stem}.chd`, { create: true });
            const w = await fh.createWritable();
            await blob.stream().pipeTo(w);
          }
          try {
            bytes += (await (await copiesDir.getFileHandle(`${stem}.chd`)).getFile()).size || 0;
          } catch {}
          made++;
        } else {
          const rule = describeFormatConversion(r.consoleCode.toUpperCase(), extOf(file.name), ext);
          if (!(rule.conversionKind === 'builtin_binary' && rule.actionType === 'cart_header_fix')) {
            return { ok: false, code: 'copyAtBuild' };
          }
          bytes += await makeCartridgeCopy(dir, file, ext);
          made++;
        }
      }
      if (made === 0) return { ok: false, code: 'noFile' };
      const mb = (bytes / (1024 * 1024)).toFixed(1);
      addLog(`📦 ${r.cleanTitle || r.fileName}: ${COPIES_DIR}/*${ext} × ${made} (${mb} MB)`);
      return { ok: true, code: 'copyMade', params: { ext, n: made, mb } };
    } catch (e: any) {
      return { ok: false, code: 'error', params: { msg: String(e?.message || e) } };
    } finally {
      setIsOrganizing(false);
      setCurrentActionText('');
      setProgressPct(100);
    }
  };

  // Медиа рома: папка рома и, при отдельной папке медиа, она тоже. / The ROM's media: its folder and the separate media home, if any.
  const romMediaBases = async (row: UnifiedGameRow): Promise<{ bases: any[]; stems: string[] } | null> => {
    const loc = await resolveRowMediaDir(row).catch(() => null);
    if (!loc) return null;
    const bases = [loc.dir];
    try {
      const home = await mediaHomeFor(loc.dir);
      if (home && home !== loc.dir) bases.push(home);
    } catch {}
    return { bases, stems: Array.from(new Set([...loc.stems, row.title].filter(Boolean))) };
  };

  const romMediaUrlsRef = useRef<string[]>([]);
  const handleRomListMedia = async (row: UnifiedGameRow): Promise<RomMediaFile[] | null> => {
    for (const u of romMediaUrlsRef.current) URL.revokeObjectURL(u);
    romMediaUrlsRef.current = [];
    const loc = await romMediaBases(row);
    if (!loc) return null;
    const out: RomMediaFile[] = [];
    for (let b = 0; b < loc.bases.length; b++) {
      const items = await listGameMediaInDir<any>(loc.bases[b], loc.stems);
      for (const it of items) {
        let url = '';
        if (it.file instanceof Blob) {
          url = URL.createObjectURL(it.file);
          romMediaUrlsRef.current.push(url);
        } else {
          const p = nativePathOf(it.file);
          if (p) url = nativeReadUrl(p);
        }
        out.push({ key: `${b}:${it.rel}`, kind: it.kind, name: it.name, rel: it.rel, size: Number(it.file?.size || 0), url });
      }
    }
    return out;
  };

  const handleRomDeleteMedia = async (row: UnifiedGameRow, key: string): Promise<RomActionResult> => {
    const loc = await romMediaBases(row);
    const i = key.indexOf(':');
    const base = loc?.bases[Number(key.slice(0, i))];
    const rel = key.slice(i + 1);
    if (!base || !(await removeRelFile(base, rel))) return { ok: false, code: 'noFile' };
    addLog(`🗑 ${rel}`);
    return { ok: true, code: 'mediaDeleted', params: { name: rel } };
  };

  const handleRomAddMedia = async (row: UnifiedGameRow, kind: GameMediaKind, file: File): Promise<RomMediaAddResult> => {
    const loc = await resolveRowMediaDir(row).catch(() => null);
    if (!loc) return { ok: false, code: 'noFolder' };
    const stem = loc.stems[0] || stemOf(row.oldFile || row.title);
    const target = mediaTargetFor(kind, stem, file.name);
    try {
      const home = await mediaHomeFor(loc.dir, { create: true });
      await writeMediaFile(home, target, file);
      addLog(`🖼 ${target.dir}/${target.name}`);
      return {
        ok: true,
        code: 'mediaAdded',
        params: { name: `${target.dir}/${target.name}` },
        field: target.field,
        path: `./${target.dir}/${target.name}`,
      };
    } catch (e: any) {
      return { ok: false, code: 'error', params: { msg: String(e?.message || e) } };
    }
  };

  const romActionsApi: RomActionsApi = {
    renameFile: handleRomRenameFile,
    move: handleRomMove,
    remove: handleRomDelete,
    reveal: handleRomReveal,
    listCopies: handleRomListCopies,
    createCopy: handleRomCreateCopy,
    deleteCopy: handleRomDeleteCopy,
    listMedia: handleRomListMedia,
    deleteMedia: handleRomDeleteMedia,
    addMedia: handleRomAddMedia,
  };

  // ---------- Удаление игр из библиотеки (окно RomDeleteModal) / Deleting games from the library ----------
  // План: файлы каждой игры (ром, диски, медиа, сохранения, копии, патчи) минус то, что нужно другим ромам.
  // The plan: each game's files (ROM, discs, media, saves, copies, patches) minus what other ROMs need.
  const deleteDirByRel = async (base: any, relDir: string): Promise<any | null> => {
    if (!base) return null;
    const parts = String(relDir || '').split(/[\\/]/).filter(Boolean);
    const walk = async (segs: string[]) => {
      let d = base;
      for (const p of segs) d = await d.getDirectoryHandle(p);
      return d;
    };
    try {
      return await walk(parts);
    } catch {}
    if (parts[0] && parts[0].toLowerCase() === String(base.name || '').toLowerCase()) {
      try {
        return await walk(parts.slice(1));
      } catch {}
    }
    return null;
  };

  const probeTrash = async (): Promise<boolean> => {
    if (!isNativeFsEnabled()) return false;
    try {
      const r = await fetch('/api/native/romcheck/trash', { cache: 'no-store' });
      const data = await r.json();
      return Boolean(r.ok && data?.available);
    } catch {
      return false;
    }
  };

  const deletePathOf = (f: DeleteFile): string | null => {
    const p = f.file ? nativePathOf(f.file) : null;
    if (p) return p;
    const dirPath = f.dir?.__aegisNativeFs && typeof f.dir.path === 'string' ? f.dir.path : '';
    return dirPath ? `${dirPath.replace(/[\\/]+$/, '')}${dirPath.includes('\\') ? '\\' : '/'}${f.name}` : null;
  };

  const deleteCleanupRef = useRef<Map<string, Array<{ parent: any; name: string }>>>(new Map());

  const handleRomDeletePlan = async (rows: UnifiedGameRow[], allRows: UnifiedGameRow[]): Promise<DeletePlan> => {
    const ids = new Set(rows.map((r) => r.id));
    const session = new Map(romsRef.current.filter((r) => ids.has(r.id)).map((r) => [r.id, r] as const));
    const base = rootDirHandle || libraryDirHandle || (await resolveLibraryRootWithPermission());
    const need = rows.filter((r) => {
      const s = session.get(r.id);
      return !(s && (s.fileObj || s.discs?.length));
    });
    const hydrated = new Map<string, ScannedRomFile>();
    if (need.length && base) {
      try {
        const { roms: found } = await hydrateRomsFromDbRows(base, need);
        for (const r of found) hydrated.set(r.id, r);
      } finally {
        setCurrentActionText('');
        setProgressPct(100);
      }
    }
    const isRomFile = (name: string) => {
      const dot = name.lastIndexOf('.');
      return dot > 0 && Boolean(EXT_TO_DEFAULT_CONSOLE[name.slice(dot).toLowerCase()]);
    };
    const all: DeleteFile[] = [];
    const missing = new Set<string>();
    const folders = new Map<string, any>();
    const cleanup = new Map<string, Array<{ parent: any; name: string }>>();
    for (const row of rows) {
      const rom = session.get(row.id) || hydrated.get(row.id);
      const units = rom ? romUnits(rom).filter((u) => u.parentHandle && u.fileName) : [];
      if (!rom || units.length === 0) {
        missing.add(row.id);
        continue;
      }
      const multi = Boolean(rom.isMultiDisc && rom.discs && rom.discs.length > 1);
      const unitInputs = units.map((u) => {
        const dirKey = dirOfRel(u.relativePath);
        folders.set(normRel(dirKey), u.parentHandle);
        return { fileName: u.fileName, dirKey, dir: u.parentHandle, file: u.fileObj, companions: u.companionFiles, cueText: u.cueText };
      });
      const consoleDirKey = multi ? dirOfRel(unitInputs[0].dirKey) : unitInputs[0].dirKey;
      const consoleDir = multi ? await deleteDirByRel(base, consoleDirKey) : unitInputs[0].dir;
      if (consoleDir) folders.set(normRel(consoleDirKey), consoleDir);
      if (multi && consoleDir) {
        const folderName = units[0].relativePath.replace(/\\/g, '/').split('/').slice(-2, -1)[0] || '';
        if (folderName) cleanup.set(row.id, [{ parent: consoleDir, name: folderName }]);
      }
      const loc = await resolveRowMediaDir(row).catch(() => null);
      const mediaStems = Array.from(
        new Set(
          [
            ...(loc?.stems || []),
            ...(multi
              ? [rom.multiDiscFolderName || row.multiDiscFolderName, rom.m3uFileName ? stemOf(rom.m3uFileName) : '']
              : [stemOf(rom.fileName)]),
          ]
            .map((x) => String(x || '').trim())
            .filter(Boolean)
        )
      );
      const mediaBases: Array<{ dir: any; label: string }> = [];
      if (consoleDir) {
        mediaBases.push({ dir: consoleDir, label: consoleDirKey });
        try {
          const home = await mediaHomeFor(consoleDir);
          if (home && home !== consoleDir && !(await isSameDirHandle(home, consoleDir))) {
            mediaBases.push({ dir: home, label: `media/${consoleDirKey}` });
          }
        } catch {}
      }
      const files = await collectGameFiles({
        rowId: row.id,
        title: row.title,
        units: unitInputs,
        multi,
        consoleDir,
        consoleDirKey,
        mediaStems,
        mediaBases,
        m3uFileName: rom.m3uFileName || row.m3uFileName,
        patchNames: rom.mod?.availablePatches,
      });
      if (!files.some((f) => categoryOf(f.kind) === 'rom')) missing.add(row.id);
      all.push(...files);
    }
    deleteCleanupRef.current = cleanup;
    // Что остаётся: записи базы и файлы ромов в тех же папках. / What stays: DB records and ROM files in the same folders.
    const idx = indexRemainingRows(allRows, ids);
    const deletingKeys = new Set(all.filter((f) => categoryOf(f.kind) === 'rom').map((f) => fileKey(f.ownerDir, f.name)));
    for (const [key, dir] of folders) await protectFolderSiblings(idx, dir, key, deletingKeys, isRomFile);
    const { remove, kept } = splitShared(all, idx);
    const byRow = new Map<string, DeleteFile[]>();
    for (const f of remove) byRow.set(f.rowId, [...(byRow.get(f.rowId) || []), f]);
    const trashOk = await probeTrash();
    const allPaths = remove.every((f) => Boolean(deletePathOf(f)));
    return {
      games: rows.map((r) => ({ rowId: r.id, title: r.title, files: byRow.get(r.id) || [], missing: missing.has(r.id) })),
      kept,
      trash: trashOk && allPaths,
      noTrashReason: trashOk ? (allPaths ? undefined : 'paths') : isNativeFsEnabled() ? 'os' : 'browser',
    };
  };

  const handleRomDeleteRun = async (
    plan: DeletePlan,
    enabled: ReadonlySet<DeleteCategory>,
    onProgress?: (done: number, total: number) => void
  ): Promise<RomDeleteRunSummary> => {
    const files = filesToRemove(plan, enabled);
    setIsOrganizing(true);
    try {
      const res = await runDelete(
        files,
        plan.games.map((g) => g.rowId),
        {
          trash: plan.trash
            ? async (paths) => {
                const resp = await fetch('/api/native/romcheck/trash', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ paths }),
                });
                const data = await resp.json().catch(() => null);
                return { ok: resp.ok && Boolean(data?.ok), error: data?.error || String(resp.status) };
              }
            : undefined,
          pathOf: deletePathOf,
          onProgress,
        }
      );
      const removable = new Set(res.removableRowIds);
      for (const [id, list] of deleteCleanupRef.current) {
        if (!removable.has(id)) continue;
        for (const c of list) await removeIfEmpty(c.parent, c.name);
      }
      const where = t(res.mode === 'trash' ? 'del.log.where.trash' : 'del.log.where.perm');
      const doneByRow = new Map<string, DeleteFile[]>();
      for (const f of res.done) doneByRow.set(f.rowId, [...(doneByRow.get(f.rowId) || []), f]);
      for (const g of plan.games) {
        const list = doneByRow.get(g.rowId) || [];
        if (!list.length) continue;
        addLog(
          tf('del.log.game', {
            title: g.title,
            files: list.length,
            size: formatBytes(list.reduce((s, f) => s + f.size, 0)),
            where,
          })
        );
      }
      for (const k of plan.kept) addLog(tf('del.log.kept', { name: k.file.display, by: k.by }));
      for (const x of res.failed) addLog(tf('del.log.fail', { name: x.file.display, err: x.error }));
      const bytes = res.done.reduce((s, f) => s + f.size, 0);
      addLog(tf('del.log.done', { count: removable.size, files: res.done.length, size: formatBytes(bytes) }));
      return { ...res, bytes };
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  const handleRomDeleteForget = (ids: string[], mode: 'db' | 'disk') => {
    const set = new Set(ids);
    if (romsRef.current.some((r) => set.has(r.id))) {
      const next = romsRef.current.filter((r) => !set.has(r.id));
      romsRef.current = next;
      setRoms(next);
    }
    if (mode === 'db') addLog(tf('del.log.db', { count: ids.length }));
  };

  const romDeleteApi: RomDeleteApi = {
    plan: handleRomDeletePlan,
    run: handleRomDeleteRun,
    forget: handleRomDeleteForget,
  };

  const handleMassSplitRoms = async (
    splitMode: 'by_console' | 'alphabetical' | 'disc_vs_cartridge' | 'multidisc_subfolders'
  ) => {
    if (reportBusy('organize')) return;
    if (splitMode === 'multidisc_subfolders') {
      await handleGroupMultiDiscFolders();
      return;
    }

    const activeRoot =
      combineTargetDirHandle || rootDirHandle || libraryDirHandle || sortTargetDirHandle;
    if (!activeRoot || romsRef.current.length === 0) {
      addLog(t('app.mass.splitNeedFolders'));
      return;
    }

    stopRequestedRef.current = false;
    setIsOrganizing(true);
    setProgressPct(5);
    const list = romsRef.current.filter((r) => r.status === 'verified');
    let splitMoved = 0;

    try {
      const updated = [...romsRef.current];
      for (let i = 0; i < updated.length; i++) {
        if (stopRequestedRef.current) break;
        const r = updated[i];
        if (r.status !== 'verified' || !r.parentHandle || !r.fileObj || r.isMultiDisc) continue;

        let relFolder = r.consoleCode;
        if (splitMode === 'alphabetical') {
          const ch = (r.cleanTitle || r.fileName).trim().charAt(0).toUpperCase();
          const bucket = /^[0-9]/.test(ch)
            ? '0-9'
            : /^[A-F]/.test(ch)
            ? 'A-F'
            : /^[G-M]/.test(ch)
            ? 'G-M'
            : /^[N-S]/.test(ch)
            ? 'N-S'
            : /^[T-Z]/.test(ch)
            ? 'T-Z'
            : 'Other_Intl';
          relFolder = `${r.consoleCode}/${bucket}`;
        } else if (splitMode === 'disc_vs_cartridge') {
          const isOptical = ['.chd', '.cue', '.iso', '.pbp', '.cso', '.bin+.cue'].includes(
            r.extension.toLowerCase()
          );
          relFolder = `${isOptical ? 'CD_ISO_Images' : 'Cartridges'}/${r.consoleCode}`;
        }

        let destDir = activeRoot;
        for (const seg of relFolder.split('/').filter(Boolean)) {
          destDir = await destDir.getDirectoryHandle(seg, { create: true });
        }

        if (!(await isSameDirHandle(r.parentHandle, destDir))) {
          await writeRomWithCompanionsToDir(r, destDir, r.fileName, true);
          const stem = r.fileName.replace(/\.[^/.]+$/, '');
          await renameMediaAndSavesForRom(r.parentHandle, destDir, stem, stem);
          updated[i] = {
            ...r,
            sourceSubfolder: relFolder,
            relativePath: `${relFolder}/${r.fileName}`,
            parentHandle: destDir,
            targetDirHandle: destDir,
          };
          splitMoved++;
        }

        if (i % 10 === 0 || i === list.length - 1) {
          setCurrentActionText(
            tf('app.mass.splitting', { i: i + 1, total: updated.length, folder: relFolder })
          );
          setProgressPct(Math.max(10, Math.round(((i + 1) / Math.max(1, updated.length)) * 95)));
        }
      }

      romsRef.current = updated;
      setRoms(updated);
      setLastScanMode('replace');
      setScanRevision((n) => n + 1);
      syncScannedRomsIntoDb(updated, activeRoot.name, true);
      addLog(tf('app.mass.splitDone', { mode: splitMode, count: splitMoved }));
    } catch (err) {
      addLog(tf('app.mass.splitErr', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
      setProgressPct(100);
    }
  };

  const resolveExistingMediaInDirHandle = async (
    consoleDirHandle: any,
    baseNoExt: string,
    cleanTitle: string
  ): Promise<{ imgRel: string; thumbRel: string; marqueeRel: string; videoRel: string }> => {
    let imgRel = '';
    let thumbRel = '';
    let marqueeRel = '';
    let videoRel = '';

    const candidateBases = Array.from(
      new Set([baseNoExt, cleanTitle.replace(/[<>:"/\\|?*]/g, '_').trim(), cleanTitle.trim()].filter(Boolean))
    );
    // Папка по пути «a/b» (раскладка Skraper: media/images). / A folder by an "a/b" path (Skraper: media/images).
    const subDirOf = async (path: string) => {
      let d = consoleDirHandle;
      for (const part of path.split('/')) d = await d.getDirectoryHandle(part);
      return d;
    };
    const imgFolders = [
      'images',
      'downloaded_images',
      'download_images',
      'boxart',
      'snap',
      'media/images',
      'media/box2dfront',
      'media/thumbnails',
      'media/mixrbv2',
      'media/screenshot',
    ];
    const imgSuffixes = ['-image.png', '.png', '-image.jpg', '.jpg', '.jpeg', '-thumb.png', '-thumb.jpg'];

    for (const folder of imgFolders) {
      try {
        const subDir = await subDirOf(folder);
        for (const base of candidateBases) {
          for (const sfx of imgSuffixes) {
            try {
              const fh = await subDir.getFileHandle(`${base}${sfx}`);
              const f = await fh.getFile();
              if (f.size > 0) {
                if (!imgRel) imgRel = `./${folder}/${base}${sfx}`;
                if (!thumbRel && (sfx.includes('thumb') || sfx === '.png' || sfx === '.jpg')) {
                  thumbRel = `./${folder}/${base}${sfx}`;
                }
              }
            } catch {}
          }
        }
      } catch {}
    }

    if (!thumbRel && imgRel) thumbRel = imgRel;
    if (!imgRel && thumbRel) imgRel = thumbRel;

    for (const folder of ['marquees', 'media/marquee', 'media/marquees', 'media/wheel', 'media/wheels']) {
      if (marqueeRel) break;
      try {
        const mDir = await subDirOf(folder);
        for (const base of candidateBases) {
          for (const sfx of ['-marquee.png', '.png', '-marquee.jpg', '.jpg']) {
            try {
              const fh = await mDir.getFileHandle(`${base}${sfx}`);
              const f = await fh.getFile();
              if (f.size > 0) {
                marqueeRel = `./${folder}/${base}${sfx}`;
                break;
              }
            } catch {}
          }
          if (marqueeRel) break;
        }
      } catch {}
    }

    for (const folder of ['videos', 'media/videos', 'media/video']) {
      if (videoRel) break;
      try {
        const vDir = await subDirOf(folder);
        for (const base of candidateBases) {
          for (const sfx of ['-video.mp4', '.mp4']) {
            try {
              const fh = await vDir.getFileHandle(`${base}${sfx}`);
              const f = await fh.getFile();
              if (f.size > 0) {
                videoRel = `./${folder}/${base}${sfx}`;
                break;
              }
            } catch {}
          }
          if (videoRel) break;
        }
      } catch {}
    }

    return { imgRel, thumbRel, marqueeRel, videoRel };
  };

  // Редактор: записать gamelist.xml в папках выбранных ромов (все ромы этих папок, а не только выбранные).
  // Editor: write gamelist.xml in the folders of the chosen ROMs (every ROM of those folders, not only the chosen).
  const handleEditorWriteGamelist = async (targetIds: string[]) => {
    const ids = new Set(targetIds);
    const list = romsRef.current;
    const handles = new Set<any>();
    for (const r of list) {
      if (!ids.has(r.id)) continue;
      const h = r.targetDirHandle || r.parentHandle;
      if (h) handles.add(h);
    }
    if (handles.size === 0) {
      addLog(t('ed.noFolderAccess'));
      return;
    }
    let written = 0;
    for (const h of handles) {
      const cRoms = list.filter((r) => r.status === 'verified' && (r.targetDirHandle || r.parentHandle) === h);
      try {
        await writeGamelistXmlToHandle(h, cRoms);
        written++;
      } catch (err) {
        addLog(tf('ed.gamelistErr', { err: String(err) }));
      }
    }
    addLog(tf('ed.gamelistWritten', { count: written }));
  };

  // Редактор: скраппер только для отмеченных ромов. / Editor: scraper for the checked ROMs only.
  const handleEditorScrapeMedia = (targetIds: string[]) => {
    const ids = new Set(targetIds);
    const subset = romsRef.current.filter((r) => ids.has(r.id));
    if (subset.length === 0) {
      addLog(t('ed.noScannedRoms'));
      return;
    }
    void handleScrapeR36SMedia(subset);
  };

  const writeGamelistXmlToHandle = async (consoleDirHandle: any, consoleRoms: ScannedRomFile[]) => {
    try {
      // 1. Preserve backup of original factory gamelist.xml before modifying it
      let backupMap = new Map<string, string>();
      // Записи текущего gamelist.xml: из них берём медиа, описание и прочие поля, которые
      // сами не нашли, и переносим записи ромов, которых нет в списке, но файл есть.
      // Current gamelist.xml entries: media, description and other fields we did not find
      // ourselves come from here, and entries for ROMs outside the list (file still present) are kept.
      let prevEntries: GamelistEntry[] = [];
      let prevIdx = new Map<string, GamelistEntry>();
      let factoryIdx = new Map<string, GamelistEntry>();
      try {
        const origHandle = await consoleDirHandle.getFileHandle('gamelist.xml');
        const origFile = await origHandle.getFile();
        const origText = await origFile.text();
        backupMap = parseGamelistXmlString(origText);
        prevEntries = parseGamelistEntries(origText);
        prevIdx = indexGamelistEntries(prevEntries);
        try {
          await consoleDirHandle.getFileHandle('gamelist_factory_backup.xml');
        } catch {
          if (origText.length > 32) {
            const bHandle = await consoleDirHandle.getFileHandle('gamelist_factory_backup.xml', {
              create: true,
            });
            const bw = await bHandle.createWritable();
            await bw.write(origText);
            await bw.close();
          }
        }
      } catch {}

      try {
        const bHandle = await consoleDirHandle.getFileHandle('gamelist_factory_backup.xml');
        const bFile = await bHandle.getFile();
        const bText = await bFile.text();
        const bMap = parseGamelistXmlString(bText);
        for (const [k, v] of bMap.entries()) {
          if (!backupMap.has(k)) backupMap.set(k, v);
        }
        factoryIdx = indexGamelistEntries(parseGamelistEntries(bText));
      } catch {}

      const writtenPaths = new Set<string>();
      const lines: string[] = ['<?xml version="1.0" encoding="utf-8"?>', '<gameList>'];
      for (const r of consoleRoms) {
        const baseNoExt = r.fileName.replace(/\.[^/.]+$/, '');
        let cleanTitle = r.cleanTitle;
        if (!cleanTitle || PURE_NUMBERED_ROM_REGEX.test(cleanTitle)) {
          const fromBackup =
            backupMap.get(r.fileName.toLowerCase()) || backupMap.get(baseNoExt.toLowerCase());
          if (fromBackup && !PURE_NUMBERED_ROM_REGEX.test(fromBackup)) {
            cleanTitle = fromBackup;
          } else if (r.extractedInternalTitle && !PURE_NUMBERED_ROM_REGEX.test(r.extractedInternalTitle)) {
            cleanTitle = r.extractedInternalTitle;
          }
        }
        // Ручная правка из редактора важнее всего, что нашли сами. / A manual editor edit beats anything found.
        const editKey = romManualEditKey(r);
        const userEdit: ManualEdit = getManualEdit(editKey) || {};
        const displayName = userEdit.title
          ? userEdit.title
          : r.isRussian && !cleanTitle.toUpperCase().includes('[RUS]')
            ? `${cleanTitle} [RUS]`
            : cleanTitle;
        const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.nes;

        let { imgRel, thumbRel, marqueeRel, videoRel } = await resolveExistingMediaInDirHandle(
          consoleDirHandle,
          r.isMultiDisc && r.multiDiscFolderName ? r.multiDiscFolderName : baseNoExt,
          cleanTitle
        );

        const isMulti = Boolean(r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1);
        const xmlPath =
          isMulti && r.multiDiscFolderName && r.m3uFileName
            ? `./${r.multiDiscFolderName}/${r.m3uFileName}`
            : `./${r.fileName}`;
        writtenPaths.add(normalizeGamelistPath(xmlPath));

        // Медиа и поля из прежней записи, если сами не нашли. Ссылку берём, только если файл на месте.
        // Media and fields from the previous entry when not found ourselves; a link only if the file exists.
        const prevKey = isMulti && r.m3uFileName ? r.m3uFileName : r.fileName;
        const prev = findGamelistEntry(prevIdx, prevKey) || findGamelistEntry(factoryIdx, prevKey);
        const keepRef = async (cur: string, tag: string) => {
          const ref = prev?.fields[tag];
          if (cur || !ref) return cur;
          return (await relativeFileExists(consoleDirHandle, ref)) ? unescapeXml(ref) : cur;
        };
        imgRel = await keepRef(imgRel, 'image');
        thumbRel = await keepRef(thumbRel, 'thumbnail');
        marqueeRel = await keepRef(marqueeRel, 'marquee');
        videoRel = await keepRef(videoRel, 'video');
        if (!imgRel && thumbRel) imgRel = thumbRel;
        // Медиа из редактора: '' — убрать, строка — свой путь. / Editor media: '' removes, a string is the path.
        if (typeof userEdit.image === 'string') imgRel = userEdit.image;
        if (typeof userEdit.thumbnail === 'string') thumbRel = userEdit.thumbnail;
        if (typeof userEdit.marquee === 'string') marqueeRel = userEdit.marquee;
        if (typeof userEdit.video === 'string') videoRel = userEdit.video;

        lines.push('  <game>');
        lines.push(`    <path>${escapeXml(xmlPath)}</path>`);
        lines.push(`    <name>${escapeXml(displayName)}</name>`);
        const localizedConsole =
          meta.code === 'ports' ? tStatic('cat.portmasterName') : meta.displayName;
        const localizedGen =
          r.generationShort === 'Handheld' ? tStatic('cat.portableGen') : r.generationShort;
        const descLine =
          tfStatic('app.consoleDetailLine', {
            console: localizedConsole,
            gen: localizedGen,
            region: r.region,
          }) +
          (isMulti
            ? tfStatic('app.consoleDiscsPart', { count: r.discs!.length })
            : tfStatic('app.consoleCrcPart', { crc: r.headerlessCrc32 }));
        // Поля прежней записи уже экранированы — пишем как есть. / Previous fields are already escaped.
        // Поле из редактора экранируем; прежнее значение запоминаем, чтобы вернуть при отмене правки.
        // Editor fields get escaped; the previous value is remembered so undo can restore it.
        const pf: Record<string, string> = { ...(prev?.fields || {}) };
        const userTag = (tag: string, value: string | undefined) => {
          if (value) {
            rememberGamelistOriginal(editKey, tag, pf[tag]);
            pf[tag] = escapeXml(value);
            return;
          }
          const orig = getGamelistOriginal(editKey, tag);
          if (orig !== undefined) {
            if (orig) pf[tag] = orig;
            else delete pf[tag];
          }
        };
        userTag('desc', userEdit.desc);
        userTag('rating', userEdit.rating);
        userTag('releasedate', userEdit.year ? `${userEdit.year}0101T000000` : undefined);
        userTag('developer', userEdit.developer);
        userTag('publisher', userEdit.publisher);
        userTag('genre', userEdit.genre);
        userTag('players', userEdit.players);
        lines.push(`    <desc>${pf.desc || escapeXml(descLine)}</desc>`);
        if (imgRel) lines.push(`    <image>${escapeXml(imgRel)}</image>`);
        if (thumbRel) lines.push(`    <thumbnail>${escapeXml(thumbRel)}</thumbnail>`);
        if (marqueeRel) lines.push(`    <marquee>${escapeXml(marqueeRel)}</marquee>`);
        if (videoRel) lines.push(`    <video>${escapeXml(videoRel)}</video>`);
        lines.push(`    <rating>${pf.rating || '0.9'}</rating>`);
        if (pf.releasedate) lines.push(`    <releasedate>${pf.releasedate}</releasedate>`);
        if (pf.developer) lines.push(`    <developer>${pf.developer}</developer>`);
        if (pf.publisher) lines.push(`    <publisher>${pf.publisher}</publisher>`);
        lines.push(`    <genre>${pf.genre || escapeXml(localizedConsole)}</genre>`);
        if (pf.players) lines.push(`    <players>${pf.players}</players>`);
        lines.push(`    <region>${escapeXml(userEdit.region || r.region)}</region>`);
        lines.push('  </game>');

        // Hide individual discs inside subfolder so EmulationStation / ArkOS lists only the single .m3u entry
        if (isMulti && r.multiDiscFolderName) {
          for (let di = 0; di < r.discs!.length; di++) {
            const d = r.discs![di];
            lines.push('  <game>');
            writtenPaths.add(normalizeGamelistPath(`./${r.multiDiscFolderName}/${d.fileName}`));
            lines.push(
              `    <path>${escapeXml(`./${r.multiDiscFolderName}/${d.fileName}`)}</path>`
            );
            lines.push(
              `    <name>${escapeXml(`${displayName} (Disc ${d.discNumber || di + 1})`)}</name>`
            );
            lines.push('    <hidden>true</hidden>');
            lines.push('  </game>');
          }
        }
      }
      // Записи ромов вне списка (хаки, другие статусы, подпапки) не выкидываем, если файл на месте.
      // Entries for ROMs outside the list (hacks, other statuses, subfolders) stay if the file exists.
      for (const e of prevEntries) {
        const key = normalizeGamelistPath(e.path);
        if (!key || writtenPaths.has(key)) continue;
        writtenPaths.add(key);
        if (await relativeFileExists(consoleDirHandle, e.path)) lines.push(`  ${e.raw}`);
      }
      lines.push('</gameList>');

      const fh = await consoleDirHandle.getFileHandle('gamelist.xml', { create: true });
      const writable = await fh.createWritable();
      await writable.write(lines.join('\n'));
      await writable.close();
    } catch {}
  };

  const handleUndo = async () => {
    if (undoStack.length === 0 || isOrganizing) return;
    setIsOrganizing(true);
    addLog(tf('app.undo.start', { count: undoStack.length }));
    let restored = 0;

    try {
      for (let i = undoStack.length - 1; i >= 0; i--) {
        const u = undoStack[i];
        const movedFast = await tryFastMoveFile(u.fromDirHandle, u.fromName, u.toDirHandle, u.toName);
        if (!movedFast) {
          if (u.fileData && u.fileData.byteLength > 0) {
            const origHandle = await u.toDirHandle.getFileHandle(u.toName, { create: true });
            const writable = await origHandle.createWritable();
            await writable.write(u.fileData);
            await writable.close();
            try {
              await u.fromDirHandle.removeEntry(u.fromName);
            } catch {}
          } else {
            const srcFh = await u.fromDirHandle.getFileHandle(u.fromName);
            const srcFile = await srcFh.getFile();
            await streamWriteFileToDir(srcFile, u.toDirHandle, u.toName);
            await u.fromDirHandle.removeEntry(u.fromName);
          }
        }
        restored++;
      }
      setUndoStack([]);
      addLog(tf('app.undo.done', { count: restored }));
      if (rootDirHandle) {
        await scanDirectoryHandleRecursively(rootDirHandle, 'replace');
      }
    } catch (err) {
      addLog(tf('app.undo.err', { err: String(err) }));
    } finally {
      setIsOrganizing(false);
    }
  };

  const generateWindowsCatalogBatScript = (list: ScannedRomFile[]) => {
    const lines: string[] = [
      '@echo off',
      'chcp 65001 >nul',
      'echo ====================================================================',
      `echo  ${t('app.bat.cmdTitle')}`,
      'echo ====================================================================',
      '',
    ];

    for (const r of list) {
      if (r.status === 'verified') continue;
      const winRelPath = r.relativePath.replace(/\//g, '\\');
      if (deleteJunkPermanently) {
        lines.push(`del /f /q "${winRelPath}"`);
      } else {
        const folder =
          r.status === 'junk_bad_dump'
            ? `_BadDumps_Junk\\${r.consoleCode}`
            : `_Duplicates_1G1R\\${r.consoleCode}`;
        lines.push(`if not exist "${folder}" mkdir "${folder}"`);
        lines.push(
          `move /y "${winRelPath}" "${folder}\\${r.headerlessCrc32.slice(0, 6)}_${r.fileName}" >nul`
        );
      }
    }

    lines.push('');
    for (const r of list) {
      if (r.status !== 'verified') continue;
      const winRelPath = r.relativePath.replace(/\//g, '\\');
      const safeNewName = r.canonicalName.replace(/[<>:"/\\|?*]/g, '_').trim();
      const baseNoExt = safeNewName.replace(/\.[^/.]+$/, '');

      const folder =
        resolveFolderPathForCatalogMode(r.consoleCode, r.generationFolder).replace(/\//g, '\\');

      lines.push(`if not exist "${folder}\\images" mkdir "${folder}\\images"`);
      lines.push(`if not exist "${folder}\\marquees" mkdir "${folder}\\marquees"`);
      lines.push(`if not exist "${folder}\\videos" mkdir "${folder}\\videos"`);

      if (r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1) {
        const subFolder = (
          r.multiDiscFolderName ||
          buildMultiDiscFolderName(r.cleanTitle, normalizeRegionTag(r.region, r.isRussian), r.isRussian)
        ).replace(/[<>:"/\\|?*]/g, '_');
        const m3uName = `${subFolder}.m3u`;
        lines.push(`if not exist "${folder}\\${subFolder}" mkdir "${folder}\\${subFolder}"`);
        const discEchoes: string[] = [];
        for (let di = 0; di < r.discs.length; di++) {
          const d = r.discs[di];
          const dWinRel = d.relativePath.replace(/\//g, '\\');
          const discFile = buildDiscTargetFilename(
            subFolder,
            d.discNumber || di + 1,
            normalizeDiskOutputExt(d.extension)
          ).replace(/[<>:"/\\|?*]/g, '_');
          lines.push(`move /y "${dWinRel}" "${folder}\\${subFolder}\\${discFile}" >nul`);
          discEchoes.push(discFile);
        }
        lines.push(`(`);
        for (const fn of discEchoes) {
          lines.push(`  echo ${fn}`);
        }
        lines.push(`) > "${folder}\\${subFolder}\\${m3uName}"`);
      } else {
        lines.push(`move /y "${winRelPath}" "${folder}\\${safeNewName}" >nul`);
      }

      const mediaStem =
        r.isMultiDisc && r.multiDiscFolderName ? r.multiDiscFolderName : baseNoExt;

      if (r.scrapedBoxArtUrl) {
        lines.push(
          `curl -sL "${r.scrapedBoxArtUrl}" -o "${folder}\\images\\${mediaStem}-image.png"`
        );
      }
      if (r.scrapedMarqueeUrl) {
        lines.push(
          `curl -sL "${r.scrapedMarqueeUrl}" -o "${folder}\\marquees\\${mediaStem}-marquee.png"`
        );
      }
      if (scrapeShortVideos && r.scrapedVideoUrl) {
        lines.push(
          `curl -sL "${r.scrapedVideoUrl}" -o "${folder}\\videos\\${mediaStem}-video.mp4"`
        );
      }
    }

    lines.push('echo.');
    lines.push(`echo ${t('app.cmd.scriptFooterDone')}`);
    lines.push('pause');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AegisROM_Hierarchy.bat';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    addLog(t('app.bat.downloaded'));
  };

  const stats = useMemo(() => {
    let clean = 0;
    let clones = 0;
    let junk = 0;
    let numbered = 0;
    let scraped = 0;
    for (const r of roms) {
      if (r.isNumberedName || r.extractedInternalTitle) numbered++;
      if (r.status === 'verified') {
        clean++;
        if (r.scrapedBoxArtUrl) scraped++;
      } else if (r.status === 'duplicate_clone') {
        clones++;
      } else {
        junk++;
      }
    }
    return { total: roms.length, clean, clones, junk, numbered, scraped };
  }, [roms]);

  const filteredRoms = useMemo(() => {
    return roms.filter((r) => {
      if (statusFilter === 'numbered') {
        if (!r.isNumberedName && !r.extractedInternalTitle) return false;
      } else if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        return (
          r.fileName.toLowerCase().includes(q) ||
          r.canonicalName.toLowerCase().includes(q) ||
          r.extractedInternalTitle.toLowerCase().includes(q) ||
          r.consoleCode.toLowerCase().includes(q) ||
          r.sourceSubfolder.toLowerCase().includes(q) ||
          r.headerlessCrc32.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [roms, statusFilter, searchQuery]);

  const catalogModeTooltip =
    catalogMode === 'r36s_flat_console'
      ? t('app.tip.catalogFlat')
      : catalogMode === 'gen_then_console'
      ? t('app.tip.catalogOrg')
      : t('app.tip.catalogGen');

  const priorityTooltip =
    priorityPreset === 'rus_first'
      ? t('app.tip.prioRus')
      : priorityPreset === 'usa_first'
      ? t('app.tip.prioUsa')
      : priorityPreset === 'eur_first'
      ? t('app.tip.prioEur')
      : t('app.tip.prioJpn');

  const convertScannedRomToUnifiedRow = (r: ScannedRomFile): UnifiedGameRow => {
    const meta = CONSOLE_CATALOG[r.consoleCode] || CONSOLE_CATALOG.psx;
    const displayTitle =
      r.isNumberedName && r.extractedInternalTitle
        ? r.extractedInternalTitle
        : r.cleanTitle || extractCleanTitle(r.fileName);
    const { genre, releaseYear } = inferGenreAndYear(displayTitle, r.consoleCode);
    const isMulti = Boolean(r.isMultiDisc && Array.isArray(r.discs) && r.discs.length > 1);
    const mappedDiscs: MultiDiscEntry[] | undefined = isMulti
      ? r.discs!.map((d, idx) => ({
          id: d.id,
          discNumber: d.discNumber || idx + 1,
          title: `${displayTitle} (Disc ${d.discNumber || idx + 1})`,
          oldFile: d.fileName,
          cleanFile: d.canonicalName,
          relativePath: d.relativePath,
          size: formatSize(d.fileSize),
          totalBytes: d.fileSize,
          crc32: d.headerlessCrc32,
          sourceExt: d.extension,
          fileObj: d.fileObj,
          companionFiles: d.companionFiles,
          cueText: d.cueText,
          parentHandle: d.parentHandle,
        }))
      : undefined;

    const folderLabel =
      isMulti && r.multiDiscFolderName && r.m3uFileName
        ? `${r.multiDiscFolderName}/${r.m3uFileName} (${tf('lib.multiDiscCount', {
            count: mappedDiscs!.length,
          })})`
        : r.canonicalName;

    const localizedConsole =
      meta.code === 'ports' ? t('cat.portmasterName') : meta.displayName;
    const localizedBitness =
      r.generationShort === 'Handheld' ? t('cat.portableGen') : r.generationShort;

    const row: UnifiedGameRow = {
      id: r.id,
      title: displayTitle,
      oldFile: isMulti
        ? `${mappedDiscs![0].oldFile} (${tf('lib.discsRangeLabel', { count: mappedDiscs!.length })})`
        : r.fileName,
      cleanFile: folderLabel,
      console: localizedConsole,
      consoleShort: r.consoleCode.toUpperCase(),
      bitness: localizedBitness,
      region: normalizeRegionTag(r.region, r.isRussian),
      genre: genre || localizedConsole,
      year: releaseYear || 1998,
      size: formatSize(r.fileSize),
      crc32: r.headerlessCrc32,
      serial: r.crc32,
      emulator: r.consoleCode === 'psx' ? 'DuckStation ★' : 'RetroArch ★',
      status: r.mediaStatus || r.reason,
      boxArtUrl: r.scrapedBoxArtUrl,
      videoUrl: r.scrapedVideoUrl,
      media: scannedRomMediaSet(r),
      manualFile: r.manualFile,
      manualRel: r.manualRel,
      fileObj: r.fileObj,
      companionFiles: r.companionFiles,
      parentHandle: r.parentHandle,
      cueText: r.cueText,
      totalBytes: r.fileSize,
      trackCount: r.companionFiles?.length,
      sourceExt: r.extension,
      relativePath: r.relativePath,
      discNumber: r.discNumber ?? undefined,
      discCount: mappedDiscs ? mappedDiscs.length : undefined,
      isMultiDisc: isMulti,
      multiDiscFolderName: r.multiDiscFolderName,
      m3uFileName: r.m3uFileName,
      discs: mappedDiscs,
      titleSource: r.titleSource,
      titleNote: r.titleNote,
      modKind: r.mod?.kind,
      modTag: modTag(r.mod) || undefined,
      modLang: r.mod?.language,
      modNote: describeRomMod(r.mod, tf) || undefined,
      saveCount: r.saveCount || undefined,
    };
    if (!r.dbRow) return row;
    return mergeSessionRowIntoDbRow(row, r.dbRow);
  };

  renderCountRef.current++;
  latestOpsRef.current = {
    handleRun1G1R,
    handleOnlineRenameRoms,
    handleScrapeLibraryMedia,
    handleScanPhantomFolders,
    handleGroupMultiDiscFolders,
    handleMassDeleteRoms,
    handleMassMoveRoms,
    handleMassSplitRoms,
    handleApplySortRulesInFolder,
    handleEditorWriteGamelist,
    handleEditorScrapeMedia,
  };

  const unifiedScannedRows = useMemo(() => {
    return roms.map(convertScannedRomToUnifiedRow);
  }, [roms, lang]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <input
        ref={fallbackInputRef}
        type="file"
        // @ts-expect-error webkitdirectory is supported in Chromium/Edge/Firefox
        webkitdirectory="true"
        directory="true"
        multiple
        className="hidden"
        onChange={handleFallbackDirectoryInput}
      />

      <input
        ref={importLibraryFileInputRef}
        type="file"
        accept=".json,.xml"
        multiple
        className="hidden"
        onChange={handleImportLibraryFiles}
      />

      <FigmaConceptStudio
        navigateRequest={navigateRequest}
        onOpenSetupWizard={handleOpenSetupWizard}
        onSettingsSaved={() => addLog(t('settings.savedLog'))}
        selectedConcept={selectedFigmaConcept}
        onSelectConcept={(cid) => {
          setSelectedFigmaConcept(cid);
          addLog(
            tf('lib.viewSwitchedLog', {
              mode:
                cid === 'concept_a_sidebar'
                  ? t('header.viewShort.concept_a_sidebar')
                  : cid === 'concept_b_split'
                  ? t('header.viewShort.concept_b_split')
                  : t('header.viewShort.concept_c_workbench'),
            })
          );
        }}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => {
          // Кнопка в шапке запоминает выбор как тему по умолчанию. / The header button stores the choice as the default theme.
          const next = !isDarkMode;
          updateAppSettings({ theme: next ? 'dark' : 'light' });
          addLog(next ? `🌙 ${t('lib.themeDarkLog')}` : `☀ ${t('lib.themeLightLog')}`);
        }}
        onOpenXmlModal={() => setXmlModalOpen(true)}
        selectedFolderName={selectedFolderName}
        libraryPath={dbState.masterLibraryPath}
        onSelectLibraryPath={handleSelectLibraryPath}
        onImportLibrary={() => importLibraryFileInputRef.current?.click()}
        onExportLibrary={handleExportLibrary}
        romsCount={roms.length || dbState.records.length || 630}
        scannedRows={unifiedScannedRows}
        sessionSource={sessionSource}
        onActiveDbChange={handleActiveDbChange}
        folderDatabase={folderDatabase}
        isAnyProcessRunning={isAnyProcessRunning}
        progressPct={progressPct}
        currentActionText={currentActionText || logs[logs.length - 1] || ''}
        pendingRestoreHandles={pendingRestoreHandles}
        onRestoreSavedPermissions={handleRestoreSavedFolderPermissions}
        mediaAccessVersion={mediaAccessVersion}
        hasMediaFolderAccess={Boolean(libraryDirHandle || rootDirHandle)}
        onResolveMediaForDbRows={handleResolveMediaForDbRows}
        onLoadMediaVersions={handleLoadMediaVersions}
        onLoadGameMedia={handleLoadGameMedia}
        onSelectMediaVersion={handleSelectMediaVersion}
        logs={logs}
        onClearLogs={() => setLogs([t('status.cleared')])}
        onEmergencyStop={handleEmergencyStop}
        onSelectAndScanFolder={() => handleSelectAndScanFolder('replace')}
        onAddFolderToLibrary={handleAddFolderToLibrary}
        onScanExternalSourceForDiff={scanExternalSourceForDiff}
        lastScanMode={lastScanMode}
        scanRevision={scanRevision}
        onOrganizeCatalog={(ids?: string[]) => void runWithSessionRoms('handleRun1G1R', ids)}
        onGroupMultiDiscFolders={() => void runWithSessionRoms('handleGroupMultiDiscFolders')}
        autoGroupMultiDisc={autoGroupMultiDisc}
        onChangeAutoGroupMultiDisc={setAutoGroupMultiDisc}
        onScrapeMedia={(ids?: string[], o?: ScrapeOptions) => void handleScrapeLibraryMedia(ids, o || loadScrapeOptions(defaultScrapeOptions(scrapeShortVideos)))}
        onOnlineRename={(ids?: string[]) => void runWithSessionRoms('handleOnlineRenameRoms', ids)}
        scrapeReport={scrapeReport}
        datSystems={datSystems}
        onCheckRoms={(ids?: string[], deep?: boolean) => void handleCheckRoms(ids, Boolean(deep))}
        extrasSortHost={extrasSortHost}
        onStopRomCheck={() => {
          stopRequestedRef.current = true;
        }}
        romCheckReport={romCheckReport}
        romCheckRunning={isCheckingRoms}
        romCheckProgress={romCheckProgress}
        onRomCheckAction={handleRomCheckAction}
        romCheckActionBusy={romCheckActionBusy}
        onScanPhantomFolders={() => void runWithSessionRoms('handleScanPhantomFolders')}
        onRepairSdCard={(fw) => handleRepairR36SSDCard(fw)}
        sdTargetFolderName={sdTargetFolderName}
        onSelectSdFolder={handleSelectSdFolder}
        onScanSdFolder={handleScanSdFolder}
        sdFirmwareId={sdFirmwareId}
        onChangeSdFirmwareId={(fw) => setSdFirmwareId(fw as any)}
        onMassDeleteRoms={(ids: string[]) => void runWithSessionRoms('handleMassDeleteRoms', ids)}
        onMassMoveRoms={(ids: string[]) => void runWithSessionRoms('handleMassMoveRoms', ids)}
        romActions={romActionsApi}
        romDelete={romDeleteApi}
        onEditorWriteGamelist={(ids) => void runWithSessionRoms('handleEditorWriteGamelist', ids)}
        onEditorScrapeMedia={(ids) => void runWithSessionRoms('handleEditorScrapeMedia', ids)}
        onMassSplitRoms={(mode) => void runWithSessionRoms('handleMassSplitRoms', mode)}
        onUndo={handleUndo}
        canUndo={undoStack.length > 0}
        catalogMode={catalogMode}
        onChangeCatalogMode={(m) => {
          setCatalogMode(m);
          updateAppSettings({ catalogMode: m });
        }}
        priorityPreset={priorityPreset}
        onChangePriorityPreset={handlePriorityChange}
        autoScrapeAfterSort={autoScrapeAfterSort}
        onChangeAutoScrape={setAutoScrapeAfterSort}
        scrapeShortVideos={scrapeShortVideos}
        onChangeScrapeShortVideos={setScrapeShortVideos}
        deleteJunkPermanently={deleteJunkPermanently}
        onChangeDeleteJunk={setDeleteJunkPermanently}
        filenameConfig={filenameConfig}
        onChangeFilenameConfig={handleChangeFilenameConfig}
        sortTargetFolderName={sortTargetFolderName || selectedFolderName || dbState.masterLibraryPath}
        onSelectSortTargetFolder={handleSelectSortTargetFolder}
        onApplySortRulesInFolder={handleApplySortRulesInFolder}
        bufferFolderName={bufferFolderName}
        onSelectBufferFolder={handleSelectBufferFolder}
        combineTargetFolderName={
          combineTargetFolderName || sortTargetFolderName || selectedFolderName || dbState.masterLibraryPath
        }
        onSelectCombineTargetFolder={handleSelectCombineTargetFolder}
        combineMoveMode={combineMoveMode}
        onChangeCombineMoveMode={setCombineMoveMode}
        combineDedup1G1R={combineDedup1G1R}
        onChangeCombineDedup1G1R={setCombineDedup1G1R}
        combineSortFolders={combineSortFolders}
        onChangeCombineSortFolders={setCombineSortFolders}
        combineAddToLibrary={combineAddToLibrary}
        onChangeCombineAddToLibrary={setCombineAddToLibrary}
        bufferPreviewItems={bufferPreviewItems}
        bufferActionTotals={bufferActionTotals}
        combineExistingPolicy={combineExistingPolicy}
        onChangeCombineExistingPolicy={setCombineExistingPolicy}
        onChangeBufferItemPolicy={(id: string, policy: BufferExistingPolicy) =>
          setBufferPolicyOverrides((prev) => ({ ...prev, [id]: policy }))
        }
        onRunBufferAutoProcess={handleRunBufferAutoProcess}
        onDownloadBufferCmdScript={handleDownloadBufferCmdScript}
        isNativeDesktopHost={isNativeDesktopHost}
        onResolveRomForLaunch={resolveRomForLaunch}
        libraryDiskPath={nativeDirPath(rootDirHandle || libraryDirHandle)}
        onDownloadExe={handleDownloadExe}
        onDownloadZip={handleDownloadZip}
        onAddLog={addLog}
        emulatorCustomPaths={dbState.emulatorCustomPaths}
        starredEmulatorsByConsole={dbState.starredEmulatorsByConsole}
        onUpdateEmulatorConfig={(customPaths, starredMap) => {
          setDbState((prev) => ({
            ...prev,
            emulatorCustomPaths: customPaths,
            starredEmulatorsByConsole: starredMap,
          }));
        }}
      />

      <FileOpsPlanModal
        plan={filePlan}
        onConfirm={(choice) => answerFilePlan(choice)}
        onCancel={() => answerFilePlan(null)}
      />

      {(sdRepairLoading || sdRepairPlan) && (
        <SdRepairPlanModal
          plan={sdRepairPlan}
          loading={sdRepairLoading}
          busy={isRepairingSd}
          onApply={(sel) => void handleApplySdRepair(sel)}
          onDownloadCmd={handleDownloadSdRepairCmd}
          onOpenThemes={() => void handleOpenThemeCatalog()}
          onClose={() => setSdRepairPlan(null)}
        />
      )}

      {themeTarget && (
        <ThemeDownloadModal
          catalog={themeTarget.catalog}
          themesDir={themeTarget.dir}
          themesPath={themeTarget.path}
          onInstalled={(folder, files) => addLog(tf('sd.log.themeInstalled', { folder, files }))}
          onClose={() => {
            setThemeTarget(null);
            // План обновляем: предупреждение о пустых темах должно уйти. / Refresh the plan.
            if (sdRepairPlan) void handleRepairR36SSDCard(sdRepairPlan.firmware);
          }}
        />
      )}

      <HackMoveModal
        candidates={hackMoveCandidates}
        busy={isOrganizing}
        onConfirm={(ids) => void handleMoveHacksToHackroms(ids)}
        onClose={() => setHackMoveCandidates([])}
      />

      {/* Interactive XML & Deep Header Mapping Modal */}
      <XmlMappingModal
        isOpen={xmlModalOpen}
        onClose={() => setXmlModalOpen(false)}
        scannedFileNames={new Set(roms.map((r) => r.fileName.toLowerCase()))}
        scannedDiskRoms={roms.map((r) => ({
          fileName: r.fileName,
          extractedInternalTitle: r.extractedInternalTitle,
          consoleCode: r.consoleCode,
        }))}
        filenameConfig={filenameConfig}
        isApplying={isApplyingXml}
        progressPct={progressPct}
        onStopApplying={handleEmergencyStop}
        onApplyMappings={handleApplyXmlMappings}
        onExportBatForMappings={handleExportBatForXmlMappings}
      />

      {/* Interactive Phantom Folders Modal (download_images vs images) */}
      {phantomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-4xl w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs text-rose-700 font-bold uppercase">
                  {t('appModal.phantomBadge')}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 mt-1">
                  {tf('appModal.phantomTitle', { count: phantomFolders.length })}
                </h3>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  {t('appModal.phantomDesc')}
                </p>
              </div>
              <button
                onClick={() => setPhantomModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {phantomFolders.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <div className="text-base font-bold text-slate-900">
                  {t('appModal.phantomNoneTitle')}
                </div>
                <p className="text-sm text-slate-600">
                  {t('appModal.phantomNoneDesc')}
                </p>
              </div>
            ) : (
              <>
                <div className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-200 bg-slate-50">
                  {phantomFolders.map((pf) => (
                    <label
                      key={pf.id}
                      onClick={() => handleTogglePhantomCheck(pf.id)}
                      className="flex items-start gap-3.5 p-4 hover:bg-blue-50/60 cursor-pointer transition select-none"
                    >
                      <button
                        type="button"
                        className="mt-0.5 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePhantomCheck(pf.id);
                        }}
                      >
                        {pf.checked ? (
                          <CheckSquare className="w-5 h-5 text-blue-600" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono font-bold text-rose-700 text-sm">
                            {pf.relPath}
                          </span>
                          <span className="px-2.5 py-0.5 text-xs font-mono font-semibold rounded-md bg-white border border-slate-300 text-slate-700">
                            {tf('appModal.phantomFilesCount', {
                              count: pf.fileCount,
                              size: formatSize(pf.totalSizeBytes),
                            })}
                          </span>
                        </div>
                        <div className="text-sm text-slate-700 mt-1">{pf.categoryReason}</div>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => handleSelectAllPhantoms(true)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-sm font-bold text-slate-800 cursor-pointer"
                    >
                      {t('appModal.phantomSelectAll')}
                    </button>
                    <button
                      onClick={() => handleSelectAllPhantoms(false)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-sm font-bold text-slate-800 cursor-pointer"
                    >
                      {t('appModal.phantomUnselectAll')}
                    </button>
                  </div>

                  <button
                    onClick={handleDeleteSelectedPhantoms}
                    disabled={
                      isDeletingPhantoms || phantomFolders.filter((p) => p.checked).length === 0
                    }
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-md cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      {isDeletingPhantoms
                        ? t('appModal.phantomDeleting')
                        : tf('appModal.phantomDeleteBtn', {
                            count: phantomFolders.filter((p) => p.checked).length,
                          })}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <SetupWizard
        key={setupWizardKey}
        open={setupWizardOpen}
        fsSupported={setupFsSupported}
        folders={setupFolders}
        ownSameAsStorage={setupOwnConflict}
        onPickFolder={handleSetupPickFolder}
        onClearFolder={handleSetupClearFolder}
        onLater={handleSetupLater}
        onStart={runInitialSetupPipeline}
      />

      <SetupRunPanel
        run={setupRun}
        tourOpen={setupTourOpen}
        onCloseTour={() => setSetupTourOpen(false)}
        onDismissRun={() => setSetupRun(null)}
        onStop={handleSetupStop}
        onNavigate={handleTourNavigate}
        onAnswerExisting={(p) => setupAskResolveRef.current?.(p)}
        onAnswerRelayout={(yes) => setupRelayoutResolveRef.current?.(yes)}
        onAnswerPick={(sel) => setupPickResolveRef.current?.(sel)}
      />

      {/* R36S (ArkOS / DarkOS) Media Preview Modal */}
      {previewRom && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-3xl w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs text-blue-700 font-bold uppercase">
                  {t('appModal.previewBadge')} • {previewRom.generationShort} &rarr;{' '}
                  {previewRom.consoleCode.toUpperCase()}
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">{previewRom.canonicalName}</h3>
                <p className="text-xs text-slate-600 font-mono">
                  {t('appModal.previewDir')} {previewRom.generationFolder}/{previewRom.consoleCode}/
                </p>
              </div>
              <button
                onClick={() => setPreviewRom(null)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center">
                <div className="text-xs text-slate-700 font-mono font-bold mb-2 flex items-center gap-1">
                  <ImageIcon className="w-4 h-4 text-emerald-600" /> images/-image.png
                </div>
                {previewRom.scrapedBoxArtUrl ? (
                  <img
                    src={previewRom.scrapedBoxArtUrl}
                    alt={previewRom.cleanTitle}
                    className="max-h-48 object-contain rounded"
                  />
                ) : (
                  <div className="h-40 flex items-center justify-center text-sm text-slate-500">
                    {t('appModal.previewNoCover')}
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center">
                <div className="text-xs text-slate-700 font-mono font-bold mb-2 flex items-center gap-1">
                  <ImageIcon className="w-4 h-4 text-amber-600" /> marquees/-marquee.png
                </div>
                {previewRom.scrapedMarqueeUrl ? (
                  <img
                    src={previewRom.scrapedMarqueeUrl}
                    alt="Banner"
                    className="max-h-24 object-contain rounded mb-2"
                  />
                ) : null}
                {previewRom.scrapedSnapUrl ? (
                  <img
                    src={previewRom.scrapedSnapUrl}
                    alt="Gameplay Snap"
                    className="max-h-24 object-contain rounded"
                  />
                ) : null}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center">
                <div className="text-xs text-slate-700 font-mono font-bold mb-2 flex items-center gap-1">
                  <Film className="w-4 h-4 text-blue-600" /> videos/-video.mp4
                </div>
                {previewRom.scrapedVideoUrl ? (
                  <video
                    src={previewRom.scrapedVideoUrl}
                    controls
                    autoPlay
                    loop
                    muted
                    className="w-full max-h-48 rounded bg-black"
                  />
                ) : (
                  <div className="h-40 flex items-center justify-center text-xs text-slate-500 text-center px-2">
                    {t('appModal.previewNoVideo')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export default App;
