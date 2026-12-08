import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { Plus, Star } from 'lucide-react';
import { useI18n } from '../i18n/translations';

/**
 * RU: Сборки боксартами, как карточки в «Инструментах» (бэклог 2026-12-04, №10–11).
 *     Наведение — подсказка, один щелчок — описание в правой колонке, двойной щелчок (или Enter) —
 *     страница сборки со всеми функциями. Последняя карточка раздела своих сборок — «+» (собрать свою).
 * EN: Builds as box art, like the cards in Tools (backlog 2026-12-04, #10–11).
 *     Hover shows a tip, one click shows the description in the right column, a double click (or Enter)
 *     opens the build page with every action. The last card of the own builds section is "+" (make your own).
 */

export type BuildCardTone = 'blue' | 'emerald' | 'violet' | 'amber' | 'rose' | 'cyan' | 'slate' | 'indigo';

const TONE_ART: Record<BuildCardTone, string> = {
  blue: 'from-[#2f5bd3] to-[#1b2f78]',
  emerald: 'from-emerald-500 to-teal-800',
  violet: 'from-violet-500 to-indigo-900',
  amber: 'from-amber-500 to-orange-800',
  rose: 'from-rose-500 to-fuchsia-900',
  cyan: 'from-cyan-500 to-sky-900',
  slate: 'from-slate-500 to-slate-800',
  indigo: 'from-indigo-500 to-slate-900',
};

export interface BuildCardStat {
  label: string;
  value: string;
}

export interface BuildCard {
  /** preset:<id> | saved:<id> | new */
  key: string;
  kind: 'preset' | 'saved' | 'new';
  title: string;
  desc: string;
  /** Short tag in the corner (category or device). */
  badge: string;
  icon: LucideIcon;
  tone: BuildCardTone;
  /** Own build: shows the "own" mark. */
  own?: boolean;
  /** User picture for an own build (data URL). */
  coverDataUrl?: string;
  /** Up to 4 game covers for a collage. */
  covers?: string[];
  /** Number in the top right corner (games). */
  count?: number;
  stats: BuildCardStat[];
  /** Amber line under the title (e.g. updates waiting). */
  note?: string;
}

export interface BuildSection {
  id: string;
  title: string;
  desc: string;
  cards: BuildCard[];
}

const DOTS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14'%3E%3Ccircle cx='2' cy='2' r='1' fill='white' fill-opacity='0.18'/%3E%3C/svg%3E\")";

/** Обложка сборки: своя картинка, коллаж обложек игр или градиент со значком. / Build art. */
export const BuildArt: React.FC<{ card: BuildCard; selected?: boolean; className?: string }> = ({
  card,
  selected,
  className = '',
}) => {
  const { t } = useI18n();
  const Icon = card.icon;
  const covers = (card.covers || []).filter(Boolean).slice(0, 4);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const goodCovers = covers.filter((c) => !broken[c]);
  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-gradient-to-b ${TONE_ART[card.tone]} shadow-sm transition group-hover:shadow-lg ${
        selected ? 'ring-2 ring-accent ring-offset-2 dark:ring-offset-slate-950' : 'ring-1 ring-black/5 group-hover:ring-2 group-hover:ring-accent/60'
      } ${className}`}
    >
      {card.coverDataUrl ? (
        <img src={card.coverDataUrl} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : goodCovers.length > 0 ? (
        <div className={`absolute inset-0 grid ${goodCovers.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} gap-px opacity-90`}>
          {goodCovers.map((src) => (
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              draggable={false}
              onError={() => setBroken((b) => ({ ...b, [src]: true }))}
              className="h-full w-full object-cover"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="absolute inset-0" style={{ backgroundImage: DOTS }} />
          <Icon className="absolute -right-6 top-1/3 h-36 w-36 text-white/10" strokeWidth={1.25} />
          <div className="absolute inset-x-0 top-[24%] flex justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 transition group-hover:scale-105">
              <Icon className="h-8 w-8 text-white drop-shadow" strokeWidth={1.75} />
            </span>
          </div>
        </>
      )}
      <span className="absolute left-2 top-2 max-w-[70%] truncate rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">
        {card.badge}
      </span>
      {typeof card.count === 'number' && (
        <span className="absolute right-2 top-2 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
          {card.count}
        </span>
      )}
      {card.own && (
        <span
          data-build-own
          className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 shadow"
        >
          <Star className="h-3 w-3" />
          {t('bg.own')}
        </span>
      )}
      {(card.coverDataUrl || goodCovers.length > 0) && (
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
      )}
    </div>
  );
};

const TIP_W = 300;

export const BuildsGallery: React.FC<{
  sections: BuildSection[];
  selectedKey: string | null;
  onSelect: (card: BuildCard) => void;
  onOpen: (card: BuildCard) => void;
  /** Card "+" at the end of this section. */
  plusSectionId?: string;
  onCreate: () => void;
  /** Filter chips above the given section. */
  sectionToolbar?: Record<string, React.ReactNode>;
}> = ({ sections, selectedKey, onSelect, onOpen, plusSectionId, onCreate, sectionToolbar }) => {
  const { t } = useI18n();
  const [tip, setTip] = useState<{ card: BuildCard; x: number; y: number } | null>(null);

  const showTip = (card: BuildCard, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const right = r.right + 12 + TIP_W < window.innerWidth;
    setTip({ card, x: right ? r.right + 10 : Math.max(8, r.left - 10 - TIP_W), y: Math.max(8, r.top) });
  };

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);

  const cardBtn = 'group min-w-0 w-[calc(50%-8px)] sm:w-[168px] rounded-xl text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950';

  return (
    <div className="space-y-5" data-builds-gallery>
      {sections.map((s) => (
        <section
          key={s.id}
          data-builds-section={s.id}
          aria-labelledby={`bg-s-${s.id}`}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4"
        >
          <div className="mb-3">
            <h3 id={`bg-s-${s.id}`} className="text-base font-semibold leading-tight text-slate-900 dark:text-slate-100">
              {s.title}
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400 tabular-nums">{s.cards.length}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{s.desc}</p>
          </div>
          {sectionToolbar?.[s.id] && <div className="mb-3">{sectionToolbar[s.id]}</div>}
          <div className="flex flex-wrap items-start justify-center gap-4">
            {s.cards.map((card) => (
              <button
                key={card.key}
                type="button"
                data-build-card={card.key}
                aria-pressed={selectedKey === card.key}
                aria-describedby={tip?.card.key === card.key ? 'bg-tip' : undefined}
                onClick={() => {
                  setTip(null);
                  onSelect(card);
                }}
                onDoubleClick={() => {
                  setTip(null);
                  onOpen(card);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTip(null);
                    onOpen(card);
                  }
                }}
                onMouseEnter={(e) => showTip(card, e.currentTarget)}
                onMouseLeave={() => setTip(null)}
                onFocus={(e) => showTip(card, e.currentTarget)}
                onBlur={() => setTip(null)}
                className={cardBtn}
              >
                <BuildArt card={card} selected={selectedKey === card.key} />
                <div
                  className={`mt-2 line-clamp-2 text-sm font-semibold leading-snug ${
                    selectedKey === card.key ? 'text-accent dark:text-accent-dark' : 'text-slate-900 dark:text-slate-100 group-hover:text-accent dark:group-hover:text-accent-dark'
                  }`}
                >
                  {card.title}
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {card.stats.map((x) => x.value).slice(0, 2).join(' · ')}
                </div>
                {card.note && <div className="truncate text-[11px] font-semibold text-amber-700 dark:text-amber-400">{card.note}</div>}
              </button>
            ))}
            {plusSectionId === s.id && (
              <button
                type="button"
                data-build-card="new"
                onClick={() => {
                  setTip(null);
                  onCreate();
                }}
                className={cardBtn}
              >
                <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 transition group-hover:border-accent group-hover:text-accent dark:group-hover:text-accent-dark">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 transition group-hover:scale-105">
                    <Plus className="h-9 w-9" />
                  </span>
                  <span className="px-3 text-center text-xs font-semibold">{t('bg.new.hint')}</span>
                </div>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-accent dark:group-hover:text-accent-dark">
                  {t('bg.new.title')}
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">{t('bg.new.sub')}</div>
              </button>
            )}
          </div>
        </section>
      ))}

      {tip &&
        createPortal(
          <div
            id="bg-tip"
            role="tooltip"
            className="pointer-events-none fixed z-[45] hidden sm:block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl"
            style={{ left: tip.x, top: tip.y, width: TIP_W }}
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{tip.card.title}</div>
            <p className="mt-1 line-clamp-4 text-xs text-slate-500 dark:text-slate-400">{tip.card.desc}</p>
            <dl className="mt-2 space-y-0.5 text-xs">
              {tip.card.stats.map((x) => (
                <div key={x.label} className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">{x.label}</dt>
                  <dd className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{x.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] font-medium text-accent dark:text-accent-dark">{t('bg.tipHint')}</p>
          </div>,
          document.body
        )}
    </div>
  );
};

/**
 * RU: Уменьшает картинку до обложки 300×400 (JPEG data URL), чтобы заставка своей сборки
 *     хранилась в записи сборки и не раздувала её.
 * EN: Shrinks a picture to a 300×400 cover (JPEG data URL) so an own build's picture
 *     is kept in the build record without bloating it.
 */
export function imageFileToCoverDataUrl(file: File, w = 300, h = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas');
        // Заполнение с обрезкой по центру. / Cover fit, cropped at the center.
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}
