// RU: Заглушка вместо картинки игры: силуэт консоли и её надпись-логотип, без названия игры
//     (название и так подписано под карточкой). Раскладка подстраивается под выбранный вид медиа:
//     боксарт — вертикально, как коробка; скриншот/титульный/микс — как экран 4:3; баннер — в строку.
//     Настоящих логотипов и фото консолей в проекте нет, лицензионные ассеты не берём:
//     силуэты нарисованы здесь, «логотип» — короткое имя консоли нейтральным шрифтом.
// EN: Placeholder instead of a game picture: a console silhouette and its wordmark, no game title
//     (the title is already under the card). The layout follows the picked media kind:
//     box art is vertical like a box; screenshot/title/mix is a 4:3 screen; banner is one row.
//     The project has no real console logos or photos and we do not ship licensed assets:
//     the silhouettes are drawn here and the "logo" is the console's short name in a neutral font.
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

/**
 * Заполняет родителя (position: absolute; inset: 0). У родителя должен быть position: relative.
 * Fills the parent (position: absolute; inset: 0). The parent must be position: relative.
 */
export function ConsolePlaceholder({ consoleShort, consoleName, kind, size = 'card', className = '' }: ConsolePlaceholderProps) {
  const family = consoleFamily(consoleShort);
  const hue = consoleHue(consoleShort);
  // Цвет консоли через --ph-h: светлая и тёмная тема берут свою яркость. / Console colour via --ph-h for both themes.
  const vars = { ['--ph-h' as string]: String(hue) } as React.CSSProperties;
  const tintCls = 'text-[hsl(var(--ph-h)_60%_45%)] dark:text-[hsl(var(--ph-h)_70%_68%)]';
  const base =
    'absolute inset-0 overflow-hidden select-none ' +
    'bg-[radial-gradient(120%_90%_at_50%_35%,hsl(var(--ph-h)_70%_92%),hsl(var(--ph-h)_25%_82%))] ' +
    'dark:bg-[radial-gradient(120%_90%_at_50%_35%,hsl(var(--ph-h)_35%_22%),hsl(var(--ph-h)_30%_9%))] ' +
    className;
  const label = String(consoleShort || '').toUpperCase() || '?';
  const bg = vars;
  if (size === 'thumb') {
    return (
      <span className={`${base} flex items-center justify-center`} style={bg} title={consoleName || label} data-placeholder="console">
        <Silhouette family={family} className={`w-[70%] max-h-[80%] ${tintCls}`} />
      </span>
    );
  }

  // Надпись-логотип: рамка в цвете консоли. / Wordmark: a frame in the console colour.
  const wordmark = (cls: string) => (
    <span
      className={`inline-block max-w-full truncate rounded-md border-2 border-current px-2 py-0.5 font-black tracking-[0.12em] leading-none bg-white/60 dark:bg-slate-950/50 ${tintCls} ${cls}`}
    >
      {label}
    </span>
  );

  if (kind === 'marquee') {
    return (
      <div className={`${base} flex items-center justify-center gap-3 px-4`} style={bg} title={consoleName || label} data-placeholder="console">
        <Silhouette family={family} className={`h-[62%] max-w-[38%] shrink-0 ${tintCls}`} />
        {wordmark('text-base')}
      </div>
    );
  }

  if (kind === 'boxart') {
    // Коробка: полоса-корешок сверху, силуэт по центру, логотип внизу. / Box: spine strip on top, silhouette, logo below.
    return (
      <div className={`${base} flex flex-col items-center justify-center gap-[7%] px-3`} style={bg} title={consoleName || label} data-placeholder="console">
        <span className={`absolute inset-x-0 top-0 h-[7%] bg-current opacity-80 ${tintCls}`} aria-hidden="true" />
        <Silhouette family={family} className={`w-[62%] max-h-[42%] ${tintCls}`} />
        {wordmark('text-sm')}
      </div>
    );
  }

  // Экран 4:3: скриншот, титульный, микс. / A 4:3 screen: screenshot, title screen, mix.
  return (
    <div className={`${base} flex flex-col items-center justify-center gap-[6%] px-3`} style={bg} title={consoleName || label} data-placeholder="console">
      <Silhouette family={family} className={`w-[42%] max-h-[48%] ${tintCls}`} />
      {wordmark('text-sm')}
    </div>
  );
}
