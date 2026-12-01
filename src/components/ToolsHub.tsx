import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  Database,
  Disc3,
  FileCode2,
  FileSpreadsheet,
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
  tools: HubTool[];
}

export interface HubMode<M extends string> {
  id: M;
  label: string;
  desc: string;
  icon: LucideIcon;
  count: number;
}

/* ------------------------------------------------------------------ */
/* Mode tabs                                                          */
/* ------------------------------------------------------------------ */

export function ToolsModeTabs<M extends string>({
  modes,
  value,
  onChange,
}: {
  modes: HubMode<M>[];
  value: M;
  onChange: (m: M) => void;
}) {
  const { tf } = useI18n();
  return (
    <div role="tablist" className="grid grid-cols-3 gap-2">
      {modes.map((m) => {
        const active = m.id === value;
        const Icon = m.icon;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-hub-mode={m.id}
            onClick={() => onChange(m.id)}
            className={`group flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 rounded-xl border px-2 sm:px-3 py-2.5 text-center sm:text-left cursor-pointer transition ${
              active
                ? 'border-accent bg-accent-soft dark:bg-accent-soft-dark ring-1 ring-accent'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                active ? 'bg-accent text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span
                className={`block text-[13px] sm:text-sm font-semibold leading-tight ${
                  active ? 'text-accent dark:text-accent-dark' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {m.label}
                <span className="hidden sm:inline ml-1.5 text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                  {tf('hub.tools', { n: m.count })}
                </span>
              </span>
              <span className="hidden md:block truncate text-xs text-slate-500 dark:text-slate-400">{m.desc}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Card art                                                           */
/* ------------------------------------------------------------------ */

const DOTS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14'%3E%3Ccircle cx='2' cy='2' r='1' fill='white' fill-opacity='0.18'/%3E%3C/svg%3E\")";

const ToolArt: React.FC<{ tool: HubTool }> = ({ tool }) => {
  const Icon = tool.icon;
  return (
    <div
      className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-gradient-to-br ${TONE_ART[tool.tone]} shadow-sm`}
    >
      <div className="absolute inset-0" style={{ backgroundImage: DOTS }} />
      {/* Крупная полупрозрачная иконка фоном и чёткая по центру. / Big faint icon behind, crisp one in the middle. */}
      <Icon className="absolute -right-4 -bottom-4 h-28 w-28 text-white/10" strokeWidth={1.25} />
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-[2px] transition group-hover:scale-105">
          <Icon className="h-8 w-8 text-white drop-shadow" strokeWidth={1.75} />
        </span>
      </div>
      <span className="absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">
        {tool.badge}
      </span>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Card grid with hover description                                   */
/* ------------------------------------------------------------------ */

interface TipState {
  tool: HubTool;
  x: number;
  y: number;
  side: 'right' | 'left';
}

const TIP_W = 280;

export const ToolGroups: React.FC<{
  groups: HubGroup[];
  onOpen: (id: string) => void;
}> = ({ groups, onOpen }) => {
  const { t } = useI18n();
  const [tip, setTip] = useState<TipState | null>(null);

  const showTip = (tool: HubTool, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const right = r.right + 12 + TIP_W < window.innerWidth;
    setTip({ tool, x: right ? r.right + 10 : r.left - 10 - TIP_W, y: Math.max(8, r.top), side: right ? 'right' : 'left' });
  };

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);

  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const tools = g.tools.filter((x) => !x.hidden);
        if (!tools.length) return null;
        return (
          <section key={g.id} aria-labelledby={`hub-g-${g.id}`}>
            <div className="mb-2.5 flex items-baseline gap-2">
              <h3 id={`hub-g-${g.id}`} className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t(`hub.group.${g.id}`)}
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">{t(`hub.group.${g.id}.desc`)}</span>
            </div>
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
              {tools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  data-tool={`hub.${tool.id}`}
                  data-hub-tool={tool.id}
                  data-tool-label={t(`hub.tool.${tool.id}.title`)}
                  onClick={() => {
                    setTip(null);
                    onOpen(tool.id);
                  }}
                  onMouseEnter={(e) => showTip(tool, e.currentTarget)}
                  onMouseLeave={() => setTip(null)}
                  onFocus={(e) => showTip(tool, e.currentTarget)}
                  onBlur={() => setTip(null)}
                  aria-describedby={tip?.tool.id === tool.id ? 'hub-tip' : undefined}
                  className="group min-w-0 rounded-xl text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                >
                  <ToolArt tool={tool} />
                  <div className="mt-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-accent dark:group-hover:text-accent-dark">
                    {t(`hub.tool.${tool.id}.title`)}
                  </div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">{t(`hub.tool.${tool.id}.sub`)}</div>
                </button>
              ))}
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
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${TONE_ICON[tip.tool.tone]}`}>
                <tip.tool.icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t(`hub.tool.${tip.tool.id}.title`)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {t(`hub.tool.${tip.tool.id}.desc`)}
            </p>
            <p className="mt-2 text-[11px] font-medium text-accent dark:text-accent-dark">{t('hub.open')}</p>
          </div>,
          document.body
        )}
    </div>
  );
};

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
          wide ? 'max-w-4xl' : 'max-w-3xl'
        } flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl outline-none`}
      >
        <div className="flex items-start gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_ICON[tool.tone]}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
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

const tool = (t: T, id: string, icon: LucideIcon, group: string, tone: HubTone): HubTool => ({
  id,
  icon,
  tone,
  badge: t(`hub.badge.${group}`),
});

export function hubGroups(t: T, mode: HubModeId): HubGroup[] {
  if (mode === 'library') {
    return [
      { id: 'base', tools: [tool(t, 'scan', ScanSearch, 'base', 'blue'), tool(t, 'gameData', FileSpreadsheet, 'base', 'blue')] },
      {
        id: 'media',
        tools: [
          tool(t, 'scraper', Sparkles, 'media', 'emerald'),
          tool(t, 'mediaFolders', ImageIcon, 'media', 'emerald'),
          tool(t, 'screenscraper', KeyRound, 'media', 'emerald'),
        ],
      },
      {
        id: 'names',
        tools: [
          tool(t, 'romCheck', ShieldCheck, 'names', 'violet'),
          tool(t, 'dat', Database, 'names', 'violet'),
          tool(t, 'onlineRename', Globe, 'names', 'violet'),
          tool(t, 'xmlRename', FileCode2, 'names', 'violet'),
          tool(t, 'nameBuilder', TextCursorInput, 'names', 'violet'),
        ],
      },
      {
        id: 'order',
        tools: [
          tool(t, 'g1r', Layers, 'order', 'amber'),
          tool(t, 'multiDisc', Disc3, 'order', 'amber'),
          tool(t, 'sortRules', FolderTree, 'order', 'amber'),
          tool(t, 'cleanup', FolderSearch, 'order', 'amber'),
        ],
      },
      { id: 'hacks', tools: [tool(t, 'patcher', Wand2, 'hacks', 'rose')] },
    ];
  }
  if (mode === 'sd_folder') {
    return [
      { id: 'card', tools: [tool(t, 'sdCard', Usb, 'card', 'cyan'), tool(t, 'sdRepair', Stethoscope, 'card', 'cyan')] },
      {
        id: 'service',
        tools: [
          tool(t, 'scraper', Sparkles, 'service', 'emerald'),
          tool(t, 'g1r', Layers, 'service', 'amber'),
          tool(t, 'onlineRename', Globe, 'service', 'violet'),
          tool(t, 'xmlRename', FileCode2, 'service', 'violet'),
          tool(t, 'cleanup', FolderSearch, 'service', 'amber'),
        ],
      },
    ];
  }
  return [
    { id: 'combine', tools: [tool(t, 'buffer', Inbox, 'combine', 'slate'), tool(t, 'mass', Boxes, 'combine', 'slate')] },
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
