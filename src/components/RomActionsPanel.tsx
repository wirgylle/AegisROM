import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  FileCog,
  FolderInput,
  FolderOpen,
  Globe,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  RefreshCw,
  ScanSearch,
  Trash2,
  Wrench,
  XCircle,
  FileCode2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { UnifiedGameRow } from './FigmaConceptStudio';
import { TARGET_SYSTEM_PROFILES } from '../utils/buildsAndConverterEngine';
import { GAME_MEDIA_LABELS, type GameMediaKind } from '../utils/gameMediaKinds';
import type { RomCheckIssue, RomCheckResult } from '../utils/romCheck';
import {
  ADDABLE_MEDIA_KINDS,
  COPIES_DIR,
  extOf,
  sourceExtFor,
  stemOf,
  type PreparedCopy,
  type RomActionResult,
  type RomActionsApi,
  type RomMediaFile,
  type RomRowActionResult,
} from '../utils/romActions';
import { copyTargetsFor } from '../utils/romCopyTargets';

// Все действия над ромом в полном виде игры: данные в базе, файл, копии под устройства, медиа.
// Сами операции делает App (romActions), здесь только окно и тексты.
//
// Every action on a ROM in the full game view: database data, the file, device copies, media.
// App performs the operations (romActions); this is only the panel and its texts.

const STR: Record<'en' | 'ru', Record<string, string>> = {
  en: {
    title: 'ROM actions',
    hint: 'Everything that can be done with this game: its data in the database, the file on disk, copies for devices and media.',
    db: 'Database',
    dbTitle: 'Title in the database',
    dbEdit: 'Edit title, description and details…',
    dbOnline: 'Find title online',
    dbScrape: 'Download media',
    dbGamelist: 'Write gamelist.xml',
    file: 'File on disk',
    fileName: 'File name',
    fileRename: 'Rename file',
    fileRenameHint: 'Tracks of a .cue, media, saves and copies are renamed with it. The title in the database stays.',
    fileMove: 'Move to folder…',
    fileReveal: 'Show in folder',
    fileCheck: 'Check ROM',
    fileFix: 'Fix',
    fileDelete: 'Delete…',
    fileDeleteSure: 'Delete the files for good?',
    fileDeleteYes: 'Yes, delete',
    fileDeleteNo: 'Cancel',
    checkOk: 'No problems found.',
    checkRunning: 'Checking…',
    copies: 'Copies for devices',
    copiesHint: 'A copy in the device format sits in {dir} next to the ROM. A build takes it instead of converting again.',
    copiesFor: 'for',
    copyMake: 'Make {ext}',
    copyReady: 'Ready',
    copyAtBuild: 'The build does it: {how}',
    copyDelete: 'Delete copy',
    copiesNone: 'The source format already fits every device profile. Nothing to prepare.',
    copiesOther: 'Other copies',
    media: 'Media files',
    mediaHint: 'Files next to the ROM and in the media folder. Added files get the project names, so the scan, builds and gamelist.xml find them.',
    mediaAdd: 'Add file',
    mediaKind: 'Kind',
    mediaCheck: 'Check media',
    mediaReload: 'Reload',
    mediaNone: 'No media files found for this game.',
    mediaNoFolder: 'The ROM folder is not available. Open the library folder first.',
    mediaDelete: 'Delete',
    mediaDeleteSure: 'Delete?',
    mediaBroken: 'broken',
    mediaEmpty: 'empty',
    mediaOk: 'ok',
    mediaCheckDone: '{n} files, {bad} broken.',
    mediaMissing: 'Missing: {list}.',
    loading: 'Loading…',
    // Итоги действий / Action outcomes
    'r.busy': 'Another operation is running. Wait for it to finish.',
    'r.noFile': 'The ROM file was not found on disk.',
    'r.noFolder': 'The ROM folder is not available. Open the library folder first.',
    'r.noPicker': 'This window cannot pick folders.',
    'r.cancelled': 'Cancelled.',
    'r.error': 'Error: {msg}',
    'r.renameEmpty': 'Enter a file name.',
    'r.renameMulti': 'A multi-disc game is renamed with its folder: use Tools → Library → Rename.',
    'r.renameSame': 'The name is the same.',
    'r.renameExists': 'A file named {name} already exists.',
    'r.renamed': 'Renamed: {name}',
    'r.moved': 'Moved to {folder}.',
    'r.moveSame': 'The ROM is already in this folder.',
    'r.deleted': 'Deleted files: {n}.',
    'r.deletedTrash': 'Moved to the Recycle Bin: {n} files.',
    'r.revealed': 'Opened in Explorer.',
    'r.revealNoPath': 'Showing in a folder works in the app window only.',
    'r.copyNeedsApp': 'CHD is made by chdman: works in the app window only.',
    'r.copyNoChdman': 'chdman is not linked. Link it in Builds → Converter.',
    'r.copyAtBuild': 'This format is made during the build.',
    'r.copyMade': 'Copy ready: {ext} × {n} ({mb} MB).',
    'r.copyDeleted': 'Copy deleted: {name}',
    'r.mediaAdded': 'Added: {name}',
    'r.mediaDeleted': 'Deleted: {name}',
  },
  ru: {
    title: 'Действия с ромом',
    hint: 'Всё, что можно сделать с этой игрой: данные в базе, файл на диске, копии под устройства и медиа.',
    db: 'Данные в базе',
    dbTitle: 'Название в базе',
    dbEdit: 'Изменить название, описание и данные…',
    dbOnline: 'Найти название онлайн',
    dbScrape: 'Скачать медиа',
    dbGamelist: 'Записать gamelist.xml',
    file: 'Файл на диске',
    fileName: 'Имя файла',
    fileRename: 'Переименовать файл',
    fileRenameHint: 'Вместе с ним переименуются дорожки .cue, медиа, сохранения и копии. Название в базе не меняется.',
    fileMove: 'Переместить в папку…',
    fileReveal: 'Показать в папке',
    fileCheck: 'Проверить ром',
    fileFix: 'Исправить',
    fileDelete: 'Удалить…',
    fileDeleteSure: 'Удалить файлы насовсем?',
    fileDeleteYes: 'Да, удалить',
    fileDeleteNo: 'Отмена',
    checkOk: 'Проблем не найдено.',
    checkRunning: 'Проверяю…',
    copies: 'Копии под устройства',
    copiesHint: 'Копия в формате устройства лежит в {dir} рядом с ромом. Сборка берёт её и не конвертирует заново.',
    copiesFor: 'для',
    copyMake: 'Сделать {ext}',
    copyReady: 'Готова',
    copyAtBuild: 'Сделает сборка: {how}',
    copyDelete: 'Удалить копию',
    copiesNone: 'Исходный формат подходит всем профилям устройств. Готовить нечего.',
    copiesOther: 'Другие копии',
    media: 'Файлы медиа',
    mediaHint: 'Файлы рядом с ромом и в папке медиа. Добавленные файлы получают имена по раскладке проекта: их найдут скан, сборки и gamelist.xml.',
    mediaAdd: 'Добавить файл',
    mediaKind: 'Вид',
    mediaCheck: 'Проверить медиа',
    mediaReload: 'Обновить',
    mediaNone: 'Файлов медиа для этой игры не найдено.',
    mediaNoFolder: 'Папка рома недоступна. Сначала откройте папку библиотеки.',
    mediaDelete: 'Удалить',
    mediaDeleteSure: 'Удалить?',
    mediaBroken: 'битый',
    mediaEmpty: 'пустой',
    mediaOk: 'ок',
    mediaCheckDone: 'Файлов: {n}, битых: {bad}.',
    mediaMissing: 'Нет: {list}.',
    loading: 'Загрузка…',
    'r.busy': 'Идёт другая операция. Дождитесь её конца.',
    'r.noFile': 'Файл рома на диске не найден.',
    'r.noFolder': 'Папка рома недоступна. Сначала откройте папку библиотеки.',
    'r.noPicker': 'В этом окне нельзя выбрать папку.',
    'r.cancelled': 'Отменено.',
    'r.error': 'Ошибка: {msg}',
    'r.renameEmpty': 'Введите имя файла.',
    'r.renameMulti': 'Многодисковая игра переименовывается вместе с папкой: Инструменты → Библиотека → Переименование.',
    'r.renameSame': 'Имя не изменилось.',
    'r.renameExists': 'Файл {name} уже есть.',
    'r.renamed': 'Переименовано: {name}',
    'r.moved': 'Перенесено в {folder}.',
    'r.moveSame': 'Ром уже в этой папке.',
    'r.deleted': 'Удалено файлов: {n}.',
    'r.deletedTrash': 'В корзину: {n} файлов.',
    'r.revealed': 'Открыто в проводнике.',
    'r.revealNoPath': 'Показать в папке можно только в окне приложения.',
    'r.copyNeedsApp': 'CHD делает chdman: только в окне приложения.',
    'r.copyNoChdman': 'chdman не подключён. Подключите его в «Сборки → Конвертер».',
    'r.copyAtBuild': 'Этот формат делается при сборке.',
    'r.copyMade': 'Копия готова: {ext} × {n} ({mb} МБ).',
    'r.copyDeleted': 'Копия удалена: {name}',
    'r.mediaAdded': 'Добавлено: {name}',
    'r.mediaDeleted': 'Удалено: {name}',
  },
};

const fill = (s: string, p?: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => (p && p[k] !== undefined ? String(p[k]) : ''));

const fmtSize = (n: number) =>
  n >= 1024 * 1024 * 1024
    ? `${(n / 1024 ** 3).toFixed(2)} GB`
    : n >= 1024 * 1024
    ? `${(n / 1024 ** 2).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

const IMG_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;

// Картинка открывается? / Does the image decode?
function decodes(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!url) return resolve(true);
    const img = new Image();
    const done = (ok: boolean) => {
      img.onload = img.onerror = null;
      resolve(ok);
    };
    img.onload = () => done(img.naturalWidth > 0);
    img.onerror = () => done(false);
    img.src = url;
    setTimeout(() => done(true), 8000);
  });
}

export interface RomActionsPanelProps {
  game: UnifiedGameRow & { sourceExt?: string };
  api: RomActionsApi;
  isNative: boolean;
  busy: boolean;
  onEdit: () => void;
  /** Окно удаления (из базы или насовсем). Без него — старое удаление файлов рома. / The delete window; without it the old ROM-files delete. */
  onDelete?: () => void;
  onOnlineRename?: () => void;
  onScrape?: () => void;
  onWriteGamelist?: () => void;
  onCheck?: () => void;
  checkRunning?: boolean;
  checkResult?: RomCheckResult | null;
  onFix?: () => void;
  issueText: (is: RomCheckIssue) => string;
  /** Поправить или убрать строку базы после действия. / Patch or remove the database row after an action. */
  onRowResult: (res: RomRowActionResult) => void;
  /** Новый файл медиа: поле gamelist.xml и сам файл (для обложки). / A new media file: its gamelist.xml field and the file. */
  onMediaAdded: (field: 'image' | 'thumbnail' | 'marquee' | 'video' | undefined, path: string | undefined, file: File) => void;
  onMediaChanged: () => void;
}

export const RomActionsPanel: React.FC<RomActionsPanelProps> = ({
  game,
  api,
  isNative,
  busy,
  onEdit,
  onDelete,
  onOnlineRename,
  onScrape,
  onWriteGamelist,
  onCheck,
  checkRunning,
  checkResult,
  onFix,
  issueText,
  onRowResult,
  onMediaAdded,
  onMediaChanged,
}) => {
  const { lang, t } = useI18n();
  const L = lang === 'ru' ? 'ru' : 'en';
  const s = STR[L];
  const kindLabel = (k: GameMediaKind) => GAME_MEDIA_LABELS[L][k] || k;
  const say = (r: RomActionResult) => fill(s[`r.${r.code}`] || r.code, r.params);

  const multi = Boolean(game.discs && game.discs.length > 1);
  const fileName = String(game.relativePath || game.oldFile || '').split(/[\\/]/).pop() || game.oldFile || '';
  const fileExt = fileName.slice(stemOf(fileName).length);

  // ---------- Файл / File ----------
  const [newStem, setNewStem] = useState(stemOf(fileName));
  const [fileMsg, setFileMsg] = useState<RomActionResult | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    setNewStem(stemOf(fileName));
    setFileMsg(null);
    setConfirmDelete(false);
  }, [game.id, fileName]);

  const run = async <T extends RomActionResult>(
    tag: string,
    fn: () => Promise<T>,
    after?: (r: T) => void,
    set: (r: RomActionResult) => void = setFileMsg
  ) => {
    setWorking(tag);
    try {
      const r = await fn();
      set(r);
      after?.(r);
    } catch (e: any) {
      set({ ok: false, code: 'error', params: { msg: String(e?.message || e) } });
    } finally {
      setWorking(null);
    }
  };

  // ---------- Копии / Copies ----------
  const sourceExt = (game.sourceExt || sourceExtFor(fileName)).toLowerCase();
  const targets = useMemo(() => copyTargetsFor(game.consoleShort, sourceExt), [game.consoleShort, sourceExt]);
  const [copies, setCopies] = useState<PreparedCopy[] | null>(null);
  const [copyMsg, setCopyMsg] = useState<RomActionResult | null>(null);
  const loadCopies = async () => {
    try {
      setCopies((await api.listCopies(game)) || []);
    } catch {
      setCopies([]);
    }
  };
  useEffect(() => {
    setCopies(null);
    setCopyMsg(null);
    void loadCopies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, game.relativePath]);
  const copiesByExt = useMemo(() => {
    const m = new Map<string, PreparedCopy[]>();
    for (const c of copies || []) m.set(c.ext, [...(m.get(c.ext) || []), c]);
    return m;
  }, [copies]);
  const otherCopies = (copies || []).filter((c) => !targets.some((t) => t.ext === c.ext));
  const profileName = (id: string) => {
    const p = TARGET_SYSTEM_PROFILES.find((x) => x.id === id);
    return p ? t(`profile.${p.id}.short`, p.shortName).split(' (')[0] : id;
  };

  // ---------- Медиа / Media ----------
  const [media, setMedia] = useState<RomMediaFile[] | null | 'none'>(null);
  const [mediaState, setMediaState] = useState<Record<string, 'ok' | 'broken' | 'empty'>>({});
  const [mediaMsg, setMediaMsg] = useState<string>('');
  const [mediaConfirm, setMediaConfirm] = useState<string | null>(null);
  const [addKind, setAddKind] = useState<GameMediaKind>('boxart');
  const fileInput = useRef<HTMLInputElement>(null);
  const loadMedia = async () => {
    setMedia(null);
    setMediaState({});
    try {
      const list = await api.listMedia(game);
      setMedia(list === null ? 'none' : list);
    } catch {
      setMedia('none');
    }
  };
  useEffect(() => {
    setMediaMsg('');
    setMediaConfirm(null);
    void loadMedia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id]);

  const checkMedia = async () => {
    if (!Array.isArray(media)) return;
    setWorking('mediaCheck');
    const st: Record<string, 'ok' | 'broken' | 'empty'> = {};
    for (const m of media) {
      if (!m.size) st[m.key] = 'empty';
      else if (IMG_EXT.test(m.name)) st[m.key] = (await decodes(m.url)) ? 'ok' : 'broken';
      else st[m.key] = 'ok';
    }
    setMediaState(st);
    const bad = Object.values(st).filter((v) => v !== 'ok').length;
    const have = new Set(media.map((m) => m.kind));
    const missing = (['boxart', 'snap', 'marquee', 'video'] as GameMediaKind[]).filter((k) => !have.has(k)).map(kindLabel);
    setMediaMsg(fill(s.mediaCheckDone, { n: media.length, bad }) + (missing.length ? ` ${fill(s.mediaMissing, { list: missing.join(', ') })}` : ''));
    setWorking(null);
  };

  const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 min-w-0';
  const h = 'text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2';
  const hint = 'text-xs text-slate-500 dark:text-slate-400';
  const btn =
    'h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed';
  const btnPrimary =
    'h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed';
  const btnDanger =
    'h-8 px-2.5 rounded-lg border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50';
  const input =
    'h-8 min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100';
  const off = busy || working !== null;
  const spin = (tag: string, icon: React.ReactNode) =>
    working === tag ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : icon;
  const msgLine = (r: RomActionResult | null) =>
    r ? (
      <p className={`text-xs ${r.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`} role="status">
        {say(r)}
      </p>
    ) : null;

  return (
    <section className={`${card} xl:col-span-2`} data-testid="rom-actions">
      <div>
        <div className={h}>
          <Wrench className="w-4 h-4 text-slate-400" />
          {s.title}
        </div>
        <p className={`${hint} mt-1`}>{s.hint}</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2 items-start">
        {/* Данные в базе. / Database. */}
        <div className="space-y-2.5 min-w-0">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            {s.db}
          </div>
          <div className="text-xs">
            <span className="text-slate-500 dark:text-slate-400">{s.dbTitle}: </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{game.title}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={btnPrimary} onClick={onEdit} disabled={busy}>
              <Pencil className="w-3.5 h-3.5" />
              {s.dbEdit}
            </button>
            {onOnlineRename && (
              <button type="button" className={btn} onClick={onOnlineRename} disabled={off}>
                <Globe className="w-3.5 h-3.5" />
                {s.dbOnline}
              </button>
            )}
            {onScrape && (
              <button type="button" className={btn} onClick={onScrape} disabled={off}>
                <Images className="w-3.5 h-3.5" />
                {s.dbScrape}
              </button>
            )}
            {onWriteGamelist && (
              <button type="button" className={btn} onClick={onWriteGamelist} disabled={off}>
                <FileCode2 className="w-3.5 h-3.5" />
                {s.dbGamelist}
              </button>
            )}
          </div>
        </div>

        {/* Файл на диске. / File on disk. */}
        <div className="space-y-2.5 min-w-0">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <FileCog className="w-3.5 h-3.5" />
            {s.file}
          </div>
          {!multi && (
            <div className="space-y-1">
              <label className="flex items-center gap-1.5">
                <span className="sr-only">{s.fileName}</span>
                <input
                  value={newStem}
                  onChange={(e) => setNewStem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !off) void run('rename', () => api.renameFile(game, newStem), onRowResult);
                  }}
                  className={input}
                  aria-label={s.fileName}
                />
                <span className="text-xs font-mono text-slate-500 shrink-0">{fileExt}</span>
                <button
                  type="button"
                  className={btn}
                  disabled={off || !newStem.trim() || newStem === stemOf(fileName)}
                  onClick={() => void run('rename', () => api.renameFile(game, newStem), onRowResult)}
                >
                  {spin('rename', <Pencil className="w-3.5 h-3.5" />)}
                  {s.fileRename}
                </button>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{s.fileRenameHint}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={btn} disabled={off} onClick={() => void run('move', () => api.move(game), onRowResult)}>
              {spin('move', <FolderInput className="w-3.5 h-3.5" />)}
              {s.fileMove}
            </button>
            {isNative && (
              <button type="button" className={btn} disabled={off} onClick={() => void run('reveal', () => api.reveal(game))}>
                {spin('reveal', <FolderOpen className="w-3.5 h-3.5" />)}
                {s.fileReveal}
              </button>
            )}
            {onCheck && (
              <button type="button" className={btn} disabled={off || checkRunning} onClick={onCheck}>
                {checkRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanSearch className="w-3.5 h-3.5" />}
                {s.fileCheck}
              </button>
            )}
            {!confirmDelete ? (
              <button type="button" className={btnDanger} disabled={off} onClick={() => (onDelete ? onDelete() : setConfirmDelete(true))}>
                <Trash2 className="w-3.5 h-3.5" />
                {s.fileDelete}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">{s.fileDeleteSure}</span>
                <button
                  type="button"
                  className={btnDanger}
                  disabled={off}
                  onClick={() =>
                    void run('delete', () => api.remove(game), (r) => {
                      setConfirmDelete(false);
                      onRowResult(r);
                    })
                  }
                >
                  {spin('delete', <Trash2 className="w-3.5 h-3.5" />)}
                  {s.fileDeleteYes}
                </button>
                <button type="button" className={btn} onClick={() => setConfirmDelete(false)}>
                  {s.fileDeleteNo}
                </button>
              </span>
            )}
          </div>
          {msgLine(fileMsg)}
          {checkRunning && <p className={hint}>{s.checkRunning}</p>}
          {!checkRunning && checkResult && (
            <div className="space-y-1">
              {checkResult.level === 'ok' ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {s.checkOk}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {checkResult.issues.map((is, i) => (
                    <li
                      key={i}
                      className={`text-xs flex items-start gap-1.5 ${is.level === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}
                    >
                      <XCircle className="w-3.5 h-3.5 mt-px shrink-0" />
                      <span>
                        {issueText(is)}
                        {is.file ? <span className="font-mono text-[11px] text-slate-500"> · {is.file}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {checkResult.outcome && <p className={hint}>{checkResult.outcome.text}</p>}
              {onFix && checkResult.fixes && checkResult.fixes.length > 0 && (
                <button type="button" className={btn} disabled={off} onClick={onFix}>
                  <Wrench className="w-3.5 h-3.5" />
                  {s.fileFix}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Копии под устройства. / Device copies. */}
        <div className="space-y-2.5 min-w-0">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Copy className="w-3.5 h-3.5" />
            {s.copies}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{fill(s.copiesHint, { dir: COPIES_DIR })}</p>
          {targets.length === 0 ? (
            <p className={hint}>{s.copiesNone}</p>
          ) : (
            <ul className="space-y-2">
              {targets.map((tg) => {
                const ready = copiesByExt.get(tg.ext) || [];
                return (
                  <li key={tg.ext} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {sourceExt} → {tg.ext}
                      </span>
                      <span className="text-slate-500">{s.copiesFor}</span>
                      {tg.profileIds.map((id) => (
                        <span key={id} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-200">
                          {profileName(id)}
                        </span>
                      ))}
                    </div>
                    {ready.length > 0 ? (
                      <div className="space-y-1">
                        {ready.map((c) => (
                          <div key={c.name} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 min-w-0">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate font-mono text-[11px]" title={c.name}>
                                {s.copyReady}: {c.name}
                              </span>
                              <span className="text-slate-500 shrink-0">{fmtSize(c.size)}</span>
                            </span>
                            <button
                              type="button"
                              className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                              title={s.copyDelete}
                              aria-label={s.copyDelete}
                              disabled={off}
                              onClick={() => void run(`del:${c.name}`, () => api.deleteCopy(game, c.name), () => void loadCopies(), setCopyMsg)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : tg.makeHere ? (
                      <button
                        type="button"
                        className={btn}
                        disabled={off}
                        onClick={() => void run(`copy:${tg.ext}`, () => api.createCopy(game, tg.ext), () => void loadCopies(), setCopyMsg)}
                      >
                        {spin(`copy:${tg.ext}`, <Copy className="w-3.5 h-3.5" />)}
                        {fill(s.copyMake, { ext: tg.ext })}
                      </button>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{fill(s.copyAtBuild, { how: tg.rule.operationSummary })}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {otherCopies.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500">{s.copiesOther}</div>
              {otherCopies.map((c) => (
                <div key={c.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-mono text-[11px]">{c.name}</span>
                  <button
                    type="button"
                    className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                    title={s.copyDelete}
                    aria-label={s.copyDelete}
                    disabled={off}
                    onClick={() => void run(`del:${c.name}`, () => api.deleteCopy(game, c.name), () => void loadCopies(), setCopyMsg)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {msgLine(copyMsg)}
        </div>

        {/* Файлы медиа. / Media files. */}
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Images className="w-3.5 h-3.5" />
              {s.media}
            </div>
            <button type="button" className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer" title={s.mediaReload} aria-label={s.mediaReload} onClick={() => void loadMedia()}>
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{s.mediaHint}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 text-xs">
              <span className="text-slate-500">{s.mediaKind}</span>
              <select
                value={addKind}
                onChange={(e) => setAddKind(e.target.value as GameMediaKind)}
                className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {ADDABLE_MEDIA_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={btn} disabled={off || media === 'none'} onClick={() => fileInput.current?.click()}>
              {spin('mediaAdd', <ImagePlus className="w-3.5 h-3.5" />)}
              {s.mediaAdd}
            </button>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              accept={addKind === 'video' ? 'video/*' : addKind === 'manual' ? '.pdf,application/pdf' : 'image/*'}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                void run(
                  'mediaAdd',
                  () => api.addMedia(game, addKind, f),
                  (r) => {
                    if (!r.ok) return;
                    onMediaAdded(r.field, r.path, f);
                    onMediaChanged();
                    void loadMedia();
                  },
                  (r) => setMediaMsg(say(r))
                );
              }}
            />
            <button type="button" className={btn} disabled={off || !Array.isArray(media) || media.length === 0} onClick={() => void checkMedia()}>
              {spin('mediaCheck', <ScanSearch className="w-3.5 h-3.5" />)}
              {s.mediaCheck}
            </button>
          </div>
          {media === null ? (
            <p className={hint}>{s.loading}</p>
          ) : media === 'none' ? (
            <p className={hint}>{s.mediaNoFolder}</p>
          ) : media.length === 0 ? (
            <p className={hint}>{s.mediaNone}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto pr-1">
              {media.map((m) => {
                const st = mediaState[m.key];
                return (
                  <li key={m.key} className="flex items-center gap-2 py-1.5 text-xs min-w-0">
                    {IMG_EXT.test(m.name) && m.url ? (
                      <img src={m.url} alt="" loading="lazy" className="w-8 h-8 object-contain rounded bg-slate-100 dark:bg-slate-800 shrink-0" />
                    ) : (
                      <span className="w-8 h-8 rounded bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center text-[9px] font-mono text-slate-500">
                        {extOf(m.name).slice(1, 5)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">{kindLabel(m.kind)}</span>
                      <span className="block font-mono text-[11px] text-slate-500 truncate" title={m.rel}>
                        {m.rel}
                      </span>
                    </span>
                    <span className="tabular-nums text-slate-500 shrink-0">{fmtSize(m.size)}</span>
                    {st && (
                      <span
                        className={`shrink-0 text-[11px] font-semibold ${st === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                      >
                        {st === 'ok' ? s.mediaOk : st === 'empty' ? s.mediaEmpty : s.mediaBroken}
                      </span>
                    )}
                    {mediaConfirm === m.key ? (
                      <button
                        type="button"
                        className="shrink-0 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                        disabled={off}
                        onClick={() =>
                          void run(
                            `mdel:${m.key}`,
                            () => api.deleteMedia(game, m.key),
                            (r) => {
                              setMediaConfirm(null);
                              if (r.ok) {
                                onMediaChanged();
                                void loadMedia();
                              }
                            },
                            (r) => setMediaMsg(say(r))
                          )
                        }
                      >
                        {s.mediaDeleteSure}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="shrink-0 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={s.mediaDelete}
                        aria-label={s.mediaDelete}
                        disabled={off}
                        onClick={() => setMediaConfirm(m.key)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {mediaMsg && <p className="text-xs text-slate-600 dark:text-slate-300" role="status">{mediaMsg}</p>}
        </div>
      </div>
    </section>
  );
};
