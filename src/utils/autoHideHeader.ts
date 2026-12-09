// RU: Шапка Библиотеки (поиск, фильтры, сортировка) прячется при прокрутке вниз и выезжает при прокрутке вверх.
//     Решение вынесено в чистую функцию, чтобы проверять его тестом без браузера.
// EN: The Library header (search, filters, sorting) hides on scroll down and slides back on scroll up.
//     The decision is a pure function so a test can check it without a browser.

export interface AutoHideInput {
  /** Прокрутка сейчас и в прошлый раз. / Scroll position now and last time. */
  y: number;
  lastY: number;
  /** Где шапка кончается в обычном потоке (её верх + высота). / Where the header ends in normal flow. */
  headerBottom: number;
  hidden: boolean;
  /** Фокус в шапке (поиск, открытое меню): не прятать. / Focus is inside the header: never hide. */
  pinned: boolean;
}

/** Сколько пикселей прокрутки считать намерением, а не дрожанием. / Pixels of scroll that count as intent. */
export const AUTO_HIDE_THRESHOLD = 6;

export function nextHeaderHidden({ y, lastY, headerBottom, hidden, pinned }: AutoHideInput): boolean {
  if (pinned) return false;
  // Пока шапка на своём месте в потоке, она видна. / While the header sits in its own place it is shown.
  if (y <= headerBottom) return false;
  const dy = y - lastY;
  if (dy > AUTO_HIDE_THRESHOLD) return true;
  if (dy < -AUTO_HIDE_THRESHOLD) return false;
  return hidden;
}
