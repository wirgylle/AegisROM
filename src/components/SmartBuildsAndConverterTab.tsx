import { pickerStartIn } from '../utils/storageLayout';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BuildArt,
  BuildsGallery,
  imageFileToCoverDataUrl,
  type BuildCard,
  type BuildCardStat,
  type BuildCardTone,
  type BuildSection,
} from './BuildsGallery';
import {
  Sparkles,
  Eye,
  Filter,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  FolderOutput,
  Wifi,
  Cpu,
  ArrowRight,
  Layers,
  CheckCircle2,
  Download,
  Heart,
  Flame,
  ShieldAlert,
  Gamepad2,
  HardDrive,
  Dices,
  AlertTriangle,
  Save,
  Package,
  History,
  GitCompare,
  Wrench,
  OctagonX,
  ArrowLeft,
  ChevronRight,
  ImagePlus,
  Star,
  ArrowLeftRight,
} from 'lucide-react';
import { BuildBiosStrip } from './BuildBiosStrip';
import { findPreparedCopy } from '../utils/romActions';
import { BuildContentsModal } from './BuildContentsModal';
import { copyBiosIntoBuild, loadBuildCopyBiosPref, saveBuildCopyBiosPref } from '../utils/biosScan';
import { UnifiedGameRow } from './FigmaConceptStudio';
import {
  BUILTIN_EXTENDED_GAMES,
  THEMATIC_BUILD_PRESETS,
  TARGET_SYSTEM_PROFILES,
  FLASH_DRIVE_CAPACITY_SPECS,
  FlashDriveCapacityTier,
  EnrichedBuildGame,
  ThematicBuildPreset,
  AgeRatingTag,
  DifficultyTag,
  BitnessGroupTag,
  enrichGameForBuild,
  describeFormatConversion,
  chdmanVerb,
  resolveTargetFolderForGame,
  convertCartridgeBinaryBuffer,
  streamCopyFileToWritable,
  streamConvertBin2352ToIsoWritable,
  streamConvertIso2048ToBinCueWritable,
  streamConvertRawDiscToBinCueWritable,
  buildCleanCueAndTrackPlan,
  calculateFlashDriveNetBudget,
  fitGamesToFlashCapacity,
  buildLuckyRandomSelectionUnderCapacity,
} from '../utils/buildsAndConverterEngine';
import type {
  PortMasterGame,
  PortMasterSourceConfig,
  SavedBuildItem,
  SavedBuildRecord,
} from '../types/aegis';
import {
  resolvePortMasterRootDirForProfile,
} from '../utils/portMasterEngine';
import { downloadAndUnpackPort } from '../utils/portMasterInstall';
import {
  generateM3uPlaylistText,
} from '../utils/multiDiscEngine';
import {
  computeBuildSyncDiff,
  loadSavedBuildsLocal,
  syncSavedBuildsWithServer,
} from '../utils/syncAndBuildsStorage';
import { BuildExportOptionsModal } from './BuildExportOptionsModal';
import { WifiTransferModal } from './WifiTransferModal';
import { SaveSyncModal } from './SaveSyncModal';
import { buildRomSubfolder, joinLocalPath, rememberLastBuildFolder } from '../utils/wifiTransfer';
import {
  DirCache,
  copyFileToDir,
  defaultCopyConcurrency,
  runPool,
  throttle,
  type CopyOutcome,
} from '../utils/buildCopy';
import { romStem, syncRomSavesWithDevice } from '../utils/saveFiles';
import { type SaveMapEntry, saveMapEntryFor, writeSaveMap } from '../utils/saveMap';
import {
  BUILD_REPORT_FILE,
  BuildCancelledError,
  BuildJournal,
  BuildReport,
  BuildTaskTimeoutError,
  CONVERT_IDLE_MS,
  SpeedMeter,
  convertTimeoutMs,
  copyTimeoutMs,
  fileExistsNonEmpty,
  journalKey,
  planBuildLanes,
  registerBuildStop,
  runGuarded,
  summarizeBuildPlan,
  type BuildLane,
  type GuardHandle,
} from '../utils/buildQueue';
import {
  MediaSourceIndex,
  resolveGameMedia,
  buildGamelistXml,
  loadBuildExportOptions,
  planMediaTargets,
  profileMediaLayout,
  saveBuildExportOptions,
  type BuildExportOptions,
  type BuildGamelistGame,
  type BuildMediaKind,
} from '../utils/buildMedia';
import type { GamelistEntry } from '../utils/gamelistXml';
import {
  CardFolderReader,
  buildConsoles,
  canApply,
  classifyBuildItem,
  collectNewRomCandidates,
  companionFilesToRemove,
  diffGamelistInfo,
  indexLibrary,
  knownIdsForBuild,
  libraryGameInfo,
  matchBuildItem,
  mergeBuildItems,
  mergeManifestItems,
  mergeWithCardEntry,
  newRomEntry,
  oldBuildFilesToRemove,
  pathInConsoleFolder,
  stemOfPath,
  type BuildItemFacts,
  type BuildUpdateEntry,
} from '../utils/buildUpdate';
import { BuildUpdateModal, type BuildUpdateScanResult } from './BuildUpdateModal';
import { isNativeFsEnabled, nativeCopyFile } from '../utils/nativeFs';
import { devicePartitionDir, openBuildRoot } from '../utils/deviceRoot';
import { TOOLS_CHANGED_EVENT, fetchToolsStatus, normalizeToolsStatus, type ToolsStatus } from '../utils/toolsDir';

/**
 * Обновление записанной сборки: что передать конвейеру выгрузки.
 * Updating a written build: what to hand to the export pipeline.
 */
interface BuildUpdateRun {
  build: SavedBuildRecord;
  root: any;
  profile: (typeof TARGET_SYSTEM_PROFILES)[number];
  rows: any[];
  /** Номер строки → путь уже записанного рома (только медиа и описание). / Row → written ROM path (media and description only). */
  refresh: Map<number, string>;
  /** Номер строки → старая запись сборки, которую заменяет новая версия. / Row → the old build item replaced by the new edition. */
  replaced: Map<number, SavedBuildItem>;
  /** Номер строки → номер в build.items. / Row → index in build.items. */
  itemIndex: Map<number, number>;
  /** Номер строки → запись gamelist.xml на флешке. / Row → the card's gamelist.xml entry. */
  cardEntries: Map<number, GamelistEntry>;
  /** Номер строки → медиа, которые изменились. / Row → media that changed. */
  forceMedia: Map<number, Set<BuildMediaKind>>;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
import {
  useI18n,
  localizeGenre,
  localizeDifficulty,
  localizePresetCategory,
} from '../i18n/translations';

interface SmartBuildsAndConverterTabProps {
  scannedRows: UnifiedGameRow[];
  modeShortCode: string;
  activeRunning: boolean;
  isNativeDesktopHost?: boolean;
  selectedGameId: string;
  onSelectGameId: (id: string) => void;
  onStartSimulatedTask: (taskLabel: string, steps: string[]) => void;
  onUpdateLiveProgress?: (running: boolean, pct: number, text: string) => void;
  onAddLog?: (msg: string) => void;
  portMasterCatalog?: PortMasterGame[];
  portMasterBuildSlugs?: string[];
  onRemoveBuildPort?: (slug: string) => void;
  onSetBuildPortSlugs?: (slugs: string[]) => void;
  portMasterSourceConfigs?: Record<string, PortMasterSourceConfig>;
  savedBuildsProp?: SavedBuildRecord[];
  onSavedBuildsChanged?: (next: SavedBuildRecord[]) => void;
  /** builds: раздел «Сборки»; converter: Конвертер в Инструментах. / builds: the Builds section; converter: Tools. */
  variant?: 'builds' | 'converter';
  /** Выбранная карточка сборки для правой колонки. / The chosen build card for the right column. */
  onSelectBuildCard?: (info: SelectedBuildInfo | null) => void;
}

export interface SelectedBuildInfo {
  title: string;
  desc: string;
  own: boolean;
  stats: BuildCardStat[];
  onOpen: () => void;
}

// Extracts uncompressed (ZIP Method 0 / Store) entries from native chdman extractcd response
function extractStoredZipEntries(zipBytes: Uint8Array): Array<{ name: string; data: Uint8Array }> {
  const dv = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let eocdOffset = -1;
  const searchStart = Math.max(0, zipBytes.byteLength - 65558);
  for (let i = zipBytes.byteLength - 22; i >= searchStart; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return [];

  const totalEntries = dv.getUint16(eocdOffset + 10, true);
  let cdOffset = dv.getUint32(eocdOffset + 16, true);
  const dec = new TextDecoder('utf-8');
  const results: Array<{ name: string; data: Uint8Array }> = [];

  for (let idx = 0; idx < totalEntries && cdOffset + 46 <= zipBytes.byteLength; idx++) {
    if (dv.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compSize = dv.getUint32(cdOffset + 20, true);
    const fnameLen = dv.getUint16(cdOffset + 28, true);
    const extraLen = dv.getUint16(cdOffset + 30, true);
    const commentLen = dv.getUint16(cdOffset + 32, true);
    const localHdrOff = dv.getUint32(cdOffset + 42, true);

    const fname = dec.decode(zipBytes.subarray(cdOffset + 46, cdOffset + 46 + fnameLen));
    cdOffset += 46 + fnameLen + extraLen + commentLen;

    if (localHdrOff + 30 <= zipBytes.byteLength && dv.getUint32(localHdrOff, true) === 0x04034b50) {
      const lFnameLen = dv.getUint16(localHdrOff + 26, true);
      const lExtraLen = dv.getUint16(localHdrOff + 28, true);
      const dataStart = localHdrOff + 30 + lFnameLen + lExtraLen;
      const dataEnd = Math.min(zipBytes.byteLength, dataStart + compSize);
      results.push({ name: fname, data: zipBytes.subarray(dataStart, dataEnd) });
    }
  }
  return results;
}

export const SmartBuildsAndConverterTab: React.FC<SmartBuildsAndConverterTabProps> = ({
  scannedRows,
  modeShortCode,
  activeRunning,
  isNativeDesktopHost = false,
  selectedGameId,
  onSelectGameId,
  onStartSimulatedTask,
  onUpdateLiveProgress,
  onAddLog,
  portMasterCatalog = [],
  portMasterBuildSlugs = [],
  onRemoveBuildPort,
  onSetBuildPortSlugs,
  portMasterSourceConfigs = {},
  savedBuildsProp,
  onSavedBuildsChanged,
  variant = 'builds',
  onSelectBuildCard,
}) => {
  const { t, tf, locale } = useI18n();

  // Виды раздела: галерея боксартов, страница готовой или своей сборки, конструктор, запись.
  // В Инструментах (variant="converter") только конструктор и запись.
  // Section views: box art gallery, a ready-made or own build page, the builder, writing.
  // In Tools (variant="converter") only the builder and writing.
  const isConverter = variant === 'converter';
  const [buildsSubTab, setBuildsSubTab] = useState<
    'gallery' | 'preset_detail' | 'saved_detail' | 'custom_filter' | 'converter_export'
  >(isConverter ? 'custom_filter' : 'gallery');
  const [openPresetId, setOpenPresetId] = useState<string | null>(null);
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);
  const [selectedCardKey, setSelectedCardKey] = useState<string | null>(null);

  const [savedBuilds, setSavedBuildsState] = useState<SavedBuildRecord[]>(() =>
    savedBuildsProp && savedBuildsProp.length > 0 ? savedBuildsProp : loadSavedBuildsLocal()
  );
  const [updateModalBuild, setUpdateModalBuild] = useState<SavedBuildRecord | null>(null);
  // Сборка, открытая в окне «Посмотреть сборку». / Build shown in the "View build" window.
  const [viewBuildId, setViewBuildId] = useState<string | null>(null);
  const viewBuild = viewBuildId ? savedBuilds.find((b) => b.id === viewBuildId) || null : null;

  const setSavedBuilds = (next: SavedBuildRecord[]) => {
    setSavedBuildsState(next);
    onSavedBuildsChanged?.(next);
  };

  useEffect(() => {
    if (Array.isArray(savedBuildsProp)) {
      setSavedBuildsState(savedBuildsProp);
    }
  }, [savedBuildsProp]);

  useEffect(() => {
    if (!savedBuildsProp) {
      syncSavedBuildsWithServer()
        .then((list) => {
          if (Array.isArray(list) && list.length > 0) {
            setSavedBuildsState(list);
            onSavedBuildsChanged?.(list);
          }
        })
        .catch(() => {});
    }
  }, []);

  const queuedPortMasterGames = useMemo(() => {
    const slugSet = new Set(portMasterBuildSlugs);
    return portMasterCatalog.filter((g) => slugSet.has(g.slug));
  }, [portMasterCatalog, portMasterBuildSlugs]);

  const [presetCategoryFilter, setPresetCategoryFilter] = useState<
    'all' | 'age' | 'mood_audience' | 'genre' | 'bitness' | 'status'
  >('all');

  // Своя библиотека без примеров: счётчики «Сборок» равны Библиотеке (B4/Q5).
  // Встроенные примеры показываются, только пока библиотека пуста.
  // Own library only: Builds counters match the Library (B4/Q5).
  // Built-in examples are shown only while the library is empty.
  const allEnrichedGames: EnrichedBuildGame[] = useMemo(() => {
    // Без библиотеки — пусто, без выдуманных игр (решение №16). / No library: empty, no made-up games.
    const baseList = scannedRows;
    return baseList.map(enrichGameForBuild);
  }, [scannedRows]);

  // ==========================================================================
  // MULTI-PASS CUMULATIVE EXPORT QUEUE ("Задание на выгрузку")
  // ==========================================================================
  const [customBuildName, setCustomBuildName] = useState<string>(
    () => tf('builds.saved.defaultName', { profile: 'AegisROM v0.5' })
  );
  // Задание начинается пустым (раньше тут были демо-игры из прототипа, Q6).
  // The queue starts empty (it used to hold prototype demo games, Q6).
  const [queuedGameIds, setQueuedGameIds] = useState<string[]>([]);
  const [filterPassCount, setFilterPassCount] = useState<number>(1);

  const queuedGames = useMemo(() => {
    const setIds = new Set(queuedGameIds);
    return allEnrichedGames.filter((g) => setIds.has(g.id));
  }, [allEnrichedGames, queuedGameIds]);

  // ==========================================================================
  // MULTI-FILTER STATE FOR "СОБРАТЬ СВОЮ"
  // ==========================================================================
  const [filterConsole, setFilterConsole] = useState<string>('ALL');
  const [filterBitness, setFilterBitness] = useState<'ALL' | BitnessGroupTag>('ALL');
  const [filterAge, setFilterAge] = useState<'ALL' | AgeRatingTag>('ALL');
  const [filterDifficulty, setFilterDifficulty] = useState<'ALL' | DifficultyTag | 'girls'>('ALL');
  const [filterGenre, setFilterGenre] = useState<string>('ALL');
  const [filterRegion, setFilterRegion] = useState<string>('ALL');
  const [filterSearch, setFilterSearch] = useState<string>('');

  // Temporary checkboxes in the current filter view before clicking "Добавить в задание"
  const [checkedCandidateIds, setCheckedCandidateIds] = useState<Record<string, boolean>>({});

  const filteredCandidates = useMemo(() => {
    return allEnrichedGames.filter((g) => {
      if (filterConsole !== 'ALL' && g.consoleShort.toUpperCase() !== filterConsole) return false;
      if (filterBitness !== 'ALL' && g.bitnessGroup !== filterBitness) return false;
      if (filterAge !== 'ALL' && g.ageRating !== filterAge) return false;
      if (filterDifficulty === 'girls') {
        if (!g.girlsFavorite) return false;
      } else if (filterDifficulty !== 'ALL' && g.difficulty !== filterDifficulty) {
        return false;
      }
      if (filterGenre !== 'ALL') {
        const lg = g.genre.toLowerCase();
        if (filterGenre === 'fighting' && !lg.includes('файт') && !lg.includes('fight')) return false;
        if (filterGenre === 'racing' && !lg.includes('гонк') && !lg.includes('rac')) return false;
        if (filterGenre === 'platformer' && !lg.includes('платформ') && !lg.includes('platform')) return false;
        if (filterGenre === 'rpg' && !lg.includes('rpg') && !lg.includes('метроид') && !lg.includes('metroid')) return false;
        if (
          filterGenre === 'horror_action' &&
          !lg.includes('хоррор') &&
          !lg.includes('экшен') &&
          !lg.includes('стелс') &&
          !lg.includes('horror') &&
          !lg.includes('action') &&
          !lg.includes('stealth')
        )
          return false;
        if (
          filterGenre === 'cozy' &&
          !lg.includes('уютн') &&
          !lg.includes('сказк') &&
          !lg.includes('детск') &&
          !lg.includes('cozy') &&
          !lg.includes('fairy') &&
          !lg.includes('kids')
        )
          return false;
      }
      if (filterRegion !== 'ALL' && g.region.toUpperCase() !== filterRegion) return false;
      if (filterSearch.trim() !== '') {
        const q = filterSearch.toLowerCase();
        if (
          !g.title.toLowerCase().includes(q) &&
          !g.cleanFile.toLowerCase().includes(q) &&
          !g.genre.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    allEnrichedGames,
    filterConsole,
    filterBitness,
    filterAge,
    filterDifficulty,
    filterGenre,
    filterRegion,
    filterSearch,
  ]);

  const checkedCandidatesCount = useMemo(() => {
    return filteredCandidates.filter((c) => checkedCandidateIds[c.id]).length;
  }, [filteredCandidates, checkedCandidateIds]);

  const handleToggleCandidateCheck = (id: string) => {
    setCheckedCandidateIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectAllFilteredCandidates = (select: boolean) => {
    const next = { ...checkedCandidateIds };
    for (const c of filteredCandidates) {
      next[c.id] = select;
    }
    setCheckedCandidateIds(next);
  };

  const handleAddCheckedCandidatesToQueue = () => {
    const toAdd = filteredCandidates.filter((c) => checkedCandidateIds[c.id]).map((c) => c.id);
    if (toAdd.length === 0) return;

    setQueuedGameIds((prev) => Array.from(new Set([...prev, ...toAdd])));
    setFilterPassCount((p) => p + 1);
    onAddLog?.(
      tf('builds.custom.addedCheckedLog', {
        count: toAdd.length,
        pass: filterPassCount,
        total: new Set([...queuedGameIds, ...toAdd]).size,
      })
    );
  };

  const handleAddAllFilteredToQueue = () => {
    const toAdd = filteredCandidates.map((c) => c.id);
    if (toAdd.length === 0) return;
    setQueuedGameIds((prev) => Array.from(new Set([...prev, ...toAdd])));
    setFilterPassCount((p) => p + 1);
    onAddLog?.(tf('builds.custom.addedAllLog', { count: toAdd.length }));
  };

  // ==========================================================================
  // FLASH DRIVE CAPACITY CALCULATOR STATE (16 / 32 / 64 / 128 / 256 GB MINUS USED)
  // ==========================================================================
  const [flashCapacityTier, setFlashCapacityTier] = useState<FlashDriveCapacityTier>(64);
  const [customUsedSpaceGB, setCustomUsedSpaceGB] = useState<number>(6.0);
  const [presetCapacityOverrides, setPresetCapacityOverrides] = useState<
    Record<string, FlashDriveCapacityTier>
  >({});

  const handleSelectFlashTier = (tier: FlashDriveCapacityTier) => {
    setFlashCapacityTier(tier);
    const spec = FLASH_DRIVE_CAPACITY_SPECS.find((s) => s.nominalGB === tier);
    if (spec) {
      setCustomUsedSpaceGB(spec.defaultSystemUsedGB);
      if (tier === 0) {
        onAddLog?.(t('builds.flash.noLimitLog'));
      } else {
        const b = calculateFlashDriveNetBudget(tier, spec.defaultSystemUsedGB);
        onAddLog?.(
          tf('builds.flash.selectedTierLog', {
            tier,
            real: b.realFormattedGB,
            used: b.usedOrSystemGB,
            avail: b.netAvailableGB,
            mb: b.netAvailableMB,
          })
        );
      }
    }
  };

  const activeFlashBudget = useMemo(
    () => calculateFlashDriveNetBudget(flashCapacityTier, customUsedSpaceGB),
    [flashCapacityTier, customUsedSpaceGB]
  );

  // Dynamically discover all unique consoles present in the scanned/enriched library
  const availableConsolesInBuilds = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();
    for (const g of allEnrichedGames) {
      const code = g.consoleShort.toUpperCase();
      const prev = map.get(code);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(code, { code, name: g.console || code, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [allEnrichedGames]);

  // Auto-build random selection from current filters under target flash capacity
  const handleLuckyRandomAutoBuild = (addDirectlyToQueue: boolean) => {
    if (filteredCandidates.length === 0) {
      onAddLog?.(t('builds.lucky.noMatchesErr'));
      return;
    }
    const targetTier = flashCapacityTier === 0 ? 64 : flashCapacityTier;
    const budget =
      flashCapacityTier === 0
        ? calculateFlashDriveNetBudget(64, 6.0)
        : activeFlashBudget;

    const { picked, totalPickedMB } = buildLuckyRandomSelectionUnderCapacity(
      filteredCandidates,
      budget.netAvailableMB
    );

    const nextChecks: Record<string, boolean> = {};
    for (const p of picked) {
      nextChecks[p.id] = true;
    }
    setCheckedCandidateIds(nextChecks);

    const consoleLabel = filterConsole === 'ALL' ? t('builds.presets.allConsoles') : filterConsole;
    const luckyTitle = tf('builds.lucky.buildTitleTpl', { console: consoleLabel, tier: targetTier });
    setCustomBuildName(luckyTitle);

    if (addDirectlyToQueue) {
      const pickedIds = picked.map((p) => p.id);
      setQueuedGameIds(pickedIds);
      setFilterPassCount((c) => c + 1);
      onAddLog?.(
        tf('builds.lucky.builtLog', {
          count: picked.length,
          mb: totalPickedMB,
          console: consoleLabel,
          tier: targetTier,
          avail: budget.netAvailableGB,
        })
      );
    } else {
      onAddLog?.(
        tf('builds.lucky.checkedLog', {
          count: picked.length,
          mb: totalPickedMB,
          tier: targetTier,
        })
      );
    }
  };

  const handleApplyPresetToQueue = (
    preset: ThematicBuildPreset,
    mode: 'append' | 'replace_and_convert' | 'open_in_filter'
  ) => {
    const rawMatched = allEnrichedGames.filter(preset.filterFn);
    const effectiveTier = presetCapacityOverrides[preset.id] ?? flashCapacityTier;
    const presetBudget =
      effectiveTier === flashCapacityTier
        ? activeFlashBudget
        : calculateFlashDriveNetBudget(effectiveTier);
    const matched = fitGamesToFlashCapacity(rawMatched, presetBudget.netAvailableMB);
    const matchedIds = matched.map((m) => m.id);
    const presetTitleLoc = t(`preset.${preset.id}.title`, preset.title);
    const capacitySuffix =
      effectiveTier > 0
        ? tf('builds.preset.capacitySuffix', {
            tier: effectiveTier,
            max: presetBudget.netAvailableGB,
          })
        : '';

    if (mode === 'open_in_filter') {
      const checkedMap: Record<string, boolean> = {};
      for (const m of matched) checkedMap[m.id] = true;
      setCheckedCandidateIds(checkedMap);
      setCustomBuildName(`${presetTitleLoc}${capacitySuffix}`);
      setBuildsSubTab('custom_filter');
      onAddLog?.(
        tf('builds.preset.openedLog', {
          title: presetTitleLoc,
          count: matched.length,
          suffix: capacitySuffix,
        })
      );
      return;
    }

    if (mode === 'append') {
      setQueuedGameIds((prev) => Array.from(new Set([...prev, ...matchedIds])));
      setFilterPassCount((p) => p + 1);
      onAddLog?.(
        tf('builds.preset.appendedLog', {
          title: presetTitleLoc,
          count: matched.length,
          suffix: capacitySuffix,
        })
      );
      return;
    }

    // replace_and_convert
    setQueuedGameIds(matchedIds);
    setCustomBuildName(`${presetTitleLoc}${capacitySuffix}`);
    setSelectedTargetProfileId(preset.recommendedTargetId);
    const recProfile =
      TARGET_SYSTEM_PROFILES.find((p) => p.id === preset.recommendedTargetId) ||
      TARGET_SYSTEM_PROFILES[0];
    setFormatOverrides(recProfile.defaultFormats);
    setBuildsSubTab('converter_export');
    onAddLog?.(
      tf('builds.preset.selectedLog', {
        title: presetTitleLoc,
        count: matched.length,
        suffix: capacitySuffix,
      })
    );
  };

  // ==========================================================================
  // TARGET SYSTEM & FORMAT CONVERTER STATE
  // ==========================================================================
  const [selectedTargetProfileId, setSelectedTargetProfileId] = useState<string>('r36s_arkos');
  const selectedProfile = useMemo(
    () =>
      TARGET_SYSTEM_PROFILES.find((p) => p.id === selectedTargetProfileId) ||
      TARGET_SYSTEM_PROFILES[0],
    [selectedTargetProfileId]
  );

  // Per-console target format overrides (e.g. PSX -> .chd or .iso or .bin+.cue or .pbp)
  const [formatOverrides, setFormatOverrides] = useState<Record<string, string>>(
    TARGET_SYSTEM_PROFILES[0].defaultFormats
  );

  const handleSelectTargetProfile = (profileId: string) => {
    setSelectedTargetProfileId(profileId);
    const found = TARGET_SYSTEM_PROFILES.find((p) => p.id === profileId);
    if (found) {
      setFormatOverrides({ ...found.defaultFormats });
      onAddLog?.(
        tf('builds.conv.targetSysChangedLog', {
          name: t(`profile.${found.id}.short`, found.shortName),
        })
      );
    }
  };

  const handleOverrideConsoleFormat = (consoleCode: string, newExt: string) => {
    setFormatOverrides((prev) => ({ ...prev, [consoleCode]: newExt }));
    onAddLog?.(tf('builds.conv.fmtChangedLog', { console: consoleCode, ext: newExt }));
  };

  // Native desktop chdman.exe status check
  const [chdmanStatus, setChdmanStatus] = useState<{
    checked: boolean;
    available: boolean;
    path: string;
    /** Откуда взят chdman (ключ extTools.src.*). / Where chdman came from (extTools.src.* key). */
    source: string;
    /** Куда класть chdman, если его нет. / Where to put chdman when it is missing. */
    toolsDir: string;
    exe: string;
  }>({ checked: false, available: false, path: '', source: '', toolsDir: '', exe: 'chdman' });

  const applyToolsStatus = (data: ToolsStatus | null) => {
    setChdmanStatus({
      checked: true,
      available: Boolean(data?.chdmanAvailable),
      path: data?.chdmanPath || '',
      source: data?.chdmanSource || '',
      toolsDir: data?.toolsDir || '',
      exe: data?.chdmanExe || 'chdman',
    });
  };

  const refreshChdmanStatus = () => {
    void fetchToolsStatus().then(applyToolsStatus);
  };

  useEffect(() => {
    refreshChdmanStatus();
    window.addEventListener(TOOLS_CHANGED_EVENT, refreshChdmanStatus);
    return () => window.removeEventListener(TOOLS_CHANGED_EVENT, refreshChdmanStatus);
  }, [isNativeDesktopHost]);

  const handleSelectChdmanExe = async () => {
    try {
      const resp = await fetch('/api/native/converter/select-chdman', { method: 'POST' });
      const data = await resp.json();
      applyToolsStatus(normalizeToolsStatus(data));
      if (data.chdmanAvailable) {
        onAddLog?.(tf('builds.conv.chdmanLinkedLog', { path: data.chdmanPath }));
      } else if (data.error) {
        onAddLog?.(tf('builds.conv.chdmanErrLog', { err: data.error }));
      }
    } catch (err) {
      onAddLog?.(tf('builds.conv.chdmanNativeOnlyLog', { err: String(err) }));
    }
  };

  // Compute full conversion plan for every game in the queue
  const [copyBiosToBuild, setCopyBiosToBuild] = useState<boolean>(() => loadBuildCopyBiosPref());
  // Окно параметров выгрузки (медиа, пропуск готовых) / Export settings dialog (media, skipping)
  const [exportOptionsOpen, setExportOptionsOpen] = useState(false);
  // Идёт выгрузка и её отмена (кнопка «Остановить» и общая СТОП). / A running export and its cancel.
  const [exportRunning, setExportRunning] = useState(false);
  const exportCancelRef = useRef<AbortController | null>(null);
  // Заливка по Wi-Fi: окно и папка последней выгруженной сборки (если путь известен).
  // Wi-Fi upload: the window and the folder of the last exported build (when the path is known).
  const [wifiOpen, setWifiOpen] = useState(false);
  const [saveSyncOpen, setSaveSyncOpen] = useState(false);
  const [wifiBuildDir, setWifiBuildDir] = useState('');

  // Строка плана выгрузки для игры под профиль и форматы (то же для обновления сборки).
  // An export plan row for a game under a profile and formats (also used by build updates).
  const makePlanRow = (
    g: EnrichedBuildGame,
    profile: (typeof TARGET_SYSTEM_PROFILES)[number],
    overrides: Record<string, string>
  ) => {
    const cShort = g.consoleShort.toUpperCase();
    const targetExt =
      overrides[cShort] || profile.defaultFormats[cShort] || g.sourceExt;
    const rule = describeFormatConversion(cShort, g.sourceExt, targetExt);
    const { folderPath, outputFileName, cueFileName, baseWithRegion } = resolveTargetFolderForGame(
      profile,
      g,
      targetExt
    );
    const isMultiDisc = Boolean(g.isMultiDisc && g.discs && g.discs.length > 1);
    const discCount = isMultiDisc ? g.discs!.length : undefined;
    const m3uFileName = isMultiDisc ? `${baseWithRegion}.m3u` : undefined;
    const estimatedOutputMB = Math.max(0.1, Math.round(g.sizeMB * rule.sizeRatio * 10) / 10);
    const canConvertRightNow =
      rule.conversionKind === 'copy' ||
      rule.conversionKind === 'builtin_binary' ||
      (rule.conversionKind === 'chdman_required' && chdmanStatus.available);

    return {
      game: g,
      sourceExt: g.sourceExt,
      targetExt,
      rule,
      folderPath,
      outputFileName,
      cueFileName,
      baseWithRegion,
      isMultiDisc,
      discCount,
      m3uFileName,
      estimatedOutputMB,
      canConvertRightNow,
    };
  };
  type PlanRow = ReturnType<typeof makePlanRow>;

  const conversionPlanRows = useMemo(
    () => queuedGames.map((g) => makePlanRow(g, selectedProfile, formatOverrides)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queuedGames, formatOverrides, selectedProfile, chdmanStatus.available]
  );
  // Те же значения под другими именами: выгрузка в режиме обновления подменяет их своими.
  // The same values under other names: the export in update mode swaps in its own.
  const builderPlanRows = conversionPlanRows;
  const builderProfile = selectedProfile;
  const builderBuildName = customBuildName;
  const builderPortGames = queuedPortMasterGames;

  const totalSourceMB = useMemo(
    () => Math.round(conversionPlanRows.reduce((acc, r) => acc + r.game.sizeMB, 0) * 10) / 10,
    [conversionPlanRows]
  );
  const totalTargetMB = useMemo(
    () =>
      Math.round(conversionPlanRows.reduce((acc, r) => acc + r.estimatedOutputMB, 0) * 10) / 10,
    [conversionPlanRows]
  );
  const convertedFilesCount = useMemo(
    () =>
      conversionPlanRows.filter(
        (r) => r.rule.actionType !== 'keep_as_is' && r.canConvertRightNow
      ).length,
    [conversionPlanRows]
  );
  const missingChdmanCount = useMemo(
    () =>
      conversionPlanRows.filter((r) => r.rule.requiresChdman && !chdmanStatus.available).length,
    [conversionPlanRows, chdmanStatus.available]
  );

  // Helper to persist current build configuration + target paths into Saved Builds history
  const persistCurrentBuildRecord = async (
    exportFolderName?: string,
    overrideItems?: SavedBuildItem[]
  ) => {
    const buildItems: SavedBuildItem[] =
      overrideItems ||
      conversionPlanRows.map((row) => ({
        gameId: row.game.id,
        title: row.game.title,
        consoleShort: row.game.consoleShort.toUpperCase(),
        cleanFile: row.game.cleanFile || row.game.oldFile,
        oldFile: row.game.oldFile || row.game.cleanFile,
        region: row.game.region || 'USA',
        crc32: row.game.crc32 || 'A1B2C3D4',
        sourceExt: row.sourceExt,
        targetExt: row.targetExt,
        folderPath: row.folderPath,
        targetPath:
          row.isMultiDisc && row.m3uFileName
            ? `${row.folderPath}/${row.baseWithRegion}/${row.m3uFileName}`
            : `${row.folderPath}/${row.cueFileName || row.outputFileName}`,
        discCount: row.discCount,
        m3uFileName: row.m3uFileName,
      }));

    const now = new Date().toISOString();
    const existingIdx = savedBuilds.findIndex(
      (b) => b.name.trim().toLowerCase() === customBuildName.trim().toLowerCase() &&
        b.targetProfileId === selectedProfile.id
    );

    const profileShort = t(`profile.${selectedProfile.id}.short`, selectedProfile.shortName);
    const record: SavedBuildRecord = {
      id: existingIdx >= 0 ? savedBuilds[existingIdx].id : `build_${Date.now()}`,
      name: customBuildName.trim() || tf('builds.saved.defaultName', { profile: profileShort }),
      targetProfileId: selectedProfile.id,
      targetProfileName: profileShort,
      exportFolderName:
        exportFolderName ||
        (existingIdx >= 0 ? savedBuilds[existingIdx].exportFolderName : undefined),
      flashCapacityTier,
      formatOverrides: { ...formatOverrides },
      createdAt: existingIdx >= 0 ? savedBuilds[existingIdx].createdAt : now,
      updatedAt: now,
      lastSyncedAt: now,
      items: buildItems,
      portMasterSlugs: [...portMasterBuildSlugs],
      knownLibraryIds: knownIdsForBuild(buildConsoles({ items: buildItems }), allEnrichedGames),
    };

    const nextList =
      existingIdx >= 0
        ? savedBuilds.map((b, idx) => (idx === existingIdx ? record : b))
        : [record, ...savedBuilds];

    const saved = await syncSavedBuildsWithServer(nextList);
    setSavedBuilds(saved);
    return record;
  };

  const handleSaveBuildSnapshotClick = async () => {
    const rec = await persistCurrentBuildRecord();
    onAddLog?.(
      tf('builds.saved.savedLog', {
        name: rec.name,
        roms: rec.items.length,
        pm: rec.portMasterSlugs.length,
      })
    );
  };

  const handleLoadSavedBuild = (b: SavedBuildRecord) => {
    setCustomBuildName(b.name);
    setSelectedTargetProfileId(b.targetProfileId);
    setFormatOverrides(b.formatOverrides || {});
    setFlashCapacityTier(b.flashCapacityTier || 64);

    // Match saved items by gameId or fallback by title + console
    const resolvedIds: string[] = [];
    for (const item of b.items) {
      const hit =
        allEnrichedGames.find((g) => g.id === item.gameId) ||
        allEnrichedGames.find(
          (g) =>
            g.consoleShort.toUpperCase() === item.consoleShort.toUpperCase() &&
            g.title.toLowerCase() === item.title.toLowerCase()
        );
      if (hit) resolvedIds.push(hit.id);
    }
    setQueuedGameIds(resolvedIds);
    if (onSetBuildPortSlugs && Array.isArray(b.portMasterSlugs)) {
      onSetBuildPortSlugs(b.portMasterSlugs);
    }
    setBuildsSubTab('converter_export');
    onAddLog?.(
      tf('builds.saved.loadedLog', {
        name: b.name,
        roms: resolvedIds.length,
        pm: b.portMasterSlugs?.length || 0,
      })
    );
  };

  const handleDeleteSavedBuild = async (buildId: string) => {
    const nextList = savedBuilds.filter((b) => b.id !== buildId);
    const saved = await syncSavedBuildsWithServer(nextList);
    setSavedBuilds(saved);
    onAddLog?.(t('builds.saved.deletedLog'));
  };

  // Удаление игры или порта из сохранённой сборки (файлы на флешке не трогаем).
  // Remove a game or port from a saved build (files on the drive stay untouched).
  const updateSavedBuild = async (build: SavedBuildRecord, patch: Partial<SavedBuildRecord>) => {
    const updated: SavedBuildRecord = { ...build, ...patch, updatedAt: new Date().toISOString() };
    const nextList = savedBuilds.map((b) => (b.id === build.id ? updated : b));
    setSavedBuilds(nextList);
    const saved = await syncSavedBuildsWithServer(nextList);
    setSavedBuilds(saved);
  };

  const handleRemoveBuildItem = async (build: SavedBuildRecord, index: number) => {
    const item = build.items[index];
    if (!item) return;
    await updateSavedBuild(build, { items: build.items.filter((_, i) => i !== index) });
    onAddLog?.(tf('builds.view.removedLog', { title: item.title, name: build.name }));
  };

  const handleRemoveBuildPort = async (build: SavedBuildRecord, slug: string) => {
    await updateSavedBuild(build, {
      portMasterSlugs: (build.portMasterSlugs || []).filter((s) => s !== slug),
    });
    onAddLog?.(tf('builds.view.removedLog', { title: slug, name: build.name }));
  };

  // ==========================================================================
  // ОБНОВЛЕНИЕ ЗАПИСАННОЙ СБОРКИ ИЗ БИБЛИОТЕКИ / UPDATING A WRITTEN BUILD FROM THE LIBRARY
  // Сначала проверка флешки и план (ничего не пишет), потом запись только выбранного тем же
  // конвейером, что и выгрузка. / First the card check and plan (writes nothing), then only the
  // chosen part is written by the same pipeline as the export.
  // ==========================================================================
  const profileOfBuild = (b: SavedBuildRecord) =>
    TARGET_SYSTEM_PROFILES.find((p) => p.id === b.targetProfileId) || TARGET_SYSTEM_PROFILES[0];
  const libRowHasFile = (g: UnifiedGameRow) => Boolean(g.fileObj) || Boolean(g.discs?.some((d) => d.fileObj));
  // Игра библиотеки и запись gamelist.xml на флешке для каждой строки плана.
  // The library game and the card's gamelist.xml entry for each plan entry.
  const updateCtxRef = useRef(new Map<string, { lib: EnrichedBuildGame; cardEntry?: GamelistEntry }>());

  const scanBuildForUpdate = async (
    build: SavedBuildRecord,
    root: any,
    onProgress: (done: number, total: number) => void
  ): Promise<BuildUpdateScanResult> => {
    const prof = profileOfBuild(build);
    const opts = loadBuildExportOptions();
    const layout = profileMediaLayout(prof.mediaFolders);
    const wantMedia = opts.includeMedia && layout !== 'none';
    const wantGamelist = opts.writeGamelist && prof.gamelistFormat === 'emulationstation_xml';
    // Те же правила корня, что и при записи. / The same root rules as when writing.
    const card = new CardFolderReader((await openBuildRoot(root, prof.id, { keepNested: true })).root);
    const mediaIndex = new MediaSourceIndex();
    const index = indexLibrary(allEnrichedGames);
    const matched = new Set<string>();
    const entries: BuildUpdateEntry[] = [];
    const ctx = new Map<string, { lib: EnrichedBuildGame; cardEntry?: GamelistEntry }>();
    let onCard = 0;
    let done = 0;
    let next = 0;
    const items = build.items;
    const overrides = build.formatOverrides || {};

    const checkItem = async (i: number) => {
      const item = items[i];
      const lib = matchBuildItem(item, index);
      if (lib) matched.add(lib.id);
      const facts: BuildItemFacts = { itemIndex: i, item, lib, hasFile: lib ? libRowHasFile(lib) : false, onCard: false };
      facts.onCard = ((await card.fileSize(item.targetPath)) ?? 0) > 0;
      if (facts.onCard) onCard++;
      let cardEntry: GamelistEntry | undefined;
      if (lib) {
        const row = makePlanRow(lib, prof, overrides);
        facts.newFolderPath = row.folderPath;
        facts.newStem = row.baseWithRegion;
        if (facts.onCard && wantGamelist) {
          cardEntry = await card.gamelistEntry(item.folderPath, pathInConsoleFolder(item.targetPath, item.folderPath));
          if (!cardEntry) {
            facts.noEntry = true;
          } else {
            const srcDir = lib.parentHandle || lib.discs?.[0]?.parentHandle;
            const srcEntry = await mediaIndex.gamelistEntry(
              srcDir,
              row.isMultiDisc ? lib.m3uFileName || lib.discs?.[0]?.oldFile || '' : lib.oldFile
            );
            facts.infoTags = diffGamelistInfo(libraryGameInfo(srcEntry?.fields, lib), lib.title, cardEntry);
          }
        }
        if (facts.onCard && wantMedia) {
          // Медиа ложатся под именем уже записанного рома. / Media go under the written ROM's name.
          const found = await findGameMedia(mediaIndex, row);
          const targets = planMediaTargets(layout, prof.mediaFolders, opts.mediaKinds, found, stemOfPath(item.targetPath));
          const kinds: BuildMediaKind[] = [];
          const changed: BuildMediaKind[] = [];
          for (const tg of targets) {
            const cardSize = await card.fileSize(`${item.folderPath}/${tg.folder}/${tg.name}`);
            if (cardSize === null) {
              kinds.push(tg.kind);
              continue;
            }
            let srcSize = -1;
            try {
              srcSize = (await tg.source.getFile()).size;
            } catch {}
            if (srcSize >= 0 && srcSize !== cardSize) {
              kinds.push(tg.kind);
              changed.push(tg.kind);
            } else if (wantGamelist && cardEntry && !cardEntry.fields[tg.kind]) {
              kinds.push(tg.kind);
            }
          }
          facts.mediaKinds = kinds;
          facts.mediaChanged = changed;
        }
      }
      const e = classifyBuildItem(facts);
      if (e) {
        entries.push(e);
        if (lib) ctx.set(e.id, { lib, cardEntry });
      }
    };

    const worker = async () => {
      while (next < items.length) {
        const i = next++;
        try {
          await checkItem(i);
        } catch {}
        done++;
        if (done % 25 === 0 || done === items.length) onProgress(done, items.length);
      }
    };
    onProgress(0, items.length);
    await Promise.all(Array.from({ length: 8 }, worker));

    const { fresh, older } = collectNewRomCandidates(build, allEnrichedGames, matched);
    for (const r of fresh) {
      const e = newRomEntry(r, true, libRowHasFile(r));
      entries.push(e);
      ctx.set(e.id, { lib: r });
    }
    for (const r of older) {
      const e = newRomEntry(r, false, libRowHasFile(r));
      entries.push(e);
      ctx.set(e.id, { lib: r });
    }
    entries.sort(
      (x, y) =>
        x.consoleShort.localeCompare(y.consoleShort) || x.title.localeCompare(y.title, undefined, { sensitivity: 'base' })
    );
    updateCtxRef.current = ctx;
    return {
      entries,
      onCard,
      total: items.length,
      wantMedia,
      wantGamelist,
      hasKnownIds: Array.isArray(build.knownLibraryIds),
    };
  };

  const applyBuildUpdate = async (build: SavedBuildRecord, root: any, chosen: BuildUpdateEntry[]) => {
    const prof = profileOfBuild(build);
    const ctx = updateCtxRef.current;
    const rows: PlanRow[] = [];
    const refresh = new Map<number, string>();
    const replaced = new Map<number, SavedBuildItem>();
    const itemIndex = new Map<number, number>();
    const cardEntries = new Map<number, GamelistEntry>();
    const forceMedia = new Map<number, Set<BuildMediaKind>>();
    for (const e of chosen) {
      if (!e.selected || !canApply(e)) continue;
      const c = ctx.get(e.id);
      if (!c) continue;
      const idx = rows.push(makePlanRow(c.lib, prof, build.formatOverrides || {})) - 1;
      if (e.itemIndex !== undefined) {
        itemIndex.set(idx, e.itemIndex);
        const old = build.items[e.itemIndex];
        if (e.apply === 'refresh') refresh.set(idx, old.targetPath);
        else replaced.set(idx, old);
      }
      if (c.cardEntry) cardEntries.set(idx, c.cardEntry);
      if (e.forceMedia) forceMedia.set(idx, new Set(e.forceMedia));
    }
    if (rows.length === 0) return;
    onAddLog?.(
      tf('bu.log.start', {
        name: build.name,
        full: rows.length - refresh.size,
        refresh: refresh.size,
        folder: root?.name || '',
      })
    );
    // Ромы пишутся заново (размер мог совпасть при другом CRC). / ROMs are rewritten (same size, other CRC is possible).
    const opts = { ...loadBuildExportOptions(), skipExisting: false };
    await handleRunBuildExportAndConversion(opts, {
      build,
      root,
      profile: prof,
      rows,
      refresh,
      replaced,
      itemIndex,
      cardEntries,
      forceMedia,
    });
  };

  // Подсказка на карточке сборки без чтения флешки: другие версии ромов и новые ромы.
  // A hint on the build card without reading the card: other ROM editions and new ROMs.
  const buildUpdateHints = useMemo(() => {
    const out = new Map<string, number>();
    const index = indexLibrary(allEnrichedGames);
    for (const b of savedBuilds) {
      const matched = new Set<string>();
      for (const it of b.items) {
        const lib = matchBuildItem(it, index);
        if (lib) matched.add(lib.id);
      }
      const { fresh } = collectNewRomCandidates(b, allEnrichedGames, matched);
      out.set(b.id, computeBuildSyncDiff(b, allEnrichedGames).length + fresh.length);
    }
    return out;
  }, [savedBuilds, allEnrichedGames]);

  // Медиа игры: те же источники, что у Библиотеки (ссылка из базы, gamelist.xml, папки рядом с ромом).
  // A game's media: the same sources as the Library (database link, gamelist.xml, folders next to the ROM).
  const findGameMedia = (index: MediaSourceIndex, item: (typeof conversionPlanRows)[number]) => {
    const g = item.game;
    const srcDir = g.parentHandle || g.discs?.[0]?.parentHandle;
    const names = [g.m3uFileName, g.multiDiscFolderName, g.discs?.[0]?.oldFile, g.isMultiDisc ? '' : g.oldFile].filter(
      (x): x is string => Boolean(x)
    );
    const primary = item.isMultiDisc ? names[0] || g.title : g.oldFile;
    return resolveGameMedia({ index, dir: srcDir, romFileName: primary, extraStems: [...names, g.title], row: g });
  };

  // Предварительная проверка для окна параметров: у скольких игр медиа найдутся при выгрузке.
  // Pre-check for the settings dialog: how many games will have media in the export.
  const checkMediaForPlan = async (): Promise<{ found: number; total: number }> => {
    const index = new MediaSourceIndex();
    const items = conversionPlanRows.filter((r) => r.game.fileObj || r.game.discs?.some((d) => d.fileObj));
    let found = 0;
    let next = 0;
    const worker = async () => {
      while (next < items.length) {
        const item = items[next++];
        try {
          const m = await findGameMedia(index, item);
          if (Object.keys(m).length > 0) found++;
        } catch {}
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    return { found, total: items.length };
  };

  // ==========================================================================
  // EXECUTE REAL EXPORT + FOLDER HIERARCHY CREATION + GENUINE FORMAT CONVERSION + PORTMASTER
  // ==========================================================================
  const handleRunBuildExportAndConversion = async (opts: BuildExportOptions, update?: BuildUpdateRun) => {
    // Обновление сборки идёт тем же конвейером, но со своим списком игр, профилем и папкой.
    // A build update runs through the same pipeline with its own games, profile and folder.
    const conversionPlanRows: PlanRow[] = update ? update.rows : builderPlanRows;
    const selectedProfile = update ? update.profile : builderProfile;
    const customBuildName = update ? update.build.name : builderBuildName;
    const queuedPortMasterGames = update ? [] : builderPortGames;
    if ((conversionPlanRows.length === 0 && queuedPortMasterGames.length === 0) || activeRunning || exportRunning)
      return;

    const win = window as any;
    let targetRootHandle: any = update ? update.root : null;
    if (!update && typeof win.showDirectoryPicker === 'function') {
      try {
        targetRootHandle = await win.showDirectoryPicker(pickerStartIn('export', { mode: 'readwrite' }));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (!targetRootHandle) {
      await persistCurrentBuildRecord();
      onStartSimulatedTask(
        tf('builds.conv.exportSimTitle', {
          name: customBuildName,
          roms: conversionPlanRows.length,
          pm: queuedPortMasterGames.length,
        }),
        [t('builds.conv.exportSimStep1'), t('builds.conv.exportSimStep2')]
      );
      return;
    }

    // Выбран сам раздел флешки (E:\ с psx, bios…): пути «EASYROMS/…» ведут в него, без вложенной EASYROMS.
    // The card partition itself was picked (E:\ with psx, bios…): "EASYROMS/…" paths lead into it, no nested EASYROMS.
    const pickedRootHandle = targetRootHandle;
    const buildRoot = await openBuildRoot(pickedRootHandle, selectedProfile.id, { keepNested: Boolean(update) });
    targetRootHandle = buildRoot.root;

    const startedAt = Date.now();
    let realConvertedCount = 0;
    let realCopiedCount = 0;
    let skippedExistingCount = 0;
    let skippedChdCount = 0;
    let errorCount = 0;
    let timeoutCount = 0;
    let doneCount = 0;
    let noFileCount = 0;
    let mediaFilesCount = 0;
    let mediaMissingCount = 0;
    // Сохранения со сборкой (шаг 7 плана 0.6.0). / Saves with the build (0.6.0 plan, step 7).
    const savesSync = { toDevice: 0, fromDevice: 0, conflicts: 0 };
    // Связи ромов сборки с библиотекой для сохранений по Wi-Fi. / Build ROM ↔ library links for Wi-Fi saves.
    const saveMapEntries: SaveMapEntry[] = [];
    const totalItems = conversionPlanRows.length;
    const exportedManifestItems: any[] = new Array(totalItems);

    // Папки, медиа и gamelist.xml / Folders, media and gamelist.xml
    const dirCache = new DirCache(targetRootHandle);
    const mediaIndex = new MediaSourceIndex();
    // Компоновка из окна выгрузки, иначе профиля (решение №7). / The layout from the export window, else the profile's.
    const mediaLayout = opts.mediaLayout || profileMediaLayout(selectedProfile.mediaFolders);
    const wantMedia = opts.includeMedia && mediaLayout !== 'none';
    const wantGamelist = opts.writeGamelist && selectedProfile.gamelistFormat === 'emulationstation_xml';
    const gamelistByFolder = new Map<string, BuildGamelistGame[]>();
    const preparedFolders = new Set<string>();
    const nativeMode = isNativeFsEnabled();
    const concurrency = defaultCopyConcurrency(nativeMode);
    const copyOpts = { skipSame: opts.skipExisting, diskCopy: nativeCopyFile };

    // Две линии: копирование (несколько потоков) и конвертация (один поток) идут одновременно.
    // Two lanes: copy (several at a time) and convert (one at a time) run side by side.
    // При обновлении игры «только медиа и описание» не копируют ром заново.
    // In an update, "media and description only" games do not copy the ROM again.
    const refreshIdx = update ? update.refresh : new Map<number, string>();
    const allLanes = planBuildLanes(conversionPlanRows, chdmanStatus.available);
    const lanes = {
      copy: allLanes.copy.filter((i) => !refreshIdx.has(i)),
      convert: allLanes.convert.filter((i) => !refreshIdx.has(i)),
    };
    const plan = summarizeBuildPlan(
      conversionPlanRows.filter((_, i) => !refreshIdx.has(i)),
      chdmanStatus.available
    );
    const laneOf = new Map<number, BuildLane>();
    lanes.copy.forEach((i) => laneOf.set(i, 'copy'));
    lanes.convert.forEach((i) => laneOf.set(i, 'convert'));

    // Отмена, журнал для продолжения, отчёт. / Cancel, resume journal, report.
    const cancelCtl = new AbortController();
    exportCancelRef.current = cancelCtl;
    setExportRunning(true);
    const unregisterStop = registerBuildStop(() => cancelCtl.abort());
    const isCancelled = () => cancelCtl.signal.aborted;
    const journal = new BuildJournal(targetRootHandle);
    const resumeKnown = opts.skipExisting ? await journal.load() : 0;
    const report = new BuildReport();
    const speed = new SpeedMeter();
    speed.add(0);

    // Состояние линий для строки прогресса. / Lane state for the progress line.
    const laneState = {
      copy: { done: 0, total: lanes.copy.length + refreshIdx.size, detail: '' },
      convert: { done: 0, total: lanes.convert.length, detail: '', title: '', startedAt: 0 },
    };
    const overallPct = () => Math.max(3, Math.round((doneCount / Math.max(1, totalItems)) * 95));
    const composeStatus = () => {
      const parts: string[] = [];
      if (laneState.copy.total > 0) {
        parts.push(
          tf('bq.status.copy', { done: laneState.copy.done, total: laneState.copy.total }) +
            (laneState.copy.detail ? `: ${laneState.copy.detail}` : '')
        );
      }
      if (laneState.convert.total > 0) {
        const c = laneState.convert;
        const running = c.startedAt ? ` (${formatDuration(Date.now() - c.startedAt)})` : '';
        parts.push(
          tf('bq.status.convert', { done: c.done, total: c.total }) +
            (c.detail || c.title ? `: ${c.detail || c.title}${running}` : '')
        );
      }
      const mbs = speed.mbPerSec();
      if (mbs !== null) parts.push(tf('bq.status.speed', { mbs: mbs >= 10 ? Math.round(mbs) : mbs.toFixed(1) }));
      parts.push(formatDuration(Date.now() - startedAt));
      return parts.join(' · ');
    };
    // Раз в секунду: видно, что процесс жив, даже если один файл конвертируется долго.
    // Once a second: shows the process is alive even when one file takes long to convert.
    const ticker = window.setInterval(() => {
      onUpdateLiveProgress?.(true, overallPct(), composeStatus());
    }, 1000);
    const progressLog = throttle(() => {
      onAddLog?.(
        tf('bx.log.progress', {
          done: doneCount,
          total: totalItems,
          copied: realCopiedCount,
          skipped: skippedExistingCount,
          converted: realConvertedCount,
        })
      );
    }, 10000);
    const saveJournalSoon = throttle(() => {
      journal.save().catch(() => {});
    }, 15000);

    onUpdateLiveProgress?.(
      true,
      3,
      tf('builds.conv.exportPrep', { total: totalItems, folder: targetRootHandle.name })
    );
    onAddLog?.(
      tf('builds.conv.exportStartLog', {
        name: customBuildName,
        total: totalItems,
        folder: targetRootHandle.name,
      })
    );
    onAddLog?.(
      tf('bq.log.plan', {
        copy: plan.copy.count,
        copyGb: (plan.copy.mb / 1024).toFixed(1),
        conv: plan.convert.count,
        convGb: (plan.convert.mb / 1024).toFixed(1),
      })
    );
    if (plan.chdmanMissing > 0) onAddLog?.(tf('bq.log.noChdman', { count: plan.chdmanMissing }));
    if (resumeKnown > 0) onAddLog?.(tf('bq.log.resume', { count: resumeKnown }));
    if (buildRoot.isPartition) onAddLog?.(tf('bx.log.partitionRoot', { folder: pickedRootHandle.name || '' }));
    if (buildRoot.strayNested) onAddLog?.(tf('bx.log.strayNested', { folder: buildRoot.strayNested }));
    onAddLog?.(
      tf('bx.log.mode', {
        n: concurrency,
        how: t(nativeMode ? 'bx.log.modeNative' : 'bx.log.modeBrowser'),
      })
    );

    // Имя медиа = имя рома в сборке; у «только медиа» — имя уже записанного рома.
    // Media name = the ROM's name in the build; for "media only" games, the written ROM's name.
    let refreshedCount = 0;
    const stemForMedia = (idx: number, item: (typeof conversionPlanRows)[number]) => {
      const rel = refreshIdx.get(idx);
      return rel !== undefined ? stemOfPath(rel) : item.baseWithRegion;
    };

    // Медиа рома: найти рядом с исходником и положить в папки устройства.
    // A ROM's media: find it next to the source and put it into the device's folders.
    const copyGameMedia = async (
      item: (typeof conversionPlanRows)[number],
      destStem: string,
      idx: number
    ): Promise<Partial<Record<BuildMediaKind, string>>> => {
      const rel: Partial<Record<BuildMediaKind, string>> = {};
      const found = await findGameMedia(mediaIndex, item);
      const targets = planMediaTargets(mediaLayout, selectedProfile.mediaFolders, opts.mediaKinds, found, destStem);
      if (targets.length === 0) {
        mediaMissingCount++;
        return rel;
      }
      const force = update?.forceMedia.get(idx);
      for (const tg of targets) {
        try {
          const dir = await dirCache.get(`${item.folderPath}/${tg.folder}`);
          const file = await tg.source.getFile();
          // Обновление: одинаковые по размеру медиа не переписываем, кроме изменившихся.
          // Update: same-size media are not rewritten, except the ones that changed.
          const mediaOpts = update ? { ...copyOpts, skipSame: !force?.has(tg.kind) } : copyOpts;
          const outcome = await copyFileToDir(file, dir, tg.name, mediaOpts);
          if (outcome === 'copied') mediaFilesCount++;
          rel[tg.kind] = `${tg.folder}/${tg.name}`;
        } catch {}
      }
      return rel;
    };

    // Готовые ромы и медиа по индексу: запись gamelist.xml появляется, когда есть и то и другое
    // (медиа конвертируемых игр копируются в линии копирования, не дожидаясь конвертации).
    // Finished ROMs and media by index: the gamelist.xml entry appears once both exist (media of
    // converted games are copied in the copy lane without waiting for the conversion).
    const romDoneByIdx = new Map<number, string>();
    const mediaByIdx = new Map<number, Partial<Record<BuildMediaKind, string>>>();
    const gamelistAdded = new Set<number>();
    const addGamelistIfReady = async (idx: number) => {
      if (!wantGamelist || gamelistAdded.has(idx)) return;
      const writtenRelativePath = romDoneByIdx.get(idx);
      const media = mediaByIdx.get(idx);
      if (writtenRelativePath === undefined || media === undefined) return;
      gamelistAdded.add(idx);
      const item = conversionPlanRows[idx];
      const g = item.game;
      const srcDir = g.parentHandle || g.discs?.[0]?.parentHandle;
      const srcEntry = await mediaIndex.gamelistEntry(
        srcDir,
        item.isMultiDisc ? g.m3uFileName || g.discs?.[0]?.oldFile || '' : g.oldFile
      );
      // Ручные правки редактора важнее. / Manual editor edits win.
      let info = libraryGameInfo(srcEntry?.fields, g);
      let gameMedia = media;
      const relInConsole = pathInConsoleFolder(writtenRelativePath, item.folderPath);
      // Обновление: чего нет в библиотеке, остаётся как было на флешке.
      // Update: whatever the library lacks stays as it was on the card.
      const cardEntry = update?.cardEntries.get(idx);
      if (cardEntry) {
        const merged = mergeWithCardEntry(info, media, cardEntry);
        info = merged.info;
        gameMedia = merged.media;
      }
      const list = gamelistByFolder.get(item.folderPath) || [];
      list.push({ path: relInConsole, name: g.title, media: gameMedia, info });
      gamelistByFolder.set(item.folderPath, list);
    };

    const itemHasFile = (item: (typeof conversionPlanRows)[number]) =>
      Boolean(item.game.fileObj) || Boolean(item.game.discs?.some((d) => d.fileObj));

    // Медиа конвертируемой игры (задача линии копирования). / A converted game's media (copy-lane task).
    const processMediaOnly = async (idx: number) => {
      const item = conversionPlanRows[idx];
      const existingRel = refreshIdx.get(idx);
      if (existingRel === undefined && !itemHasFile(item)) return;
      try {
        if (existingRel !== undefined) {
          romDoneByIdx.set(idx, existingRel);
          laneState.copy.detail = item.game.title;
        }
        await dirCache.get(item.folderPath);
        mediaByIdx.set(idx, wantMedia ? await copyGameMedia(item, stemForMedia(idx, item), idx) : {});
        await addGamelistIfReady(idx);
        if (existingRel !== undefined) refreshedCount++;
      } catch (err: any) {
        report.add('error', item.game.title, `media: ${String(err?.message || err)}`);
      } finally {
        if (existingRel !== undefined) {
          doneCount++;
          laneState.copy.done++;
          progressLog();
        }
      }
    };

    // Ошибка задачи: таймаут и остановка пишутся в отчёт отдельно. / Task error: timeouts and stops are reported apart.
    const noteTaskError = (title: string, err: any): string => {
      if (err instanceof BuildCancelledError) {
        report.add('cancelled', title, t('bq.report.cancelled'));
        return 'cancelled';
      }
      errorCount++;
      const msg = String(err?.message || err);
      if (err instanceof BuildTaskTimeoutError) {
        timeoutCount++;
        report.add('timeout', title, msg);
        onAddLog?.(tf('bq.log.timeout', { title, err: msg }));
        return `timeout: ${msg}`;
      }
      report.add('error', title, msg);
      onAddLog?.(tf('builds.conv.itemErrLog', { title, err: msg }));
      return `error: ${msg}`;
    };

    const processItem = async (item: (typeof conversionPlanRows)[number], idx: number, lane: BuildLane) => {
      const laneInfo = laneState[lane];
      // Текст прогресса текущей задачи: показывается в строке линии и сбрасывает сторож.
      // Current task progress text: shown on the lane line and resets the watchdog.
      let guard: GuardHandle | null = null;
      const progressText = (text: string) => {
        guard?.touch();
        laneInfo.detail = text;
      };
      // Задача с пределом времени; у конвертаций с процентами ещё и сторож «нет прогресса».
      // A task with a time limit; conversions that report percent also get a "no progress" watchdog.
      const guarded = <T,>(fn: () => Promise<T>, sizeMB: number): Promise<T> =>
        runGuarded(
          (g) => {
            guard = g;
            return fn();
          },
          lane === 'convert'
            ? {
                timeoutMs: convertTimeoutMs(sizeMB),
                idleMs: item.rule.requiresChdman ? undefined : CONVERT_IDLE_MS,
                parent: cancelCtl.signal,
              }
            : { timeoutMs: copyTimeoutMs(sizeMB), parent: cancelCtl.signal }
        );
      if (lane === 'convert') {
        laneState.convert.title = item.game.title;
        laneState.convert.detail = '';
        laneState.convert.startedAt = Date.now();
      }
      try {
        const currDir = await dirCache.get(item.folderPath);
        if (!preparedFolders.has(item.folderPath)) {
          preparedFolders.add(item.folderPath);
          for (const mDir of selectedProfile.mediaFolders) {
            try {
              await dirCache.get(`${item.folderPath}/${mDir}`);
            } catch {}
          }
        }
        progressText(item.game.title);
        const exportSinglePayloadToDir = async (
          destDirHandle: any,
          destFolderRelPath: string,
          stemWithRegion: string,
          srcFile: File,
          companionTracks: File[],
          cueText: string | undefined,
          unitSourceExt: string,
          // Папка исходного рома: там может лежать готовая копия (.aegis-copies). / The source ROM folder: a prepared copy may be there.
          srcDir?: any
        ): Promise<{ writtenRelPath: string; entryFileName: string; resultStatus: string }> => {
          const writeBytesToDest = async (fileName: string, data: BufferSource | string) => {
            const fh = await destDirHandle.getFileHandle(fileName, { create: true });
            const w = await fh.createWritable();
            await w.write(data);
            await w.close();
          };

          // Копия без конвертации. Строку в журнал пишем только для особых случаев (без chdman и т.п.):
          // 12 000 строк «скопировано» перерисовывали окно на каждой игре.
          // Copy without conversion. Only special cases (no chdman etc.) go to the log: 12 000
          // "copied" lines re-rendered the window for every game.
          const noteCopy = (notePrefix: string, msg: string) => {
            if (!notePrefix.startsWith('✔')) onAddLog?.(msg);
          };
          const countCopy = (outcomes: CopyOutcome[]) => {
            if (outcomes.some((o) => o === 'copied')) realCopiedCount++;
            else skippedExistingCount++;
          };
          const copyIntactUnit = async (notePrefix: string): Promise<{ rel: string; entry: string }> => {
            const srcLow = srcFile.name.toLowerCase();
            const isCueLikeDescriptor =
              srcLow.endsWith('.cue') || srcLow.endsWith('.ccd') || srcLow.endsWith('.mds') || srcLow.endsWith('.gdi');
            const hasCompanions = isCueLikeDescriptor && companionTracks.length > 0;

            if (hasCompanions) {
              if (srcLow.endsWith('.cue') && !companionTracks.some((f) => /\.(img|ccd|sub)$/i.test(f.name))) {
                const plan = buildCleanCueAndTrackPlan(stemWithRegion, companionTracks, cueText);
                const outcomes: CopyOutcome[] = [];
                for (let ti = 0; ti < plan.tracks.length; ti++) {
                  const tr = plan.tracks[ti];
                  outcomes.push(
                    await copyFileToDir(tr.file, destDirHandle, tr.outputName, {
                      ...copyOpts,
                      onProgress: (p) =>
                        progressText(
                          tf('builds.conv.copyingTrack', {
                            i: idx + 1,
                            total: totalItems,
                            ti: ti + 1,
                            tn: plan.tracks.length,
                            file: tr.outputName,
                            pct: p,
                          })
                        ),
                    })
                  );
                }
                const cleanCueName = `${stemWithRegion}.cue`;
                await writeBytesToDest(cleanCueName, plan.cueContent);
                countCopy(outcomes);
                noteCopy(notePrefix, `${notePrefix}: ${cleanCueName} (+${plan.tracks.length})`);
                return { rel: `${destFolderRelPath}/${cleanCueName}`, entry: cleanCueName };
              } else {
                const outcomes: CopyOutcome[] = [await copyFileToDir(srcFile, destDirHandle, srcFile.name, copyOpts)];
                for (let ti = 0; ti < companionTracks.length; ti++) {
                  const cf = companionTracks[ti];
                  outcomes.push(
                    await copyFileToDir(cf, destDirHandle, cf.name, {
                      ...copyOpts,
                      onProgress: (p) =>
                        progressText(
                          tf('builds.conv.copyingBundle', {
                            i: idx + 1,
                            total: totalItems,
                            file: cf.name,
                            pct: p,
                          })
                        ),
                    })
                  );
                }
                countCopy(outcomes);
                noteCopy(notePrefix, `${notePrefix}: ${srcFile.name} (+${companionTracks.length})`);
                return { rel: `${destFolderRelPath}/${srcFile.name}`, entry: srcFile.name };
              }
            } else {
              const origExtDot = srcFile.name.lastIndexOf('.');
              const origExt = origExtDot !== -1 ? srcFile.name.slice(origExtDot).toLowerCase() : unitSourceExt;
              const safeOutName = `${stemWithRegion}${origExt}`;
              const outcome = await copyFileToDir(srcFile, destDirHandle, safeOutName, {
                ...copyOpts,
                onProgress: (p) =>
                  progressText(
                    tf('builds.conv.copyingOrig', {
                      i: idx + 1,
                      total: totalItems,
                      file: safeOutName,
                      pct: p,
                    })
                  ),
              });
              countCopy([outcome]);
              noteCopy(notePrefix, `${notePrefix}: ${safeOutName}`);
              return { rel: `${destFolderRelPath}/${safeOutName}`, entry: safeOutName };
            }
          };

          const srcLow = srcFile.name.toLowerCase();
          const isDescriptor =
            srcLow.endsWith('.cue') ||
            srcLow.endsWith('.ccd') ||
            srcLow.endsWith('.mds') ||
            srcLow.endsWith('.gdi');
          const singleOutName =
            item.targetExt === '.bin+.cue'
              ? `${stemWithRegion}.cue`
              : `${stemWithRegion}${item.targetExt}`;

          // 0. Готовая копия из полного вида игры: копируем её вместо конвертации.
          // 0. A prepared copy made in the full game view: copy it instead of converting.
          if (item.rule.conversionKind !== 'copy' && item.targetExt !== '.bin+.cue' && srcDir) {
            const prepared = await findPreparedCopy(srcDir, srcFile.name, item.targetExt);
            if (prepared) {
              const outcome = await copyFileToDir(prepared, destDirHandle, singleOutName, {
                ...copyOpts,
                onProgress: (p) =>
                  progressText(
                    tf('builds.conv.copyingOrig', { i: idx + 1, total: totalItems, file: singleOutName, pct: p })
                  ),
              });
              countCopy([outcome]);
              onAddLog?.(tf('builds.conv.preparedCopy', { name: singleOutName }));
              return {
                writtenRelPath: `${destFolderRelPath}/${singleOutName}`,
                entryFileName: singleOutName,
                resultStatus: 'prepared_copy',
              };
            }
          }

          // 1. REAL .bin+.cue / .img+.cue / .ccd+.img / .mdf+.mds / .gdi -> .iso
          if (item.rule.actionType === 'optical_bin_cue_to_iso') {
            const primaryBinFile = isDescriptor ? companionTracks[0] : srcFile;
            if (!primaryBinFile || primaryBinFile.size < 32768) {
              throw new Error(
                isDescriptor
                  ? tf('builds.conv.errMissingDataBin', { file: srcFile.name, size: srcFile.size })
                  : tf('builds.conv.errFileTooSmall', { file: srcFile.name, size: srcFile.size })
              );
            }
            const isoName = `${stemWithRegion}.iso`;
            const outFh = await destDirHandle.getFileHandle(isoName, { create: true });
            const outW = await outFh.createWritable();
            const { totalOutputBytes, layout } = await streamConvertBin2352ToIsoWritable(
              primaryBinFile,
              outW,
              cueText,
              (p) => {
                progressText(
                  tf('builds.conv.sectorToIsoProg', {
                    i: idx + 1,
                    total: totalItems,
                    file: layoutLabelPlaceholder(primaryBinFile.name),
                    pct: p,
                  })
                );
              }
            );
            await outW.close();
            realConvertedCount++;
            const outMB = (totalOutputBytes / (1024 * 1024)).toFixed(1);
            const extraAudioWarning =
              companionTracks.length > 1
                ? tf('builds.conv.sectorToIsoAudioNote', { count: companionTracks.length })
                : '';
            onAddLog?.(
              tf('builds.conv.sectorToIsoDone', {
                src: primaryBinFile.name,
                mode: layout.modeLabel,
                dst: isoName,
                mb: outMB,
                note: extraAudioWarning,
              })
            );
            return {
              writtenRelPath: `${destFolderRelPath}/${isoName}`,
              entryFileName: isoName,
              resultStatus: `converted_iso_${layout.modeLabel}`,
            };
          }

          // 2. REAL .iso -> .bin+.cue
          if (item.rule.actionType === 'optical_iso_to_bin_cue') {
            const binName = `${stemWithRegion}.bin`;
            const cueName = `${stemWithRegion}.cue`;
            const outFh = await destDirHandle.getFileHandle(binName, { create: true });
            const outW = await outFh.createWritable();
            const { totalOutputBytes, cueContent } = await streamConvertIso2048ToBinCueWritable(
              srcFile,
              outW,
              binName,
              (p) => {
                progressText(
                  tf('builds.conv.isoToBinProg', {
                    i: idx + 1,
                    total: totalItems,
                    pct: p,
                  })
                );
              }
            );
            await outW.close();
            await writeBytesToDest(cueName, cueContent);
            realConvertedCount++;
            onAddLog?.(
              tf('builds.conv.isoToBinDone', {
                src: srcFile.name,
                bin: binName,
                mb: (totalOutputBytes / (1024 * 1024)).toFixed(1),
                cue: cueName,
              })
            );
            return {
              writtenRelPath: `${destFolderRelPath}/${cueName}`,
              entryFileName: cueName,
              resultStatus: 'converted_bin_cue',
            };
          }

          // 2b. REAL .img+.cue / .ccd+.img / .mdf+.mds / .iso+.cue -> clean .bin+.cue
          if (item.rule.actionType === 'optical_raw_to_bin_cue') {
            const payloadSrc = isDescriptor ? companionTracks[0] : srcFile;
            if (!payloadSrc || payloadSrc.size < 32768) {
              throw new Error(
                tf('builds.conv.errMissingRawImg', { file: srcFile.name })
              );
            }
            const binName = `${stemWithRegion}.bin`;
            const cueName = `${stemWithRegion}.cue`;
            const outFh = await destDirHandle.getFileHandle(binName, { create: true });
            const outW = await outFh.createWritable();
            const { totalOutputBytes, cueContent, layout } = await streamConvertRawDiscToBinCueWritable(
              payloadSrc,
              outW,
              binName,
              cueText,
              (p) => {
                progressText(
                  tf('builds.conv.normToBinProg', {
                    i: idx + 1,
                    total: totalItems,
                    file: payloadSrc.name,
                    pct: p,
                  })
                );
              }
            );
            await outW.close();
            await writeBytesToDest(cueName, cueContent);
            realConvertedCount++;
            onAddLog?.(
              tf('builds.conv.normToBinDone', {
                src: payloadSrc.name,
                mode: layout.modeLabel,
                bin: binName,
                mb: (totalOutputBytes / (1024 * 1024)).toFixed(1),
                cue: cueName,
              })
            );
            return {
              writtenRelPath: `${destFolderRelPath}/${cueName}`,
              entryFileName: cueName,
              resultStatus: `normalized_bin_cue_${layout.modeLabel}`,
            };
          }

          // 3. CHD conversions (REAL chdman.exe only)
          if (item.rule.requiresChdman) {
            if (!chdmanStatus.available) {
              skippedChdCount++;
              const copied = await copyIntactUnit(`[no chdman] ${stemWithRegion}`);
              return {
                writtenRelPath: copied.rel,
                entryFileName: copied.entry,
                resultStatus: 'skipped_chdman_missing_copied_original',
              };
            }
            const form = new FormData();
            form.append('targetExt', item.targetExt);
            form.append('baseName', stemWithRegion);
            // Код консоли: для PS1 Go перестраивает ISO 2048 в MODE2/2352 и проверяет готовый CHD.
            // Console code: for PS1 Go rebuilds a 2048-byte ISO as MODE2/2352 and checks the finished CHD.
            form.append('console', String(item.game.consoleShort || '').toLowerCase());
            form.append('entryFile', srcFile, srcFile.name);
            for (const cf of companionTracks) {
              form.append('companionFiles', cf, cf.name);
            }
            // Нативное окно: Go кладёт результат сразу в папку сборки, без пересылки через страницу.
            // Native window: Go puts the output straight into the build folder, no trip through the page.
            const diskOut =
              destDirHandle?.__aegisNativeFs && typeof destDirHandle.path === 'string' ? destDirHandle.path : '';
            if (diskOut) form.append('outDir', diskOut);
            progressText(
              tf('builds.conv.chdmanRunning', {
                i: idx + 1,
                total: totalItems,
                name: stemWithRegion,
                src: unitSourceExt,
                dst: item.targetExt,
              })
            );
            const resp = await fetch('/api/native/converter/chd', {
              method: 'POST',
              body: form,
              signal: guard?.signal,
            });
            if (!resp.ok) {
              const errTxt = await resp.text();
              throw new Error(`chdman error: ${errTxt}`);
            }
            const outMode = resp.headers.get('X-Output-Mode');
            const convNotes = resp.headers.get('X-Converter-Notes');
            if (convNotes) {
              let txt = convNotes;
              try {
                txt = decodeURIComponent(convNotes);
              } catch {}
              onAddLog?.(`${stemWithRegion}: ${txt}`);
            }
            let finalEntry = item.targetExt === '.bin+.cue' ? `${stemWithRegion}.cue` : singleOutName;
            if (outMode === 'disk') {
              await resp.json().catch(() => null);
              let outBytes = 0;
              const mainName = item.targetExt === '.bin+.cue' ? `${stemWithRegion}.bin` : singleOutName;
              try {
                outBytes = (await (await destDirHandle.getFileHandle(mainName)).getFile()).size || 0;
              } catch {}
              // Готовый файл должен быть в папке сборки, иначе это ошибка, а не «сконвертировано».
              // The finished file must be in the build folder, otherwise it is an error, not "converted".
              if (outBytes <= 0) throw new Error(tf('bx.err.convertedMissing', { file: `${destFolderRelPath}/${mainName}` }));
              realConvertedCount++;
              onAddLog?.(
                tf('builds.conv.chdmanDone', {
                  name: stemWithRegion,
                  src: unitSourceExt,
                  dst: item.targetExt,
                  mb: (outBytes / (1024 * 1024)).toFixed(1),
                })
              );
              return {
                writtenRelPath: `${destFolderRelPath}/${finalEntry}`,
                entryFileName: finalEntry,
                resultStatus: 'converted_chdman',
              };
            }
            const blobBuf = await resp.arrayBuffer();
            finalEntry = singleOutName;
            if (outMode === 'zip-store') {
              const entries = extractStoredZipEntries(new Uint8Array(blobBuf));
              for (const ent of entries) {
                await writeBytesToDest(ent.name, ent.data as unknown as BufferSource);
              }
              finalEntry = `${stemWithRegion}.cue`;
            } else {
              await writeBytesToDest(singleOutName, blobBuf);
            }
            realConvertedCount++;
            onAddLog?.(
              tf('builds.conv.chdmanDone', {
                name: stemWithRegion,
                src: unitSourceExt,
                dst: item.targetExt,
                mb: (blobBuf.byteLength / (1024 * 1024)).toFixed(1),
              })
            );
            return {
              writtenRelPath: `${destFolderRelPath}/${finalEntry}`,
              entryFileName: finalEntry,
              resultStatus: 'converted_chdman',
            };
          }

          // 4. External PBP / CSO (no fake rename!)
          if (item.rule.conversionKind === 'external_pbp_cso') {
            skippedChdCount++;
            const copied = await copyIntactUnit(
              `[${item.rule.toolEngine}] ${stemWithRegion}`
            );
            return {
              writtenRelPath: copied.rel,
              entryFileName: copied.entry,
              resultStatus: 'skipped_external_tool_copied_original',
            };
          }

          // 5. Same-format copy
          if (item.rule.conversionKind === 'copy') {
            const copied = await copyIntactUnit(`✔ ${stemWithRegion}`);
            return {
              writtenRelPath: copied.rel,
              entryFileName: copied.entry,
              resultStatus: 'copied_intact',
            };
          }

          // 6. Cartridge binary header fixes
          const srcBuf = await srcFile.arrayBuffer();
          const convertedBuf = convertCartridgeBinaryBuffer(srcBuf, unitSourceExt, item.targetExt);
          await writeBytesToDest(singleOutName, convertedBuf);
          realConvertedCount++;
          onAddLog?.(
            tf('builds.conv.cartDone', {
              src: srcFile.name,
              srcExt: unitSourceExt,
              dst: singleOutName,
              dstExt: item.targetExt,
            })
          );
          return {
            writtenRelPath: `${destFolderRelPath}/${singleOutName}`,
            entryFileName: singleOutName,
            resultStatus: 'converted_cartridge_binary',
          };
        };

        let writtenRelativePath =
          item.isMultiDisc && item.m3uFileName
            ? `${item.folderPath}/${item.baseWithRegion}/${item.m3uFileName}`
            : `${item.folderPath}/${item.outputFileName}`;
        let actualResultStatus = 'manifest_only';
        let romWritten = false;
        let romComplete = false;
        // Продолжение: конвертация из журнала, файл на месте — не делаем заново.
        // Resume: a conversion from the journal whose file is in place is not redone.
        const jKey = journalKey(item.folderPath, item.baseWithRegion, item.targetExt);
        const prevDone = lane === 'convert' && opts.skipExisting ? journal.get(jKey) : undefined;
        const resumed = prevDone ? await fileExistsNonEmpty(targetRootHandle, prevDone.path) : false;
        if (prevDone && !resumed) journal.forget(jKey);

        if (resumed && prevDone) {
          writtenRelativePath = prevDone.path;
          actualResultStatus = 'skipped_already_converted';
          romWritten = true;
          skippedExistingCount++;
        } else if (item.isMultiDisc && item.game.discs && item.game.discs.length > 1) {
          // Multi-disc game: dedicated subfolder + convert/copy every disc + write .m3u playlist!
          const subRelPath = `${item.folderPath}/${item.baseWithRegion}`;
          const gameSubDir = await dirCache.get(subRelPath);
          const m3uEntries: string[] = [];
          let discFailed = false;

          for (let dIdx = 0; dIdx < item.game.discs.length; dIdx++) {
            if (isCancelled()) throw new BuildCancelledError();
            const disc = item.game.discs[dIdx];
            const discNum = disc.discNumber || dIdx + 1;
            const discStem = `${item.baseWithRegion} (Disc ${discNum})`;

            const discFile = disc.fileObj;
            if (discFile) {
              try {
                const runDisc = () =>
                  exportSinglePayloadToDir(
                    gameSubDir,
                    subRelPath,
                    discStem,
                    discFile,
                    disc.companionFiles || [],
                    disc.cueText,
                    disc.sourceExt || item.sourceExt,
                    disc.parentHandle || item.game.parentHandle
                  );
                const res = await guarded(runDisc, (discFile.size || 0) / (1024 * 1024));
                m3uEntries.push(res.entryFileName);
              } catch (discErr: any) {
                discFailed = true;
                if (discErr instanceof BuildCancelledError) throw discErr;
                noteTaskError(`${item.game.title} (Disc ${discNum})`, discErr);
              }
            } else {
              const fallbackExt =
                item.targetExt === '.bin+.cue' ? '.cue' : item.targetExt || disc.sourceExt || '.chd';
              const discFileName = `${discStem}${fallbackExt}`;
              if (item.targetExt === '.bin+.cue') {
                const cueFh = await gameSubDir.getFileHandle(discFileName, { create: true });
                const cw = await cueFh.createWritable();
                await cw.write(
                  `FILE "${discStem}.bin" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n`
                );
                await cw.close();
              }
              m3uEntries.push(discFileName);
            }
          }

          const m3uName = item.m3uFileName || `${item.baseWithRegion}.m3u`;
          if (m3uEntries.length > 0) {
            const m3uFh = await gameSubDir.getFileHandle(m3uName, { create: true });
            const mw = await m3uFh.createWritable();
            await mw.write(generateM3uPlaylistText(m3uEntries));
            await mw.close();
            writtenRelativePath = `${subRelPath}/${m3uName}`;
            actualResultStatus = `multi_disc_${m3uEntries.length}_with_m3u`;
            romWritten = item.game.discs.some((d) => Boolean(d.fileObj));
            romComplete = romWritten && !discFailed;
            onAddLog?.(
              tf('builds.conv.multiDiscDone', {
                title: item.game.title,
                count: m3uEntries.length,
                path: `${subRelPath}/${m3uName}`,
              })
            );
          }
        } else if (item.game.fileObj) {
          try {
            const fileObj = item.game.fileObj;
            const runRom = () =>
              exportSinglePayloadToDir(
                currDir,
                item.folderPath,
                item.baseWithRegion,
                fileObj,
                item.game.companionFiles || [],
                item.game.cueText,
                item.sourceExt,
                item.game.parentHandle
              );
            const res = await guarded(runRom, item.game.sizeMB || (fileObj.size || 0) / (1024 * 1024));
            writtenRelativePath = res.writtenRelPath;
            actualResultStatus = res.resultStatus;
            romWritten = true;
            romComplete = true;
            if (opts.syncSaves && item.game.parentHandle) {
              try {
                const sv = await syncRomSavesWithDevice(
                  item.game.parentHandle,
                  romStem(fileObj.name),
                  currDir,
                  romStem(res.entryFileName)
                );
                savesSync.toDevice += sv.toDevice;
                savesSync.fromDevice += sv.fromDevice;
                savesSync.conflicts += sv.conflicts;
              } catch {}
              const link = saveMapEntryFor(item.game.parentHandle, romStem(fileObj.name), currDir, res.entryFileName);
              if (link) saveMapEntries.push(link);
            }
          } catch (itemErr: any) {
            actualResultStatus = noteTaskError(item.game.title, itemErr);
          }
        } else {
          // Built-in catalog reference item without local ROM file loaded from disk
          if (!item.game.id.startsWith('b_')) noFileCount++;
          if (item.cueFileName) {
            const cueFh = await currDir.getFileHandle(item.cueFileName, { create: true });
            const cw = await cueFh.createWritable();
            await cw.write(
              `FILE "${item.baseWithRegion}.bin" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n`
            );
            await cw.close();
          }
        }

        // Медиа и запись для gamelist.xml / Media and the gamelist.xml entry
        if (romWritten) {
          romDoneByIdx.set(idx, writtenRelativePath);
          if (lane === 'copy' && (wantMedia || wantGamelist)) {
            mediaByIdx.set(idx, wantMedia ? await copyGameMedia(item, item.baseWithRegion, idx) : {});
          }
          await addGamelistIfReady(idx);
        }
        // Журнал: готовая конвертация не повторяется при следующем запуске.
        // Journal: a finished conversion is not repeated on the next run.
        if (lane === 'convert' && romComplete) {
          journal.mark(jKey, writtenRelativePath, actualResultStatus);
          saveJournalSoon();
        }

        exportedManifestItems[idx] = {
          gameId: item.game.id,
          title: item.game.title,
          console: item.game.consoleShort,
          sourceFile: item.game.oldFile || item.game.cleanFile,
          cleanFile: item.game.cleanFile || item.game.oldFile,
          region: item.game.region || 'USA',
          crc32: item.game.crc32 || 'A1B2C3D4',
          sourceFormat: item.sourceExt,
          targetFormat: item.targetExt,
          folderPath: item.folderPath,
          targetPath: writtenRelativePath,
          discCount: item.discCount,
          m3uFileName: item.m3uFileName,
          conversionEngine: item.rule.toolEngine,
          resultStatus: actualResultStatus,
        };
      } catch (err: any) {
        noteTaskError(item.game.title, err);
      } finally {
        doneCount++;
        laneInfo.done++;
        if (lane === 'convert') {
          laneState.convert.startedAt = 0;
          laneState.convert.title = '';
        }
        laneInfo.detail = '';
        speed.add((item.game.sizeMB || 0) * 1024 * 1024);
        progressLog();
      }
    };

    // gamelist.xml по папкам консолей. Пишется после линии копирования и ещё раз в конце (и при
    // остановке); записи других игр в файле сохраняются, наши заменяются.
    // gamelist.xml per console folder. Written after the copy lane and again at the end (and on stop);
    // other games' entries in the file are kept, ours are replaced.
    let gamelistWrites = 0;
    // Обновление: записи старых версий ромов убираются из gamelist.xml.
    // Update: entries of old ROM editions are dropped from gamelist.xml.
    const dropGamelistPaths = new Map<string, string[]>();
    const flushGamelists = async (final: boolean) => {
      for (const [folder, games] of gamelistByFolder) {
        try {
          const dir = await dirCache.get(folder);
          let existing: string | null = null;
          try {
            existing = await (await (await dir.getFileHandle('gamelist.xml')).getFile()).text();
          } catch {}
          const fh = await dir.getFileHandle('gamelist.xml', { create: true });
          const w = await fh.createWritable();
          await w.write(buildGamelistXml(games, existing, dropGamelistPaths.get(folder) || []));
          await w.close();
          gamelistWrites++;
          if (final) onAddLog?.(tf('bx.log.gamelist', { path: `${folder}/gamelist.xml`, count: games.length }));
        } catch (err) {
          onAddLog?.(tf('bx.log.gamelistErr', { path: folder, err: String(err) }));
        }
      }
    };

    // BIOS: копируем проверенные файлы для консолей сборки (не ждёт конвертаций).
    // BIOS: copy verified files for the build's consoles (does not wait for conversions).
    let biosCopiedCount = 0;
    let biosDone = false;
    const copyBiosStep = async () => {
      if (biosDone) return;
      biosDone = true;
      if (!copyBiosToBuild || update || conversionPlanRows.length === 0) return;
      try {
        // BIOS в тот же раздел, что и ромы (для R36S — внутрь EASYROMS). / BIOS go to the same partition as the ROMs (EASYROMS for R36S).
        const bios = await copyBiosIntoBuild(
          await devicePartitionDir(buildRoot),
          selectedProfile.id,
          conversionPlanRows.map((r) => r.game.consoleShort)
        );
        biosCopiedCount = bios.copied;
        if (bios.copied > 0) {
          onAddLog?.(tf('bios.build.copiedLog', { count: bios.copied, dir: bios.dir || '' }));
        } else if (bios.skipped && bios.skipped !== 'noFolder') {
          onAddLog?.(tf('bios.build.skippedLog', { reason: t(`bios.build.${bios.skipped}`) }));
        }
      } catch (err) {
        onAddLog?.(tf('bios.build.skippedLog', { reason: String(err) }));
      }
    };

    try {
      // Линия копирования: сначала ромы без конвертации, затем медиа конвертируемых игр.
      // Copy lane: ROMs that need no conversion first, then the media of games being converted.
      type CopyTask = { idx: number; kind: 'rom' | 'media' };
      const copyQueue: CopyTask[] = [
        ...lanes.copy.map((idx) => ({ idx, kind: 'rom' as const })),
        ...(wantMedia || wantGamelist ? lanes.convert.map((idx) => ({ idx, kind: 'media' as const })) : []),
        ...[...refreshIdx.keys()].map((idx) => ({ idx, kind: 'media' as const })),
      ];
      const copyLane = runPool(
        copyQueue,
        concurrency,
        (task) =>
          task.kind === 'rom'
            ? processItem(conversionPlanRows[task.idx], task.idx, 'copy')
            : processMediaOnly(task.idx),
        isCancelled
      ).then(async () => {
        if (isCancelled()) return;
        laneState.copy.detail = '';
        await flushGamelists(false);
        await copyBiosStep();
        if (lanes.convert.length > 0 && laneState.convert.done < lanes.convert.length) {
          onAddLog?.(
            tf('bq.log.copyLaneDone', {
              done: laneState.copy.done,
              left: lanes.convert.length - laneState.convert.done,
            })
          );
        }
      });
      // Линия конвертации: по одной, от маленьких к большим. / Convert lane: one at a time, smallest first.
      const convertLane = runPool(
        lanes.convert,
        1,
        (idx) => processItem(conversionPlanRows[idx], idx, 'convert'),
        isCancelled
      );
      await Promise.all([copyLane, convertLane]);
      progressLog.flush();
      const cancelled = isCancelled();

      // Обновление: старая версия рома убирается, только когда новая уже записана.
      // Update: an old ROM edition is removed only once the new one is written.
      const removedOldPaths: string[] = [];
      if (update) {
        for (const [idx, old] of update.replaced) {
          const written = romDoneByIdx.get(idx);
          if (!written || written.toLowerCase() === old.targetPath.toLowerCase()) continue;
          const target = oldBuildFilesToRemove(old);
          const segs = target.path.split('/').filter(Boolean);
          const name = segs.pop();
          if (!name) continue;
          // Не удаляем папку, в которую только что записали новую версию.
          // Do not remove a folder the new edition was just written into.
          if (target.kind === 'dir' && written.toLowerCase().startsWith(`${target.path.toLowerCase()}/`)) continue;
          try {
            const parent = await dirCache.get(segs.join('/'));
            // Дорожки старого .cue/.gdi тоже убираем. / The old .cue/.gdi tracks go too.
            if (target.kind === 'file') {
              const names: string[] = [];
              for await (const e of parent.values()) if (e.kind === 'file') names.push(String(e.name));
              for (const extra of companionFilesToRemove(name, names)) {
                if (written.toLowerCase().endsWith(`/${extra.toLowerCase()}`)) continue;
                try {
                  await parent.removeEntry(extra);
                } catch {}
              }
            }
            await parent.removeEntry(name, target.kind === 'dir' ? { recursive: true } : undefined);
            removedOldPaths.push(old.targetPath);
            const list = dropGamelistPaths.get(old.folderPath) || [];
            list.push(pathInConsoleFolder(old.targetPath, old.folderPath));
            dropGamelistPaths.set(old.folderPath, list);
            onAddLog?.(tf('bu.log.removedOld', { path: target.path }));
          } catch (err) {
            onAddLog?.(tf('bu.log.removeOldErr', { path: target.path, err: String(err) }));
          }
        }
      }

      await flushGamelists(true);
      if (wantMedia) {
        onAddLog?.(tf('bx.log.media', { files: mediaFilesCount, missing: mediaMissingCount }));
      }
      if (noFileCount > 0) {
        onAddLog?.(tf('bx.log.noFileSummary', { count: noFileCount }));
      }
      if (savesSync.toDevice + savesSync.fromDevice > 0) {
        onAddLog?.(`💾 ${tf('sv.bx.log', savesSync)}`);
      }
      try {
        await writeSaveMap(targetRootHandle, saveMapEntries);
      } catch {}

      // ----------------------------------------------------------------------
      // PORTMASTER GAMES DEPLOYMENT (Unpack official .zip + copy game sources into exact required subfolder!)
      // ----------------------------------------------------------------------
      let portMasterDeployedCount = 0;
      if (queuedPortMasterGames.length > 0 && !cancelled) {
        const { portsRoot, consoleLaunchNote } = resolvePortMasterRootDirForProfile(
          selectedProfile.id
        );
        const portsRootSegs = portsRoot.split('/').filter(Boolean);
        let portsRootHandle = await devicePartitionDir(buildRoot);
        for (const seg of portsRootSegs) {
          portsRootHandle = await portsRootHandle.getDirectoryHandle(seg, { create: true });
        }

        const writeRelPathUnderHandle = async (
          baseHandle: any,
          relPath: string,
          data: BufferSource | string
        ) => {
          const cleanSegs = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
          if (cleanSegs.length === 0) return;
          let dirH = baseHandle;
          for (let s = 0; s < cleanSegs.length - 1; s++) {
            dirH = await dirH.getDirectoryHandle(cleanSegs[s], { create: true });
          }
          const fh = await dirH.getFileHandle(cleanSegs[cleanSegs.length - 1], { create: true });
          const w = await fh.createWritable();
          await w.write(data);
          await w.close();
        };

        const copyDirHandleRecursively = async (srcDirH: any, dstDirH: any) => {
          for await (const entry of srcDirH.values()) {
            if (entry.kind === 'directory') {
              const subDst = await dstDirH.getDirectoryHandle(entry.name, { create: true });
              await copyDirHandleRecursively(entry, subDst);
            } else if (entry.kind === 'file') {
              const fileObj = await entry.getFile();
              const fh = await dstDirH.getFileHandle(entry.name, { create: true });
              const w = await fh.createWritable();
              await streamCopyFileToWritable(fileObj, w);
              await w.close();
            }
          }
        };

        const pmReadmeLines: string[] = [
          '==================================================================',
          `AegisROM v0.7.5 (Beta) — PortMaster (${selectedProfile.shortName})`,
          '==================================================================',
          consoleLaunchNote,
          '',
        ];

        for (let pi = 0; pi < queuedPortMasterGames.length; pi++) {
          const port = queuedPortMasterGames[pi];
          onUpdateLiveProgress?.(
            true,
            92,
            tf('builds.conv.pmDeploying', {
              i: pi + 1,
              total: queuedPortMasterGames.length,
              title: port.title,
              root: portsRoot,
            })
          );

          try {
            // Скачать и распаковать: в нативном окне это делает Go на диске, без памяти окна.
            // Download and unpack: in the native window Go does it on disk, not in window memory.
            const { files: extractedFiles } = await downloadAndUnpackPort({
              portsDir: portsRootHandle,
              portUrl: port.downloadUrl,
              slug: port.slug,
              onProgress: (p) =>
                onUpdateLiveProgress?.(
                  true,
                  92,
                  tf('builds.conv.pmDeploying', {
                    i: pi + 1,
                    total: queuedPortMasterGames.length,
                    title: `${port.title}${p.pct >= 0 ? ` · ${p.pct}%` : ''}`,
                    root: portsRoot,
                  })
                ),
            });
            if (extractedFiles === 0) throw new Error('empty-archive');

            // Create exact required data subfolder (e.g. ports/stardewvalley/gamedata) & copy attached user sources!
            const subRel = port.requiredDataTargetPath.replace(/^ports\/?/i, '');
            const subSegs = subRel.split('/').filter(Boolean);
            let dataTargetDirHandle = portsRootHandle;
            for (const s of subSegs) {
              dataTargetDirHandle = await dataTargetDirHandle.getDirectoryHandle(s, { create: true });
            }

            const srcCfg = portMasterSourceConfigs[port.slug];
            let copiedSourceFiles = 0;
            if (srcCfg?.dirHandle) {
              await copyDirHandleRecursively(srcCfg.dirHandle, dataTargetDirHandle);
              copiedSourceFiles = 1;
            } else if (srcCfg?.files && srcCfg.files.length > 0) {
              for (const sf of srcCfg.files) {
                const relWithoutRoot = sf.relPath.includes('/')
                  ? sf.relPath.slice(sf.relPath.indexOf('/') + 1)
                  : sf.relPath;
                const buf = await sf.file.arrayBuffer();
                await writeRelPathUnderHandle(dataTargetDirHandle, relWithoutRoot, buf);
                copiedSourceFiles++;
              }
            }

            portMasterDeployedCount++;
            pmReadmeLines.push(
              `• ${port.title} (${port.id}): ${extractedFiles} files -> ${portsRoot}/` +
                (port.readyToRun
                  ? ' [Ready-to-Run]'
                  : copiedSourceFiles > 0
                  ? ` [Assets copied to ${portsRoot}/${subRel}/]`
                  : ` [Copy assets to ${portsRoot}/${subRel}/]`)
            );
            onAddLog?.(
              tf('builds.conv.pmDeployedLog', {
                title: port.title,
                root: portsRoot,
                files: extractedFiles,
              }) +
                (copiedSourceFiles > 0
                  ? tf('builds.conv.pmDeployedSourcesLog', { path: `${portsRoot}/${subRel}` })
                  : '')
            );
          } catch (pmErr: any) {
            errorCount++;
            onAddLog?.(
              tf('builds.conv.pmDeployErrLog', {
                title: port.title,
                err: String(pmErr?.message || pmErr),
              })
            );
          }
        }

        await writeRelPathUnderHandle(
          portsRootHandle,
          'README_PORTMASTER_INSTALL.txt',
          pmReadmeLines.join('\r\n')
        );
      }

      // Persist build snapshot so user can always return & sync this build with Library!
      const manifestItems = exportedManifestItems.filter(Boolean);
      const savedItems: SavedBuildItem[] = manifestItems.map((m) => ({
        gameId: m.gameId,
        title: m.title,
        consoleShort: m.console,
        cleanFile: m.cleanFile,
        oldFile: m.sourceFile,
        region: m.region,
        crc32: m.crc32,
        sourceExt: m.sourceFormat,
        targetExt: m.targetFormat,
        folderPath: m.folderPath,
        targetPath: m.targetPath,
        discCount: m.discCount,
        m3uFileName: m.m3uFileName,
      }));
      if (update) {
        // Обновлённые игры встают на свои места, новые добавляются в конец.
        // Updated games take their old places, new ones are appended.
        const replacedItems = new Map<number, SavedBuildItem>();
        const addedItems: SavedBuildItem[] = [];
        manifestItems.forEach((m, k) => {
          const idx = exportedManifestItems.indexOf(m);
          const saved = savedItems[k];
          const old = update.replaced.get(idx);
          const oldIndex = update.itemIndex.get(idx);
          if (oldIndex !== undefined && old && romDoneByIdx.has(idx)) replacedItems.set(oldIndex, saved);
          else if (oldIndex === undefined && romDoneByIdx.has(idx)) addedItems.push(saved);
        });
        const items = mergeBuildItems(update.build.items, replacedItems, addedItems);
        const now = new Date().toISOString();
        const record: SavedBuildRecord = {
          ...update.build,
          exportFolderName: targetRootHandle.name,
          updatedAt: now,
          lastSyncedAt: now,
          items,
          knownLibraryIds: knownIdsForBuild(buildConsoles({ items }), allEnrichedGames),
        };
        const nextList = savedBuilds.map((b) => (b.id === record.id ? record : b));
        setSavedBuilds(nextList);
        setSavedBuilds(await syncSavedBuildsWithServer(nextList));
        onAddLog?.(
          tf('bu.log.done', {
            name: record.name,
            added: addedItems.length,
            replaced: replacedItems.size,
            refreshed: refreshedCount,
            removed: removedOldPaths.length,
          })
        );
      } else {
        await persistCurrentBuildRecord(targetRootHandle.name, savedItems);
      }

      if (!cancelled) await copyBiosStep();

      // Журнал и отчёт / Journal and report
      try {
        await journal.save(true);
      } catch {}
      if (noFileCount > 0) report.add('skipped', t('bq.report.noFileTitle'), tf('bx.log.noFileSummary', { count: noFileCount }));
      if (cancelled) {
        const notStarted = totalItems - doneCount;
        if (notStarted > 0) report.add('cancelled', t('bq.report.notStartedTitle'), String(notStarted));
      }
      try {
        const rfh = await targetRootHandle.getFileHandle(BUILD_REPORT_FILE, { create: true });
        const rw = await rfh.createWritable();
        await rw.write(
          report.render([
            `AegisROM — ${customBuildName} (${selectedProfile.name})`,
            new Date().toISOString(),
            `${t('bq.report.total')}: ${totalItems} · ${t('bq.report.copied')}: ${realCopiedCount} · ${t('bq.report.converted')}: ${realConvertedCount} · ${t('bq.report.skipped')}: ${skippedExistingCount} · ${t('bq.report.errors')}: ${errorCount} · ${t('bq.report.timeouts')}: ${timeoutCount}`,
            cancelled ? t('bq.report.stopped') : '',
          ])
        );
        await rw.close();
        if (report.lines.length > 0) onAddLog?.(tf('bq.log.report', { file: BUILD_REPORT_FILE, count: report.lines.length }));
      } catch {}

      // Обновление: в манифесте остаются все игры сборки, а не только обновлённые.
      // Update: the manifest keeps all of the build's games, not only the updated ones.
      let allManifestItems: any[] = manifestItems;
      if (update) {
        let existing: any[] = [];
        try {
          const prev = JSON.parse(
            await (await (await targetRootHandle.getFileHandle('aegisrom_build_manifest.json')).getFile()).text()
          );
          if (Array.isArray(prev?.items)) existing = prev.items;
        } catch {}
        allManifestItems = mergeManifestItems(existing, manifestItems, removedOldPaths);
      }

      // Write build manifest into root of chosen export folder
      const manifestJson = JSON.stringify(
        {
          buildName: customBuildName,
          targetSystem: selectedProfile.name,
          exportedAt: new Date().toISOString(),
          totalGames: update ? allManifestItems.length : totalItems,
          updatedFromLibrary: update ? true : undefined,
          realConvertedCount,
          realCopiedCount,
          portMasterDeployedCount,
          biosCopiedCount,
          skippedChdCount,
          skippedExistingCount,
          errorCount,
          timeoutCount,
          stoppedByUser: cancelled,
          items: allManifestItems,
        },
        null,
        2
      );
      const mfHandle = await targetRootHandle.getFileHandle('aegisrom_build_manifest.json', {
        create: true,
      });
      const mw = await mfHandle.createWritable();
      await mw.write(manifestJson);
      await mw.close();

      const summaryMsg =
        tf('builds.conv.exportSummary', {
          name: customBuildName,
          conv: realConvertedCount,
          copy: realCopiedCount,
        }) +
        (portMasterDeployedCount > 0
          ? tf('builds.conv.exportSummaryPm', { count: portMasterDeployedCount })
          : '') +
        (skippedChdCount > 0
          ? tf('builds.conv.exportSummarySkipped', { count: skippedChdCount })
          : '') +
        (errorCount > 0 ? tf('builds.conv.exportSummaryErrs', { count: errorCount }) : '') +
        t('builds.conv.exportSummarySaved');
      if (cancelled) {
        const stopMsg = tf('bq.log.stopped', { done: doneCount, total: totalItems });
        onUpdateLiveProgress?.(false, overallPct(), stopMsg);
        onAddLog?.(stopMsg);
        onAddLog?.(summaryMsg);
        onAddLog?.(tf('bx.log.time', { time: formatDuration(Date.now() - startedAt) }));
        return;
      }
      onUpdateLiveProgress?.(false, 100, summaryMsg);
      onAddLog?.(summaryMsg);
      onAddLog?.(tf('bx.log.time', { time: formatDuration(Date.now() - startedAt) }));
      // Путь на диске есть только у папок через Go: тогда сразу предлагаем залить по Wi-Fi.
      // Only Go-backed folders have a disk path: then offer the Wi-Fi upload right away.
      const rootPath = typeof targetRootHandle?.path === 'string' && targetRootHandle.__aegisNativeFs ? targetRootHandle.path : '';
      if (rootPath) {
        const dir = buildRoot.isPartition ? rootPath : joinLocalPath(rootPath, buildRomSubfolder(selectedProfile.id));
        rememberLastBuildFolder(dir);
        setWifiBuildDir(dir);
      }
    } catch (err) {
      const errMsg = tf('builds.conv.exportErrLog', { err: String(err) });
      onUpdateLiveProgress?.(false, 0, errMsg);
      onAddLog?.(errMsg);
    } finally {
      window.clearInterval(ticker);
      unregisterStop();
      exportCancelRef.current = null;
      setExportRunning(false);
    }
  };

  function layoutLabelPlaceholder(name: string): string {
    return name.length > 26 ? name.slice(0, 23) + '...' : name;
  }

  // Generate & download standalone Windows .CMD converter + exporter script (multi-track .cue/.bin safe, ZERO fake renames)
  const handleDownloadConverterScript = () => {
    if (conversionPlanRows.length === 0) return;

    const lines: string[] = [
      '@echo off',
      'chcp 65001 >nul',
      'echo ============================================================================',
      'echo  AegisROM v0.7.5 (Beta) - Real Build Converter & Folder Hierarchy Export',
      `echo  Build: ${customBuildName} (${conversionPlanRows.length})`,
      `echo  Target: ${selectedProfile.name}`,
      'echo  NOTE: Never performs fake extension renaming!',
      'echo ============================================================================',
      'echo.',
    ];

    for (const item of conversionPlanRows) {
      const winFolder = item.folderPath.replace(/\//g, '\\');
      lines.push(`if not exist "${winFolder}" mkdir "${winFolder}"`);
      for (const mDir of selectedProfile.mediaFolders) {
        lines.push(`if not exist "${winFolder}\\${mDir}" mkdir "${winFolder}\\${mDir}"`);
      }

      if (item.isMultiDisc && item.game.discs && item.game.discs.length > 1) {
        const subDir = `${winFolder}\\${item.baseWithRegion}`;
        const m3uName = item.m3uFileName || `${item.baseWithRegion}.m3u`;
        lines.push(`if not exist "${subDir}" mkdir "${subDir}"`);
        const discEchoes: string[] = [];
        for (let di = 0; di < item.game.discs.length; di++) {
          const d = item.game.discs[di];
          const dNum = d.discNumber || di + 1;
          const dStem = `${item.baseWithRegion} (Disc ${dNum})`;
          const srcDisc = d.oldFile || d.cleanFile;
          if (item.rule.actionType === 'optical_chd_to_iso') {
            lines.push(
              `if exist "chdman.exe" ( chdman.exe extractcd -f -i "${srcDisc}" -o "${subDir}\\${dStem}.cue" -ob "${subDir}\\${dStem}.bin" ) else ( if exist "${srcDisc}" copy /y "${srcDisc}" "${subDir}\\${dStem}.chd" >nul )`
            );
            discEchoes.push(`${dStem}.cue`);
          } else if (item.rule.actionType === 'optical_iso_to_chd') {
            lines.push(
              `if exist "chdman.exe" ( chdman.exe ${chdmanVerb(item.game.consoleShort, srcDisc)} -f -i "${srcDisc}" -o "${subDir}\\${dStem}.chd" ) else ( if exist "${srcDisc}" copy /y "${srcDisc}" "${subDir}\\" >nul )`
            );
            discEchoes.push(`${dStem}.chd`);
          } else {
            const outExt = item.targetExt === '.bin+.cue' ? '.cue' : item.targetExt || d.sourceExt || '.chd';
            lines.push(`if exist "${srcDisc}" copy /y "${srcDisc}" "${subDir}\\${dStem}${outExt}" >nul`);
            discEchoes.push(`${dStem}${outExt}`);
          }
        }
        lines.push(`(`);
        for (const fn of discEchoes) {
          lines.push(`  echo ${fn}`);
        }
        lines.push(`) > "${subDir}\\${m3uName}"`);
        continue;
      }

      const srcFile = item.game.oldFile || item.game.cleanFile;
      const dstPath = `${winFolder}\\${item.outputFileName}`;

      if (item.rule.actionType === 'optical_chd_to_iso') {
        const cueName = `${item.baseWithRegion}.cue`;
        const binName = `${item.baseWithRegion}.bin`;
        lines.push(`echo [CHD -^> BIN+CUE] "${srcFile}"`);
        lines.push(
          `if exist "chdman.exe" ( chdman.exe extractcd -f -i "${srcFile}" -o "${winFolder}\\${cueName}" -ob "${winFolder}\\${binName}" ) else ( echo [SKIP] chdman.exe missing )`
        );
      } else if (item.rule.actionType === 'optical_iso_to_chd') {
        lines.push(`echo [BIN+CUE/ISO -^> CHD v5] "${srcFile}" -^> "${dstPath}"`);
        lines.push(
          `if exist "chdman.exe" ( chdman.exe ${chdmanVerb(item.game.consoleShort, srcFile)} -f -i "${srcFile}" -o "${dstPath}" ) else ( echo [SKIP] chdman.exe required for .chd! )`
        );
      } else if (item.game.companionFiles && item.game.companionFiles.length > 0 && item.targetExt === '.bin+.cue') {
        lines.push(`echo [SET ${item.sourceExt} (${item.game.companionFiles.length})] "${srcFile}"`);
        lines.push(`if exist "${srcFile}" copy /y "${srcFile}" "${winFolder}\\" >nul`);
        for (const cf of item.game.companionFiles) {
          lines.push(`if exist "${cf.name}" copy /y "${cf.name}" "${winFolder}\\" >nul`);
        }
      } else {
        lines.push(
          `echo [EXPORT ${item.sourceExt} -^> ${item.targetExt}] "${srcFile}" -^> "${dstPath}"`
        );
        lines.push(`if exist "${srcFile}" copy /y "${srcFile}" "${dstPath}" >nul`);
      }
    }

    lines.push('echo.');
    lines.push(`echo DONE! "${customBuildName}" (${conversionPlanRows.length})`);
    lines.push('pause');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AegisROM_Build_Converter_${selectedProfile.id}.cmd`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);

    onAddLog?.(
      tf('builds.conv.cmdDownloadedLog', {
        file: `AegisROM_Build_Converter_${selectedProfile.id}.cmd`,
        count: conversionPlanRows.length,
      })
    );
  };

  const visiblePresets = useMemo(() => {
    if (presetCategoryFilter === 'all') return THEMATIC_BUILD_PRESETS;
    return THEMATIC_BUILD_PRESETS.filter((p) => p.category === presetCategoryFilter);
  }, [presetCategoryFilter]);

  // ==========================================================================
  // ГАЛЕРЕЯ СБОРОК: карточки, выбор, страницы / BUILDS GALLERY: cards, selection, pages
  // ==========================================================================
  const coverInputRef = useRef<HTMLInputElement>(null);
  const openPreset = openPresetId ? THEMATIC_BUILD_PRESETS.find((p) => p.id === openPresetId) || null : null;
  const openSaved = openSavedId ? savedBuilds.find((b) => b.id === openSavedId) || null : null;

  const presetMatch = (preset: ThematicBuildPreset) => {
    const tier = presetCapacityOverrides[preset.id] ?? flashCapacityTier;
    const budget = tier === flashCapacityTier ? activeFlashBudget : calculateFlashDriveNetBudget(tier);
    return fitGamesToFlashCapacity(allEnrichedGames.filter(preset.filterFn), budget.netAvailableMB);
  };
  const sizeLabel = (mb: number) =>
    mb >= 1024 ? `${(mb / 1024).toFixed(1)} ${t('builds.flash.gbSuffix')}` : `${Math.round(mb)} ${t('builds.flash.mbSuffix')}`;
  const PRESET_LOOK: Record<ThematicBuildPreset['category'], { icon: LucideIcon; tone: BuildCardTone }> = {
    age: { icon: ShieldAlert, tone: 'emerald' },
    mood_audience: { icon: Heart, tone: 'rose' },
    genre: { icon: Flame, tone: 'amber' },
    bitness: { icon: Gamepad2, tone: 'blue' },
    status: { icon: Wrench, tone: 'slate' },
  };

  const presetCard = (preset: ThematicBuildPreset): BuildCard => {
    const games = presetMatch(preset);
    const mb = games.reduce((a, g) => a + g.sizeMB, 0);
    const look = PRESET_LOOK[preset.category] || PRESET_LOOK.genre;
    return {
      key: `preset:${preset.id}`,
      kind: 'preset',
      title: t(`preset.${preset.id}.title`, preset.title),
      desc: t(`preset.${preset.id}.sub`, preset.subtitle),
      badge: t(`preset.${preset.id}.badge`, preset.badgeText),
      icon: look.icon,
      tone: look.tone,
      covers: games.map((g) => g.boxArtUrl || '').filter(Boolean).slice(0, 4),
      count: games.length,
      stats: [
        { label: t('bg.stat.games'), value: String(games.length) },
        { label: t('bg.stat.size'), value: sizeLabel(mb) },
        { label: t('bg.stat.kind'), value: localizePresetCategory(preset.categoryLabel, t) },
      ],
    };
  };

  const savedCard = (b: SavedBuildRecord): BuildCard => {
    const pending = buildUpdateHints.get(b.id) || 0;
    const byId = new Map(allEnrichedGames.map((g) => [g.id, g] as const));
    const covers = b.items
      .map((it) => byId.get(it.gameId)?.boxArtUrl || '')
      .filter(Boolean)
      .slice(0, 4);
    return {
      key: `saved:${b.id}`,
      kind: 'saved',
      title: b.name,
      desc: tf('bg.saved.desc', {
        device: t(`profile.${b.targetProfileId}.short`, b.targetProfileName),
        date: new Date(b.updatedAt).toLocaleDateString(locale),
      }),
      badge: t(`profile.${b.targetProfileId}.short`, b.targetProfileName),
      icon: Package,
      tone: 'indigo',
      own: true,
      coverDataUrl: b.coverDataUrl,
      covers,
      count: b.items.length,
      note: pending > 0 ? tf('builds.saved.updatesBadge', { count: pending }) : undefined,
      stats: [
        { label: t('bg.stat.games'), value: String(b.items.length) },
        { label: t('bg.stat.updated'), value: new Date(b.updatedAt).toLocaleDateString(locale) },
        { label: t('bg.stat.ports'), value: String(b.portMasterSlugs?.length || 0) },
      ],
    };
  };

  const gallerySections: BuildSection[] = useMemo(
    () =>
      isConverter
        ? []
        : [
            { id: 'own', title: t('bg.own.title'), desc: t('bg.own.desc'), cards: savedBuilds.map(savedCard) },
            { id: 'presets', title: t('bg.presets.title'), desc: t('bg.presets.desc'), cards: visiblePresets.map(presetCard) },
          ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isConverter, savedBuilds, visiblePresets, allEnrichedGames, flashCapacityTier, presetCapacityOverrides, buildUpdateHints, locale]
  );

  const allCards = useMemo(() => gallerySections.flatMap((s) => s.cards), [gallerySections]);
  const selectedCard = selectedCardKey ? allCards.find((c) => c.key === selectedCardKey) || null : null;

  const openCard = (card: BuildCard) => {
    setSelectedCardKey(card.key);
    const id = card.key.slice(card.key.indexOf(':') + 1);
    if (card.kind === 'preset') {
      setOpenPresetId(id);
      setBuildsSubTab('preset_detail');
    } else if (card.kind === 'saved') {
      setOpenSavedId(id);
      setBuildsSubTab('saved_detail');
    }
  };
  const selectCard = (card: BuildCard) => setSelectedCardKey(card.key);
  const openBuilder = () => {
    setQueuedGameIds([]);
    setCheckedCandidateIds({});
    setCustomBuildName(tf('builds.saved.defaultName', { profile: t(`profile.${selectedProfile.id}.short`, selectedProfile.shortName) }));
    setBuildsSubTab('custom_filter');
  };
  const backToGallery = () => {
    setBuildsSubTab(isConverter ? 'custom_filter' : 'gallery');
    setOpenPresetId(null);
    setOpenSavedId(null);
  };

  // Правая колонка: описание выбранной сборки. / Right column: the chosen build's description.
  useEffect(() => {
    if (!onSelectBuildCard) return;
    if (isConverter || buildsSubTab !== 'gallery' || !selectedCard) {
      onSelectBuildCard(null);
      return;
    }
    onSelectBuildCard({
      title: selectedCard.title,
      desc: selectedCard.desc,
      own: !!selectedCard.own,
      stats: selectedCard.stats,
      onOpen: () => openCard(selectedCard),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCard, buildsSubTab, isConverter]);
  useEffect(() => () => onSelectBuildCard?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc на странице сборки возвращает к галерее, если поверх нет окна. / Esc on a build page goes back.
  useEffect(() => {
    if (isConverter || buildsSubTab === 'gallery') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]:not([hidden])')) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      backToGallery();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildsSubTab, isConverter]);

  const pageTitle =
    buildsSubTab === 'preset_detail' && openPreset
      ? t(`preset.${openPreset.id}.title`, openPreset.title)
      : buildsSubTab === 'saved_detail' && openSaved
      ? openSaved.name
      : buildsSubTab === 'converter_export'
      ? t('bg.page.write')
      : t('bg.page.builder');
  // Задание на выгрузку видно там, где его собирают. / The export queue shows where it is built.
  const showStaging =
    isConverter || buildsSubTab === 'custom_filter' || buildsSubTab === 'converter_export' || buildsSubTab === 'preset_detail';


  return (
    <div className="space-y-4">
      {/* ================================================================== */}
      {/* ЗАГОЛОВОК: «← Сборки» на страницах, шаги в Конвертере / HEADER    */}
      {/* ================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        {isConverter ? (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl" role="tablist">
            {(
              [
                ['custom_filter', t('conv.step.pick'), Filter],
                ['converter_export', tf('conv.step.run', { count: queuedGames.length }), Cpu],
              ] as const
            ).map(([id, label, Icon], i) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={buildsSubTab === id}
                data-conv-step={id}
                onClick={() => setBuildsSubTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  buildsSubTab === id
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                <span className="font-mono">{i + 1}.</span>
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        ) : buildsSubTab === 'gallery' ? (
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t('nav.builds')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('bg.subtitle')}</p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={backToGallery}
              data-builds-back
              className="flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t('nav.builds')}</span>
              <kbd className="ml-1 rounded border border-slate-300 dark:border-slate-600 px-1 font-sans text-[10px] font-medium text-slate-500 dark:text-slate-400">Esc</kbd>
            </button>
            <nav aria-label={t('hub.crumbs')} className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
              <button type="button" onClick={backToGallery} className="font-semibold text-accent dark:text-accent-dark hover:underline cursor-pointer">
                {t('nav.builds')}
              </button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="truncate text-slate-800 dark:text-slate-200">{pageTitle}</span>
            </nav>
          </div>
        )}
        {!isConverter && buildsSubTab === 'converter_export' && (
          <button
            type="button"
            onClick={() => setBuildsSubTab('custom_filter')}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{t('bg.toBuilder')}</span>
          </button>
        )}
      </div>
      {/* Моё устройство: на чём будете играть. Наверху, потому что от него зависят папки и форматы. */}
      {/* My device: what you will play on. On top because folders and formats depend on it. */}
      {buildsSubTab !== 'saved_detail' && (
      <div
        data-builds-device
        className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs"
      >
        <label
          htmlFor="builds-my-device"
          className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100"
        >
          <Cpu className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>{t('builds.conv.targetSystemLabel')}</span>
        </label>
        <select
          id="builds-my-device"
          value={selectedTargetProfileId}
          onChange={(e) => handleSelectTargetProfile(e.target.value)}
          className="min-w-0 flex-1 sm:flex-none sm:min-w-[16rem] bg-white dark:bg-slate-900 border border-blue-500 dark:border-blue-500 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100"
        >
          {TARGET_SYSTEM_PROFILES.map((prof) => (
            <option key={prof.id} value={prof.id}>
              {t(`profile.${prof.id}.name`, prof.name)}
            </option>
          ))}
        </select>
      </div>
      )}

      {/* ================================================================== */}
      {/* FLASH DRIVE CAPACITY FILTER & CALCULATOR (16/32/64/128/256 GB)      */}
      {/* ================================================================== */}
      {!isConverter && buildsSubTab !== 'saved_detail' && (
      <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
            <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{t('builds.flash.title')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {([0, 16, 32, 64, 128, 256] as FlashDriveCapacityTier[]).map((tier) => {
              const isSelected = flashCapacityTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleSelectFlashTier(tier)}
                  className={`px-2.5 py-1 rounded-lg font-mono font-bold text-xs cursor-pointer transition ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                  }`}
                >
                  {tier === 0 ? t('builds.flash.unlimitedBtn') : `${tier} ${t('builds.flash.gbSuffix')}`}
                </button>
              );
            })}
          </div>
        </div>

        {flashCapacityTier > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-mono">
              <span>
                {t('builds.flash.nominal')} <strong>{flashCapacityTier} {t('builds.flash.gbSuffix')}</strong>
              </span>
              <span>·</span>
              <span>
                {t('builds.flash.realFs')}{' '}
                <strong>{activeFlashBudget.realFormattedGB} {t('builds.flash.gbSuffix')}</strong>
              </span>
              <span>·</span>
              <label className="inline-flex items-center gap-1.5">
                <span>{t('builds.flash.usedInput')}</span>
                <input
                  type="number"
                  min={0}
                  max={Math.max(1, activeFlashBudget.realFormattedGB - 1)}
                  step={0.5}
                  value={customUsedSpaceGB}
                  onChange={(e) => setCustomUsedSpaceGB(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-16 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-center font-bold text-rose-600 dark:text-rose-400"
                />
              </label>
            </div>

            <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {tf('builds.flash.available', {
                gb: activeFlashBudget.netAvailableGB,
                mb: activeFlashBudget.netAvailableMB,
              })}
            </div>
          </div>
        )}
      </div>
      )}
      {showStaging && (
      <>

      {/* ================================================================== */}
      {/* PERSISTENT STAGING QUEUE BANNER                                    */}
      {/* ================================================================== */}
      <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-mono font-semibold shrink-0">
            {tf('builds.staging.queueBadge', { count: queuedGames.length })}
          </span>
          <div className="min-w-0">
            <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {tf('builds.staging.sizeInfo', {
                name: customBuildName,
                gb: (totalSourceMB / 1024).toFixed(2),
                mb: totalSourceMB,
              })}
              {flashCapacityTier > 0 && (
                <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-mono">
                  {tf('builds.staging.flashLimitInfo', {
                    tier: flashCapacityTier,
                    avail: activeFlashBudget.netAvailableGB,
                  })}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {t('builds.staging.multiPassHint')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveBuildSnapshotClick}
            disabled={queuedGames.length === 0 && queuedPortMasterGames.length === 0}
            title={t('builds.staging.saveTip')}
            className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t('builds.staging.saveBtn')}</span>
          </button>
          {queuedGames.length > 0 && (
            <button
              onClick={() => {
                setQueuedGameIds([]);
                onAddLog?.(t('builds.staging.clearedLog'));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-rose-50 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
            >
              {t('builds.staging.clearBtn')}
            </button>
          )}
          <button
            onClick={() => setBuildsSubTab('converter_export')}
            className="bg-accent hover:bg-accent-hover text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span>{t('builds.staging.goConvertBtn')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      </>
      )}
      {/* ================================================================== */}
      {/* ГАЛЕРЕЯ СБОРОК БОКСАРТАМИ / BUILDS GALLERY AS BOX ART              */}
      {/* ================================================================== */}
      {buildsSubTab === 'gallery' && (
        <BuildsGallery
          sections={gallerySections}
          selectedKey={selectedCardKey}
          onSelect={selectCard}
          onOpen={openCard}
          plusSectionId="own"
          onCreate={openBuilder}
          sectionToolbar={{
            presets: (
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: tf('builds.cat.all', { count: THEMATIC_BUILD_PRESETS.length }), icon: Layers },
                    { id: 'age', label: t('builds.cat.age'), icon: ShieldAlert },
                    {
                      id: 'mood_audience',
                      label: t('builds.cat.mood'),
                      icon: Heart,
                    },
                    { id: 'genre', label: t('builds.cat.genre'), icon: Flame },
                    { id: 'bitness', label: t('builds.cat.bitness'), icon: Gamepad2 },
                    { id: 'status', label: t('builds.cat.status'), icon: Wrench },
                  ].map((cat) => {
                    const Icon = cat.icon;
                    const active = presetCategoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setPresetCategoryFilter(cat.id as any)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                          active
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
            ),
          }}
        />
      )}
      {/* ================================================================== */}
      {/* SUB-TAB 1: 13 READY-MADE THEMATIC PRESETS                          */}
      {/* ================================================================== */}
      {buildsSubTab === 'preset_detail' && openPreset && (
        <div className="space-y-3.5">
          {/* Presets Grid */}
          <div className="grid grid-cols-1 gap-3">
            {[openPreset].map((preset) => {
              const rawMatchedGames = allEnrichedGames.filter(preset.filterFn);
              const effectivePresetTier =
                presetCapacityOverrides[preset.id] ?? flashCapacityTier;
              const presetBudget =
                effectivePresetTier === flashCapacityTier
                  ? activeFlashBudget
                  : calculateFlashDriveNetBudget(effectivePresetTier);
              const matchedGames = fitGamesToFlashCapacity(
                rawMatchedGames,
                presetBudget.netAvailableMB
              );
              const totalMB = Math.round(
                matchedGames.reduce((acc, g) => acc + g.sizeMB, 0)
              );
              const sizeStr =
                totalMB >= 1024
                  ? `${(totalMB / 1024).toFixed(2)} ${t('builds.flash.gbSuffix')}`
                  : `${totalMB} ${t('builds.flash.mbSuffix')}`;

              return (
                <div
                  key={preset.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 bg-slate-50/50 dark:bg-slate-800/40 hover:border-blue-400 dark:hover:border-blue-600 transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${preset.badgeColor}`}
                        >
                          {t(`preset.${preset.id}.badge`, preset.badgeText)}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          {localizePresetCategory(preset.categoryLabel, t)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Per-Preset Flash Drive Capacity Filter */}
                        <div className="flex items-center gap-1 text-[11px]">
                          <span className="text-slate-500 font-semibold">{t('builds.preset.flashLabel')}</span>
                          <select
                            value={effectivePresetTier}
                            onChange={(e) =>
                              setPresetCapacityOverrides((prev) => ({
                                ...prev,
                                [preset.id]: Number(e.target.value) as FlashDriveCapacityTier,
                              }))
                            }
                            className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 font-mono font-bold text-[11px] text-blue-700 dark:text-blue-300"
                          >
                            <option value={0}>{t('builds.flash.unlimitedBtn')}</option>
                            <option value={16}>{tf('builds.flash.upToGb', { tier: 16, max: '11.6' })}</option>
                            <option value={32}>{tf('builds.flash.upToGb', { tier: 32, max: '25.2' })}</option>
                            <option value={64}>{tf('builds.flash.upToGb', { tier: 64, max: '53.6' })}</option>
                            <option value={128}>{tf('builds.flash.upToGb', { tier: 128, max: '110.7' })}</option>
                            <option value={256}>{tf('builds.flash.upToGb', { tier: 256, max: '226.4' })}</option>
                          </select>
                        </div>

                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {t('builds.preset.gamesCountLabel')} <strong>{matchedGames.length}</strong> · {t('builds.preset.sizeLabel')}{' '}
                          <strong>{sizeStr}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-4">
                      <div className="w-28 shrink-0">
                        <BuildArt card={presetCard(preset)} />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                          {t(`preset.${preset.id}.title`, preset.title)}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {t(`preset.${preset.id}.sub`, preset.subtitle)}
                        </p>
                      </div>
                    </div>

                    {/* Preview Game Chips (Clicking any chip previews cover + video in right Inspector!) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {matchedGames.slice(0, 40).map((mg) => (
                        <button
                          key={mg.id}
                          type="button"
                          onClick={() => onSelectGameId(mg.id)}
                          title={t('builds.preset.chipTip')}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono transition cursor-pointer ${
                            selectedGameId === mg.id
                              ? 'bg-blue-600 text-white font-bold'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                          }`}
                        >
                          {mg.title} ({mg.consoleShort})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <button
                      onClick={() => handleApplyPresetToQueue(preset, 'open_in_filter')}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      {t('builds.preset.openInFilterBtn')}
                    </button>

                    <button
                      onClick={() => handleApplyPresetToQueue(preset, 'append')}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tf('builds.preset.addToQueueBtn', { count: matchedGames.length })}</span>
                    </button>

                    <button
                      onClick={() => handleApplyPresetToQueue(preset, 'replace_and_convert')}
                      className="bg-accent hover:bg-accent-hover text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>
                        {effectivePresetTier > 0
                          ? tf('builds.preset.buildUnderBtn', { tier: effectivePresetTier })
                          : t('builds.preset.buildAllBtn')}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-TAB 2: MULTI-PASS CUSTOM BUILDER                               */}
      {/* ================================================================== */}
      {buildsSubTab === 'custom_filter' && (
        <div className="space-y-3.5">
          {/* AUTO-BUILDER BANNER */}
          {!isConverter && (
          <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="space-y-0.5 min-w-0">
              <div className="font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <Dices className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t('builds.lucky.title')}</span>
              </div>
              <div className="text-[11px] text-amber-800 dark:text-amber-300/90">
                {tf('builds.lucky.desc', {
                  budget:
                    flashCapacityTier > 0
                      ? tf('builds.lucky.budgetDetail', {
                          tier: flashCapacityTier,
                          avail: activeFlashBudget.netAvailableGB,
                          used: activeFlashBudget.usedOrSystemGB,
                        })
                      : t('builds.lucky.default64'),
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleLuckyRandomAutoBuild(false)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-amber-100 border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5 text-amber-600" />
                <span>{t('builds.lucky.checkOnlyBtn')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleLuckyRandomAutoBuild(true)}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>
                  {tf('builds.lucky.buildNowBtn', {
                    tier: flashCapacityTier > 0 ? flashCapacityTier : 64,
                  })}
                </span>
              </button>
            </div>
          </div>
          )}

          {/* Multi-Filter Control Box */}
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{tf('builds.custom.stepTitle', { pass: filterPassCount })}</span>
              </div>
              <button
                onClick={() => {
                  setFilterConsole('ALL');
                  setFilterBitness('ALL');
                  setFilterAge('ALL');
                  setFilterDifficulty('ALL');
                  setFilterGenre('ALL');
                  setFilterRegion('ALL');
                  setFilterSearch('');
                }}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {t('builds.custom.resetFilters')}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {tf('builds.custom.consoleLabel', { count: availableConsolesInBuilds.length })}
                </label>
                <select
                  value={filterConsole}
                  onChange={(e) => setFilterConsole(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 font-semibold"
                >
                  <option value="ALL">
                    {tf('builds.custom.allConsoles', { count: allEnrichedGames.length })}
                  </option>
                  {availableConsolesInBuilds.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code} · {c.count})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t('builds.custom.bitnessLabel')}
                </label>
                <select
                  value={filterBitness}
                  onChange={(e) => setFilterBitness(e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 font-semibold"
                >
                  <option value="ALL">{t('builds.custom.anyBitness')}</option>
                  <option value="8-bit">{t('builds.custom.bit8Opt')}</option>
                  <option value="16-bit">{t('builds.custom.bit16Opt')}</option>
                  <option value="32/64-bit">{t('builds.custom.bit32Opt')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t('builds.custom.ageLabel')}
                </label>
                <select
                  value={filterAge}
                  onChange={(e) => setFilterAge(e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 font-semibold"
                >
                  <option value="ALL">{t('builds.custom.anyAge')}</option>
                  <option value="6+">{t('builds.custom.age6Opt')}</option>
                  <option value="10+">{t('builds.custom.age10Opt')}</option>
                  <option value="14+">{t('builds.custom.age14Opt')}</option>
                  <option value="18+">{t('builds.custom.age18Opt')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t('builds.custom.diffLabel')}
                </label>
                <select
                  value={filterDifficulty}
                  onChange={(e) => setFilterDifficulty(e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 font-semibold"
                >
                  <option value="ALL">{t('builds.custom.anyDiff')}</option>
                  <option value="easy_relax">{t('builds.custom.diffEasyOpt')}</option>
                  <option value="hardcore">{t('builds.custom.diffHardOpt')}</option>
                  <option value="girls">{t('builds.custom.audienceGirls')}</option>
                  <option value="medium">{t('builds.custom.diffMedOpt')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t('builds.custom.genreLabel')}
                </label>
                <select
                  value={filterGenre}
                  onChange={(e) => setFilterGenre(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 font-semibold"
                >
                  <option value="ALL">{t('builds.custom.anyGenre')}</option>
                  <option value="fighting">{t('builds.custom.genreFightOpt')}</option>
                  <option value="racing">{t('builds.custom.genreRaceOpt')}</option>
                  <option value="platformer">{t('builds.custom.genrePlatOpt')}</option>
                  <option value="rpg">{t('builds.custom.genreRpgOpt')}</option>
                  <option value="horror_action">{t('builds.custom.genreHorrorOpt')}</option>
                  <option value="cozy">{t('builds.custom.genreCozyOpt')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t('builds.custom.searchLabel')}
                </label>
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder={t('builds.custom.searchPh')}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {/* Action Bar for Checkboxes -> Add to Export Queue */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectAllFilteredCandidates(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  <span>{tf('builds.custom.selectAllFiltered', { count: filteredCandidates.length })}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAllFilteredCandidates(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t('builds.custom.unselectAll')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddCheckedCandidatesToQueue}
                  disabled={checkedCandidatesCount === 0}
                  className="bg-accent hover:bg-accent-hover text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tf('builds.custom.addCheckedBtn', { count: checkedCandidatesCount })}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddAllFilteredToQueue}
                  disabled={filteredCandidates.length === 0}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tf('builds.custom.addAllBtn', { count: filteredCandidates.length })}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Filtered Games Table with Checkboxes */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-3 w-9">{t('builds.custom.col.select')}</th>
                  <th className="py-2 px-3">{t('builds.custom.col.game')}</th>
                  <th className="py-2 px-3">{t('builds.custom.col.consoleBit')}</th>
                  <th className="py-2 px-3">{t('builds.custom.col.ageTags')}</th>
                  <th className="py-2 px-3">{t('builds.custom.col.sourceFmt')}</th>
                  <th className="py-2 px-3 text-right">{t('builds.custom.col.queueStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredCandidates.map((g) => {
                  const isChecked = !!checkedCandidateIds[g.id];
                  const isInQueue = queuedGameIds.includes(g.id);
                  const isSelected = selectedGameId === g.id;
                  return (
                    <tr
                      key={g.id}
                      onClick={() => onSelectGameId(g.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/60'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td
                        className="py-2 px-3"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleCandidateCheck(g.id);
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-4 h-4 accent-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {g.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{localizeGenre(g.genre, t)}</div>
                      </td>
                      <td className="py-2 px-3 font-mono">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {g.consoleShort}
                        </span>{' '}
                        <span className="text-slate-400">({g.bitnessGroup})</span>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-mono font-bold text-[10px]">
                            {g.ageRating === 'unknown' ? t('age.unknownShort') : g.ageRating}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                            {localizeDifficulty(g.difficulty, t)}
                          </span>
                          {g.girlsFavorite && (
                            <span className="px-1.5 py-0.5 rounded bg-pink-100 dark:bg-pink-950 text-pink-700 dark:text-pink-300 font-bold text-[10px]">
                              {t('builds.custom.girlsBadgeShort')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {g.sourceExt} · {g.sizeMB >= 1024 ? `${(g.sizeMB / 1024).toFixed(2)} ${t('builds.flash.gbSuffix')}` : `${g.sizeMB} ${t('builds.flash.mbSuffix')}`}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {isInQueue ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{t('builds.custom.inQueueBadge')}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQueuedGameIds((prev) => [...prev, g.id]);
                            }}
                            className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 hover:bg-blue-100 font-bold text-[11px] cursor-pointer"
                          >
                            {t('builds.custom.addSingleBtn')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-TAB 3: TARGET SYSTEM HIERARCHY & MULTI-FORMAT CONVERTER        */}
      {/* ================================================================== */}
      {buildsSubTab === 'converter_export' && (
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  {t('builds.conv.buildNameLabel')}
                </label>
                <input
                  type="text"
                  value={customBuildName}
                  onChange={(e) => setCustomBuildName(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
                />
              </div>

            </div>

            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="font-bold text-blue-700 dark:text-blue-400">
                {t('builds.conv.hierarchyRuleLabel')} <code className="font-mono">{selectedProfile.hierarchyPattern}</code>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                {t(`profile.${selectedProfile.id}.desc`, selectedProfile.description)}
              </div>
            </div>

            {/* Step 2: Per-Console Format Converter Matrix */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('builds.conv.matrixTitle')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                {/* Плюс консоли очереди, для которых у профиля есть форматы (PS2, N64). / Plus queued consoles the profile has formats for. */}
                {[
                  ...(['PSX', 'PSP', 'GENESIS', 'SNES', 'GBA', 'NES'] as string[]),
                  ...Object.keys(selectedProfile.availableFormats).filter(
                    (c) =>
                      !['PSX', 'PSP', 'GENESIS', 'SNES', 'GBA', 'NES'].includes(c) &&
                      queuedGames.some((g) => g.consoleShort.toUpperCase() === c)
                  ),
                ].map((cCode) => {
                  const avail = selectedProfile.availableFormats[cCode] || ['.chd', '.iso'];
                  const currentTarget =
                    formatOverrides[cCode] || selectedProfile.defaultFormats[cCode] || avail[0];
                  return (
                    <div
                      key={cCode}
                      className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="font-mono font-semibold text-[11px] text-slate-700 dark:text-slate-300 mb-1">
                        {tf('builds.conv.consoleFmtPrefix', { console: cCode })}
                      </div>
                      <select
                        value={currentTarget}
                        onChange={(e) => handleOverrideConsoleFormat(cCode, e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded px-1.5 py-1 font-mono font-bold text-xs text-blue-700 dark:text-blue-300"
                      >
                        {avail.map((ext) => (
                          <option key={ext} value={ext}>
                            {ext}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Honest Engine Status Banner */}
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 max-w-2xl">
                <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t('builds.conv.engineTitle')}</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {t('builds.conv.engineBuiltIn')}
                </div>
                <div className="text-[11px]">
                  {chdmanStatus.available ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold break-all">
                      {tf('builds.conv.chdmanLinked', { path: chdmanStatus.path })}
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      {t('builds.conv.chdmanMissing')}
                    </span>
                  )}
                </div>
                {chdmanStatus.available && chdmanStatus.source && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {tf('builds.conv.chdmanFrom', { source: t(`extTools.src.${chdmanStatus.source}`) })}
                  </div>
                )}
                {chdmanStatus.checked && !chdmanStatus.available && chdmanStatus.toolsDir && (
                  <div className="text-[11px] text-slate-700 dark:text-slate-300 break-all">
                    {tf('builds.conv.chdmanPutHint', { exe: chdmanStatus.exe, dir: chdmanStatus.toolsDir })}
                  </div>
                )}
              </div>
              {isNativeDesktopHost && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={refreshChdmanStatus}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer shrink-0"
                  >
                    {t('extTools.recheck')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectChdmanExe}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 font-bold text-xs cursor-pointer shrink-0"
                  >
                    {chdmanStatus.available
                      ? t('builds.conv.chdmanChangeBtn')
                      : t('builds.conv.chdmanPickBtn')}
                  </button>
                </div>
              )}
            </div>

            <BuildBiosStrip
              profileId={selectedProfile.id}
              consoleShorts={conversionPlanRows.map((r) => r.game.consoleShort)}
              enabled={copyBiosToBuild}
              onToggle={(on) => {
                setCopyBiosToBuild(on);
                saveBuildCopyBiosPref(on);
              }}
            />

            {/* Summary & Launch Buttons */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-mono text-slate-700 dark:text-slate-300">
                {tf('builds.conv.summaryStats', {
                  total: conversionPlanRows.length,
                  conv: convertedFilesCount,
                })}
                {missingChdmanCount > 0 && (
                  <span className="text-amber-700 dark:text-amber-400">
                    {tf('builds.conv.withoutChdman', { count: missingChdmanCount })}
                  </span>
                )}
                {tf('builds.conv.targetSizeVsSource', {
                  dst: totalTargetMB,
                  src: totalSourceMB,
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveBuildSnapshotClick}
                  disabled={
                    (conversionPlanRows.length === 0 && queuedPortMasterGames.length === 0) ||
                    activeRunning
                  }
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t('builds.staging.saveBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadConverterScript}
                  disabled={conversionPlanRows.length === 0 || activeRunning}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{t('builds.conv.downloadCmdBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExportOptionsOpen(true)}
                  disabled={
                    (conversionPlanRows.length === 0 && queuedPortMasterGames.length === 0) ||
                    activeRunning
                  }
                  className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <FolderOutput className="w-4 h-4" />
                  <span>{t('builds.conv.exportNowBtn')}</span>
                </button>

                {exportRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      exportCancelRef.current?.abort();
                      onAddLog?.(t('bq.log.stopRequested'));
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <OctagonX className="w-3.5 h-3.5" />
                    <span>{t('bq.stopBtn')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setWifiOpen(true)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>{t('wifi.btn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSaveSyncOpen(true)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-emerald-400 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{t('ssync.btn')}</span>
                </button>
              </div>
              {wifiBuildDir && !activeRunning && (
                <div className="w-full flex flex-wrap items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2">
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span className="flex-1 min-w-0">{t('wifi.afterExport')}</span>
                  <button
                    type="button"
                    onClick={() => setWifiOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    {t('wifi.btn')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Queued PortMaster Ports Section */}
          {queuedPortMasterGames.length > 0 && (() => {
            const { portsRoot, consoleLaunchNote } = resolvePortMasterRootDirForProfile(
              selectedProfile.id
            );
            return (
              <div className="border border-indigo-300 dark:border-indigo-800 rounded-xl p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      {tf('builds.conv.pmSectionTitle', {
                        count: queuedPortMasterGames.length,
                        root: portsRoot,
                      })}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                    {t('builds.conv.pmSectionSub')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {consoleLaunchNote}
                </div>
                <div className="divide-y divide-indigo-200/70 dark:divide-indigo-900 border border-indigo-200 dark:border-indigo-800 rounded-lg bg-white dark:bg-slate-900">
                  {queuedPortMasterGames.map((pm) => {
                    const srcCfg = portMasterSourceConfigs[pm.slug];
                    const targetInBuild = pm.requiredDataTargetPath.replace(/^ports/i, portsRoot);
                    return (
                      <div
                        key={pm.slug}
                        className="p-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {pm.title}{' '}
                            <span className="font-mono text-[10px] text-indigo-600">({pm.id})</span>
                          </div>
                          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                            {tf('builds.conv.pmBuildPath', { path: targetInBuild })} ·{' '}
                            {pm.readyToRun
                              ? t('builds.conv.pmRtrNote')
                              : srcCfg?.localPathLabel
                              ? tf('builds.conv.pmSourcesLinked', { path: srcCfg.localPathLabel })
                              : t('builds.conv.pmSourcesUnlinked')}
                          </div>
                        </div>
                        {onRemoveBuildPort && (
                          <button
                            type="button"
                            onClick={() => onRemoveBuildPort(pm.slug)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={t('builds.conv.pmRemoveTip')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Detailed Conversion & Target Hierarchy Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {tf('builds.conv.planTitle', { count: conversionPlanRows.length })}
              </span>
              <button
                type="button"
                onClick={() => setBuildsSubTab('custom_filter')}
                className="text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer"
              >
                {t('builds.conv.addMoreBtn')}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/60 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-3">{t('builds.conv.col.gameAndSet')}</th>
                    <th className="py-2 px-3">{t('builds.conv.col.fmtConv')}</th>
                    <th className="py-2 px-3">{t('builds.conv.col.engineMode')}</th>
                    <th className="py-2 px-3">{t('builds.conv.col.targetPathFile')}</th>
                    <th className="py-2 px-3 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {conversionPlanRows.map((row) => {
                    const isConverting = row.rule.actionType !== 'keep_as_is';
                    const isBlockedExternal =
                      row.rule.conversionKind === 'external_pbp_cso' ||
                      (row.rule.requiresChdman && !chdmanStatus.available);
                    const lowOld = row.game.oldFile.toLowerCase();
                    const isOpticalDesc =
                      lowOld.endsWith('.cue') ||
                      lowOld.endsWith('.ccd') ||
                      lowOld.endsWith('.mds') ||
                      lowOld.endsWith('.gdi');
                    const cueWarningMissingBin =
                      isOpticalDesc &&
                      (!row.game.companionFiles || row.game.companionFiles.length === 0) &&
                      Boolean(row.game.fileObj);

                    return (
                      <tr
                        key={row.game.id}
                        onClick={() => onSelectGameId(row.game.id)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {row.game.title}{' '}
                            <span className="font-mono text-[10px] text-slate-400">
                              ({row.game.consoleShort})
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {row.game.sizeMB >= 1024 ? `${(row.game.sizeMB / 1024).toFixed(2)} ${t('builds.flash.gbSuffix')}` : `${row.game.sizeMB} ${t('builds.flash.mbSuffix')}`}
                            {row.isMultiDisc && row.discCount
                              ? ` · ${tf('builds.conv.multiDiscRowSuffix', { count: row.discCount })}`
                              : row.game.trackCount && row.game.trackCount > 0
                              ? ` · ${tf('builds.conv.linkedTracksSuffix', {
                                  ext: row.sourceExt.replace(/^\./, ''),
                                  count: row.game.trackCount,
                                })}`
                              : ''}
                          </div>
                          {cueWarningMissingBin && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              <span>{t('builds.conv.noBinWarning')}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold text-[11px] ${
                              isBlockedExternal
                                ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                                : isConverting
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {row.sourceExt} ➔ {row.targetExt}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                          <div className="font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                            {isBlockedExternal
                              ? tf('builds.conv.statusNeedEngine', { engine: row.rule.toolEngine })
                              : row.rule.conversionKind === 'builtin_binary'
                              ? tf('builds.conv.statusBuiltIn', { engine: row.rule.toolEngine })
                              : row.rule.requiresChdman
                              ? t('builds.conv.statusChdmanReady')
                              : `✔ ${row.rule.toolEngine}`}
                          </div>
                          <div className="text-[11px]">{row.rule.operationSummary}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          {row.isMultiDisc && row.m3uFileName
                            ? `${row.folderPath}/${row.baseWithRegion}/${row.m3uFileName} ${tf('builds.conv.multiDiscTargetNote', { count: row.discCount || 0 })}`
                            : isBlockedExternal
                            ? `${row.folderPath}/${row.game.oldFile || row.game.cleanFile} ${t('builds.conv.rawNoFakeNote')}`
                            : `${row.folderPath}/${row.cueFileName || row.outputFileName}`}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQueuedGameIds((prev) =>
                                prev.filter((id) => id !== row.game.id)
                              );
                            }}
                            title={t('builds.conv.removeFromQueueTip')}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* СВОЯ СБОРКА: название, заставка, все действия / OWN BUILD PAGE     */}
      {/* ================================================================== */}
      {buildsSubTab === 'saved_detail' && openSaved && (() => {
        const build = openSaved;
        const pendingCount = buildUpdateHints.get(build.id) || 0;
        return (
          <div className="space-y-4 text-xs" data-saved-build={build.id}>
            <div className="flex flex-col sm:flex-row items-start gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="w-36 shrink-0 space-y-2">
                <BuildArt card={savedCard(build)} />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const coverDataUrl = await imageFileToCoverDataUrl(f);
                      await updateSavedBuild(build, { coverDataUrl });
                      onAddLog?.(tf('bg.cover.setLog', { name: build.name }));
                    } catch {
                      onAddLog?.(t('bg.cover.badFile'));
                    }
                  }}
                />
                <button
                  type="button"
                  data-build-cover-pick
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{t('bg.cover.pick')}</span>
                </button>
                {build.coverDataUrl && (
                  <button
                    type="button"
                    onClick={() => void updateSavedBuild(build, { coverDataUrl: undefined })}
                    className="w-full px-2.5 py-1 rounded-lg text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                  >
                    {t('bg.cover.reset')}
                  </button>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div className="space-y-1">
                  <label htmlFor="own-build-name" className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t('bg.nameLabel')}
                  </label>
                  <input
                    id="own-build-name"
                    key={build.id}
                    defaultValue={build.name}
                    data-build-name
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name && name !== build.name) {
                        void updateSavedBuild(build, { name });
                        onAddLog?.(tf('bg.renamedLog', { from: build.name, to: name }));
                      } else if (!name) e.target.value = build.name;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') {
                        (e.target as HTMLInputElement).value = build.name;
                        (e.target as HTMLInputElement).blur();
                        e.preventDefault();
                      }
                    }}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[10px] flex items-center gap-1">
                    <Star className="w-3 h-3" />
                    {t('bg.own')}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold text-[10px]">
                    {t(`profile.${build.targetProfileId}.short`, build.targetProfileName)}
                  </span>
                  {pendingCount > 0 ? (
                    <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 font-bold text-[10px]">
                      {tf('builds.saved.updatesBadge', { count: pendingCount })}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                      {t('builds.saved.syncedBadge')}
                    </span>
                  )}
                </div>

                <div className="text-[11px] font-mono text-slate-500">
                  {tf('builds.saved.syncGamesCount', {
                    games: build.items.length,
                    pm: build.portMasterSlugs?.length || 0,
                  })}
                  {build.exportFolderName ? tf('builds.saved.folderLabel', { folder: build.exportFolderName }) : ''}
                  {tf('builds.saved.syncUpdatedAt', { date: new Date(build.updatedAt).toLocaleString(locale) })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-build-write
                    onClick={() => handleLoadSavedBuild(build)}
                    className="bg-accent hover:bg-accent-hover text-white px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOutput className="w-3.5 h-3.5" />
                    <span>{t('bg.writeBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewBuildId(build.id)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('builds.view.openBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleLoadSavedBuild(build);
                      setBuildsSubTab('custom_filter');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>{t('builds.saved.openInBuilderBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpdateModalBuild(build)}
                    disabled={exportRunning}
                    title={t('bu.openTip')}
                    className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      pendingCount > 0 ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-2xs' : 'bg-emerald-600 text-white'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>
                      {t('bu.openBtn')}
                      {pendingCount > 0 ? ` (${pendingCount})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleDeleteSavedBuild(build.id);
                      backToGallery();
                    }}
                    title={t('builds.saved.deleteTip')}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('bg.deleteBtn')}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {tf('bg.itemsTitle', { count: build.items.length })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {build.items.slice(0, 60).map((it, idx) => (
                  <span
                    key={`${it.gameId}_${idx}`}
                    className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                    title={tf('builds.conv.pathTooltip', { path: it.targetPath })}
                  >
                    {it.targetPath}
                  </span>
                ))}
                {build.items.length > 60 && (
                  <span className="px-2 py-0.5 text-[10px] font-mono text-slate-400">
                    {tf('builds.saved.moreItems', { count: build.items.length - 60 })}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <BuildContentsModal
        build={viewBuild}
        libraryGames={allEnrichedGames}
        portMasterCatalog={portMasterCatalog}
        onRemoveItem={handleRemoveBuildItem}
        onRemovePort={handleRemoveBuildPort}
        onClose={() => setViewBuildId(null)}
      />

      {/* Обновление записанной сборки из библиотеки / Updating a written build from the library */}
      {updateModalBuild && (
        <BuildUpdateModal
          build={updateModalBuild}
          profileName={t(`profile.${updateModalBuild.targetProfileId}.short`, updateModalBuild.targetProfileName)}
          onScan={(root, onProgress) => scanBuildForUpdate(updateModalBuild, root, onProgress)}
          onApply={(root, entries) => {
            const b = updateModalBuild;
            setUpdateModalBuild(null);
            void applyBuildUpdate(b, root, entries);
          }}
          onClose={() => setUpdateModalBuild(null)}
        />
      )}

      <WifiTransferModal
        isOpen={wifiOpen}
        onClose={() => setWifiOpen(false)}
        initialLocalDir={wifiBuildDir || undefined}
        onAddLog={onAddLog}
      />

      <SaveSyncModal
        isOpen={saveSyncOpen}
        onClose={() => setSaveSyncOpen(false)}
        initialRoot={wifiBuildDir || undefined}
        onAddLog={onAddLog}
      />

      {exportOptionsOpen && (
        <BuildExportOptionsModal
          initial={loadBuildExportOptions()}
          profileName={selectedProfile.shortName}
          mediaLayout={profileMediaLayout(selectedProfile.mediaFolders)}
          supportsGamelist={selectedProfile.gamelistFormat === 'emulationstation_xml'}
          gameCount={conversionPlanRows.length}
          totalSizeLabel={
            totalSourceMB >= 1024 ? `${(totalSourceMB / 1024).toFixed(1)} GB` : `${totalSourceMB} MB`
          }
          plan={summarizeBuildPlan(conversionPlanRows, chdmanStatus.available)}
          checkMedia={checkMediaForPlan}
          onClose={() => setExportOptionsOpen(false)}
          onConfirm={(o) => {
            const prev = loadBuildExportOptions();
            const mediaUsable = profileMediaLayout(selectedProfile.mediaFolders) !== 'none';
            saveBuildExportOptions(mediaUsable ? o : { ...o, includeMedia: prev.includeMedia });
            setExportOptionsOpen(false);
            void handleRunBuildExportAndConversion(o);
          }}
        />
      )}
    </div>
  );
};
