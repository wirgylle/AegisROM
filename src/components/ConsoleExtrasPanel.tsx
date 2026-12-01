import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, HardDriveUpload, Loader2, Palette, Plus, Trash2, Wrench, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { SD_REPAIR_FIRMWARE_IDS, getSdFirmwareProfile, type SdRepairFirmwareId } from '../utils/sdLayout';
import { readThemeCache, writeThemeCache } from '../utils/storageLayout';
import { EXTRAS_CATALOG, biList, biText, extraDestFor, extrasForFirmware, type ExtraItem } from '../utils/extrasCatalog';
import {
  installExtraBytes,
  installKitTheme,
  kitEntryId,
  kitEntryUrl,
  kitFile,
  kitForget,
  kitStartFetch,
  kitStatus,
  kitThemeEntry,
  kitToolEntry,
  loadKit,
  saveKit,
  type KitEntry,
  type KitInstallResult,
  type KitStatus,
} from '../utils/extrasKit';
import { loadAppSettings, updateAppSettings } from '../utils/appSettings';
import { pctOf } from '../utils/portMasterInstall';
import { ThemeDownloadModal } from './ThemeDownloadModal';
import type { ThemeEntry } from '../utils/themeCatalog';

// Среда → «Темы и тулзы»: сначала собираем набор (темы, инструменты), он скачивается в кэш
// приложения, потом кнопка «Загрузить на флешку» раскладывает всё по папкам прошивки.
// Environment → "Themes & tools": build the kit (themes, tools), it is downloaded into the app
// cache, then "Copy to card" lays everything out into the firmware folders.

interface Props {
  onAddLog?: (msg: string) => void;
}

const PLATFORM_KEY = 'aegis.extrasMinuiPlatform';
const readPlatform = () => {
  try {
    return localStorage.getItem(PLATFORM_KEY) || '';
  } catch {
    return '';
  }
};

type UploadRow = { id: string; name: string; res?: KitInstallResult; err?: string };

export const ConsoleExtrasPanel: React.FC<Props> = ({ onAddLog }) => {
  const { t, tf, lang } = useI18n();
  const [fw, setFw] = useState<SdRepairFirmwareId>(() => loadAppSettings().sdFirmwareId as SdRepairFirmwareId);
  const [platform, setPlatform] = useState<string>(readPlatform);
  const [kit, setKit] = useState<KitEntry[]>(loadKit);
  const [status, setStatus] = useState<Record<string, KitStatus>>({});
  const [themesOpen, setThemesOpen] = useState(false);
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState(false);
  const [upload, setUpload] = useState<{ card: string; rows: UploadRow[] } | null>(null);
  const [error, setError] = useState('');
  const pollRef = useRef<number | null>(null);

  const profile = getSdFirmwareProfile(fw);
  const items = useMemo(() => extrasForFirmware(fw), [fw]);
  const themeGuides = items.filter((x) => x.category === 'themes');
  const tools = items.filter((x) => x.category !== 'themes');
  const fwKit = kit.filter((e) => e.firmware === fw);
  const otherKit = kit.length - fwKit.length;
  const needsPlatform = fw === 'minui';

  const changeFw = (next: SdRepairFirmwareId) => {
    setFw(next);
    setUpload(null);
    try {
      updateAppSettings({ sdFirmwareId: next });
    } catch {}
  };
  const changePlatform = (p: string) => {
    setPlatform(p);
    try {
      localStorage.setItem(PLATFORM_KEY, p);
    } catch {}
  };

  const updateKit = (fn: (prev: KitEntry[]) => KitEntry[]) =>
    setKit((prev) => {
      const next = fn(prev);
      saveKit(next);
      return next;
    });

  const refreshStatus = useCallback(async (entries: KitEntry[]) => {
    const keys = [...new Set(entries.map((e) => e.key))];
    const out: Record<string, KitStatus> = {};
    await Promise.all(
      keys.map(async (k) => {
        try {
          out[k] = await kitStatus(k);
        } catch (e) {
          out[k] = { state: 'error', error: String((e as Error)?.message || e) };
        }
      })
    );
    setStatus((prev) => ({ ...prev, ...out }));
    return out;
  }, []);

  useEffect(() => {
    void refreshStatus(kit);
    // Статусы при открытии; дальше их ведут скачивание и опрос. / On open; later the poll keeps them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Пока что-то качается, раз в полсекунды обновляем ход. / Poll while something downloads.
  const downloading = fwKit.some((e) => status[e.key]?.state === 'download');
  useEffect(() => {
    if (!downloading) return;
    pollRef.current = window.setInterval(() => void refreshStatus(fwKit.filter((e) => status[e.key]?.state === 'download')), 500);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [downloading, fwKit, status, refreshStatus]);

  const startDownload = async (e: KitEntry) => {
    const url = kitEntryUrl(e);
    if (!url) return;
    setStatus((p) => ({ ...p, [e.key]: { state: 'download', done: 0, total: -1 } }));
    try {
      const st = await kitStartFetch(e.key, url);
      setStatus((p) => ({ ...p, [e.key]: st }));
      setError('');
    } catch (err) {
      setStatus((p) => ({ ...p, [e.key]: { state: 'error', error: String((err as Error)?.message || err) } }));
    }
  };

  const addEntry = (e: KitEntry | null) => {
    if (!e) return;
    const id = kitEntryId(e);
    if (kit.some((x) => kitEntryId(x) === id)) return;
    updateKit((prev) => [...prev, e]);
    if (status[e.key]?.state !== 'done') void startDownload(e);
  };

  // Убирает пункты; файл из кэша удаляем, только если он больше никому в наборе не нужен.
  // Removes entries; a cached file is deleted only when no other kit entry needs it.
  const removeEntries = (list: KitEntry[]) => {
    const ids = new Set(list.map(kitEntryId));
    const rest = kit.filter((x) => !ids.has(kitEntryId(x)));
    updateKit(() => rest);
    for (const key of new Set(list.map((e) => e.key))) {
      if (rest.some((x) => x.key === key)) continue;
      void kitForget(key).catch(() => {});
      setStatus((p) => ({ ...p, [key]: { state: 'none' } }));
    }
  };
  const removeEntry = (e: KitEntry) => removeEntries([e]);

  const themeKit = {
    has: (x: ThemeEntry) => fwKit.some((e) => e.kind === 'theme' && e.theme.id === x.id),
    toggle: (x: ThemeEntry) => {
      const found = fwKit.find((e) => e.kind === 'theme' && e.theme.id === x.id);
      if (found) removeEntry(found);
      else addEntry(kitThemeEntry(x, fw));
    },
  };

  const entryName = (e: KitEntry) => (e.kind === 'theme' ? e.theme.name : EXTRAS_CATALOG.find((x) => x.id === e.itemId)?.name || e.itemId);
  const entryItem = (e: KitEntry) => (e.kind === 'tool' ? EXTRAS_CATALOG.find((x) => x.id === e.itemId) : undefined);

  const statusText = (s: KitStatus | undefined) => {
    if (!s || s.state === 'none') return t('extras.st.none');
    if (s.state === 'download') {
      const p = pctOf(s.done || 0, s.total || 0);
      return tf('extras.st.download', { pct: p >= 0 ? `${p}%` : `${((s.done || 0) / 1048576).toFixed(1)} MB` });
    }
    if (s.state === 'done') return tf('extras.st.done', { mb: ((s.total || s.done || 0) / 1048576).toFixed(2) });
    return tf('extras.st.error', { err: s.error || '?' });
  };

  const pending = fwKit.filter((e) => status[e.key]?.state !== 'done' && status[e.key]?.state !== 'download');
  const allDone = fwKit.length > 0 && fwKit.every((e) => status[e.key]?.state === 'done');

  const copyToCard = async () => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') {
      setError(t('extras.noPicker'));
      return;
    }
    let root: any;
    try {
      root = await win.showDirectoryPicker({ mode: 'readwrite' });
    } catch (e: any) {
      if (e?.name !== 'AbortError') setError(String(e?.message || e));
      return;
    }
    setUploading(true);
    setError('');
    const rows: UploadRow[] = fwKit.map((e) => ({ id: kitEntryId(e), name: entryName(e) }));
    setUpload({ card: root.name, rows: [...rows] });
    for (let i = 0; i < fwKit.length; i++) {
      const e = fwKit[i];
      try {
        // Темы: сначала из themes/ единой папки, скачанное кладётся туда же. / Themes: themes/ of the single folder first.
        const cached = e.kind === 'theme' ? await readThemeCache(e.key) : null;
        const bytes = cached || (await kitFile(e.key));
        if (e.kind === 'theme' && !cached) await writeThemeCache(e.key, e.theme.name, bytes);
        if (e.kind === 'theme') rows[i] = { ...rows[i], res: await installKitTheme(root, e.firmware, e.theme, bytes) };
        else {
          const item = entryItem(e);
          if (!item) throw new Error(`unknown tool: ${e.itemId}`);
          rows[i] = { ...rows[i], res: await installExtraBytes(root, item, e.firmware, e.platform, bytes) };
        }
      } catch (err) {
        rows[i] = { ...rows[i], err: String((err as Error)?.message || err) };
      }
      setUpload({ card: root.name, rows: [...rows] });
    }
    setUploading(false);
    const ok = rows.filter((r) => r.res?.status === 'installed').length;
    const skip = rows.filter((r) => r.res?.status === 'exists').length;
    onAddLog?.(tf('extras.log.done', { ok, skip, err: rows.length - ok - skip, card: root.name }));
  };

  const toolButton = (x: ExtraItem) => {
    if (!x.download || x.download.dest[fw] === undefined) return null;
    if (needsPlatform && x.platforms && !platform)
      return <span className="text-amber-700 dark:text-amber-400 font-semibold">{t('extras.needPlatform')}</span>;
    if (extraDestFor(x, fw, platform) === null)
      return <span className="text-slate-500">{tf('extras.noPlatform', { platform })}</span>;
    const entry = kitToolEntry(x, fw, platform);
    const inKit = entry && kit.some((e) => kitEntryId(e) === kitEntryId(entry));
    return inKit ? (
      <button
        type="button"
        onClick={() => entry && removeEntry(entry)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200"
      >
        <CheckCircle2 className="w-3.5 h-3.5" /> {t('extras.inKit')}
      </button>
    ) : (
      <button
        type="button"
        data-extra-add={x.id}
        onClick={() => addEntry(entry)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold bg-violet-600 text-white hover:bg-violet-700"
      >
        <Plus className="w-3.5 h-3.5" /> {t('extras.add')}
      </button>
    );
  };

  const card = (x: ExtraItem) => {
    const direct = Boolean(x.download && x.download.dest[fw] !== undefined);
    const open = openSteps[x.id];
    return (
      <div key={x.id} data-extra={x.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-1.5 bg-white dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-slate-900 dark:text-slate-100">{x.name}</div>
            <div className="text-slate-500 dark:text-slate-400">
              {x.author} · {t(`extras.cat.${x.category}`)}
            </div>
          </div>
          <a href={x.source} target="_blank" rel="noreferrer" title={t('extras.source')} className="text-slate-400 hover:text-slate-700 shrink-0">
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <p className="text-slate-700 dark:text-slate-300">{biText(x.desc, lang)}</p>
        {x.warn && <p className="text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg px-2 py-1">{biText(x.warn, lang)}</p>}
        {open && (
          <ol className="list-decimal pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
            {biList(x.steps, lang).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        )}
        <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
          {toolButton(x)}
          <button
            type="button"
            onClick={() => setOpenSteps((p) => ({ ...p, [x.id]: !p[x.id] }))}
            className="px-2 py-1 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {open ? t('extras.hide') : t(direct ? 'extras.how' : 'extras.manual')}
          </button>
        </div>
      </div>
    );
  };

  const themeCount = fwKit.filter((e) => e.kind === 'theme').length;

  return (
    <div className="space-y-4 text-xs" data-panel="extras">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('extras.title')}</h3>
        <p className="text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl">{t('extras.subtitle')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5">
          <span className="text-slate-600 dark:text-slate-300 font-semibold">{t('extras.firmware')}</span>
          <select
            value={fw}
            onChange={(e) => changeFw(e.target.value as SdRepairFirmwareId)}
            className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 font-semibold max-w-[80vw]"
          >
            {SD_REPAIR_FIRMWARE_IDS.map((id) => (
              <option key={id} value={id}>
                {t(`tools.sd.fw.${id}`)}
              </option>
            ))}
          </select>
        </label>
        {needsPlatform && (
          <label className="flex items-center gap-1.5">
            <span className="text-slate-600 dark:text-slate-300 font-semibold">{t('extras.platform')}</span>
            <select
              value={platform}
              onChange={(e) => changePlatform(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 font-mono"
            >
              <option value="">{t('extras.platformPick')}</option>
              {['miyoomini', 'my282', 'my355', 'rg35xxplus', 'tg5040', 'tg5050'].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px] items-start">
        <div className="space-y-4 min-w-0">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/60 dark:bg-slate-900/60">
            <div className="flex items-center gap-2 mb-2">
              <Palette className="w-4 h-4 text-violet-500" />
              <h4 className="font-bold text-slate-900 dark:text-slate-100">{t('extras.themes')}</h4>
            </div>
            {profile.themes ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-extra-themes
                  onClick={() => setThemesOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold bg-violet-600 text-white hover:bg-violet-700"
                >
                  <Palette className="w-3.5 h-3.5" /> {t('extras.themesPick')}
                </button>
                <span className="text-slate-600 dark:text-slate-300">
                  {t(`themes.title.${profile.themes.catalog}`)} · {tf('extras.themesInKit', { count: themeCount })}
                </span>
              </div>
            ) : themeGuides.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">{themeGuides.map(card)}</div>
            ) : (
              <p className="text-slate-500">{t('extras.themesNone')}</p>
            )}
          </section>

          <section>
            <div className="flex items-center gap-2 mb-2">
              <Wrench className="w-4 h-4 text-blue-500" />
              <h4 className="font-bold text-slate-900 dark:text-slate-100">{t('extras.toolsTitle')}</h4>
            </div>
            {tools.length === 0 ? (
              <p className="text-slate-500">{t('extras.toolsNone')}</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{tools.map(card)}</div>
            )}
          </section>
        </div>

        <aside className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900 lg:sticky lg:top-2 space-y-2" data-extras-kit>
          <h4 className="font-bold text-slate-900 dark:text-slate-100">{tf('extras.kit', { fw: t(`tools.sd.fw.${fw}`) })}</h4>
          {fwKit.length === 0 ? (
            <p className="text-slate-500">{t('extras.kitEmpty')}</p>
          ) : (
            <ul className="space-y-1.5">
              {fwKit.map((e) => {
                const s = status[e.key];
                return (
                  <li key={kitEntryId(e)} className="flex items-start gap-2">
                    {s?.state === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : s?.state === 'download' ? (
                      <Loader2 className="w-3.5 h-3.5 text-violet-600 animate-spin shrink-0 mt-0.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {entryName(e)}
                        {e.kind === 'tool' && e.platform ? <span className="font-mono text-slate-500"> · {e.platform}</span> : null}
                      </div>
                      <div className={s?.state === 'error' ? 'text-rose-700 dark:text-rose-400 break-words' : 'text-slate-500'}>{statusText(s)}</div>
                    </div>
                    <button type="button" onClick={() => removeEntry(e)} title={t('extras.remove')} className="text-slate-400 hover:text-rose-600 shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {otherKit > 0 && <p className="text-slate-500">{tf('extras.kitOther', { count: otherKit })}</p>}
          {error && <p className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300">{error}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {pending.length > 0 && (
              <button
                type="button"
                onClick={() => pending.forEach((e) => void startDownload(e))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold border border-violet-300 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40"
              >
                <Download className="w-3.5 h-3.5" /> {t('extras.downloadAll')}
              </button>
            )}
            <button
              type="button"
              data-extras-upload
              disabled={!allDone || uploading}
              title={allDone ? '' : t('extras.uploadNeedDownload')}
              onClick={() => void copyToCard()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDriveUpload className="w-3.5 h-3.5" />} {t('extras.upload')}
            </button>
            {fwKit.length > 0 && !uploading && (
              <button
                type="button"
                onClick={() => removeEntries(fwKit)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg font-semibold text-slate-500 hover:text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" /> {t('extras.clear')}
              </button>
            )}
          </div>
          <p className="text-slate-500">{tf('extras.uploadHint', { hint: t(profile.rootKey) })}</p>
          {upload && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1" data-extras-result>
              <div className="font-bold text-slate-900 dark:text-slate-100">
                {uploading ? tf('extras.uploading', { card: upload.card }) : tf('extras.res.title', { card: upload.card })}
              </div>
              {upload.rows.map((r) => (
                <div key={r.id} className={r.err ? 'text-rose-700 dark:text-rose-400 break-words' : r.res?.status === 'exists' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}>
                  <span className="font-semibold">{r.name}:</span>{' '}
                  {r.err
                    ? tf('extras.res.error', { err: r.err })
                    : r.res
                      ? r.res.status === 'installed'
                        ? tf('extras.res.installed', { where: r.res.where, files: r.res.files })
                        : tf('extras.res.exists', { where: r.res.where })
                      : '…'}
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {themesOpen && profile.themes && (
        <ThemeDownloadModal catalog={profile.themes.catalog} themesPath={profile.themes.dir} kit={themeKit} onClose={() => setThemesOpen(false)} />
      )}
    </div>
  );
};
