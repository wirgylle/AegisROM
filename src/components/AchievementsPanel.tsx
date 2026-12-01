import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, KeyRound, Loader2, RefreshCw, Trophy } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { NativeRomRef } from '../utils/romSaves';
import {
  checkAchievements,
  clearAchievementConfig,
  getAchievementConfig,
  loadAchievementGame,
  raHashFile,
  raHashKind,
  saveAchievementConfig,
  type AchCheckResult,
  type AchGame,
  type AchStatus,
} from '../utils/achievements';

// Блок «Достижения» в карточке игры (роудмап 0.7.0): поддерживает ли этот ром RetroAchievements
// (по хешу RA, иначе по CRC через Hasheous) и список достижений с прогрессом пользователя.
// Работает через Go API (aegisapi/achievements.go).
//
// "Achievements" block of the game card (roadmap 0.7.0): does this ROM support RetroAchievements
// (by the RA hash, else by CRC via Hasheous) and the achievement list with the user's progress.
// Uses the Go API (aegisapi/achievements.go).

// Строки здесь, а не в общих словарях, чтобы не конфликтовать с параллельными ветками.
// Strings live here, not in the shared dictionaries, to avoid conflicts with parallel branches.
const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    title: 'Achievements',
    check: 'Check RetroAchievements',
    recheck: 'Check again',
    checking: 'Checking…',
    hashing: 'Hashing the ROM…',
    noApi: 'The check needs the AegisROM app (its own window or Edge mode with the local server).',
    'st.supported': 'This ROM supports achievements',
    'st.incompatible': 'RetroAchievements knows this file but marks it incompatible: use another dump',
    'st.untested': 'RetroAchievements knows this file, but it is not tested yet',
    'st.patch-required': 'The set needs a patched ROM (e.g. a translation patch): see the game page',
    'st.other-version': 'The game has achievements, but not for this file: they need another version (region, revision or no translation)',
    'st.game-has-set': 'The game has achievements. This file could not be hashed, so check it in the emulator',
    'st.none': 'No achievements found for this game',
    'st.unknown': 'Could not check: {err}',
    'via.ra-hash': 'by the RetroAchievements hash',
    'via.hasheous-crc': 'by CRC via Hasheous',
    'via.hasheous-md5': 'by MD5 via Hasheous',
    openSite: 'Open on RetroAchievements',
    showList: 'Show achievements',
    loading: 'Loading achievements…',
    progress: '{earned} of {count} earned · {ep} of {pts} points',
    hardcore: 'hardcore',
    keyHint: 'For the list, enter your RetroAchievements name and Web API key (retroachievements.org → Settings → Keys).',
    user: 'Name',
    key: 'Web API key',
    save: 'Save',
    forget: 'Forget key',
    signedAs: 'Signed in as {user}',
    'err.not-configured': 'Enter your name and Web API key first.',
    'err.bad-key': 'Wrong name or Web API key.',
    'err.need-user-and-key': 'Both the name and the key are required.',
    empty: 'The set has no achievements yet.',
  },
  ru: {
    title: 'Достижения',
    check: 'Проверить RetroAchievements',
    recheck: 'Проверить снова',
    checking: 'Проверяю…',
    hashing: 'Считаю хеш рома…',
    noApi: 'Проверка работает в приложении AegisROM (своё окно или режим Edge с локальным сервером).',
    'st.supported': 'Этот ром поддерживает достижения',
    'st.incompatible': 'RetroAchievements знает этот файл, но он несовместим: нужен другой дамп',
    'st.untested': 'RetroAchievements знает этот файл, но его ещё не проверили',
    'st.patch-required': 'Для набора нужен пропатченный ром (например, с переводом): см. страницу игры',
    'st.other-version': 'У игры есть достижения, но не для этого файла: нужна другая версия (регион, ревизия или без перевода)',
    'st.game-has-set': 'У игры есть достижения. Хеш этого файла не посчитать, проверьте в эмуляторе',
    'st.none': 'Достижений для этой игры не нашлось',
    'st.unknown': 'Не удалось проверить: {err}',
    'via.ra-hash': 'по хешу RetroAchievements',
    'via.hasheous-crc': 'по CRC через Hasheous',
    'via.hasheous-md5': 'по MD5 через Hasheous',
    openSite: 'Открыть на RetroAchievements',
    showList: 'Показать достижения',
    loading: 'Загружаю достижения…',
    progress: 'Получено {earned} из {count} · {ep} из {pts} очков',
    hardcore: 'хардкор',
    keyHint: 'Для списка укажите имя на RetroAchievements и ключ Web API (retroachievements.org → Settings → Keys).',
    user: 'Имя',
    key: 'Ключ Web API',
    save: 'Сохранить',
    forget: 'Забыть ключ',
    signedAs: 'Вход: {user}',
    'err.not-configured': 'Сначала укажите имя и ключ Web API.',
    'err.bad-key': 'Неверное имя или ключ Web API.',
    'err.need-user-and-key': 'Нужны и имя, и ключ.',
    empty: 'В наборе пока нет достижений.',
  },
};

function useStrings() {
  const { lang } = useI18n();
  const dict = STR[(lang as 'en' | 'ru') in STR ? (lang as 'en' | 'ru') : 'en'];
  return (key: string, vars?: Record<string, string | number>) => {
    let s = dict[key] || STR.en[key] || key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const STATUS_TONE: Record<AchStatus, string> = {
  supported: 'text-emerald-600 dark:text-emerald-400',
  'patch-required': 'text-amber-600 dark:text-amber-400',
  untested: 'text-amber-600 dark:text-amber-400',
  'other-version': 'text-amber-600 dark:text-amber-400',
  'game-has-set': 'text-sky-600 dark:text-sky-400',
  incompatible: 'text-rose-600 dark:text-rose-400',
  none: 'text-slate-500 dark:text-slate-400',
  unknown: 'text-rose-600 dark:text-rose-400',
};

// Результаты на время сеанса, чтобы не проверять игру при каждом выборе.
// Session results, so a game is not re-checked on every selection.
const sessionResults = new Map<string, AchCheckResult>();

interface AchievementsPanelProps {
  gameKey: string;
  consoleCode: string;
  /** CRC32 без заголовка (как в DAT). / Headerless CRC32 (as in DATs). */
  crc32?: string;
  /** Файл сеанса (браузер). / The session file (browser). */
  file?: File;
  /** Где ром лежит на диске (десктоп). / Where the ROM is on disk (desktop). */
  romRef: NativeRomRef | null;
  onAddLog?: (msg: string) => void;
  title: string;
}

export const AchievementsPanel: React.FC<AchievementsPanelProps> = ({ gameKey, consoleCode, crc32, file, romRef, onAddLog, title }) => {
  const s = useStrings();
  const [result, setResult] = useState<AchCheckResult | null>(() => sessionResults.get(gameKey) || null);
  const [busy, setBusy] = useState<'' | 'hash' | 'check' | 'list' | 'key'>('');
  const [noApi, setNoApi] = useState(false);
  const [cfg, setCfg] = useState<{ configured: boolean; user: string } | null>(null);
  const [game, setGame] = useState<AchGame | null>(null);
  const [listErr, setListErr] = useState('');
  const [form, setForm] = useState({ user: '', key: '' });

  useEffect(() => {
    setResult(sessionResults.get(gameKey) || null);
    setGame(null);
    setListErr('');
  }, [gameKey]);

  useEffect(() => {
    let alive = true;
    getAchievementConfig().then((c) => {
      if (!alive) return;
      setCfg(c);
      if (c) setForm((f) => ({ ...f, user: f.user || c.user }));
    });
    return () => {
      alive = false;
    };
  }, []);

  const runCheck = useCallback(async () => {
    setNoApi(false);
    setGame(null);
    setListErr('');
    try {
      let md5 = '';
      // В браузере хеш считаем сами; в десктопе его посчитает Go по пути к рому.
      // In the browser hash here; on desktop Go hashes the ROM by its path.
      if (file && raHashKind(consoleCode)) {
        setBusy('hash');
        md5 = await raHashFile(file, consoleCode).catch(() => '');
      }
      setBusy('check');
      const [r] = await checkAchievements([{ consoleCode, crc: crc32, md5, romRef }]);
      if (r) {
        sessionResults.set(gameKey, r);
        setResult(r);
        onAddLog?.(`🏆 ${title}: ${s(`st.${r.status}`, { err: r.error || '' })}`);
      }
    } catch (e) {
      if (e instanceof Error && e.message === 'no-api') setNoApi(true);
      else setResult({ status: 'unknown', error: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy('');
    }
  }, [file, consoleCode, crc32, romRef, gameKey, onAddLog, title, s]);

  const loadList = useCallback(async () => {
    if (!result?.gameId) return;
    setBusy('list');
    setListErr('');
    try {
      const out = await loadAchievementGame(result.gameId);
      if (out.ok && out.game) setGame(out.game);
      else setListErr(s(`err.${out.error}`) === `err.${out.error}` ? String(out.error) : s(`err.${out.error}`));
    } catch (e) {
      setListErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }, [result?.gameId, s]);

  const saveKey = async () => {
    setBusy('key');
    setListErr('');
    try {
      const out = await saveAchievementConfig(form.user.trim(), form.key.trim());
      if (out.ok) {
        setCfg({ configured: true, user: form.user.trim() });
        setForm((f) => ({ ...f, key: '' }));
      } else {
        const k = `err.${out.error}`;
        setListErr(s(k) === k ? String(out.error) : s(k));
      }
    } catch (e) {
      setListErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  const sectionTitle =
    'text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5';
  const btn =
    'h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50 disabled:cursor-default';
  const input =
    'h-7 min-w-0 flex-1 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-100';

  const siteUrl = result?.gameId ? `https://retroachievements.org/game/${result.gameId}` : '';

  return (
    <div className="space-y-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5" data-testid="achievements-panel">
      <div className={sectionTitle}>
        <Trophy className="w-3.5 h-3.5" />
        <span>{s('title')}</span>
        {game ? <span className="tabular-nums normal-case">({game.earned}/{game.count})</span> : null}
      </div>

      {noApi && <div className="text-slate-500 dark:text-slate-400">{s('noApi')}</div>}

      {result && (
        <div className={STATUS_TONE[result.status] || ''}>
          <div className="font-semibold">{s(`st.${result.status}`, { err: result.error || '' })}</div>
          {result.method && <div className="text-[11px] text-slate-500 dark:text-slate-400">{s(`via.${result.method}`)}</div>}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btn} onClick={runCheck} disabled={Boolean(busy)} data-testid="achievements-check">
          {busy === 'hash' || busy === 'check' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : result ? <RefreshCw className="w-3.5 h-3.5" /> : <Trophy className="w-3.5 h-3.5" />}
          <span>{busy === 'hash' ? s('hashing') : busy === 'check' ? s('checking') : result ? s('recheck') : s('check')}</span>
        </button>
        {siteUrl && (
          <a href={siteUrl} target="_blank" rel="noopener noreferrer" className={btn}>
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{s('openSite')}</span>
          </a>
        )}
        {result?.gameId && cfg?.configured && !game && (
          <button type="button" className={btn} onClick={loadList} disabled={Boolean(busy)} data-testid="achievements-list">
            {busy === 'list' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trophy className="w-3.5 h-3.5" />}
            <span>{busy === 'list' ? s('loading') : s('showList')}</span>
          </button>
        )}
      </div>

      {/* Ключ нужен только для списка. / The key is needed for the list only. */}
      {result?.gameId && cfg && !cfg.configured && (
        <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-2">
          <div className="text-slate-500 dark:text-slate-400">{s('keyHint')}</div>
          <div className="flex flex-wrap gap-1.5">
            <input className={input} placeholder={s('user')} value={form.user} autoComplete="username" onChange={(e) => setForm({ ...form, user: e.target.value })} />
            <input className={input} placeholder={s('key')} value={form.key} type="password" autoComplete="off" onChange={(e) => setForm({ ...form, key: e.target.value })} />
            <button type="button" className={btn} onClick={saveKey} disabled={Boolean(busy) || !form.user.trim() || !form.key.trim()}>
              {busy === 'key' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>{s('save')}</span>
            </button>
          </div>
        </div>
      )}

      {listErr && <div className="text-rose-600 dark:text-rose-400">{listErr}</div>}

      {game && (
        <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-2">
          <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
            <span className="tabular-nums">
              {s('progress', { earned: game.earned, count: game.count, ep: game.earnedPoints, pts: game.points })}
            </span>
            {cfg?.configured && (
              <button
                type="button"
                className="text-[11px] text-slate-400 hover:text-accent cursor-pointer"
                title={s('signedAs', { user: cfg.user })}
                onClick={async () => {
                  await clearAchievementConfig();
                  setCfg({ configured: false, user: cfg.user });
                  setGame(null);
                }}
              >
                {s('forget')}
              </button>
            )}
          </div>
          {game.achievements.length === 0 && <div className="text-slate-500">{s('empty')}</div>}
          <ul className="max-h-72 overflow-y-auto space-y-1 pr-1">
            {game.achievements.map((a) => (
              <li key={a.id} className="flex items-start gap-2">
                <img
                  src={a.badgeUrl}
                  alt=""
                  loading="lazy"
                  width={32}
                  height={32}
                  className={`w-8 h-8 rounded shrink-0 ${a.earned ? '' : 'grayscale opacity-60'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className={`font-semibold truncate ${a.earned ? 'text-slate-800 dark:text-slate-100' : 'text-slate-600 dark:text-slate-300'}`}>{a.title}</span>
                    <span className="text-[10px] tabular-nums text-slate-400 shrink-0">{a.points}</span>
                    {a.earnedHardcore && <span className="text-[10px] text-amber-600 dark:text-amber-400 shrink-0">{s('hardcore')}</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{a.description}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
