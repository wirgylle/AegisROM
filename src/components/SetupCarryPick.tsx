import React, { useMemo, useState } from 'react';
import { useI18n } from '../i18n/translations';
import {
  CARRY_PRESETS,
  formatBytes,
  presetCategories,
  type CarryCategory,
  type CarryPreset,
  type CarryRow,
} from '../utils/sourceInventory';

/**
 * Мастер: «Что перенести в новую базу». Список всего, что нашлось в папке-источнике, с количеством
 * и размером, галочки и готовые наборы. Ромы переносятся всегда.
 * Setup wizard: "What to carry into the new library". Everything found in the source folder with
 * count and size, checkboxes and presets. ROMs are always carried.
 */
export interface CarryPickState {
  rows: CarryRow[];
  /** «Единая папка»: есть bios/, themes/, emuls/. / Single folder: bios/, themes/, emuls/ exist. */
  unified: boolean;
  source: string;
  files: number;
  bytes: number;
}

const SERVICE: ReadonlySet<CarryCategory> = new Set(['bios', 'themes', 'emuls']);

export const SetupCarryPick: React.FC<{
  pick: CarryPickState;
  onAnswer: (sel: CarryCategory[]) => void;
}> = ({ pick, onAnswer }) => {
  const { t, tf, lang } = useI18n();
  const sizeLang = lang === 'ru' ? 'ru' : 'en';
  // Строка недоступна: «прочее» (непонятно куда класть) и служебные папки без «Единой папки».
  // A row is unavailable: "other" (no place for it) and service folders outside the single folder.
  const blocked = (id: CarryCategory): string | null => {
    if (id === 'other') return t('carry.otherNote');
    if (SERVICE.has(id) && !pick.unified) return t('carry.needUnified');
    return null;
  };
  const available = useMemo(
    () => pick.rows.filter((r) => !blocked(r.id)).map((r) => r.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pick]
  );
  const [sel, setSel] = useState<Set<CarryCategory>>(() => presetCategories('all', available));
  const activePreset = CARRY_PRESETS.find((p) => {
    const want = presetCategories(p, available);
    return want.size === sel.size && [...want].every((c) => sel.has(c));
  });
  const toggle = (id: CarryCategory) =>
    setSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      next.add('roms');
      return next;
    });
  const chosen = pick.rows.filter((r) => sel.has(r.id));
  const chosenBytes = chosen.reduce((n, r) => n + r.bytes, 0);
  const chosenFiles = chosen.reduce((n, r) => n + r.count, 0);

  return (
    <div
      className="mt-3 rounded-xl border border-accent/40 dark:border-accent-dark/40 bg-slate-50 dark:bg-slate-800/60 p-3"
      role="dialog"
      aria-label={t('carry.title')}
    >
      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t('carry.title')}</div>
      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
        {tf('carry.desc', { name: pick.source, files: pick.files, size: formatBytes(pick.bytes, sizeLang) })}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {CARRY_PRESETS.map((p: CarryPreset) => (
          <button
            key={p}
            type="button"
            onClick={() => setSel(presetCategories(p, available))}
            className={`h-6 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition ${
              activePreset === p
                ? 'bg-accent text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            {t(`carry.preset.${p}`)}
          </button>
        ))}
      </div>
      <ul className="mt-2 space-y-0.5">
        {pick.rows.map((r) => {
          const why = blocked(r.id);
          const locked = r.id === 'roms';
          const checked = !why && sel.has(r.id);
          return (
            <li key={r.id}>
              <label
                className={`flex items-start gap-2 rounded-md px-1.5 py-1 text-xs ${
                  why || locked ? 'cursor-default' : 'cursor-pointer hover:bg-white dark:hover:bg-slate-800'
                }`}
                title={r.examples.join('\n')}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[var(--color-accent,#2563eb)]"
                  checked={checked}
                  disabled={Boolean(why) || locked}
                  onChange={() => toggle(r.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`font-medium ${why ? 'text-slate-400 dark:text-slate-500' : ''}`}>
                      {t(`carry.cat.${r.id}`)}
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {r.count} · {formatBytes(r.bytes, sizeLang)}
                    </span>
                  </span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                    {why || t(`carry.hint.${r.id}`)}
                    {r.id === 'other' && r.exts?.length ? ` (${r.exts.join(', ')})` : ''}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">{t('carry.mediaNote')}</p>
      <button
        type="button"
        onClick={() => onAnswer([...sel])}
        className="mt-2 w-full h-8 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold cursor-pointer"
      >
        {tf('carry.start', { files: chosenFiles, size: formatBytes(chosenBytes, sizeLang) })}
      </button>
    </div>
  );
};
