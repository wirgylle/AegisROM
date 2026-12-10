import React, { useMemo, useState } from 'react';
import { Check, FolderOpen, Loader2, Square, Wand2, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { checkOrRequestHandlePermission, loadDirectoryHandleRecord } from '../utils/persistentHandles';
import { mediaTargetForSource } from '../core/mediaTarget';
import { getActiveStorageLayout } from '../core/storage';
import { dirLabel } from '../utils/extrasSort';
import { type NormAction } from '../utils/mediaNormalize';
import { MediaDedupSection, type MediaDedupSectionProps } from './MediaDedupSection';
import { GAME_MEDIA_LABELS, type GameMediaKind } from '../utils/gameMediaKinds';
import {
  getTidyRun,
  hideTidyPanel,
  isTidyBusy,
  resetTidyRun,
  startTidyApply,
  startTidyPlan,
  stopTidyRun,
  useTidyRun,
  type TidyRunState,
} from '../utils/mediaTidyRun';

// Окно «Упорядочить медиа»: план переноса папок видов Skraper в папку медиа базы (папка = вид,
// имена не меняются) и возврата слитых раньше файлов с суффиксами в папки видов, предпросмотр и применение.
// Дубли удаляются только по галочке. План и применение идут в фоне (utils/mediaTidyRun.ts):
// окно можно закрыть, прогресс и «Остановить» остаются в плашке в углу (MediaTidyRunPanel).
// "Tidy media" window: a plan to move Skraper kind folders into the library media folder (folder = kind,
// names kept) and to return files merged earlier with suffixes to kind folders, a preview and apply. Duplicates are deleted only when ticked. Both stages run in the
// background: the window can be closed, progress and Stop stay in a corner panel.

// Строки здесь, а не в общих словарях, чтобы не конфликтовать с параллельными ветками.
// Strings live here, not in the shared dictionaries, to avoid conflicts with parallel branches.
const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    title: 'Library media order',
    intro:
      'Takes media only from the chosen folder and puts it into the library media folder by the chosen layout (single folder: media/<console path>/<kind>, separate folders: <console>/media/<kind>). The hierarchy is kept as Skraper made it: one folder per kind (boxes, images, screenshot, maps, manuals, videos, wheels, fanart and the rest), file names stay. Files merged earlier into images/, marquees/ or videos/ with a suffix (-image, -thumb, -map, -marquee, -video…) go back to their kind folder under the ROM name: images/<ROM>-map.png → maps/<ROM>.png. If the kind folder already has a different file, it is a conflict and both stay. Nothing is deleted without the tick, nothing changes until you press Apply. It runs in the background: you can close this window and keep working.',
    folder: 'Folder: {name}',
    introLibrary:
      'Tidies the media of the library itself: files merged earlier into images/, marquees/ or videos/ with a suffix (-image, -thumb, -map…) go back to their kind folders under the ROM name, Skraper media next to the ROMs moves into the library media folder. A file already in its place is never touched. Media duplicates are below. To take files from another folder, switch to "From another folder".',
    noFolder: 'No library folder saved yet.',
    pick: 'Choose folder…',
    plan: 'Build the plan',
    planning: 'Looking through media folders…',
    progress: '{done} of {total}',
    background: 'Continue in the background',
    stop: 'Stop',
    stopped: 'Stopped. What was already moved stays moved.',
    error: 'Error: {err}',
    kinds: 'By kind:',
    panelPlan: 'Library media order: building the plan',
    panelApply: 'Library media order: moving files',
    panelPlanned: 'Library media order: the plan is ready',
    panelDone: 'Library media order: done',
    panelStopped: 'Library media order: stopped',
    panelError: 'Library media order: error',
    open: 'Open',
    hide: 'Hide',
    none: 'No media/ folders with files to move were found.',
    sum: 'Move {move} (back to kind folders {renamed}), identical copies {dup}, conflicts {conflict}, left in place {skip}.',
    dupDelete: 'Delete identical copies ({count})',
    dupHint: 'Byte-for-byte equal to another file that stays (never the file itself). They go to the Recycle Bin. Off by default.',
    apply: 'Apply',
    applying: 'Applying…',
    done: 'Done: moved {moved}, deleted {deleted}, failed {failed}.',
    close: 'Close',
    'a.move': 'move',
    'a.duplicate': 'identical copy',
    'a.conflict': 'conflict: a different file is already there, left alone',
    'r.no-rom': 'no ROM with this name',
    'r.not-cover': 'not a cover (fan art, maps…)',
    'r.unknown': 'unknown media kind',
    'r.extra': 'another version of the same kind, left',
    more: '…and {count} more',
    dest: 'Media goes to: {path}',
    skipped: 'Skipped, nowhere to put them by the library layout (console unknown or outside the library): {list}',
  },
  ru: {
    title: 'Порядок медиа в базе',
    intro:
      'Берёт медиа только из выбранной папки и кладёт в папку медиа базы по выбранной схеме (единая папка: media/<путь консоли>/<вид>, отдельные папки: <консоль>/media/<вид>). Иерархия как у Skraper: папка на каждый вид (boxes, images, screenshot, maps, manuals, videos, wheels, fanart и остальные), имена файлов не меняются. Файлы, слитые раньше в images/, marquees/ или videos/ с суффиксом (-image, -thumb, -map, -marquee, -video…), возвращаются в папку своего вида под именем рома: images/<ром>-map.png → maps/<ром>.png. Если в папке вида уже другой файл — это конфликт, остаются оба. Без галочки ничего не удаляется, пока не нажата «Применить», ничего не меняется. Работает в фоне: окно можно закрыть и продолжать работу.',
    folder: 'Папка: {name}',
    introLibrary:
      'Наводит порядок в медиа самой базы: файлы, слитые раньше в images/, marquees/, videos/ с суффиксом (-image, -thumb, -map…), возвращаются в папки своих видов под именем рома; медиа Skraper рядом с ромами переезжает в папку медиа базы. Файл, который уже на своём месте, не трогается. Ниже — дубли медиа. Чтобы взять файлы из другой папки, переключитесь на «Из другой папки».',
    noFolder: 'Папка библиотеки ещё не выбрана.',
    pick: 'Выбрать папку…',
    plan: 'Построить план',
    planning: 'Просматриваю папки media…',
    progress: '{done} из {total}',
    background: 'Продолжить в фоне',
    stop: 'Остановить',
    stopped: 'Остановлено. Уже перенесённое остаётся на новых местах.',
    error: 'Ошибка: {err}',
    kinds: 'По видам:',
    panelPlan: 'Порядок медиа в базе: строю план',
    panelApply: 'Порядок медиа в базе: переношу файлы',
    panelPlanned: 'Порядок медиа в базе: план готов',
    panelDone: 'Порядок медиа в базе: готово',
    panelStopped: 'Порядок медиа в базе: остановлено',
    panelError: 'Порядок медиа в базе: ошибка',
    open: 'Открыть',
    hide: 'Скрыть',
    none: 'Папок media/ с файлами для переноса не найдено.',
    sum: 'Переместить {move} (возврат в папки видов {renamed}), одинаковых копий {dup}, конфликтов {conflict}, остаётся на месте {skip}.',
    dupDelete: 'Удалить одинаковые копии ({count})',
    dupHint: 'Совпадают байт в байт с другим файлом, который остаётся (сам с собой файл не сравнивается). Уходят в корзину. По умолчанию выключено.',
    apply: 'Применить',
    applying: 'Применяю…',
    done: 'Готово: перемещено {moved}, удалено {deleted}, ошибок {failed}.',
    close: 'Закрыть',
    'a.move': 'перенос',
    'a.duplicate': 'одинаковая копия',
    'a.conflict': 'конфликт: там уже другой файл, не трогаю',
    'r.no-rom': 'нет рома с таким именем',
    'r.not-cover': 'не обложка (фон, карты…)',
    'r.unknown': 'неизвестный вид медиа',
    'r.extra': 'ещё одна версия того же вида, остаётся',
    more: '…и ещё {count}',
    dest: 'Медиа пишется в: {path}',
    skipped: 'Пропущено, по схеме базы класть некуда (консоль не понять или вне базы): {list}',
  },
};

const LIST_LIMIT = 300;

function useTidyStrings() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const dict = STR[ru ? 'ru' : 'en'];
  const s = (key: string, vars: Record<string, string | number> = {}) =>
    (dict[key] || STR.en[key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  return { s, labels: GAME_MEDIA_LABELS[ru ? 'ru' : 'en'] };
}

const pctOf = (st: TidyRunState) => (st.total > 0 ? Math.min(100, Math.round((st.done / st.total) * 100)) : 0);

const ProgressBar: React.FC<{ st: TidyRunState }> = ({ st }) => (
  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
    <div
      className={'h-full bg-accent transition-[width] duration-200 ' + (st.total === 0 ? 'w-1/3 animate-pulse' : '')}
      style={st.total > 0 ? { width: `${pctOf(st)}%` } : undefined}
    />
  </div>
);

interface MediaTidyModalProps {
  onClose: () => void;
  onAddLog?: (msg: string) => void;
  /** После применения: перечитать медиа библиотеки. / After apply: reload the library's media. */
  onApplied?: () => void;
  /** Записи открытой базы для «Дублей медиа». / Open library rows for "Media duplicates". */
  rows?: MediaDedupSectionProps['rows'];
  /**
   * Внутри окна инструмента «Разбор и порядок» (режим «Порядок в базе»): без оверлея и выбора папки,
   * источник — только база. / Inside the "Sort and tidy" tool ("Library order" mode): no overlay and no
   * folder picker, the source is the library only.
   */
  embedded?: boolean;
}

export const MediaTidyModal: React.FC<MediaTidyModalProps> = ({ onClose, onAddLog, onApplied, rows: dbRows = [], embedded = false }) => {
  const { s, labels } = useTidyStrings();
  const st = useTidyRun();
  const busy = isTidyBusy(st);
  const plans = st.phase === 'planned' ? st.plans : null;

  const [root, setRoot] = useState<any>(null);
  // Папку выбрали в окне (а не взята библиотека): дубли ищутся только в ней. / Picked here: duplicates only there.
  const [picked, setPicked] = useState(false);
  const [rootName, setRootName] = useState<string>(st.rootName);
  const [deleteDup, setDeleteDup] = useState(false);
  const [note, setNote] = useState<string>('');

  const counts = useMemo(() => {
    const all = (plans || []).flatMap((p) => p.actions);
    const n = (t: NormAction['type']) => all.filter((a) => a.type === t).length;
    const byKind = new Map<GameMediaKind, number>();
    for (const a of all) if (a.type === 'move') byKind.set(a.slot, (byKind.get(a.slot) || 0) + 1);
    return {
      move: n('move'),
      renamed: all.filter((a) => a.type === 'move' && a.renamed).length,
      dup: n('duplicate'),
      conflict: n('conflict'),
      skip: n('skip'),
      byKind: Array.from(byKind.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [plans]);

  const getRoot = async (): Promise<any> => {
    if (root) return root;
    // «Порядок в базе»: корень единой папки (roms + media), иначе папка библиотеки. / Library order: the single-folder root first.
    const layoutRoot = getActiveStorageLayout()?.root;
    if (layoutRoot) {
      setRoot(layoutRoot);
      setRootName(layoutRoot.name || '');
      return layoutRoot;
    }
    for (const key of ['library_root', 'scan_root']) {
      const rec = await loadDirectoryHandleRecord(key);
      if (!rec?.handle) continue;
      const perm = await checkOrRequestHandlePermission(rec.handle, 'readwrite', true);
      if (perm === 'granted') {
        setRoot(rec.handle);
        setRootName(rec.handle.name || rec.folderName || '');
        return rec.handle;
      }
    }
    return null;
  };

  const pickFolder = async () => {
    try {
      const h = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      setRoot(h);
      setPicked(true);
      setRootName(h.name);
      resetTidyRun();
      setNote('');
    } catch {}
  };

  const buildPlan = async () => {
    setNote('');
    const r = await getRoot();
    if (!r) {
      setNote(s('noFolder'));
      return;
    }
    // Не ждём: план строится в фоне, окно показывает прогресс. / Not awaited: the plan builds in the background.
    // Ядро путей: ищем только в выбранной папке, кладём по схеме базы. / Path core: read the pick, write by the layout.
    const rootParts = String(r?.path || r?.name || '')
      .split(/[\\/]+/)
      .filter((x: string) => x && !/^[a-z]:$/i.test(x));
    void startTidyPlan(r, {
      resolve: async (srcRomDir, path) => {
        const res = await mediaTargetForSource(srcRomDir, [...rootParts, ...String(path || '').split('/').filter(Boolean)]);
        return 'targetDir' in res ? res : null;
      },
    });
  };

  const apply = () => {
    void startTidyApply({
      deleteDuplicates: deleteDup,
      onApplied: () => onApplied?.(),
    }).then(() => {
      const after = getTidyRun();
      if (after.result) onAddLog?.(`🗂 ${s('done', after.result)}${after.phase === 'stopped' ? ` (${s('stop')})` : ''}`);
    });
  };

  const describe = (a: NormAction) => {
    if (a.type === 'skip') return s(`r.${a.reason}`);
    return `${s(`a.${a.type}`)} → ${a.to}`;
  };

  const rows = (plans || []).flatMap((p) => p.actions.map((a) => ({ console: p.path, a })));
  const ordered = [
    ...rows.filter((r) => r.a.type === 'move'),
    ...rows.filter((r) => r.a.type === 'duplicate'),
    ...rows.filter((r) => r.a.type === 'conflict'),
    ...rows.filter((r) => r.a.type === 'skip'),
  ];

  const resultText =
    st.phase === 'done' && st.result
      ? s('done', st.result)
      : st.phase === 'stopped'
      ? `${s('stopped')}${st.result ? ' ' + s('done', st.result) : ''}`
      : st.phase === 'error'
      ? s('error', { err: st.error })
      : '';

  const content = (
    <>
        <div className="px-4 py-3 space-y-3 text-sm text-slate-700 dark:text-slate-200 overflow-y-auto">
          <p className="text-xs text-slate-500 dark:text-slate-400">{s(embedded ? 'introLibrary' : 'intro')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate max-w-full">
              {rootName ? s('folder', { name: rootName }) : ''}
            </span>
            {!embedded && typeof (window as any).showDirectoryPicker === 'function' && (
              <button
                type="button"
                onClick={pickFolder}
                disabled={busy}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {s('pick')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void buildPlan()}
              disabled={busy}
              data-testid="media-tidy-plan"
              className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {st.phase === 'planning' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {st.phase === 'planning' ? s('planning') : s('plan')}
            </button>
          </div>

          {busy && (
            <div className="space-y-1.5" data-testid="media-tidy-progress">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">
                  {st.phase === 'planning' ? s('planning') : s('applying')}{' '}
                  {st.total > 0 && <span className="text-slate-500">{s('progress', { done: st.done, total: st.total })}</span>}
                </span>
                <span className="flex items-center gap-1.5">
                  {!embedded && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {s('background')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={stopTidyRun}
                    className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    {s('stop')}
                  </button>
                </span>
              </div>
              <ProgressBar st={st} />
              {st.current && <p className="text-[11px] font-mono text-slate-500 truncate">{st.current}</p>}
            </div>
          )}

          {note && <p className="text-xs">{note}</p>}
          {plans && plans.length === 0 && <p className="text-xs">{s('none')}</p>}
          {plans && plans.length > 0 && (
            <p className="text-[11px] font-mono text-slate-500 break-all" data-testid="media-tidy-dest">
              {s('dest', {
                path: Array.from(new Set(plans.map((p) => dirLabel(p.targetDir || p.dir)))).slice(0, 6).join(', '),
              })}
            </p>
          )}
          {st.phase === 'planned' && st.skipped.length > 0 && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400 break-all" data-testid="media-tidy-skipped">
              {s('skipped', { list: st.skipped.slice(0, 8).join(', ') + (st.skipped.length > 8 ? ' …' : '') })}
            </p>
          )}

          {plans && plans.length > 0 && (
            <>
              <p className="text-xs font-semibold" data-testid="media-tidy-summary">
                {s('sum', { move: counts.move, renamed: counts.renamed, dup: counts.dup, conflict: counts.conflict, skip: counts.skip })}
              </p>
              {counts.byKind.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {s('kinds')}{' '}
                  {counts.byKind.map(([k, n]) => `${labels[k] || k} ${n}`).join(' · ')}
                </p>
              )}
              <ul className="text-[11px] font-mono border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[45vh] overflow-y-auto">
                {ordered.slice(0, LIST_LIMIT).map(({ console: c, a }, i) => (
                  <li
                    key={i}
                    className={
                      'px-2 py-1 break-all ' +
                      (a.type === 'move'
                        ? ''
                        : a.type === 'duplicate'
                        ? 'text-amber-700 dark:text-amber-400'
                        : a.type === 'conflict'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-400')
                    }
                  >
                    {c}/{a.from} — {describe(a)}
                  </li>
                ))}
                {ordered.length > LIST_LIMIT && (
                  <li className="px-2 py-1 text-slate-500">{s('more', { count: ordered.length - LIST_LIMIT })}</li>
                )}
              </ul>
              {counts.dup > 0 && (
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteDup}
                    onChange={(e) => setDeleteDup(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {s('dupDelete', { count: counts.dup })}
                    <span className="block text-slate-500 dark:text-slate-400">{s('dupHint')}</span>
                  </span>
                </label>
              )}
            </>
          )}

          {resultText && <p className="text-xs font-semibold" data-testid="media-tidy-result">{resultText}</p>}

          <MediaDedupSection rows={dbRows} pickedRoot={picked ? root : null} onAddLog={onAddLog} onApplied={onApplied} />
        </div>

        {plans && plans.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={apply}
              disabled={busy || counts.move + (deleteDup ? counts.dup : 0) === 0}
              data-testid="media-tidy-apply"
              className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {s('apply')}
            </button>
          </div>
        )}
    </>
  );
  if (embedded) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden" data-testid="media-tidy">
        {content}
      </div>
    );
  }
  return (
    <div
      className="fixed inset-0 z-[90] bg-black/60 flex items-stretch sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={s('title')}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 w-full sm:max-w-3xl h-full sm:h-auto sm:max-h-[88vh] sm:rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        data-testid="media-tidy"
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Wand2 className="w-4 h-4 text-slate-500 shrink-0" />
          <h2 className="flex-1 min-w-0 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{s('title')}</h2>
          <button
            type="button"
            onClick={onClose}
            title={busy ? s('background') : s('close')}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {content}
      </div>
    </div>
  );
};

/**
 * Плашка в углу: прогресс фоновой операции, «Остановить», «Открыть» (вернуть окно).
 * Corner panel: background progress, Stop, Open (bring the window back).
 */
export const MediaTidyRunPanel: React.FC<{ windowOpen: boolean; onOpen: () => void }> = ({ windowOpen, onOpen }) => {
  const { s } = useTidyStrings();
  const st = useTidyRun();
  if (windowOpen || st.phase === 'idle' || st.panelHidden) return null;
  const busy = isTidyBusy(st);
  const title =
    st.phase === 'planning'
      ? s('panelPlan')
      : st.phase === 'applying'
      ? s('panelApply')
      : st.phase === 'planned'
      ? s('panelPlanned')
      : st.phase === 'done'
      ? s('panelDone')
      : st.phase === 'stopped'
      ? s('panelStopped')
      : s('panelError');
  const detail =
    st.phase === 'done' && st.result
      ? s('done', st.result)
      : st.phase === 'error'
      ? s('error', { err: st.error })
      : st.phase === 'stopped'
      ? s('stopped')
      : '';
  return (
    <div
      className="fixed z-50 bottom-12 left-4 w-[min(360px,calc(100vw-2rem))] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 space-y-2"
      role="status"
      aria-live="polite"
      data-testid="media-tidy-panel"
    >
      <div className="flex items-center gap-2 text-sm font-semibold min-w-0">
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-accent dark:text-accent-dark" />
        ) : st.phase === 'done' || st.phase === 'planned' ? (
          <Check className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Square className="w-4 h-4 shrink-0 text-slate-500" />
        )}
        <span className="truncate flex-1">{title}</span>
        {busy && st.total > 0 && (
          <span className="text-xs font-normal text-slate-500 shrink-0">{s('progress', { done: st.done, total: st.total })}</span>
        )}
      </div>
      {busy && <ProgressBar st={st} />}
      {busy && st.current && <p className="text-[11px] font-mono text-slate-500 truncate">{st.current}</p>}
      {detail && <p className="text-xs text-slate-600 dark:text-slate-300">{detail}</p>}
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onOpen}
          className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {s('open')}
        </button>
        {busy ? (
          <button
            type="button"
            onClick={stopTidyRun}
            className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            {s('stop')}
          </button>
        ) : (
          <button
            type="button"
            onClick={hideTidyPanel}
            className="h-7 px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {s('hide')}
          </button>
        )}
      </div>
    </div>
  );
};
