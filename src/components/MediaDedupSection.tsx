import React, { useMemo, useState } from 'react';
import { CopyX, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { getLibraryResolvers } from '../core/mediaTarget';
import { getActiveStorageLayout, mediaMirrorDirFor } from '../core/storage';
import { isNativeFsEnabled } from '../utils/nativeFs';
import { formatBytes } from '../utils/romDelete';
import { dedupGamesFromRows, selectDedupItems, type DedupFile, type DedupGame, type DedupItem } from '../utils/mediaDedup';
import { formatDuration } from '../utils/videoDuration';
import { getDedupRun, isDedupBusy, resetDedupRun, startDedupApply, startDedupPlan, stopDedupRun, useDedupRun } from '../utils/mediaDedupRun';

// Раздел «Дубли медиа» в окне «Упорядочить медиа»: как 1G1R — план (что остаётся, что удаляется),
// удаление только по кнопке, в корзину. / "Media duplicates" in the Tidy media window: 1G1R-style
// plan (what stays, what goes), deletion only on the button, to the Recycle Bin.

const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    title: 'Media duplicates (1G1R)',
    intro:
      'For every game in the library and every media kind one copy stays: the one at its place by the chosen layout. Identical copies (same size and same bytes, compared on disk) in the same or neighbouring folders go into the plan. Files of games without a place yet stay (Tidy media moves them). Nothing is deleted until you press Delete.',
    scope: 'Where: {where}',
    scopeLib: 'the library (roms and media)',
    noLib: 'Open the library first: the plan needs its games.',
    plan: 'Find duplicates',
    walk: 'Looking through media… {done}',
    compare: 'Comparing files {done} of {total}',
    stop: 'Stop',
    none: 'No duplicates found ({scanned} media files looked at).',
    sum: 'Media files {scanned}, groups of identical files {groups}. To delete: identical {same} ({bytes}), similar videos {video}, other versions {version}, not from the library {unknown}. Kept out of place {kept}.',
    same: 'identical to',
    version: 'another version; stays',
    keep: 'stays',
    optVersions: 'Also delete other versions of the same kind ({count})',
    optVersionsHint: 'Different content, but the game already has this kind at its place. Off by default.',
    optUnknown: 'Also delete copies not tied to a library game ({count})',
    optUnknownHint: 'Their name does not match a game of the open library. Off by default.',
    del: 'Delete {count} ({bytes})',
    deleting: 'Deleting… {done} of {total}',
    trash: 'Files go to the Recycle Bin.',
    permanent: 'There is no Recycle Bin here: files are deleted for good.',
    done: 'Deleted {removed} ({bytes}), failed {failed}.',
    stopped: 'Stopped.',
    error: 'Error: {err}',
    more: '…and {count} more',
    similar: 'similar video to',
    tol: 'Similar videos: duration differs by at most {input} s (0 = off)',
    tolHint: 'For videos of one game with different names (mario.mp4 and mario-video.mp4) whose bytes differ. Duration is read from the file header: MP4, M4V, MOV, AVI. WebM and MKV are compared only as exact copies.',
    optVideos: 'Delete similar videos ({count})',
    optVideosHint: 'Not identical files: check the list and untick what you want to keep. The copy at its place stays, otherwise the longest one.',
  },
  ru: {
    title: 'Дубли медиа (как 1G1R)',
    intro:
      'У каждой игры базы для каждого вида медиа остаётся одна копия: та, что лежит на своём месте по выбранной схеме. Одинаковые копии (размер и байты совпадают, сравнение на диске) в той же или соседних папках попадают в план. Файлы игр, у которых своего места ещё нет, остаются («Упорядочить медиа» перенесёт их). Пока не нажата «Удалить», ничего не удаляется.',
    scope: 'Где: {where}',
    scopeLib: 'библиотека (roms и media)',
    noLib: 'Сначала откройте библиотеку: плану нужны её игры.',
    plan: 'Найти дубли',
    walk: 'Просматриваю медиа… {done}',
    compare: 'Сравниваю файлы {done} из {total}',
    stop: 'Остановить',
    none: 'Дублей нет (просмотрено файлов медиа: {scanned}).',
    sum: 'Файлов медиа {scanned}, групп одинаковых {groups}. К удалению: одинаковых {same} ({bytes}), похожих видео {video}, других версий {version}, не из базы {unknown}. Остаётся не на своём месте {kept}.',
    same: 'копия',
    version: 'другая версия, на месте уже',
    keep: 'остаётся',
    optVersions: 'Удалить и другие версии того же вида ({count})',
    optVersionsHint: 'Содержимое другое, но у игры этот вид уже лежит на своём месте. По умолчанию выключено.',
    optUnknown: 'Удалить и копии, не связанные с играми базы ({count})',
    optUnknownHint: 'Имя не совпало ни с одной игрой открытой базы. По умолчанию выключено.',
    del: 'Удалить {count} ({bytes})',
    deleting: 'Удаляю… {done} из {total}',
    trash: 'Файлы уходят в корзину.',
    permanent: 'Корзины здесь нет: файлы удаляются насовсем.',
    done: 'Удалено {removed} ({bytes}), ошибок {failed}.',
    stopped: 'Остановлено.',
    error: 'Ошибка: {err}',
    more: '…и ещё {count}',
    similar: 'похожее видео, остаётся',
    tol: 'Похожие видео: длительность отличается не больше чем на {input} с (0 = не искать)',
    tolHint: 'Для видео одной игры с разными именами (mario.mp4 и mario-video.mp4), у которых байты не совпадают. Длительность читается из заголовка файла: MP4, M4V, MOV, AVI. WebM и MKV сравниваются только как точные копии.',
    optVideos: 'Удалить похожие видео ({count})',
    optVideosHint: 'Это не точные копии: проверьте список и снимите галочки с тех, что хотите оставить. Остаётся копия на своём месте, иначе самая длинная.',
  },
};

const LIST_LIMIT = 300;
const TOL_KEY = 'aegis.mediaDedup.videoTolSec';

export interface MediaDedupSectionProps {
  /** Записи открытой базы. / Rows of the open library. */
  rows: Array<{ id: string; relativePath?: string; oldFile?: string; cleanFile?: string; consoleShort?: string }>;
  /** Папка, выбранная в окне (иначе вся библиотека). / The folder picked in the window (else the library). */
  pickedRoot: any | null;
  onAddLog?: (msg: string) => void;
  onApplied?: () => void;
}

const partsOf = (dir: any): string[] =>
  String(dir?.path || dir?.name || '')
    .split(/[\\/]+/)
    .filter((x: string) => x && !/^[a-z]:$/i.test(x));

async function probeTrash(): Promise<boolean> {
  if (!isNativeFsEnabled()) return false;
  try {
    const r = await fetch('/api/native/romcheck/trash', { cache: 'no-store' });
    const data = await r.json();
    return Boolean(r.ok && data?.available);
  } catch {
    return false;
  }
}

const pathOf = (f: DedupFile): string | null => {
  const h: any = f.handle;
  if (typeof h?.path === 'string' && h.path) return h.path;
  const d: any = f.dir;
  if (typeof d?.path === 'string' && d.path) return `${d.path.replace(/[\\/]+$/, '')}${d.path.includes('\\') ? '\\' : '/'}${f.name}`;
  return null;
};

export const MediaDedupSection: React.FC<MediaDedupSectionProps> = ({ rows, pickedRoot, onAddLog, onApplied }) => {
  const { lang } = useI18n();
  const dict = STR[lang === 'ru' ? 'ru' : 'en'];
  const s = (key: string, vars: Record<string, string | number> = {}) =>
    (dict[key] || STR.en[key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  const st = useDedupRun();
  const busy = isDedupBusy(st);
  const [versions, setVersions] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [videos, setVideos] = useState(true);
  const [skip, setSkip] = useState<Set<DedupItem>>(() => new Set());
  const [tol, setTol] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(TOL_KEY);
      const v = Number(raw);
      return raw !== null && Number.isFinite(v) && v >= 0 ? v : 3;
    } catch {
      return 3;
    }
  });
  const [note, setNote] = useState('');
  const [trashMode, setTrashMode] = useState<boolean | null>(null);
  const plan = st.phase === 'planned' ? st.plan : null;

  const counts = useMemo(() => {
    const items = plan?.items || [];
    const sameKnown = items.filter((i) => i.reason === 'same' && i.known);
    return {
      same: sameKnown.length,
      sameBytes: sameKnown.reduce((n, i) => n + i.file.size, 0),
      version: items.filter((i) => i.reason === 'version' && i.known).length,
      unknown: items.filter((i) => !i.known).length,
      video: items.filter((i) => i.reason === 'video').length,
    };
  }, [plan]);
  const chosen: DedupItem[] = useMemo(() => (plan ? selectDedupItems(plan, { versions, unknown, videos, skip }) : []), [plan, versions, unknown, videos, skip]);
  const videoItems = useMemo(() => (plan?.items || []).filter((i) => i.reason === 'video'), [plan]);
  const chosenBytes = chosen.reduce((n, i) => n + i.file.size, 0);

  const where = pickedRoot ? String(pickedRoot.path || pickedRoot.name || '') : s('scopeLib');

  const buildPlan = async () => {
    setNote('');
    setSkip(new Set());
    const res = getLibraryResolvers();
    const romsRoot = res?.romsRoot() || null;
    if (!res || !romsRoot || rows.length === 0) {
      setNote(s('noLib'));
      return;
    }
    const layout = getActiveStorageLayout();
    const roots = pickedRoot
      ? [{ dir: pickedRoot, label: String(pickedRoot.path || pickedRoot.name || ''), pathParts: partsOf(pickedRoot) }]
      : layout?.dirs.roms && layout?.dirs.media
      ? [
          { dir: layout.dirs.roms, label: String(layout.dirs.roms.path || 'roms'), pathParts: partsOf(layout.dirs.roms) },
          { dir: layout.dirs.media, label: String(layout.dirs.media.path || 'media'), pathParts: partsOf(layout.dirs.media) },
        ]
      : [{ dir: romsRoot, label: String(romsRoot.path || romsRoot.name || ''), pathParts: partsOf(romsRoot) }];
    const games = dedupGamesFromRows(rows, res.consoleOfDirName);
    // Своё место игры: папка медиа по схеме базы для папки рома, без создания.
    // The game's place: the library-layout media folder for the ROM folder, not created.
    const romDirs = new Map<string, Promise<any | null>>();
    const romDirOf = (rel: string) => {
      let p = romDirs.get(rel.toLowerCase());
      if (!p) {
        p = (async () => {
          let d = romsRoot;
          try {
            for (const seg of rel.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg);
            return d;
          } catch {
            return null;
          }
        })();
        romDirs.set(rel.toLowerCase(), p);
      }
      return p;
    };
    const homes = new Map<string, Promise<any | null>>();
    const homeDirFor = (g: DedupGame) => {
      const key = g.romDirRel.toLowerCase();
      let p = homes.get(key);
      if (!p) {
        p = romDirOf(g.romDirRel).then((d) => (d ? mediaMirrorDirFor(d, false) : null));
        homes.set(key, p);
      }
      return p;
    };
    void probeTrash().then(setTrashMode);
    void startDedupPlan({ roots, games, homeDirFor, consoleOfDirName: res.consoleOfDirName, videoToleranceSec: tol });
  };

  const apply = async () => {
    const trash = trashMode ?? (await probeTrash());
    await startDedupApply(chosen, {
      ...(trash
        ? {
            trash: async (paths: string[]) => {
              const resp = await fetch('/api/native/romcheck/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths }),
              });
              return { ok: resp.ok };
            },
            pathOf,
          }
        : {}),
    });
    const after = getDedupRun();
    if (after.result) {
      onAddLog?.(`🧹 ${s('title')}: ${s('done', { ...after.result, bytes: formatBytes(after.result.bytes) })}`);
      if (after.result.removed > 0) onApplied?.();
    }
  };

  const describe = (i: DedupItem) =>
    i.reason === 'same'
      ? `${s('same')} ${i.keep.display}`
      : i.reason === 'video'
      ? `${formatDuration(i.file.duration)} · ${s('similar')} ${i.keep.display} (${formatDuration(i.keep.duration)})`
      : `${s('version')} ${i.keep.display}`;
  const toggleSkip = (i: DedupItem) =>
    setSkip((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const [tolBefore, tolAfter] = s('tol').split('{input}');

  return (
    <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3" data-testid="media-dedup">
      <h3 className="text-sm font-semibold flex items-center gap-1.5">
        <CopyX className="w-4 h-4 text-slate-500" />
        {s('title')}
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400">{s('intro')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate max-w-full">{s('scope', { where })}</span>
        <button
          type="button"
          onClick={() => {
            resetDedupRun();
            void buildPlan();
          }}
          disabled={busy}
          data-testid="media-dedup-plan"
          className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {st.phase === 'planning' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {s('plan')}
        </button>
        {busy && (
          <button
            type="button"
            onClick={stopDedupRun}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
          >
            {s('stop')}
          </button>
        )}
      </div>
      <label className="block text-xs" title={s('tolHint')}>
        {tolBefore}
        <input
          type="number"
          min={0}
          max={60}
          step={1}
          value={tol}
          disabled={busy}
          data-testid="media-dedup-video-tol"
          onChange={(e) => {
            const v = Math.max(0, Math.min(60, Number(e.target.value) || 0));
            setTol(v);
            try {
              localStorage.setItem(TOL_KEY, String(v));
            } catch {}
          }}
          className="mx-1 w-14 h-6 px-1 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
        />
        {tolAfter}
        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{s('tolHint')}</span>
      </label>
      {busy && (
        <p className="text-[11px] font-mono text-slate-500 truncate" data-testid="media-dedup-progress">
          {st.phase === 'applying'
            ? s('deleting', { done: st.done, total: st.total })
            : st.stage === 'compare'
            ? s('compare', { done: st.done, total: st.total })
            : s('walk', { done: st.done })}
          {st.current ? ` · ${st.current}` : ''}
        </p>
      )}
      {note && <p className="text-xs">{note}</p>}
      {plan && plan.items.length === 0 && <p className="text-xs">{s('none', { scanned: plan.scanned })}</p>}
      {plan && plan.items.length > 0 && (
        <>
          <p className="text-xs font-semibold" data-testid="media-dedup-summary">
            {s('sum', {
              scanned: plan.scanned,
              groups: plan.groups,
              same: counts.same,
              bytes: formatBytes(counts.sameBytes),
              version: counts.version,
              unknown: counts.unknown,
              video: counts.video,
              kept: plan.keptOutOfPlace,
            })}
          </p>
          <ul className="text-[11px] font-mono border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[35vh] overflow-y-auto">
            {plan.items.filter((i) => i.reason !== 'video').slice(0, LIST_LIMIT).map((i, k) => {
              const on = chosen.includes(i);
              return (
                <li key={k} className={'px-2 py-1 break-all ' + (on ? 'text-rose-700 dark:text-rose-400' : 'text-slate-400')}>
                  {on ? '✕ ' : '· '}
                  {i.file.display} — {describe(i)}
                </li>
              );
            })}
            {plan.items.length > LIST_LIMIT && <li className="px-2 py-1 text-slate-500">{s('more', { count: plan.items.length - LIST_LIMIT })}</li>}
          </ul>
          {counts.video > 0 && (
            <div className="space-y-1" data-testid="media-dedup-videos">
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={videos} onChange={(e) => setVideos(e.target.checked)} className="mt-0.5" />
                <span>
                  {s('optVideos', { count: counts.video })}
                  <span className="block text-slate-500 dark:text-slate-400">{s('optVideosHint')}</span>
                </span>
              </label>
              <ul className="text-[11px] font-mono border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[30vh] overflow-y-auto">
                {videoItems.slice(0, LIST_LIMIT).map((i, k) => {
                  const on = chosen.includes(i);
                  return (
                    <li key={k} className="px-2 py-1 break-all">
                      <label className={'flex items-start gap-2 cursor-pointer ' + (on ? 'text-rose-700 dark:text-rose-400' : 'text-slate-400')}>
                        <input
                          type="checkbox"
                          checked={!skip.has(i)}
                          disabled={!videos || (!i.known && !unknown)}
                          onChange={() => toggleSkip(i)}
                          className="mt-0.5"
                        />
                        <span>
                          {i.file.display} — {describe(i)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {counts.version > 0 && (
            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={versions} onChange={(e) => setVersions(e.target.checked)} className="mt-0.5" />
              <span>
                {s('optVersions', { count: counts.version })}
                <span className="block text-slate-500 dark:text-slate-400">{s('optVersionsHint')}</span>
              </span>
            </label>
          )}
          {counts.unknown > 0 && (
            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} className="mt-0.5" />
              <span>
                {s('optUnknown', { count: counts.unknown })}
                <span className="block text-slate-500 dark:text-slate-400">{s('optUnknownHint')}</span>
              </span>
            </label>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">{trashMode === false ? s('permanent') : s('trash')}</span>
            <button
              type="button"
              onClick={() => void apply()}
              disabled={busy || chosen.length === 0}
              data-testid="media-dedup-apply"
              className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {s('del', { count: chosen.length, bytes: formatBytes(chosenBytes) })}
            </button>
          </div>
        </>
      )}
      {st.phase === 'done' && st.result && (
        <p className="text-xs font-semibold" data-testid="media-dedup-result">
          {s('done', { ...st.result, bytes: formatBytes(st.result.bytes) })}
        </p>
      )}
      {st.phase === 'stopped' && <p className="text-xs">{s('stopped')}</p>}
      {st.phase === 'error' && <p className="text-xs text-rose-600">{s('error', { err: st.error })}</p>}
    </section>
  );
};
