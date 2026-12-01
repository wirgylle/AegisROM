import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { nativeRomQuery, type NativeRomRef } from '../utils/romSaves';

// Мини-плеер саундтрека в карточке игры (роудмап 0.7.0). Музыка только локальная:
// в десктопе Go находит папку music/ost/soundtrack рядом с ромом (aegisapi/ost.go),
// в браузере можно выбрать файлы вручную. Ничего не скачивается.
//
// Soundtrack mini player in the game card (roadmap 0.7.0). Local music only: on desktop Go finds
// the music/ost/soundtrack folder next to the ROM (aegisapi/ost.go); in a browser the files can be
// picked by hand. Nothing is downloaded.

// Строки здесь, а не в общих словарях, чтобы не конфликтовать с параллельными ветками.
// Strings live here, not in the shared dictionaries, to avoid conflicts with parallel branches.
const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    title: 'Soundtrack',
    none: 'No soundtrack found.',
    where: 'Put audio files (mp3, ogg, flac…) into music/<ROM or game name>/ next to the ROM.',
    pick: 'Choose files',
    play: 'Play',
    pause: 'Pause',
    prev: 'Previous track',
    next: 'Next track',
    tracks: '{n} tracks',
    error: 'This file cannot be played here.',
  },
  ru: {
    title: 'Саундтрек',
    none: 'Саундтрек не найден.',
    where: 'Положите аудиофайлы (mp3, ogg, flac…) в папку music/<имя рома или игры>/ рядом с ромом.',
    pick: 'Выбрать файлы',
    play: 'Играть',
    pause: 'Пауза',
    prev: 'Предыдущий трек',
    next: 'Следующий трек',
    tracks: 'Треков: {n}',
    error: 'Этот файл здесь не воспроизводится.',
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

interface Track {
  name: string;
  url: string;
}

/** «03 - Peaceful Day.mp3» → «03 - Peaceful Day». / Display name without the extension. */
export function trackLabel(name: string): string {
  const base = name.split('/').pop() || name;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

const AUDIO_EXT = /\.(mp3|ogg|oga|opus|flac|wav|m4a|aac|webm)$/i;

// Выбранные вручную файлы живут до конца сеанса (по игре). / Hand-picked files live for the session.
const pickedByGame = new Map<string, Track[]>();

interface OstPlayerProps {
  gameKey: string;
  title: string;
  romRef: NativeRomRef | null;
}

export const OstPlayer: React.FC<OstPlayerProps> = ({ gameKey, title, romRef }) => {
  const s = useStrings();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tracks, setTracks] = useState<Track[]>(() => pickedByGame.get(gameKey) || []);
  const [folder, setFolder] = useState('');
  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState(false);

  const qs = useMemo(() => (romRef ? `${nativeRomQuery(romRef)}&title=${encodeURIComponent(title)}` : ''), [
    romRef?.romFileName,
    romRef?.relativePath,
    romRef?.consoleCode,
    romRef?.libraryPath,
    romRef?.sdCardPath,
    title,
  ]);

  useEffect(() => {
    setCur(0);
    setPlaying(false);
    setErr(false);
    setFolder('');
    const picked = pickedByGame.get(gameKey);
    setTracks(picked || []);
    if (picked || !qs) return;
    let alive = true;
    fetch(`/api/native/fs/ost?${qs}`, { cache: 'no-store' })
      .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null))
      .then((j) => {
        if (!alive || !j || !Array.isArray(j.tracks)) return;
        setFolder(String(j.folder || ''));
        setTracks(
          j.tracks.map((t: { n: number; name: string }) => ({
            name: String(t.name),
            url: `/api/native/fs/ost/track?n=${t.n}&${qs}`,
          }))
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [gameKey, qs]);

  // Остановить музыку при смене игры. / Stop the music when the game changes.
  useEffect(() => () => audioRef.current?.pause(), [gameKey]);

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list)
      .filter((f) => AUDIO_EXT.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!files.length) return;
    pickedByGame.get(gameKey)?.forEach((t) => URL.revokeObjectURL(t.url));
    const next = files.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
    pickedByGame.set(gameKey, next);
    setTracks(next);
    setFolder('');
    setCur(0);
    setOpen(true);
  };

  // Смена трека: src меняет React, играть после рендера. / React swaps src, play after render.
  const autoplayRef = useRef(false);
  useEffect(() => {
    if (!autoplayRef.current) return;
    autoplayRef.current = false;
    audioRef.current?.play().catch(() => setErr(true));
  }, [cur, tracks]);

  const go = (i: number) => {
    if (!tracks.length) return;
    setErr(false);
    autoplayRef.current = true;
    setCur((i + tracks.length) % tracks.length);
  };

  const toggle = () => {
    const a = audioRef.current;
    if (!a || !tracks.length) return;
    if (a.paused) a.play().catch(() => setErr(true));
    else a.pause();
  };

  const sectionTitle =
    'text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5';
  const iconBtn =
    'w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent inline-flex items-center justify-center cursor-pointer transition disabled:opacity-50 disabled:cursor-default';
  const btn =
    'h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent inline-flex items-center gap-1 cursor-pointer transition';

  const picker = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          pickFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <button type="button" className={btn} onClick={() => fileRef.current?.click()} data-testid="ost-pick">
        <FolderOpen className="w-3.5 h-3.5" />
        <span>{s('pick')}</span>
      </button>
    </>
  );

  return (
    <div className="space-y-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5" data-testid="ost-player">
      <div className={sectionTitle}>
        <Music className="w-3.5 h-3.5" />
        <span>{s('title')}</span>
        {tracks.length > 0 && <span className="normal-case tabular-nums">· {s('tracks', { n: tracks.length })}</span>}
      </div>

      {tracks.length === 0 ? (
        <div className="space-y-1.5">
          <div className="text-slate-500 dark:text-slate-400" title={s('where')}>
            {s('none')} {s('where')}
          </div>
          {picker}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5">
            <button type="button" className={iconBtn} onClick={() => go(cur - 1)} title={s('prev')} aria-label={s('prev')}>
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              className={`${iconBtn} !border-accent text-accent`}
              onClick={toggle}
              title={playing ? s('pause') : s('play')}
              aria-label={playing ? s('pause') : s('play')}
              data-testid="ost-toggle"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button type="button" className={iconBtn} onClick={() => go(cur + 1)} title={s('next')} aria-label={s('next')}>
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="min-w-0 flex-1 text-left truncate font-semibold text-slate-800 dark:text-slate-100 hover:text-accent cursor-pointer"
              title={tracks[cur]?.name}
            >
              {cur + 1}. {trackLabel(tracks[cur]?.name || '')}
            </button>
          </div>
          <audio
            ref={audioRef}
            controls
            preload="none"
            className="w-full h-8"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => (cur + 1 < tracks.length ? go(cur + 1) : setPlaying(false))}
            src={tracks[cur]?.url}
            onError={() => setErr(true)}
          />
          {err && <div className="text-rose-600 dark:text-rose-400">{s('error')}</div>}
          {open && (
            <ol className="max-h-56 overflow-y-auto space-y-0.5 pr-1">
              {tracks.map((t, i) => (
                <li key={t.url}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    className={`w-full text-left truncate px-1.5 py-0.5 rounded cursor-pointer ${
                      i === cur ? 'bg-accent/10 text-accent font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title={t.name}
                  >
                    {i + 1}. {trackLabel(t.name)}
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="flex items-center justify-between gap-2">
            {folder ? <span className="text-[11px] text-slate-400 truncate">{folder}</span> : <span />}
            {picker}
          </div>
        </>
      )}
    </div>
  );
};
