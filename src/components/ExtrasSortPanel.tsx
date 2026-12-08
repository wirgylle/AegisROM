import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Loader2, Play, Square } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { checkOrRequestHandlePermission, loadDirectoryHandleRecord } from '../utils/persistentHandles';
import { formatBytes, type CarryCategory } from '../utils/sourceInventory';
import type { ExistingFilePolicy } from '../utils/setupCarry';
import type { ExtrasDest, ExtrasItem, ExtrasRom } from '../utils/extrasSort';
import {
  isExtrasBusy,
  resetExtrasRun,
  startExtrasApply,
  startExtrasPlan,
  stopExtrasRun,
  useExtrasRun,
} from '../utils/extrasSortRun';
import { LOCAL_MEDIA_HANDLE_KEY } from './ScrapeSourcesPanel';

// «Разбор доп. файлов»: выбрать любую папку (старая база, Skraper, ES-DE), увидеть, что в ней
// (виды, количество, размер), к каким ромам библиотеки привязано, что без пары, и разложить
// выбранное по схеме библиотеки. Ничего не пишется до «Применить».
// "Extras sort": pick any folder, see what is in it, what ties to which library ROM and what has
// no match, and put the chosen kinds into the library layout. Nothing is written before Apply.

export interface ExtrasSortHost {
  /** Ромы библиотеки (из базы без скана, если сеанс пуст). / Library ROMs. */
  getRoms: () => Promise<ExtrasRom[]>;
  dest: ExtrasDest;
  isRomFile: (name: string) => boolean;
  hasService: (kind: 'bios' | 'themes' | 'emuls') => boolean;
  /** Куда пишется медиа (полный путь media/ библиотеки). / Where media goes (library media/ path). */
  mediaRoot?: () => string;
}

// Строки здесь, а не в общих словарях, чтобы не конфликтовать с параллельными ветками.
// Strings live here, not in the shared dictionaries, to avoid conflicts with parallel branches.
const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    intro:
      'Pick any folder with files that belong to your ROMs: an old library, a Skraper or ES-DE folder. AegisROM sorts every file by kind (covers, screenshots, logos, fan art, videos, maps, manuals, saves, cheats, patches, hacks, BIOS, themes…), ties it to a library ROM by gamelist.xml, file name and title (the console comes from the folder names) and shows where it goes. Nothing is written until you press Apply.',
    pick: 'Choose folder…',
    scraperDir: 'Scraper folder: {name}',
    source: 'Source: {name}',
    plan: 'Analyse',
    planning: 'Looking through the folder… {done} files',
    checking: 'Checking what is already in the library… {done} of {total}',
    applying: 'Writing… {done} of {total}',
    stop: 'Stop',
    noLib: 'The library is empty: open the library or scan it first, so files can be tied to ROMs.',
    total: 'Found {files} files, {size}.',
    colKind: 'Kind',
    colFiles: 'Files',
    colPlace: 'To library',
    colSame: 'Already there',
    colDiffer: 'Different file there',
    noTarget: 'stays',
    stayCount: '{count} stay',
    policy: 'If a different file with that name is already there:',
    'p.keep_old': 'keep the old one',
    'p.replace': 'replace',
    'p.keep_both': 'keep both',
    mode: 'Mode:',
    copy: 'Copy',
    move: 'Move (delete from the source after writing)',
    apply: 'Apply ({count})',
    tabPlace: 'Where files go ({count})',
    tabMiss: 'Without a match ({count})',
    more: '…and {count} more',
    done: 'Done: copied {copied}, already the same {same}, replaced {replaced}, kept old {kept}, both kept {both}, removed from the source {removed}, failed {failed}.',
    written: 'Written {size} into {dirs} folders:',
    mediaRoot: 'Media goes to: {path}',
    nothingWritten: 'Nothing was written: the files are already there or the old ones were kept.',
    outsideNote: '{count} files not written: their ROM is outside the library roms/ folder (media goes only to media/).',
    'miss.outside': 'the ROM is outside the library roms/ folder',
    stopped: 'Stopped. What was already written stays.',
    error: 'Error: {err}',
    'by.gamelist': 'gamelist.xml',
    'by.name': 'file name',
    'by.title': 'title',
    'by.folder': 'console folder',
    'miss.no-rom': 'no such ROM in the library',
    'miss.ambiguous': 'several consoles have this game, the folder does not say which',
    'miss.no-console': 'console unknown',
    'miss.no-layout': 'needs the Single folder storage mode (bios/, themes/, emuls/)',
    'miss.rom-file': 'a ROM: add it with “Sort the buffer”',
    'miss.unknown': 'unknown file kind',
    'base.media': 'media',
    'base.romdir': 'next to the ROM',
    'base.console': 'console folder',
    'base.bios': 'bios',
    'base.themes': 'themes',
    'base.emuls': 'emuls',
    'st.same': 'already there',
    'st.differ': 'different file there',
    log: '🧩 Extras sort from «{name}»: {text}',
  },
  ru: {
    intro:
      'Выберите любую папку с файлами к вашим ромам: старую базу, папку Skraper или ES-DE. AegisROM разложит каждый файл по видам (обложки, скриншоты, логотипы, фоны, видео, карты, мануалы, сейвы, читы, патчи, хаки, BIOS, темы…), привяжет к рому библиотеки по gamelist.xml, имени файла и названию (консоль — по именам папок) и покажет, куда он ляжет. Пока не нажата «Применить», ничего не пишется.',
    pick: 'Выбрать папку…',
    scraperDir: 'Папка скраппера: {name}',
    source: 'Источник: {name}',
    plan: 'Разобрать',
    planning: 'Просматриваю папку… файлов: {done}',
    checking: 'Сверяю с библиотекой… {done} из {total}',
    applying: 'Записываю… {done} из {total}',
    stop: 'Остановить',
    noLib: 'Библиотека пуста: откройте или отсканируйте её, чтобы было к чему привязывать файлы.',
    total: 'Найдено файлов: {files}, {size}.',
    colKind: 'Вид',
    colFiles: 'Файлов',
    colPlace: 'В библиотеку',
    colSame: 'Уже на месте',
    colDiffer: 'Там другой файл',
    noTarget: 'остаются',
    stayCount: 'остаются {count}',
    policy: 'Если там уже лежит другой файл с тем же именем:',
    'p.keep_old': 'оставить старый',
    'p.replace': 'заменить',
    'p.keep_both': 'оставить оба',
    mode: 'Режим:',
    copy: 'Копировать',
    move: 'Перенести (удалить из источника после записи)',
    apply: 'Применить ({count})',
    tabPlace: 'Куда ляжет ({count})',
    tabMiss: 'Без пары ({count})',
    more: '…и ещё {count}',
    done: 'Готово: скопировано {copied}, уже такие же {same}, заменено {replaced}, оставлено старых {kept}, оба оставлены {both}, удалено из источника {removed}, ошибок {failed}.',
    written: 'Записано {size} в {dirs} папок:',
    mediaRoot: 'Медиа пишется в: {path}',
    nothingWritten: 'Ничего не записано: файлы уже на месте или оставлены старые.',
    outsideNote: '{count} файлов не записано: их ром лежит вне папки roms/ библиотеки (медиа пишется только в media/).',
    'miss.outside': 'ром лежит вне папки roms/ библиотеки',
    stopped: 'Остановлено. Уже записанное остаётся.',
    error: 'Ошибка: {err}',
    'by.gamelist': 'gamelist.xml',
    'by.name': 'имя файла',
    'by.title': 'название',
    'by.folder': 'папка консоли',
    'miss.no-rom': 'такого рома нет в библиотеке',
    'miss.ambiguous': 'игра есть на нескольких консолях, по папке не понять, на какой',
    'miss.no-console': 'консоль не понятна',
    'miss.no-layout': 'нужен режим «Единая папка» (bios/, themes/, emuls/)',
    'miss.rom-file': 'это ром: добавьте его через «Разбор буфера»',
    'miss.unknown': 'неизвестный вид файла',
    'base.media': 'медиа',
    'base.romdir': 'рядом с ромом',
    'base.console': 'папка консоли',
    'base.bios': 'bios',
    'base.themes': 'themes',
    'base.emuls': 'emuls',
    'st.same': 'уже на месте',
    'st.differ': 'там другой файл',
    log: '🧩 Разбор доп. файлов из «{name}»: {text}',
  },
};

const LIST_LIMIT = 300;
const POLICIES: ExistingFilePolicy[] = ['keep_old', 'replace', 'keep_both'];

export const ExtrasSortPanel: React.FC<{
  host: ExtrasSortHost | null;
  onAddLog?: (msg: string) => void;
  onApplied?: () => void;
}> = ({ host, onAddLog, onApplied }) => {
  const { t, lang } = useI18n();
  const ru = lang === 'ru';
  const dict = STR[ru ? 'ru' : 'en'];
  const s = (key: string, vars: Record<string, string | number> = {}) =>
    (dict[key] || STR.en[key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  const size = (b: number) => formatBytes(b, ru ? 'ru' : 'en');

  const st = useExtrasRun();
  const busy = isExtrasBusy(st);
  const plan = st.plan;
  const [source, setSource] = useState<any>(null);
  const [scraperDir, setScraperDir] = useState<{ handle: any; name: string } | null>(null);
  const [sel, setSel] = useState<Set<CarryCategory>>(new Set());
  const [policy, setPolicy] = useState<ExistingFilePolicy>('keep_old');
  const [move, setMove] = useState(false);
  const [tab, setTab] = useState<'place' | 'miss'>('place');
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    void loadDirectoryHandleRecord(LOCAL_MEDIA_HANDLE_KEY).then((rec) => {
      if (alive && rec?.handle) setScraperDir({ handle: rec.handle, name: rec.libraryPathHint || rec.folderName || rec.handle.name });
    });
    return () => {
      alive = false;
    };
  }, []);

  // По умолчанию отмечено всё, что можно разложить. / Everything placeable is ticked by default.
  useEffect(() => {
    if (plan) setSel(new Set(plan.stats.filter((x) => x.placeable > 0).map((x) => x.id)));
  }, [plan]);

  const pick = async () => {
    try {
      const h = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      setSource(h);
      resetExtrasRun();
      setNote('');
    } catch {}
  };
  const useScraperDir = async () => {
    if (!scraperDir) return;
    if ((await checkOrRequestHandlePermission(scraperDir.handle, 'readwrite', true)) !== 'granted') return;
    setSource(scraperDir.handle);
    resetExtrasRun();
  };

  const analyse = async () => {
    setNote('');
    if (!host || !source) return;
    const roms = await host.getRoms();
    if (roms.length === 0) {
      setNote(s('noLib'));
      return;
    }
    void startExtrasPlan(source, { roms, isRomFile: host.isRomFile, hasService: host.hasService }, host.dest);
  };

  const todo = useMemo(
    () => (plan ? plan.items.filter((i) => i.target && sel.has(i.category) && i.state !== 'same') : []),
    [plan, sel]
  );
  const placeCount = plan ? plan.items.filter((i) => i.target && sel.has(i.category)).length : 0;

  const apply = () => {
    void startExtrasApply({ categories: sel, policy, move }).then((r) => {
      if (!r) return;
      onAddLog?.(
        s('log', {
          name: st.sourceName,
          text: s('done', { copied: r.copied, same: r.same, replaced: r.replaced, kept: r.keptOld, both: r.keptBoth, removed: r.removed, failed: r.failed + r.unplaced.length }),
        })
      );
      // Куда легли файлы — полный путь каждой папки. / Where the files went: each folder's full path.
      for (const d of r.dests.slice(0, 50)) onAddLog?.(`   → ${d.path} (${d.files}, ${size(d.bytes)})`);
      if (r.outside) onAddLog?.(`   ${s('outsideNote', { count: r.outside })}`);
      for (const e of r.errors) onAddLog?.(`   ⚠ ${e}`);
      onApplied?.();
    });
  };

  const placed = plan ? plan.items.filter((i) => i.target) : [];
  const missed = plan ? plan.items.filter((i) => !i.target) : [];
  const list: ExtrasItem[] = tab === 'place' ? placed.filter((i) => sel.has(i.category)) : missed;
  const describe = (i: ExtrasItem) => {
    if (!i.target) return s(`miss.${i.miss || 'unknown'}`);
    const tg = i.target;
    const where = `${s(`base.${tg.base}`)}${i.consoleCode && tg.base !== 'bios' && tg.base !== 'themes' && tg.base !== 'emuls' ? ` ${i.consoleCode}` : ''}`;
    const path = i.destPath || [...tg.segs, tg.name].join('/');
    const by = i.matchBy ? ` · ${s(`by.${i.matchBy}`)}` : '';
    const stt = i.state === 'same' || i.state === 'differ' ? ` · ${s(`st.${i.state}`)}` : '';
    return `${where}: ${path}${by}${stt}`;
  };

  const resultText =
    st.phase === 'done' && st.result
      ? s('done', {
          copied: st.result.copied,
          same: st.result.same,
          replaced: st.result.replaced,
          kept: st.result.keptOld,
          both: st.result.keptBoth,
          removed: st.result.removed,
          failed: st.result.failed + st.result.unplaced.length,
        })
      : st.phase === 'stopped'
      ? s('stopped')
      : st.phase === 'error'
      ? s('error', { err: st.error })
      : '';
  const canPick = typeof (window as any).showDirectoryPicker === 'function';
  const srcName = source?.name || st.sourceName;

  return (
    <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200" data-testid="extras-sort">
      <p className="text-xs text-slate-500 dark:text-slate-400">{s('intro')}</p>
      {!host && <p className="text-xs text-amber-600">{s('noLib')}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {canPick && (
          <button
            type="button"
            onClick={() => void pick()}
            disabled={busy}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {s('pick')}
          </button>
        )}
        {scraperDir && (
          <button
            type="button"
            onClick={() => void useScraperDir()}
            disabled={busy}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50 max-w-full truncate"
          >
            📁 {s('scraperDir', { name: scraperDir.name })}
          </button>
        )}
        <button
          type="button"
          onClick={() => void analyse()}
          disabled={busy || !source || !host}
          data-testid="extras-plan"
          className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {st.phase === 'planning' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          {s('plan')}
        </button>
      </div>
      {srcName && <div className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate">{s('source', { name: srcName })}</div>}
      {host?.mediaRoot?.() && (
        <div className="text-xs font-mono text-slate-600 dark:text-slate-300 break-all" data-testid="extras-media-root">
          {s('mediaRoot', { path: host.mediaRoot() })}
        </div>
      )}
      {note && <p className="text-xs text-amber-600">{note}</p>}

      {busy && (
        <div className="flex items-center justify-between gap-2 text-xs" data-testid="extras-progress">
          <span className="min-w-0 truncate">
            <Loader2 className="inline w-3.5 h-3.5 mr-1 animate-spin" />
            {st.phase === 'applying'
              ? s('applying', { done: st.done, total: st.total })
              : st.total > 0
              ? s('checking', { done: st.done, total: st.total })
              : s('planning', { done: st.done })}
            {st.current && <span className="ml-1 text-slate-400 font-mono">{st.current}</span>}
          </span>
          <button
            type="button"
            onClick={stopExtrasRun}
            className="h-7 px-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Square className="w-3 h-3" />
            {s('stop')}
          </button>
        </div>
      )}
      {resultText && (
        <p className={'text-xs ' + (st.phase === 'error' ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400')} data-testid="extras-result">
          {resultText}
        </p>
      )}
      {(st.phase === 'done' || st.phase === 'stopped') && st.result && (
        <div className="text-xs space-y-1" data-testid="extras-dests">
          <p className="font-semibold">
            {st.result.dests.length
              ? s('written', { size: size(st.result.bytes), dirs: st.result.dests.length })
              : s('nothingWritten')}
          </p>
          {st.result.dests.length > 0 && (
            <ul className="max-h-40 overflow-y-auto space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {st.result.dests.slice(0, 200).map((d) => (
                <li key={d.path} className="break-all">
                  {d.path} <span className="text-slate-400">— {d.files}, {size(d.bytes)}</span>
                </li>
              ))}
            </ul>
          )}
          {st.result.outside > 0 && <p className="text-amber-600">{s('outsideNote', { count: st.result.outside })}</p>}
          {st.result.errors.map((e) => (
            <p key={e} className="text-rose-600 break-all">⚠ {e}</p>
          ))}
        </div>
      )}

      {plan && (
        <>
          <p className="text-xs font-semibold">{s('total', { files: plan.files, size: size(plan.bytes) })}</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs" data-testid="extras-table">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="px-2 py-1.5 text-left font-semibold">{s('colKind')}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{s('colFiles')}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{s('colPlace')}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{s('colSame')}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{s('colDiffer')}</th>
                </tr>
              </thead>
              <tbody>
                {plan.stats.map((x) => (
                  <tr key={x.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-2 py-1.5">
                      <label className={'flex items-center gap-2 ' + (x.placeable ? 'cursor-pointer' : 'opacity-60')}>
                        <input
                          type="checkbox"
                          disabled={!x.placeable || busy}
                          checked={sel.has(x.id)}
                          onChange={() =>
                            setSel((prev) => {
                              const next = new Set(prev);
                              if (next.has(x.id)) next.delete(x.id);
                              else next.add(x.id);
                              return next;
                            })
                          }
                        />
                        {t(`carry.cat.${x.id}`)}
                      </label>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {x.count} · {size(x.bytes)}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {x.placeable || s('noTarget')}
                      {x.placeable < x.count && (
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-sans whitespace-normal" data-testid={`extras-miss-${x.id}`}>
                          {x.placeable > 0 && s('stayCount', { count: x.count - x.placeable }) + ': '}
                          {Object.entries(x.missBy)
                            .sort((a, b) => (b[1] || 0) - (a[1] || 0))
                            .map(([why, n]) => `${s(`miss.${why}`)} — ${n}`)
                            .join('; ')}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{x.same || ''}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{x.differ || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold">{s('policy')}</span>
              {POLICIES.map((p) => (
                <label key={p} className="flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="extras-policy" checked={policy === p} onChange={() => setPolicy(p)} disabled={busy} />
                  {s(`p.${p}`)}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold">{s('mode')}</span>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" name="extras-mode" checked={!move} onChange={() => setMove(false)} disabled={busy} />
                {s('copy')}
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" name="extras-mode" checked={move} onChange={() => setMove(true)} disabled={busy} />
                {s('move')}
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={apply}
            disabled={busy || placeCount === 0 || (todo.length === 0 && !move)}
            data-testid="extras-apply"
            className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {s('apply', { count: move ? placeCount : todo.length })}
          </button>

          <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800 text-xs">
            {(['place', 'miss'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={
                  'px-3 py-1.5 -mb-px border-b-2 cursor-pointer ' +
                  (tab === id ? 'border-accent font-semibold text-slate-800 dark:text-slate-100' : 'border-transparent text-slate-500')
                }
              >
                {id === 'place'
                  ? s('tabPlace', { count: placed.filter((i) => sel.has(i.category)).length })
                  : s('tabMiss', { count: missed.length })}
              </button>
            ))}
          </div>
          <ul className="max-h-72 overflow-y-auto space-y-1 text-[11px] font-mono" data-testid="extras-list">
            {list.slice(0, LIST_LIMIT).map((i) => (
              <li key={i.rel} className="break-all">
                <span className="text-slate-700 dark:text-slate-200">{i.rel}</span>
                <span className="text-slate-400"> → </span>
                <span className={i.target ? (i.state === 'differ' ? 'text-amber-600' : 'text-slate-500') : 'text-rose-500'}>{describe(i)}</span>
              </li>
            ))}
            {list.length > LIST_LIMIT && <li className="text-slate-400">{s('more', { count: list.length - LIST_LIMIT })}</li>}
          </ul>
        </>
      )}
    </div>
  );
};
