// RU: Заглушка вместо картинки игры: силуэт консоли и её надпись-логотип, без названия игры
//     (название и так подписано под карточкой). Раскладка подстраивается под выбранный вид медиа:
//     боксарт — вертикально, как коробка; скриншот/титульный/микс — как экран 4:3; баннер — в строку.
//     Логотипы и контуры контроллеров/консолей — из темы Carbon (CC BY-NC-SA, public/consoles/LICENSE.md).
//     Для консолей, которых там нет, — свой силуэт и короткое имя консоли.
// EN: Placeholder instead of a game picture: a console silhouette and its wordmark, no game title
//     (the title is already under the card). The layout follows the picked media kind:
//     box art is vertical like a box; screenshot/title/mix is a 4:3 screen; banner is one row.
//     Logos and controller/console outlines come from the Carbon theme (CC BY-NC-SA, public/consoles/LICENSE.md).
//     Consoles it lacks get our own silhouette and the console's short name.
import React from 'react';
import type { MediaKind } from '../utils/mediaKinds';

export type ConsoleFamily =
  | 'cart'
  | 'disc'
  | 'handheldV'
  | 'handheldH'
  | 'dual'
  | 'arcade'
  | 'computer'
  | 'ports'
  | 'pad';

const FAMILY_OF: Record<string, ConsoleFamily> = {};
const put = (family: ConsoleFamily, codes: string) => codes.split(' ').forEach((c) => (FAMILY_OF[c] = family));
put('cart', 'nes famicom fds snes sfc genesis megadrive md mastersystem sms sg1000 n64 sega32x 32x pcengine pce tg16 atari2600 atari5200 atari7800 a2600 a7800 colecovision intellivision odyssey2 vectrex neogeo jaguar switch');
put('disc', 'psx ps1 ps2 ps3 psvita saturn dreamcast dc gamecube gc ngc wii wiiu xbox xbox360 segacd megacd pcenginecd pcecd tg-cd 3do cdi pcfx neogeocd jaguarcd');
put('handheldV', 'gb gbc gameboy pokemini');
put('handheldH', 'gba gamegear gg lynx psp ngp ngpc wonderswan ws wsc virtualboy vb supervision');
put('dual', 'nds 3ds n3ds');
put('arcade', 'arcade mame fbneo fba cps1 cps2 cps3 naomi atomiswave daphne model2 model3');
put('computer', 'dos pc c64 amiga amstradcpc cpc msx msx2 zxspectrum zx atarist x68000 pc98 apple2 scummvm');
put('ports', 'ports portmaster');

// Код консоли → папка public/consoles (логотип logo.svg, контур device.svg).
// Console code → folder in public/consoles (logo.svg, outline device.svg).
interface ConsoleArt {
  logo?: string;
  device?: string;
}
const ART: Record<string, ConsoleArt> = {};
const both = (dir: string, codes: string) => codes.split(' ').forEach((c) => (ART[c] = { logo: dir, device: dir }));
both('nes', 'nes famicom');
both('fds', 'fds');
both('snes', 'snes sfc');
both('genesis', 'genesis');
both('megadrive', 'megadrive md');
both('mastersystem', 'mastersystem sms');
both('sg-1000', 'sg1000 sg-1000');
both('gb', 'gb gameboy');
both('gbc', 'gbc');
both('gba', 'gba');
both('gamegear', 'gamegear gg');
both('atari2600', 'atari2600 a2600');
both('atari7800', 'atari7800 a7800');
both('pcengine', 'pcengine pce');
both('tg16', 'tg16');
both('pce-cd', 'pcenginecd pcecd');
both('tg-cd', 'tgcd tg-cd');
both('arcade', 'arcade');
both('mame', 'mame');
both('fba', 'fba fbneo');
both('neogeo', 'neogeo');
both('nds', 'nds');
both('psx', 'psx ps1');
both('n64', 'n64');
both('sega32x', 'sega32x 32x');
both('segacd', 'segacd megacd');
both('saturn', 'saturn');
both('psp', 'psp');
both('dreamcast', 'dreamcast dc');
both('ports', 'ports portmaster');
both('pc', 'pc dos');
both('c64', 'c64');
both('amiga', 'amiga');
both('amstradcpc', 'amstradcpc cpc');
both('zxspectrum', 'zxspectrum zx');
both('virtualboy', 'virtualboy vb');
both('wonderswan', 'wonderswan ws');
both('wonderswancolor', 'wonderswancolor wsc');
both('ngp', 'ngp');
both('ngpc', 'ngpc');
both('3do', '3do');
both('colecovision', 'colecovision');
both('intellivision', 'intellivision');
both('vectrex', 'vectrex');
both('atarist', 'atarist');
both('x68000', 'x68000');
ART['ps2'] = { logo: 'ps2', device: 'psx' };
ART['atari5200'] = { logo: 'atari5200' };
ART['gamecube'] = ART['gc'] = ART['ngc'] = { logo: 'gc' };
ART['wii'] = { logo: 'wii' };
ART['scummvm'] = { logo: 'scummvm' };
ART['msx'] = ART['msx2'] = { device: 'msx' };

/** Логотип и контур консоли, если они есть в public/consoles. / Console logo and outline if present. */
export function consoleArt(consoleShort: string): { logoUrl?: string; deviceUrl?: string } {
  const a = ART[String(consoleShort || '').toLowerCase().replace(/[\s_]+/g, '')];
  return {
    logoUrl: a?.logo ? `/consoles/${a.logo}/logo.svg` : undefined,
    deviceUrl: a?.device ? `/consoles/${a.device}/device.svg` : undefined,
  };
}

/** Вид устройства по коду консоли. / Device family by console code. */
export function consoleFamily(consoleShort: string): ConsoleFamily {
  const k = String(consoleShort || '').toLowerCase().replace(/[\s_]+/g, '');
  return FAMILY_OF[k] || 'pad';
}

/** Стабильный оттенок консоли, чтобы заглушки разных консолей отличались. / Stable hue per console. */
export function consoleHue(consoleShort: string): number {
  let h = 0;
  for (const ch of String(consoleShort || '').toUpperCase()) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

// Силуэты 64×44, линия currentColor. / 64×44 silhouettes in currentColor.
function Silhouette({ family, className, style }: { family: ConsoleFamily; className?: string; style?: React.CSSProperties }) {
  const common = {
    viewBox: '0 0 64 44',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    style,
    'aria-hidden': true,
  };
  switch (family) {
    case 'cart':
      return (
        <svg {...common}>
          <rect x="6" y="14" width="52" height="22" rx="4" />
          <rect x="20" y="6" width="24" height="12" rx="1.5" />
          <line x1="24" y1="10" x2="40" y2="10" />
          <circle cx="15" cy="25" r="2.4" />
          <line x1="40" y1="25" x2="50" y2="25" />
          <line x1="40" y1="30" x2="50" y2="30" />
        </svg>
      );
    case 'disc':
      return (
        <svg {...common}>
          <rect x="5" y="10" width="54" height="26" rx="4" />
          <circle cx="32" cy="23" r="9" />
          <circle cx="32" cy="23" r="2" />
          <circle cx="12" cy="30" r="1.6" />
          <line x1="47" y1="30" x2="53" y2="30" />
        </svg>
      );
    case 'handheldV':
      return (
        <svg {...common}>
          <rect x="19" y="2" width="26" height="40" rx="3.5" />
          <rect x="23" y="6" width="18" height="15" rx="1.5" />
          <path d="M25 29h6M28 26v6" />
          <circle cx="37" cy="31" r="1.6" />
          <circle cx="40" cy="28" r="1.6" />
        </svg>
      );
    case 'handheldH':
      return (
        <svg {...common}>
          <rect x="3" y="10" width="58" height="26" rx="9" />
          <rect x="19" y="14" width="26" height="18" rx="1.5" />
          <path d="M8 23h6M11 20v6" />
          <circle cx="51" cy="21" r="1.6" />
          <circle cx="55" cy="25" r="1.6" />
        </svg>
      );
    case 'dual':
      return (
        <svg {...common}>
          <rect x="14" y="2" width="36" height="19" rx="2.5" />
          <rect x="20" y="5" width="24" height="13" rx="1" />
          <rect x="14" y="23" width="36" height="19" rx="2.5" />
          <rect x="22" y="26" width="20" height="13" rx="1" />
          <path d="M16.5 32h3M18 30.5v3" />
          <circle cx="47" cy="32" r="1.2" />
        </svg>
      );
    case 'arcade':
      return (
        <svg {...common}>
          <path d="M20 42V6l3-4h18l3 4v36" />
          <rect x="23" y="8" width="18" height="14" rx="1" />
          <path d="M18 26h28l-2 6H20z" />
          <circle cx="26" cy="28.5" r="1.4" />
          <circle cx="36" cy="28.5" r="1.2" />
          <circle cx="40" cy="28.5" r="1.2" />
          <line x1="20" y1="42" x2="44" y2="42" />
        </svg>
      );
    case 'computer':
      return (
        <svg {...common}>
          <rect x="14" y="2" width="36" height="26" rx="2.5" />
          <rect x="18" y="6" width="28" height="18" rx="1" />
          <path d="M6 34h52l-3 8H9z" />
          <line x1="14" y1="38" x2="50" y2="38" />
        </svg>
      );
    case 'ports':
      return (
        <svg {...common}>
          <rect x="6" y="6" width="52" height="32" rx="3" />
          <path d="M14 16l6 5-6 5" />
          <line x1="24" y1="27" x2="34" y2="27" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M18 12h28c7 0 12 7 13 16 1 7-3 10-7 8l-7-6H19l-7 6c-4 2-8-1-7-8 1-9 6-16 13-16z" />
          <path d="M16 20v8M12 24h8" />
          <circle cx="44" cy="21" r="1.8" />
          <circle cx="49" cy="26" r="1.8" />
        </svg>
      );
  }
}

export interface ConsolePlaceholderProps {
  consoleShort: string;
  /** Полное имя консоли для подсказки. / Full console name for the tooltip. */
  consoleName?: string;
  /** Вид медиа — задаёт раскладку. / Media kind: sets the layout. */
  kind: MediaKind;
  /** card — плитка и обложка, thumb — миниатюра строки списка. / card: tile and cover; thumb: list-row thumbnail. */
  size?: 'card' | 'thumb';
  className?: string;
}

/** Контур (белые линии из темы) перекрашиваем маской в цвет консоли. / The outline is recoloured via a CSS mask. */
function DeviceOutline({ url, className }: { url: string; className: string }) {
  const mask = `url("${url}") center / contain no-repeat`;
  return (
    <span
      aria-hidden="true"
      className={`block bg-[hsl(var(--ph-h)_70%_88%)] ${className}`}
      style={{ WebkitMask: mask, mask }}
    />
  );
}

/** Логотип; если файл не загрузился — короткое имя. / Logo; falls back to the short name if the file fails. */
function Logo({ url, label, className, fallback }: { url?: string; label: string; className: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = React.useState(false);
  if (!url || failed) return <>{fallback}</>;
  return (
    <img
      src={url}
      alt={label}
      draggable={false}
      onError={() => setFailed(true)}
      className={`block object-contain drop-shadow-[0_0_5px_rgba(255,255,255,0.35)] ${className}`}
    />
  );
}

/**
 * Заполняет родителя (position: absolute; inset: 0). У родителя должен быть position: relative.
 * Фон всегда тёмный, как у темы Carbon: логотипы рисовались под тёмный фон.
 * Fills the parent (position: absolute; inset: 0). The parent must be position: relative.
 * The background is always dark like the Carbon theme: the logos were drawn for a dark background.
 */
export function ConsolePlaceholder({ consoleShort, consoleName, kind, size = 'card', className = '' }: ConsolePlaceholderProps) {
  const family = consoleFamily(consoleShort);
  const hue = consoleHue(consoleShort);
  const { logoUrl, deviceUrl } = consoleArt(consoleShort);
  const vars = { ['--ph-h' as string]: String(hue) } as React.CSSProperties;
  const tintCls = 'text-[hsl(var(--ph-h)_65%_78%)]';
  const base =
    'absolute inset-0 overflow-hidden select-none ' +
    'bg-[radial-gradient(120%_95%_at_50%_40%,hsl(var(--ph-h)_40%_26%),hsl(var(--ph-h)_35%_8%))] ' +
    className;
  const label = String(consoleShort || '').toUpperCase() || '?';
  const title = consoleName || label;

  const wordmark = (cls: string) => (
    <span className={`inline-block max-w-full truncate rounded-md border-2 border-current px-2 py-0.5 font-black tracking-[0.12em] leading-none ${tintCls} ${cls}`}>
      {label}
    </span>
  );
  const device = (cls: string) =>
    deviceUrl ? <DeviceOutline url={deviceUrl} className={cls} /> : <Silhouette family={family} className={`${cls} ${tintCls}`} />;
  const logo = (cls: string, wm: string) => <Logo url={logoUrl} label={label} className={cls} fallback={wordmark(wm)} />;

  if (size === 'thumb') {
    return (
      <span className={`${base} flex items-center justify-center p-0.5`} style={vars} title={title} data-placeholder="console">
        {logoUrl ? logo('w-full h-full', 'text-[8px]') : deviceUrl ? device('w-full h-full') : <Silhouette family={family} className={`w-[80%] max-h-[80%] ${tintCls}`} />}
      </span>
    );
  }

  if (kind === 'marquee') {
    return (
      <div className={`${base} flex items-center justify-center gap-[6%] px-[6%] py-[10%]`} style={vars} title={title} data-placeholder="console">
        {logo('h-[55%] max-w-[52%]', 'text-base')}
        {device('h-[80%] w-[34%] shrink-0')}
      </div>
    );
  }

  // Боксарт — вертикально, экран (скриншот, титульный, микс) — пошире. Сверху и снизу место под значки карточки.
  // Box art is vertical; a screen (screenshot, title, mix) is wider. Room is left above and below for card badges.
  const tall = kind === 'boxart';
  return (
    <div className={`${base} flex flex-col items-center justify-center gap-[6%] px-[8%] pt-9 pb-9`} style={vars} title={title} data-placeholder="console">
      {device(tall ? 'w-[78%] h-[46%]' : 'w-[60%] h-[48%]')}
      {logo(tall ? 'w-[86%] h-[18%]' : 'w-[72%] h-[24%]', 'text-sm')}
    </div>
  );
}

/**
 * Логотип консоли для списка категорий слева: плашка фиксированной ширины. Светлая — на ней лучше читается
 * большинство логотипов Carbon (тёмно-синие, красные, чёрные); тёмная — для светло-серых (Wii, Amstrad CPC).
 * Нет логотипа — короткое имя.
 * Console logo for the left category list: a fixed-width chip. Light by default (most Carbon logos are navy,
 * red or black and read best there); dark for light-grey ones (Wii, Amstrad CPC). No logo — the short name.
 */
const DARK_CHIP = new Set(['/consoles/wii/logo.svg', '/consoles/amstradcpc/logo.svg']);
export function ConsoleLogoChip({ consoleShort, className = '' }: { consoleShort: string; className?: string }) {
  const { logoUrl } = consoleArt(consoleShort);
  const hue = consoleHue(consoleShort);
  const label = String(consoleShort || '').toUpperCase() || '?';
  const vars = { ['--ph-h' as string]: String(hue) } as React.CSSProperties;
  const dark = !!logoUrl && DARK_CHIP.has(logoUrl);
  return (
    <span
      className={
        'flex items-center justify-center shrink-0 overflow-hidden rounded-md px-1.5 py-0.5 select-none ring-1 ' +
        (dark
          ? 'bg-slate-800 ring-slate-900/20 dark:ring-white/10 '
          : 'bg-white ring-slate-300 dark:bg-slate-200 dark:ring-white/10 ') +
        className
      }
      style={vars}
      data-console-chip={label}
    >
      <Logo
        url={logoUrl}
        label={label}
        className="h-full w-full"
        fallback={
          <span className="max-w-full truncate text-[11px] font-black tracking-[0.1em] leading-none text-[hsl(var(--ph-h)_55%_32%)]">
            {label}
          </span>
        }
      />
    </span>
  );
}
