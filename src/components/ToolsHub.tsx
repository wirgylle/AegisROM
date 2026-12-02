import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  Database,
  Disc3,
  FileCode2,
  FileSpreadsheet,
  FolderInput,
  FolderSearch,
  FolderTree,
  Globe,
  HardDrive,
  ImageIcon,
  Inbox,
  KeyRound,
  Layers,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TextCursorInput,
  Wand2,
  Library as LibraryIcon,
  Usb,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';

/**
 * RU: Раздел «Инструменты» карточками, как обложки в Библиотеке.
 *     Крупные вкладки режима, группы карточек с картинкой, описание при наведении,
 *     и одно окно по центру, в котором открывается выбранный инструмент.
 * EN: Card-based Tools section that looks like the Library box art grid.
 *     Big mode tabs, groups of picture cards, a hover description,
 *     and one centered window where the chosen tool opens.
 */

export type HubTone = 'blue' | 'emerald' | 'violet' | 'amber' | 'rose' | 'cyan' | 'slate';

// Обложка карточки: градиент по группе. / Card art: a gradient per group.
const TONE_ART: Record<HubTone, string> = {
  blue: 'from-[#2f5bd3] to-[#1b2f78]',
  emerald: 'from-emerald-500 to-teal-800',
  violet: 'from-violet-500 to-indigo-900',
  amber: 'from-amber-500 to-orange-800',
  rose: 'from-rose-500 to-fuchsia-900',
  cyan: 'from-cyan-500 to-sky-900',
  slate: 'from-slate-500 to-slate-800',
};
const TONE_ICON: Record<HubTone, string> = {
  blue: 'bg-blue-600 text-white',
  emerald: 'bg-emerald-600 text-white',
  violet: 'bg-violet-600 text-white',
  amber: 'bg-amber-500 text-white',
  rose: 'bg-rose-600 text-white',
  cyan: 'bg-cyan-600 text-white',
  slate: 'bg-slate-600 text-white',
};

export interface HubTool {
  id: string;
  icon: LucideIcon;
  /** Short console-like tag in the corner of the art. */
  badge: string;
  tone: HubTone;
  hidden?: boolean;
}

export interface HubGroup {
  id: string;
  icon: LucideIcon;
  tone: HubTone;
  badge: string;
  tools: HubTool[];
  /** Text key suffix for the title and hint when it differs from id (hub.group.<label>). */
  label?: string;
}

export interface HubMode<M extends string> {
  id: M;
  label: string;
  desc: string;
  icon: LucideIcon;
  count: number;
}

/* ------------------------------------------------------------------ */
/* Sections of group cards                                            */
/* ------------------------------------------------------------------ */

const DOTS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14'%3E%3Ccircle cx='2' cy='2' r='1' fill='white' fill-opacity='0.18'/%3E%3C/svg%3E\")";

/**
 * RU: Обложка группы, вытянутая по вертикали как боксарт. Сверху бейдж, по центру иконка группы,
 *     внизу значки инструментов, которые лежат внутри.
 * EN: Group art, portrait like a box art. Badge on top, group icon in the middle,
 *     icons of the tools inside at the bottom.
 */
const GroupArt: React.FC<{ group: HubGroup; tools: HubTool[] }> = ({ group, tools }) => {
  const Icon = group.icon;
  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-gradient-to-b ${TONE_ART[group.tone]} shadow-sm ring-1 ring-black/5 transition group-hover:shadow-lg group-hover:ring-2 group-hover:ring-accent/60`}
    >
      <div className="absolute inset-0" style={{ backgroundImage: DOTS }} />
      <Icon className="absolute -right-6 top-1/3 h-36 w-36 text-white/10" strokeWidth={1.25} />
      <span className="absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">
        {group.badge}
      </span>
      <span className="absolute right-2 top-2 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
        {tools.length}
      </span>
      <div className="absolute inset-x-0 top-[22%] flex justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-[2px] transition group-hover:scale-105">
          <Icon className="h-8 w-8 text-white drop-shadow" strokeWidth={1.75} />
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 to-transparent px-2.5 pb-2.5 pt-8">
        <div className="flex flex-wrap justify-center gap-1">
          {tools.map((x) => {
            const TI = x.icon;
            return (
              <span key={x.id} className="flex h-6 w-6 items-center justify-center rounded-md bg-white/20 text-white">
                <TI className="h-3.5 w-3.5" />
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface TipState {
  group: HubGroup;
  x: number;
  y: number;
}

const TIP_W = 290;

export interface HubSection<M extends string> {
  mode: HubMode<M>;
  groups: HubGroup[];
}

/**
 * RU: Разделы Библиотека / Флешка / Комбайн друг под другом. В каждом ряд карточек-групп
 *     (похожие инструменты в одной карточке), ряд растягивается и центрируется.
 * EN: Library / Flash drive / Combine sections stacked. Each holds a row of group cards
 *     (similar tools share one card); the row stretches and stays centered.
 */
export function ToolSections<M extends string>({
  sections,
  onOpen,
}: {
  sections: HubSection<M>[];
  onOpen: (mode: M, groupId: string) => void;
}) {
  const { t, tf } = useI18n();
  const [tip, setTip] = useState<TipState | null>(null);

  const showTip = (group: HubGroup, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const right = r.right + 12 + TIP_W < window.innerWidth;
    setTip({ group, x: right ? r.right + 10 : Math.max(8, r.left - 10 - TIP_W), y: Math.max(8, r.top) });
  };

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);

  return (
    <div className="space-y-5">
      {sections.map(({ mode, groups }) => {
        const MIcon = mode.icon;
        const visible = groups.filter((g) => g.tools.some((x) => !x.hidden));
        return (
          <section
            key={mode.id}
            data-hub-section={mode.id}
            aria-labelledby={`hub-s-${mode.id}`}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4"
          >
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                <MIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 id={`hub-s-${mode.id}`} className="text-base font-semibold leading-tight text-slate-900 dark:text-slate-100">
                  {mode.label}
                  <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    {tf('hub.tools', { n: mode.count })}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{mode.desc}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-start justify-center gap-4">
              {visible.map((g) => {
                const tools = g.tools.filter((x) => !x.hidden);
                return (
                  <button
                    key={g.id}
                    type="button"
                    data-tool={`hubg.${g.label ?? g.id}`}
                    data-hub-group={`${mode.id}.${g.id}`}
                    data-tool-label={t(`hub.group.${g.label ?? g.id}`)}
                    onClick={() => {
                      setTip(null);
                      onOpen(mode.id, g.id);
                    }}
                    onMouseEnter={(e) => showTip(g, e.currentTarget)}
                    onMouseLeave={() => setTip(null)}
                    onFocus={(e) => showTip(g, e.currentTarget)}
                    onBlur={() => setTip(null)}
                    aria-describedby={tip?.group === g ? 'hub-tip' : undefined}
                    className="group min-w-0 w-[calc(50%-8px)] sm:w-[168px] rounded-xl text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                  >
                    <GroupArt group={g} tools={tools} />
                    <div className="mt-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-accent dark:group-hover:text-accent-dark">
                      {t(`hub.group.${g.label ?? g.id}`)}
                    </div>
                    <div className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {tools.map((x) => t(`hub.tool.${x.id}.title`)).join(' · ')}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      {tip &&
        createPortal(
          <div
            id="hub-tip"
            role="tooltip"
            className="pointer-events-none fixed z-[45] hidden sm:block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl"
            style={{ left: tip.x, top: tip.y, width: TIP_W }}
          >
            <div className="flex items-center gap-2">
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${TONE_ICON[tip.group.tone]}`}>
                <tip.group.icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t(`hub.group.${tip.group.label ?? tip.group.id}`)}</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t(`hub.group.${tip.group.label ?? tip.group.id}.desc`)}</p>
            <ul className="mt-2 space-y-1.5">
              {tip.group.tools
                .filter((x) => !x.hidden)
                .map((x) => (
                  <li key={x.id} className="flex items-start gap-2">
                    <x.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="text-xs leading-snug">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{t(`hub.tool.${x.id}.title`)}</span>
                      <span className="text-slate-500 dark:text-slate-400"> · {t(`hub.tool.${x.id}.sub`)}</span>
                    </span>
                  </li>
                ))}
            </ul>
            <p className="mt-2 text-[11px] font-medium text-accent dark:text-accent-dark">{t('hub.open')}</p>
          </div>,
          document.body
        )}
    </div>
  );
}

/**
 * RU: Окно знает группы текущего раздела, чтобы показать вкладки соседних инструментов группы.
 * EN: The window knows the groups of the current section to show tabs for the group's other tools.
 */
export const HubNavContext = React.createContext<{ groups: HubGroup[]; onSwitch: (id: string) => void } | null>(null);

/* ------------------------------------------------------------------ */
/* Centered tool window                                               */
/* ------------------------------------------------------------------ */

/**
 * RU: Окно инструмента. Содержимое смонтировано всегда (скрыто, пока окно закрыто), чтобы не терялось
 *     состояние панелей (логин ScreenScraper, выбранный патч, ход проверки) при закрытии окна.
 * EN: Tool window. Its content stays mounted (hidden while closed) so panel state (ScreenScraper login,
 *     chosen patch, check progress) survives closing the window.
 */
export const ToolWindow: React.FC<{
  tool: HubTool;
  open: boolean;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ tool, open, onClose, wide, children }) => {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const nav = useContext(HubNavContext);
  const group = nav?.groups.find((g) => g.tools.some((x) => x.id === tool.id));
  const siblings = group ? group.tools.filter((x) => !x.hidden) : [];
  const Icon = tool.icon;

  useEffect(() => {
    if (open) boxRef.current?.focus();
  }, [open]);

  return createPortal(
    <div
      hidden={!open}
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`hub-w-${tool.id}`}
        data-hub-window={tool.id}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        className={`flex max-h-[calc(100vh-2rem)] w-full ${
          wide || siblings.length > 3 ? 'max-w-4xl' : 'max-w-3xl'
        } flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl outline-none`}
      >
        <div className="flex items-start gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_ICON[tool.tone]}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            {group && siblings.length > 1 && (
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t(`hub.group.${group.label ?? group.id}`)}
              </div>
            )}
            <h2 id={`hub-w-${tool.id}`} className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(`hub.tool.${tool.id}.title`)}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t(`hub.tool.${tool.id}.desc`)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title={t('hub.close')}
            aria-label={t('hub.close')}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {nav && siblings.length > 1 && (
          <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 px-3 pt-2">
            {siblings.map((x) => {
              const active = x.id === tool.id;
              const TI = x.icon;
              return (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-hub-tab={x.id}
                  onClick={() => nav.onSwitch(x.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer transition ${
                    active
                      ? 'border-accent text-accent dark:text-accent-dark bg-accent-soft/60 dark:bg-accent-soft-dark'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <TI className="h-3.5 w-3.5" />
                  {t(`hub.tool.${x.id}.title`)}
                </button>
              );
            })}
          </div>
        )}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-xs [&>button]:w-full [&>button]:justify-center [&>button]:py-3">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/* ------------------------------------------------------------------ */
/* Tool catalog                                                       */
/* ------------------------------------------------------------------ */


export type HubModeId = 'library' | 'sd_folder' | 'combine';

type T = (key: string, fallback?: string) => string;

// Значки и цвета групп. Одинаковые группы в разных разделах выглядят одинаково.
// Group icons and colors. The same group looks the same in every section.
const GROUP_LOOK: Record<string, { icon: LucideIcon; tone: HubTone }> = {
  base: { icon: Database, tone: 'blue' },
  media: { icon: ImageIcon, tone: 'emerald' },
  names: { icon: TextCursorInput, tone: 'violet' },
  order: { icon: FolderTree, tone: 'amber' },
  hacks: { icon: Wand2, tone: 'rose' },
  card: { icon: Usb, tone: 'cyan' },
  buffer: { icon: Inbox, tone: 'slate' },
  mass: { icon: Boxes, tone: 'slate' },
};

const tool = (t: T, id: string, icon: LucideIcon, group: string): HubTool => ({
  id,
  icon,
  tone: GROUP_LOOK[group].tone,
  badge: t(`hub.badge.${group}`),
});

const grp = (t: T, id: string, tools: [string, LucideIcon][], label?: string): HubGroup => ({
  id,
  icon: GROUP_LOOK[id].icon,
  tone: GROUP_LOOK[id].tone,
  badge: t(`hub.badge.${id}`),
  tools: tools.map(([tid, icon]) => tool(t, tid, icon, id)),
  ...(label ? { label } : {}),
});

export function hubGroups(t: T, mode: HubModeId): HubGroup[] {
  if (mode === 'library') {
    return [
      grp(t, 'base', [['scan', ScanSearch], ['gameData', FileSpreadsheet]]),
      grp(t, 'media', [['scraper', Sparkles], ['mediaFolders', ImageIcon], ['extrasSort', FolderInput], ['screenscraper', KeyRound]]),
      grp(t, 'names', [
        ['romCheck', ShieldCheck],
        ['dat', Database],
        ['onlineRename', Globe],
        ['xmlRename', FileCode2],
        ['nameBuilder', TextCursorInput],
      ]),
      grp(t, 'order', [['g1r', Layers], ['multiDisc', Disc3], ['sortRules', FolderTree], ['cleanup', FolderSearch]]),
    ];
  }
  if (mode === 'sd_folder') {
    return [
      grp(t, 'card', [['sdCard', Usb], ['sdRepair', Stethoscope]]),
      // Свои названия, чтобы не путать с одноимёнными плитками Библиотеки.
      // Own titles so they are not confused with the Library tiles of the same kind.
      grp(t, 'media', [['scraper', Sparkles]], 'sdMedia'),
      grp(t, 'names', [['onlineRename', Globe], ['xmlRename', FileCode2]], 'sdNames'),
      grp(t, 'order', [['g1r', Layers], ['cleanup', FolderSearch]], 'sdOrder'),
    ];
  }
  // Хаки и патчи живут в Комбайне (запрос Valentin 2026-12-01). / Hacks & patches live in Combine.
  return [
    grp(t, 'buffer', [['buffer', Inbox], ['extrasSort', FolderInput]]),
    grp(t, 'mass', [['mass', Boxes]]),
    grp(t, 'hacks', [['patcher', Wand2]]),
  ];
}

export const HUB_MODE_ICONS: Record<HubModeId, LucideIcon> = {
  library: LibraryIcon,
  sd_folder: HardDrive,
  combine: Boxes,
};

export function hubToolCount(t: T, mode: HubModeId): number {
  return hubGroups(t, mode).reduce((n, g) => n + g.tools.length, 0);
}

/** Finds a tool of the mode by id (for the window header). */
export function hubTool(groups: HubGroup[], id: string): HubTool {
  for (const g of groups) for (const x of g.tools) if (x.id === id) return x;
  return { id, icon: Wand2, badge: '', tone: 'slate' };
}
