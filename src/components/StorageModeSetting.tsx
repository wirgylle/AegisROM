import React, { useState } from 'react';
import { CircleAlert, Folder, FolderOpen, FolderTree, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { APP_SETTINGS_CHOICES, DEFAULT_APP_SETTINGS, type CatalogMode, type StorageModeSetting as StorageMode } from '../utils/appSettings';
import { ensureStorageLayout, LAYOUT_DIR_IDS, type ActiveStorageLayout } from '../utils/storageLayout';
import { effectiveCatalogMode } from '../utils/catalogLayout';

// Выбор режима хранения: «Отдельные папки» или «Единая папка» с созданием структуры.
// Используется в «Настройки → Хранение» и в мастере первоначальной настройки.
// Storage mode picker: "Separate folders" or "Single folder" with structure creation.
// Used in Settings → Storage and in the first-run setup wizard.

interface StorageModeSettingProps {
  mode: StorageMode;
  onModeChange: (mode: StorageMode) => void;
  catalogMode: CatalogMode;
  onCatalogModeChange: (mode: CatalogMode) => void;
  layout: ActiveStorageLayout | null;
  onLayoutChange: (layout: ActiveStorageLayout | null) => void;
  /** Показывать список «что где лежит». / Show the "what goes where" list. */
  showDirs?: boolean;
  /** Только карточки режима (шаг мастера). / Mode cards only (wizard step). */
  modeOnly?: boolean;
  /** Без карточек режима (шаг мастера «Корневая папка»). / Without mode cards (wizard "Root folder" step). */
  hideModeCards?: boolean;
  /** Пометка «Рекомендуется» у режима по умолчанию (мастер). / "Recommended" badge on the default mode (wizard). */
  showRecommended?: boolean;
  /** Кнопка «Использовать мою папку с ромами» (мастер, шаг корневой папки). / "Use my ROM folder" button (wizard root step). */
  onUseOwnFolder?: () => void;
}

const selectCls =
  'w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer';

export function catalogModeLabelKey(v: CatalogMode): string {
  return v === 'gen_then_console'
    ? 'tools.lib.catalogMode.organized'
    : v === 'r36s_gen_direct'
    ? 'tools.lib.catalogMode.genDirect'
    : 'tools.lib.catalogMode.flat';
}

export function StorageModeSetting({
  mode,
  onModeChange,
  catalogMode,
  onCatalogModeChange,
  layout,
  onLayoutChange,
  showDirs = true,
  modeOnly = false,
  hideModeCards = false,
  showRecommended = false,
  onUseOwnFolder,
}: StorageModeSettingProps) {
  const { t, tf } = useI18n();
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const fsSupported = typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';

  const pickRoot = async () => {
    if (!fsSupported) return;
    setError('');
    setInfo('');
    let root: any;
    try {
      root = await (window as any).showDirectoryPicker({ mode: 'readwrite', id: 'aegis-root' });
    } catch (err: any) {
      if (err?.name !== 'AbortError') setError(tf('storage.error', { err: String(err?.message || err) }));
      return;
    }
    setBusy(true);
    try {
      const { layout: next, created } = await ensureStorageLayout(root, catalogMode);
      onLayoutChange(next);
      setInfo(created.length ? tf('storage.created', { list: created.join(', ') }) : t('storage.createdNone'));
    } catch (err: any) {
      setError(tf('storage.error', { err: String(err?.message || err) }));
    } finally {
      setBusy(false);
    }
  };

  const card = (id: StorageMode, title: string, desc: string, icon: React.ReactNode) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === id}
      onClick={() => onModeChange(id)}
      className={`text-left w-full rounded-xl border p-3 flex gap-3 cursor-pointer transition ${
        mode === id
          ? 'border-accent bg-accent-soft dark:bg-accent-soft-dark'
          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      <span className="shrink-0 mt-0.5 text-accent dark:text-accent-dark">{icon}</span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
          {title}
          {showRecommended && id === DEFAULT_APP_SETTINGS.storageMode && (
            <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wide">
              {t('storage.recommended')}
            </span>
          )}
        </span>
        <span className="block text-xs text-slate-600 dark:text-slate-400 mt-0.5">{desc}</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-3">
      {!hideModeCards && (
        <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label={t('storage.mode')}>
          {card('separate', t('storage.mode.separate'), t('storage.mode.separateDesc'), <Folder className="w-5 h-5" />)}
          {card('unified', t('storage.mode.unified'), t('storage.mode.unifiedDesc'), <FolderTree className="w-5 h-5" />)}
        </div>
      )}

      {mode === 'unified' && !modeOnly && (
        <div className="space-y-3">
          <div>
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">{t('storage.root')}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={pickRoot}
                disabled={busy || !fsSupported}
                className={`h-9 px-3 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition disabled:opacity-50 ${
                  layout
                    ? 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    : 'bg-accent hover:bg-accent-hover text-white'
                }`}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderOpen className="w-4 h-4" />}
                {layout ? t('storage.root.change') : `${t('storage.root.pick')} · ${t('storage.create')}`}
              </button>
              <span className="min-w-0 max-w-full truncate text-sm font-mono text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-md px-2 py-1">
                {layout ? tf('storage.root.selected', { name: layout.root.name }) : t('storage.root.none')}
              </span>
            </div>
            {info && <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400">{info}</p>}
            {error && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex gap-2">
                <CircleAlert className="w-4 h-4 shrink-0" />
                {error}
              </p>
            )}
            {!layout && !error && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">{t('storage.needRoot')}</p>
            )}
            <p className="mt-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">{t('storage.safeNote')}</p>
            {onUseOwnFolder && !layout && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onUseOwnFolder}
                  className="h-9 px-3 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Folder className="w-4 h-4" />
                  {t('storage.useOwn')}
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{t('storage.useOwnDesc')}</span>
              </div>
            )}
          </div>

          <label className="block">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">{t('storage.naming')}</span>
            {/* В единой папке «Organized → …» совпадает с «Поколение → …»: один пункт. /
                In single-folder mode "Organized → …" equals "Generation → …": one entry. */}
            <select
              value={effectiveCatalogMode(catalogMode, true)}
              onChange={(e) => onCatalogModeChange(e.target.value as CatalogMode)}
              className={selectCls}
            >
              {APP_SETTINGS_CHOICES.catalogMode.filter((v) => v !== 'gen_then_console').map((v) => (
                <option key={v} value={v}>
                  {t(catalogModeLabelKey(v))}
                </option>
              ))}
            </select>
            <span className="block mt-1 text-[11px] text-slate-500 dark:text-slate-400">{t('storage.naming.hint')}</span>
          </label>

          {showDirs && (
            <div>
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">{t('storage.dirs.title')}</span>
              <dl className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {LAYOUT_DIR_IDS.map((id) => (
                  <div key={id} className="flex gap-3 px-3 py-1.5 text-xs">
                    <dt className="w-14 shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">{id}/</dt>
                    <dd className="min-w-0 text-slate-600 dark:text-slate-300">{t(`storage.dir.${id}`)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('storage.migrate.hint')}</p>
        </div>
      )}
    </div>
  );
}
