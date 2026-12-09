import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ConsolePlaceholder } from './ConsolePlaceholder';
import { ArrowDown, ArrowUp, CheckCircle2, CheckSquare, FolderPlus, Layers, LibraryBig, Pencil, Plus } from 'lucide-react';
import type { EnrichedBuildGame } from '../utils/buildsAndConverterEngine';
import { getActiveLanguage, localizeGenre, localizeStoredStatus, tfStatic, tStatic, useI18n } from '../i18n/translations';
import { localizeSizeUnits } from '../i18n/format';

/** Возраст для подписи: «возраст ?», если неизвестен (QA B6). / Age for captions: "age ?" when unknown. */
const ageText = (a: string) => (a === 'unknown' ? tStatic('age.unknownShort') : a);
import { MEDIA_FRAME_RATIO, mediaCandidates, mediaSetOf, type MediaKind, type PickedMedia } from '../utils/mediaKinds';
import { DEFAULT_MEDIA_PREFS, type LibraryMediaPrefs } from './LibraryViewControls';

export type LibraryViewMode =
  | 'concept_a_sidebar'
  | 'concept_b_split'
  | 'concept_c_workbench';

interface VirtualizedLibraryViewsProps {
  games: EnrichedBuildGame[];
  viewMode: LibraryViewMode;
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  selectedGameId: string;
  checkedGameIds: Record<string, boolean>;
  onSelectGame: (id: string) => void;
  /** Двойной щелчок: полный вид игры. / Double click: the full game view. */
  onOpenGame?: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onAddToBuild?: (game: EnrichedBuildGame) => void;
  /** Значки коллекции и серии для карточки. / Collection and series badges for a card. */
  groupBadgesOf?: (id: string) => LibraryGroupBadges | undefined;
  /** Открыть коллекцию или серию карточки. / Open the card's collection or series. */
  onOpenGroup?: (id: string, kind: GroupBadgeKind) => void;
  /** Редактор: открыть правку одного рома. / Editor: open the single-ROM edit dialog. */
  onEditGame?: (id: string) => void;
  /** Какое медиа показывать. / Which media to show. */
  mediaPrefs?: LibraryMediaPrefs;
  /** «В коллекцию или серию…». / "Add to a collection or series…". */
  onAddToGroup?: (id: string) => void;
}

export type GroupBadgeKind = 'collection' | 'series';

export interface LibraryGroupBadge {
  /** Коллекция: число версий; серия: число игр. / Collection: version count; series: game count. */
  count: number;
  consoles: string[];
  label?: string;
}

export interface LibraryGroupBadges {
  collection?: LibraryGroupBadge;
  series?: LibraryGroupBadge;
  /** Карточка стоит за всю группу: в подписи консоли группы. / The card stands for the group: show its consoles. */
  groupConsoles?: string[];
}

interface CardBadgeProps {
  consoleLabel: string;
  consoleTitle: string;
  collCount: number;
  collTitle: string;
  serCount: number;
  serTitle: string;
  onOpenGroup?: (id: string, kind: GroupBadgeKind) => void;
}

function sameBadges(a: CardBadgeProps, b: CardBadgeProps): boolean {
  return (
    a.consoleLabel === b.consoleLabel &&
    a.consoleTitle === b.consoleTitle &&
    a.collCount === b.collCount &&
    a.collTitle === b.collTitle &&
    a.serCount === b.serCount &&
    a.serTitle === b.serTitle &&
    a.onOpenGroup === b.onOpenGroup
  );
}

/** Кнопки «коллекция» и «серия» на карточке. / Collection and series buttons on a card. */
function GroupBadgeButtons({ id, collCount, collTitle, serCount, serTitle, onOpenGroup, small }: CardBadgeProps & { id: string; small?: boolean }) {
  if (!onOpenGroup || (collCount < 1 && serCount < 1)) return null;
  const cls = small
    ? 'h-5 px-1.5 rounded bg-slate-200 dark:bg-slate-700 hover:bg-accent hover:text-white text-slate-700 dark:text-slate-200 text-[10px] font-semibold inline-flex items-center gap-0.5 align-middle cursor-pointer'
    : 'h-7 px-2 rounded-md bg-slate-900/85 hover:bg-accent text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition';
  const icon = small ? 'w-3 h-3' : 'w-3.5 h-3.5';
  const btn = (kind: GroupBadgeKind, count: number, title: string) => (
    <button
      key={kind}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenGroup(id, kind);
      }}
      title={title}
      aria-label={title}
      className={cls}
    >
      {kind === 'series' ? <LibraryBig className={icon} /> : <Layers className={icon} />}
      <span className="tabular-nums">{count}</span>
    </button>
  );
  return (
    <>
      {collCount > 0 && btn('collection', collCount, collTitle)}
      {serCount > 0 && btn('series', serCount, serTitle)}
    </>
  );
}

// Tile grid: as many columns as fit; every card has the same frame for the picked media kind
// (box art 3:4, screenshot 4:3, banner 2.4:1), so the row height comes from the column width.
// Плитка: все карточки одного размера, кадр зависит от выбранного вида медиа.
const GRID_GAP = 16;
const GRID_TEXT_HEIGHT = 46; // title + meta line under the cover
const GRID_OVERSCAN_ROWS = 3;

const GRID_MIN_COL_WIDTH: Record<MediaKind, number> = {
  boxart: 160,
  snap: 200,
  title: 200,
  image: 200,
  marquee: 220,
};

function computeGridMetrics(width: number, kind: MediaKind = 'boxart') {
  const minCol = GRID_MIN_COL_WIDTH[kind];
  const w = Math.max(width, minCol * 2 + GRID_GAP);
  const cols = Math.max(2, Math.floor((w + GRID_GAP) / (minCol + GRID_GAP)));
  const colWidth = (w - GRID_GAP * (cols - 1)) / cols;
  const coverHeight = Math.round(colWidth * MEDIA_FRAME_RATIO[kind]);
  const cardHeight = coverHeight + GRID_TEXT_HEIGHT;
  return { cols, coverHeight, cardHeight, rowStride: cardHeight + GRID_GAP };
}

// Список: строка чуть выше, чтобы влезла миниатюра. / List: a slightly taller row for the thumbnail.
const COMPACT_ROW_HEIGHT = 44;
const COMPACT_THUMB_HEIGHT = 36;

/** Картинка с переходом к следующему кандидату при ошибке. / An image that moves to the next candidate on error. */
function useMediaCandidate(candidates: PickedMedia[]) {
  const key = candidates.map((c) => c.url).join('|');
  const [failed, setFailed] = useState(0);
  useEffect(() => {
    setFailed(0);
  }, [key]);
  const current = candidates[failed];
  return { current, onError: () => setFailed((n) => n + 1) };
}
const EDITOR_ROW_HEIGHT = 42;

// RU: Ширины колонок таблиц (px). Колонка названия получает остаток и не уже TITLE_MIN:
//     на узком окне сначала прячутся жанр и регион, а в Редакторе «было» и «станет» идут двумя строками
//     в одной ячейке. Если места всё равно мало, таблица прокручивается вбок, а не сжимает название.
// EN: Table column widths (px). The title column takes the rest and never drops below TITLE_MIN:
//     on a narrow window genre and region hide first, and in the Editor "before" and "after" share one
//     cell on two lines. If that is still not enough, the table scrolls sideways instead of squeezing the title.
const LIST_COL = { console: 120, genre: 176, region: 72, size: 76, actions: 76 };
const LIST_TITLE_MIN = 200;
const EDITOR_COL = { select: 48, console: 136, status: 144, actions: 100 };
const EDITOR_OLD_SHARE = 0.24;
const EDITOR_TITLE_MIN = 220;

export interface ListColumnLayout {
  showGenre: boolean;
  showRegion: boolean;
  minWidth: number;
}
export function listColumnLayout(width: number, thumbWidth: number): ListColumnLayout {
  const base = thumbWidth + LIST_COL.console + LIST_COL.size + LIST_COL.actions;
  const showRegion = width - base - LIST_COL.region >= LIST_TITLE_MIN;
  const showGenre = showRegion && width - base - LIST_COL.region - LIST_COL.genre >= LIST_TITLE_MIN;
  const fixed = base + (showRegion ? LIST_COL.region : 0) + (showGenre ? LIST_COL.genre : 0);
  return { showGenre, showRegion, minWidth: fixed + LIST_TITLE_MIN };
}

export interface EditorColumnLayout {
  /** «Было» отдельной колонкой (true) или второй строкой в ячейке нового имени (false). */
  splitOld: boolean;
  minWidth: number;
}
export function editorColumnLayout(width: number): EditorColumnLayout {
  const fixed = EDITOR_COL.select + EDITOR_COL.console + EDITOR_COL.status + EDITOR_COL.actions;
  const splitOld = width * (1 - EDITOR_OLD_SHARE) - fixed >= EDITOR_TITLE_MIN;
  return { splitOld, minWidth: fixed + EDITOR_TITLE_MIN };
}
const TABLE_OVERSCAN_ROWS = 14;

// Pre-warm cache for upcoming box-art thumbnails in the scroll buffer zone
const warmedImageUrls = new Set<string>();

interface MemoGridCardProps extends CardBadgeProps {
  onAddToGroup?: (id: string) => void;
  groupBtnTitle: string;
  game: EnrichedBuildGame;
  coverHeight: number;
  mediaKind: MediaKind;
  mediaFill: boolean;
  mediaFallback: boolean;
  /** Стиль «Иконки консолей»: картинки игр не грузим. / "Console icons" style: game pictures are not loaded. */
  mediaIcons: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onOpen?: (id: string) => void;
  onAddToBuild?: (game: EnrichedBuildGame) => void;
  addBtnTitle: string;
  discLabel: string;
  lang: string;
}

const MemoGridCard = React.memo<MemoGridCardProps>(
  ({ game, coverHeight, mediaKind, mediaFill, mediaFallback, mediaIcons, isSelected, onSelect, onOpen, onAddToBuild, onAddToGroup, groupBtnTitle, addBtnTitle, discLabel, ...badges }) => {
    const candidates = useMemo(
      () => (mediaIcons ? [] : mediaCandidates(mediaSetOf(game), mediaKind, mediaFallback)),
      [game, mediaKind, mediaFallback, mediaIcons]
    );
    const { current, onError } = useMediaCandidate(candidates);
    // Баннеры и логотипы прозрачные: их не обрезаем. / Banners and logos are transparent: never cropped.
    const fit = mediaFill && current?.kind !== 'marquee' ? 'object-cover' : 'object-contain';

    return (
      <div
        onClick={() => onSelect(game.id)}
        onDoubleClick={() => onOpen?.(game.id)}
        style={{ height: `${coverHeight + GRID_TEXT_HEIGHT}px` }}
        className="cursor-pointer flex flex-col overflow-hidden group min-w-0 p-0.5"
      >
        <div
          style={{ height: `${coverHeight - 4}px` }}
          className={`shrink-0 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-white p-2 flex flex-col justify-between mb-2 relative overflow-hidden transition ${
            isSelected
              ? 'ring-2 ring-accent dark:ring-accent-dark'
              : 'group-hover:ring-1 group-hover:ring-slate-300 dark:group-hover:ring-slate-600'
          }`}
        >
          {current && (
            <img
              key={current.url}
              src={current.url}
              alt={game.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={onError}
              className={`absolute inset-0 w-full h-full ${fit} ${current.kind === 'marquee' ? 'p-3' : ''}`}
            />
          )}
          {/* Нет картинки: заглушка консоли под выбранный вид, без названия. / No picture: console placeholder, no title. */}
          {!current && <ConsolePlaceholder consoleShort={game.consoleShort} consoleName={game.console} kind={mediaKind} />}
          <div className="relative z-10 flex items-center justify-between text-[10px] font-mono">
            {/* В стиле «Иконки консолей» консоль и так видна по логотипу: значок только у групп из нескольких консолей.
                In the "Console icons" style the logo already names the console: the badge stays only for multi-console groups. */}
            {mediaIcons && !badges.consoleLabel ? (
              <span />
            ) : (
              <span
                className="px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-semibold truncate min-w-0"
                title={badges.consoleTitle || undefined}
              >
                {badges.consoleLabel || game.consoleShort}
              </span>
            )}
            <div className="flex items-center gap-1 shrink-0">
              <span className="px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-semibold">
                {game.region}
              </span>
              {onAddToGroup && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToGroup(game.id);
                  }}
                  title={groupBtnTitle}
                  aria-label={groupBtnTitle}
                  className="w-7 h-7 rounded-md bg-slate-900/85 hover:bg-accent text-white flex items-center justify-center shadow-xs cursor-pointer transition"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              )}
              {onAddToBuild && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToBuild(game);
                  }}
                  title={addBtnTitle}
                  aria-label={addBtnTitle}
                  className="w-7 h-7 rounded-md bg-accent hover:bg-accent-hover text-white flex items-center justify-center shadow-xs cursor-pointer transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
          {badges.onOpenGroup && (badges.collCount > 0 || badges.serCount > 0) && (
            <div className="relative z-10 self-start flex items-center gap-1">
              <GroupBadgeButtons id={game.id} {...badges} />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div
            className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-snug"
            title={game.title}
          >
            {game.title}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between gap-1.5 tabular-nums min-w-0">
            <span className="truncate">
              {game.discCount && game.discCount > 1
                ? `${game.year} · ${discLabel}`
                : `${game.year} · ${ageText(game.ageRating)}`}
            </span>
            <span className="shrink-0 whitespace-nowrap">{localizeSizeUnits(game.size, tStatic)}</span>
          </div>
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.isSelected === next.isSelected &&
    prev.coverHeight === next.coverHeight &&
    prev.mediaKind === next.mediaKind &&
    prev.mediaFill === next.mediaFill &&
    prev.mediaFallback === next.mediaFallback &&
    prev.mediaIcons === next.mediaIcons &&
    prev.lang === next.lang &&
    prev.discLabel === next.discLabel &&
    prev.addBtnTitle === next.addBtnTitle &&
    prev.game.id === next.game.id &&
    prev.game.title === next.game.title &&
    prev.game.boxArtUrl === next.game.boxArtUrl &&
    prev.game.region === next.game.region &&
    prev.game.size === next.game.size &&
    prev.game.discCount === next.game.discCount &&
    sameBadges(prev, next) &&
    prev.game === next.game &&
    prev.onSelect === next.onSelect &&
    prev.onOpen === next.onOpen &&
    prev.onAddToBuild === next.onAddToBuild &&
    prev.onAddToGroup === next.onAddToGroup &&
    prev.groupBtnTitle === next.groupBtnTitle
);

interface MemoCompactRowProps extends CardBadgeProps {
  onAddToGroup?: (id: string) => void;
  groupBtnTitle: string;
  game: EnrichedBuildGame;
  /** null — без миниатюры. / null: no thumbnail. */
  mediaKind: MediaKind | null;
  mediaFallback: boolean;
  mediaIcons: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onOpen?: (id: string) => void;
  onAddToBuild?: (game: EnrichedBuildGame) => void;
  addBtnTitle: string;
  discLabel: string;
  genreLabel: string;
  showGenre: boolean;
  showRegion: boolean;
  lang: string;
}

function CompactThumb({ game, kind, fallback, icons }: { game: EnrichedBuildGame; kind: MediaKind; fallback: boolean; icons: boolean }) {
  const candidates = useMemo(() => (icons ? [] : mediaCandidates(mediaSetOf(game), kind, fallback)), [game, kind, fallback, icons]);
  const { current, onError } = useMediaCandidate(candidates);
  const width = Math.round(COMPACT_THUMB_HEIGHT / MEDIA_FRAME_RATIO[kind]);
  return (
    <span
      className="relative shrink-0 inline-block rounded bg-slate-200/70 dark:bg-slate-800 overflow-hidden align-middle"
      style={{ width: `${width}px`, height: `${COMPACT_THUMB_HEIGHT}px` }}
      aria-hidden="true"
    >
      {current && (
        <img
          key={current.url}
          src={current.url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={onError}
          className={`absolute inset-0 w-full h-full ${current.kind === 'marquee' || kind === 'marquee' ? 'object-contain' : 'object-cover'}`}
        />
      )}
      {!current && <ConsolePlaceholder consoleShort={game.consoleShort} consoleName={game.console} kind={kind} size="thumb" />}
    </span>
  );
}

const MemoCompactRow = React.memo<MemoCompactRowProps>(
  ({ game, mediaKind, mediaFallback, mediaIcons, isSelected, onSelect, onOpen, onAddToBuild, onAddToGroup, groupBtnTitle, addBtnTitle, discLabel, genreLabel, showGenre, showRegion, ...badges }) => (
    <tr
      onClick={() => onSelect(game.id)}
      onDoubleClick={() => onOpen?.(game.id)}
      style={{ height: `${COMPACT_ROW_HEIGHT}px` }}
      className={`cursor-pointer transition-colors ${
        isSelected
          ? 'bg-blue-50 dark:bg-blue-950/60 font-bold text-blue-700 dark:text-blue-300'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
      }`}
    >
      {mediaKind && (
        <td className="pl-3 pr-0 align-middle">
          <CompactThumb game={game} kind={mediaKind} fallback={mediaFallback} icons={mediaIcons} />
        </td>
      )}
      <td className="px-3 truncate align-middle" title={game.title}>
        {badges.onOpenGroup && (badges.collCount > 0 || badges.serCount > 0) && (
          <span className="mr-1.5 inline-flex items-center gap-1 align-middle">
            <GroupBadgeButtons id={game.id} {...badges} small />
          </span>
        )}
        <span>{game.title}</span>
        {game.discCount && game.discCount > 1 && (
          <span className="ml-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-500">
            · {discLabel}
          </span>
        )}
      </td>
      <td className="px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap align-middle">
        <span className="block truncate" title={badges.consoleTitle || undefined}>
          {badges.consoleLabel || game.consoleShort} · {game.discCount && game.discCount > 1 ? discLabel : game.bitnessGroup}
          {!showRegion && game.region ? ` · ${game.region}` : ''}
        </span>
      </td>
      {showGenre && (
        <td
          className="px-3 text-slate-600 dark:text-slate-400 truncate align-middle"
          title={`${genreLabel} (${ageText(game.ageRating)})`}
        >
          {genreLabel} ({ageText(game.ageRating)})
        </td>
      )}
      {showRegion && (
        <td className="px-3 font-mono whitespace-nowrap align-middle">
          <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
            {game.region}
          </span>
        </td>
      )}
      <td className="px-3 font-mono text-right tabular-nums whitespace-nowrap align-middle">
        {localizeSizeUnits(game.size, tStatic)}
      </td>
      <td className="px-2 text-right whitespace-nowrap align-middle">
        {onAddToGroup && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToGroup(game.id);
            }}
            title={groupBtnTitle}
            aria-label={groupBtnTitle}
            className="w-6 h-6 mr-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        )}
        {onAddToBuild && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToBuild(game);
            }}
            title={addBtnTitle}
            className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  ),
  (prev, next) =>
    prev.isSelected === next.isSelected &&
    prev.mediaKind === next.mediaKind &&
    prev.mediaFallback === next.mediaFallback &&
    prev.mediaIcons === next.mediaIcons &&
    prev.lang === next.lang &&
    prev.discLabel === next.discLabel &&
    prev.genreLabel === next.genreLabel &&
    prev.showGenre === next.showGenre &&
    prev.showRegion === next.showRegion &&
    sameBadges(prev, next) &&
    prev.game === next.game &&
    prev.addBtnTitle === next.addBtnTitle &&
    prev.game.id === next.game.id &&
    prev.game.title === next.game.title &&
    prev.game.region === next.game.region &&
    prev.game.size === next.game.size &&
    prev.game.discCount === next.game.discCount &&
    prev.onSelect === next.onSelect &&
    prev.onOpen === next.onOpen &&
    prev.onAddToBuild === next.onAddToBuild &&
    prev.onAddToGroup === next.onAddToGroup &&
    prev.groupBtnTitle === next.groupBtnTitle
);

interface MemoEditorRowProps {
  onAddToGroup?: (id: string) => void;
  groupBtnTitle: string;
  game: EnrichedBuildGame;
  isSelected: boolean;
  isChecked: boolean;
  onSelect: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onAddToBuild?: (game: EnrichedBuildGame) => void;
  onEditGame?: (id: string) => void;
  addBtnTitle: string;
  editBtnTitle: string;
  manualTitle: string;
  discLabel: string;
  splitOld: boolean;
  lang: string;
}

const MemoEditorRow = React.memo<MemoEditorRowProps>(
  ({ game, isSelected, isChecked, onSelect, onToggleCheck, onAddToBuild, onAddToGroup, groupBtnTitle, onEditGame, addBtnTitle, editBtnTitle, manualTitle, discLabel, splitOld }) => (
    <tr
      onClick={() => onSelect(game.id)}
      onDoubleClick={() => onEditGame?.(game.id)}
      style={{ height: `${EDITOR_ROW_HEIGHT}px` }}
      className={`cursor-pointer transition-colors ${
        isSelected
          ? 'bg-blue-50 dark:bg-blue-950/60'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <td
        className="px-3 whitespace-nowrap align-middle"
        onClick={(e) => {
          e.stopPropagation();
          onToggleCheck(game.id);
        }}
      >
        <input
          type="checkbox"
          checked={isChecked}
          onChange={() => {}}
          className="w-4 h-4 accent-blue-600 cursor-pointer"
        />
      </td>
      {splitOld && (
        <td
          className="px-3 font-mono text-rose-600 dark:text-rose-400 truncate align-middle"
          title={game.oldFile}
        >
          {game.oldFile}
        </td>
      )}
      <td
        className="px-3 align-middle min-w-0"
        title={splitOld ? `${game.title}\n${game.cleanFile}` : `${game.oldFile}\n→ ${game.cleanFile}\n${game.title}`}
      >
        <div className="flex items-center gap-1 min-w-0 leading-tight">
          {game.manualFields && game.manualFields.length > 0 && (
            <span
              className="shrink-0 text-accent dark:text-accent-dark font-bold"
              title={`${manualTitle}: ${game.manualFields.join(', ')}`}
            >
              ✎
            </span>
          )}
          {splitOld ? (
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">{game.title}</span>
          ) : (
            <span className="font-mono text-[11px] text-rose-600 dark:text-rose-400 truncate">{game.oldFile}</span>
          )}
        </div>
        {splitOld ? (
          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight">
            {game.cleanFile}
          </div>
        ) : (
          <div className="font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
            → {game.cleanFile}
          </div>
        )}
      </td>
      <td className="px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate align-middle">
        {game.consoleShort} · {game.discCount && game.discCount > 1 ? discLabel : game.bitnessGroup} · {ageText(game.ageRating)}
      </td>
      <td
        className="px-3 text-emerald-700 dark:text-emerald-400 font-semibold truncate align-middle"
        title={localizeStoredStatus(game.status, getActiveLanguage(), tfStatic)}
      >
        {localizeStoredStatus(game.status, getActiveLanguage(), tfStatic)}
      </td>
      <td className="px-2 text-right whitespace-nowrap align-middle">
        {onAddToGroup && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToGroup(game.id);
            }}
            title={groupBtnTitle}
            aria-label={groupBtnTitle}
            className="w-6 h-6 mr-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        )}
        {onEditGame && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditGame(game.id);
            }}
            title={editBtnTitle}
            aria-label={editBtnTitle}
            className="w-6 h-6 mr-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
        {onAddToBuild && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToBuild(game);
            }}
            title={addBtnTitle}
            className="w-6 h-6 rounded-md bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  ),
  (prev, next) =>
    prev.game === next.game &&
    prev.onEditGame === next.onEditGame &&
    prev.isSelected === next.isSelected &&
    prev.isChecked === next.isChecked &&
    prev.lang === next.lang &&
    prev.discLabel === next.discLabel &&
    prev.splitOld === next.splitOld &&
    prev.addBtnTitle === next.addBtnTitle &&
    prev.game.id === next.game.id &&
    prev.game.oldFile === next.game.oldFile &&
    prev.game.cleanFile === next.game.cleanFile &&
    prev.game.status === next.game.status &&
    prev.game.discCount === next.game.discCount &&
    prev.onSelect === next.onSelect &&
    prev.onToggleCheck === next.onToggleCheck &&
    prev.onAddToBuild === next.onAddToBuild &&
    prev.onAddToGroup === next.onAddToGroup &&
    prev.groupBtnTitle === next.groupBtnTitle
);

export const VirtualizedLibraryViews: React.FC<VirtualizedLibraryViewsProps> = ({
  games,
  viewMode,
  scrollContainerRef,
  selectedGameId,
  checkedGameIds,
  onSelectGame,
  onOpenGame,
  onToggleCheck,
  onAddToBuild,
  groupBadgesOf,
  onOpenGroup,
  onEditGame,
  mediaPrefs = DEFAULT_MEDIA_PREFS,
  onAddToGroup,
}) => {
  const { t, tf, locale, lang } = useI18n();
  // «Иконки консолей»: плитка берёт форму из iconShape, в списке — логотип полосой.
  // "Console icons": the tile takes its shape from iconShape; the list shows the logo as a strip.
  const mediaIcons = mediaPrefs.style === 'console';
  const gridKind: MediaKind = mediaIcons ? mediaPrefs.iconShape : mediaPrefs.grid;
  const compactKind: MediaKind | null = mediaIcons ? 'marquee' : mediaPrefs.compact === 'none' ? null : mediaPrefs.compact;
  const compactThumbW = compactKind ? Math.round(COMPACT_THUMB_HEIGHT / MEDIA_FRAME_RATIO[compactKind]) + 12 : 0;
  const badgeOf = (id: string): CardBadgeProps => {
    const b = groupBadgesOf?.(id);
    const c = b?.collection;
    const sr = b?.series;
    const gc = b?.groupConsoles && b.groupConsoles.length > 1 ? b.groupConsoles : null;
    return {
      consoleLabel: gc ? gc.join(' · ') : '',
      consoleTitle: gc ? gc.join(', ') : '',
      collCount: c ? c.count : 0,
      collTitle: c
        ? c.label
          ? tf('coll.openHintNamed', { name: c.label, count: c.count, consoles: c.consoles.join(', ') })
          : tf('coll.openHint', { count: c.count, consoles: c.consoles.join(', ') })
        : '',
      serCount: sr ? sr.count : 0,
      serTitle: sr ? tf('series.openHint', { name: sr.label || '', count: sr.count, consoles: sr.consoles.join(', ') }) : '',
      onOpenGroup,
    };
  };
  const listRootRef = useRef<HTMLDivElement | null>(null);

  const [viewportMetrics, setViewportMetrics] = useState({
    scrollTop: 0,
    clientHeight: 720,
    listTopOffset: 240,
    listWidth: 900,
    ...computeGridMetrics(720, gridKind),
  });

  // Колонки таблиц по ширине списка (минус рамка 2 px). / Table columns by list width (minus the 2 px border).
  const tableWidth = Math.max(0, viewportMetrics.listWidth - 2);
  const listCols = listColumnLayout(tableWidth, compactThumbW);
  const editorCols = editorColumnLayout(tableWidth);
  const compactCols = 4 + (compactKind ? 1 : 0) + (listCols.showGenre ? 1 : 0) + (listCols.showRegion ? 1 : 0);
  const editorColCount = editorCols.splitOld ? 6 : 5;

  // Progressive background buffer index so large lists warm smoothly without blocking UI interactions
  const [bufferedCount, setBufferedCount] = useState<number>(() =>
    Math.min(games.length, 160)
  );

  // Measure scrollTop + visible clientHeight + container grid columns cleanly using rAF throttling
  useEffect(() => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const listEl = listRootRef.current;
      const sRect = scrollEl.getBoundingClientRect();
      const lRect = listEl ? listEl.getBoundingClientRect() : sRect;
      const listTopOffset = Math.max(0, lRect.top - sRect.top + scrollEl.scrollTop);
      const width = listEl ? listEl.clientWidth : scrollEl.clientWidth;
      const grid = computeGridMetrics(width, gridKind);

      setViewportMetrics((prev) => {
        if (
          Math.abs(prev.scrollTop - scrollEl.scrollTop) < 4 &&
          Math.abs(prev.clientHeight - scrollEl.clientHeight) < 4 &&
          Math.abs(prev.listTopOffset - listTopOffset) < 4 &&
          Math.abs(prev.listWidth - width) < 2 &&
          prev.cols === grid.cols &&
          Math.abs(prev.cardHeight - grid.cardHeight) < 2 &&
          prev.coverHeight === grid.coverHeight
        ) {
          return prev;
        }
        return {
          scrollTop: scrollEl.scrollTop,
          clientHeight: scrollEl.clientHeight || 720,
          listTopOffset,
          listWidth: width,
          ...grid,
        };
      });
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    scrollEl.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && listRootRef.current) {
      ro = new ResizeObserver(scheduleMeasure);
      ro.observe(listRootRef.current);
      ro.observe(scrollEl);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      scrollEl.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      ro?.disconnect();
    };
  }, [scrollContainerRef, viewMode, games.length, gridKind]);

  // Background progressive buffer zone filler (yields every frame so scroll/click/search stay <16ms)
  useEffect(() => {
    const initial = Math.min(games.length, 160);
    setBufferedCount(initial);
    if (games.length <= initial) return;

    let cancelled = false;
    let timerId = 0;
    let current = initial;

    const pumpBuffer = () => {
      if (cancelled) return;
      current = Math.min(games.length, current + 450);
      setBufferedCount(current);
      if (current < games.length) {
        timerId = window.setTimeout(pumpBuffer, 24);
      }
    };

    timerId = window.setTimeout(pumpBuffer, 40);
    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [games]);

  // Compute exact visible + overscan window slice
  const windowInfo = useMemo(() => {
    const totalItems = games.length;
    if (totalItems === 0) {
      return {
        startIdx: 0,
        endIdx: 0,
        topSpacerPx: 0,
        bottomSpacerPx: 0,
        totalRows: 0,
      };
    }

    const relScrollTop = Math.max(0, viewportMetrics.scrollTop - viewportMetrics.listTopOffset);
    const viewH = Math.max(320, viewportMetrics.clientHeight);

    if (viewMode === 'concept_a_sidebar') {
      const cols = viewportMetrics.cols;
      const stride = viewportMetrics.rowStride;
      const totalRows = Math.ceil(totalItems / cols);
      const firstVisRow = Math.floor(relScrollTop / stride);
      const lastVisRow = Math.ceil((relScrollTop + viewH) / stride);

      const startRow = Math.max(0, firstVisRow - GRID_OVERSCAN_ROWS);
      const endRow = Math.min(totalRows, lastVisRow + GRID_OVERSCAN_ROWS);

      const startIdx = startRow * cols;
      const endIdx = Math.min(totalItems, endRow * cols);
      const topSpacerPx = startRow * stride;
      const bottomSpacerPx = Math.max(0, (totalRows - endRow) * stride);

      return { startIdx, endIdx, topSpacerPx, bottomSpacerPx, totalRows };
    }

    const rowHeight = viewMode === 'concept_b_split' ? COMPACT_ROW_HEIGHT : EDITOR_ROW_HEIGHT;
    const headerOffset = 38;
    const bodyScroll = Math.max(0, relScrollTop - headerOffset);
    const firstVisRow = Math.floor(bodyScroll / rowHeight);
    const lastVisRow = Math.ceil((bodyScroll + viewH) / rowHeight);

    const startIdx = Math.max(0, firstVisRow - TABLE_OVERSCAN_ROWS);
    const endIdx = Math.min(totalItems, lastVisRow + TABLE_OVERSCAN_ROWS);
    const topSpacerPx = startIdx * rowHeight;
    const bottomSpacerPx = Math.max(0, (totalItems - endIdx) * rowHeight);

    return { startIdx, endIdx, topSpacerPx, bottomSpacerPx, totalRows: totalItems };
  }, [games.length, viewMode, viewportMetrics]);

  const visibleGames = useMemo(
    () => games.slice(windowInfo.startIdx, windowInfo.endIdx),
    [games, windowInfo.startIdx, windowInfo.endIdx]
  );

  // Idle scroll-ahead prefetching for the next 18 upcoming covers in the buffer zone
  useEffect(() => {
    if (viewMode !== 'concept_a_sidebar' || games.length === 0 || mediaIcons) return;
    const prefetchStart = windowInfo.endIdx;
    const prefetchEnd = Math.min(games.length, prefetchStart + 18);
    if (prefetchStart >= prefetchEnd) return;

    const timer = window.setTimeout(() => {
      for (let i = prefetchStart; i < prefetchEnd; i++) {
        const g = games[i];
        const url = g ? mediaCandidates(mediaSetOf(g), gridKind, mediaPrefs.fallback)[0]?.url : undefined;
        if (url && !url.startsWith('blob:') && !warmedImageUrls.has(url)) {
          if (warmedImageUrls.size > 1200) warmedImageUrls.clear();
          warmedImageUrls.add(url);
          const img = new Image();
          img.referrerPolicy = 'no-referrer';
          img.src = url;
        }
      }
    }, 120);

    return () => window.clearTimeout(timer);
  }, [games, viewMode, windowInfo.endIdx, gridKind, mediaPrefs.fallback, mediaIcons]);

  const jumpToRatio = (ratio: number) => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;
    const totalScrollable =
      viewMode === 'concept_a_sidebar'
        ? Math.ceil(games.length / viewportMetrics.cols) * viewportMetrics.rowStride
        : games.length * (viewMode === 'concept_b_split' ? COMPACT_ROW_HEIGHT : EDITOR_ROW_HEIGHT);

    const targetTop =
      ratio <= 0
        ? 0
        : Math.max(0, viewportMetrics.listTopOffset + totalScrollable * ratio - 120);
    scrollEl.scrollTo({ top: targetTop, behavior: 'auto' });
  };

  if (games.length === 0) {
    return (
      <div
        ref={listRootRef}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-8 text-center text-xs text-slate-500 dark:text-slate-400"
      >
        {t('lib.noGamesFound')}
      </div>
    );
  }

  const isBufferReady = bufferedCount >= games.length;
  const addBtnTitle = t('lib.addToBuild');
  const groupBtnTitle = t('atg.button');

  return (
    <div ref={listRootRef} className="space-y-2.5">
      {/* Compact Screen + Buffer Zone Status & Quick-Jump Strip */}
      {games.length > 40 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 text-[11px]">
          <div className="flex flex-wrap items-center gap-2.5 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
              <Layers className="w-3.5 h-3.5" />
              <span>
                {t('lib.onScreen')} {windowInfo.startIdx + 1}–{windowInfo.endIdx} ({visibleGames.length})
              </span>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1">
              {isBufferReady ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              )}
              <span>
                {t('lib.buffer')} {bufferedCount.toLocaleString(locale)} / {games.length.toLocaleString(locale)}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => jumpToRatio(0)}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
              <span>{t('lib.toStart')}</span>
            </button>
            {[0.25, 0.5, 0.75].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => jumpToRatio(r)}
                className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {Math.round(r * 100)}%
              </button>
            ))}
            <button
              type="button"
              onClick={() => jumpToRatio(0.99)}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
              <span>{t('lib.toEnd')}</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW A: Virtualized Presentation Box-Art Grid */}
      {viewMode === 'concept_a_sidebar' && (
        <div>
          {windowInfo.topSpacerPx > 0 && (
            <div style={{ height: `${windowInfo.topSpacerPx}px` }} aria-hidden="true" />
          )}
          <div
            className="grid"
            style={{
              columnGap: `${GRID_GAP}px`,
              rowGap: `${GRID_GAP}px`,
              gridTemplateColumns: `repeat(${viewportMetrics.cols}, minmax(0, 1fr))`,
            }}
          >
            {visibleGames.map((g) => (
              <MemoGridCard
                key={g.id}
                game={g}
                coverHeight={viewportMetrics.coverHeight}
                mediaKind={gridKind}
                mediaFill={mediaPrefs.fill}
                mediaFallback={mediaPrefs.fallback}
                mediaIcons={mediaIcons}
                isSelected={selectedGameId === g.id}
                onSelect={onSelectGame}
                onOpen={onOpenGame}
                onAddToBuild={onAddToBuild}
                onAddToGroup={onAddToGroup}
                groupBtnTitle={groupBtnTitle}
                addBtnTitle={addBtnTitle}
                discLabel={g.discCount && g.discCount > 1 ? tf('lib.discShort', { count: g.discCount }) : ''}
                lang={lang}
                {...badgeOf(g.id)}
              />
            ))}
          </div>
          {windowInfo.bottomSpacerPx > 0 && (
            <div style={{ height: `${windowInfo.bottomSpacerPx}px` }} aria-hidden="true" />
          )}
        </div>
      )}

      {/* VIEW B: Virtualized Compact High-Density List */}
      {viewMode === 'concept_b_split' && (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table
            className="w-full table-fixed text-left border-collapse text-xs"
            style={{ minWidth: `${listCols.minWidth}px` }}
          >
            <colgroup>
              {compactKind && <col style={{ width: `${compactThumbW}px` }} />}
              <col />
              <col style={{ width: `${LIST_COL.console}px` }} />
              {listCols.showGenre && <col style={{ width: `${LIST_COL.genre}px` }} />}
              {listCols.showRegion && <col style={{ width: `${LIST_COL.region}px` }} />}
              <col style={{ width: `${LIST_COL.size}px` }} />
              <col style={{ width: `${LIST_COL.actions}px` }} />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                {compactKind && <th className="py-2.5 pl-3 pr-0" aria-hidden="true" />}
                <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.title')}</th>
                <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.consoleBit')}</th>
                {listCols.showGenre && <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.genreAge')}</th>}
                {listCols.showRegion && <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.region')}</th>}
                <th className="py-2.5 px-3 text-right whitespace-nowrap truncate">{t('lib.col.size')}</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap truncate">{t('lib.col.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {windowInfo.topSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={compactCols} style={{ height: `${windowInfo.topSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
              {visibleGames.map((g) => (
                <MemoCompactRow
                  key={g.id}
                  game={g}
                  mediaKind={compactKind}
                  mediaFallback={mediaPrefs.fallback}
                  mediaIcons={mediaIcons}
                  isSelected={selectedGameId === g.id}
                  onSelect={onSelectGame}
                  onOpen={onOpenGame}
                  onAddToBuild={onAddToBuild}
                  onAddToGroup={onAddToGroup}
                  groupBtnTitle={groupBtnTitle}
                  addBtnTitle={addBtnTitle}
                  discLabel={g.discCount && g.discCount > 1 ? tf('lib.discShort', { count: g.discCount }) : ''}
                  genreLabel={localizeGenre(g.genre, t)}
                  showGenre={listCols.showGenre}
                  showRegion={listCols.showRegion}
                  lang={lang}
                  {...badgeOf(g.id)}
                />
              ))}
              {windowInfo.bottomSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={compactCols} style={{ height: `${windowInfo.bottomSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW C: Virtualized Editor Table */}
      {viewMode === 'concept_c_workbench' && (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table
            className="w-full table-fixed text-left border-collapse text-xs"
            style={{ minWidth: `${editorCols.minWidth}px` }}
          >
            <colgroup>
              <col style={{ width: `${EDITOR_COL.select}px` }} />
              {editorCols.splitOld && <col style={{ width: `${Math.round(EDITOR_OLD_SHARE * 100)}%` }} />}
              <col />
              <col style={{ width: `${EDITOR_COL.console}px` }} />
              <col style={{ width: `${EDITOR_COL.status}px` }} />
              <col style={{ width: `${EDITOR_COL.actions}px` }} />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-2 text-center" title={t('lib.col.select')} aria-label={t('lib.col.select')}>
                  <CheckSquare className="w-3.5 h-3.5 inline-block" aria-hidden="true" />
                </th>
                {editorCols.splitOld && <th className="py-2.5 px-3 whitespace-nowrap truncate" title={t('lib.col.oldFile')}>{t('lib.col.oldFile')}</th>}
                <th
                  className="py-2.5 px-3 whitespace-nowrap truncate"
                  title={editorCols.splitOld ? t('ed.col.titleFile') : t('ed.col.beforeAfter')}
                >
                  {editorCols.splitOld ? t('ed.col.titleFile') : t('ed.col.beforeAfter')}
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.consoleBit')}</th>
                <th className="py-2.5 px-3 whitespace-nowrap truncate">{t('lib.col.status')}</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap truncate">{t('lib.col.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {windowInfo.topSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={editorColCount} style={{ height: `${windowInfo.topSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
              {visibleGames.map((g) => (
                <MemoEditorRow
                  key={g.id}
                  game={g}
                  isSelected={selectedGameId === g.id}
                  isChecked={!!checkedGameIds[g.id]}
                  onSelect={onSelectGame}
                  onToggleCheck={onToggleCheck}
                  onAddToBuild={onAddToBuild}
                  onAddToGroup={onAddToGroup}
                  groupBtnTitle={groupBtnTitle}
                  onEditGame={onEditGame}
                  addBtnTitle={addBtnTitle}
                  editBtnTitle={t('ed.editOne')}
                  manualTitle={t('ed.manualBadge')}
                  discLabel={g.discCount && g.discCount > 1 ? tf('lib.discShort', { count: g.discCount }) : ''}
                  splitOld={editorCols.splitOld}
                  lang={lang}
                />
              ))}
              {windowInfo.bottomSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={editorColCount} style={{ height: `${windowInfo.bottomSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
