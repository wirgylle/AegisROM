// Проверка связи скраппера (/api/scrape/diag): какие адреса отвечают с этого ПК.
// Нужна, чтобы журнал отличал «нет связи» (интернет, прокси, антивирус, лимит GitHub)
// от «игры нет в базе» и от «не отвечает само ядро AegisROM».
// Scraper connection check (/api/scrape/diag): which hosts answer from this PC, so the log tells
// "no connection" (internet, proxy, antivirus, GitHub quota) from "not in the database" and from
// "the AegisROM core itself is not answering".

export interface HostCheck {
  id: 'github-api' | 'github-raw' | 'libretro' | 'screenscraper' | string;
  host: string;
  ok: boolean;
  status?: number;
  ms: number;
  error?: string;
  remaining?: number;
  reset?: string;
}

type Tf = (key: string, vars?: Record<string, string | number>) => string;

// Строка журнала по одному адресу. / One log line per host.
export function hostCheckLine(c: HostCheck, tf: Tf): string {
  if (!c.ok) return tf('scrape.diag.hostFail', { host: c.host, error: c.error || `HTTP ${c.status ?? '?'}` });
  if (c.id === 'github-api' && c.remaining === 0) return tf('scrape.diag.ghQuota', { host: c.host, reset: c.reset || '?' });
  return tf('scrape.diag.hostOk', { host: c.host, ms: c.ms });
}

// Итог в одну строку: что делать пользователю. Пусто — всё отвечает.
// One-line verdict: what the user should do. Empty when everything answers.
export function diagVerdictKey(hosts: HostCheck[]): string {
  const by = (id: string) => hosts.find((h) => h.id === id);
  const all = hosts.length > 0 && hosts.every((h) => !h.ok);
  if (all) return 'scrape.diag.verdict.offline';
  const raw = by('github-raw');
  const api = by('github-api');
  const lr = by('libretro');
  if (raw && !raw.ok && lr && !lr.ok) return 'scrape.diag.verdict.libretroBlocked';
  if (api && api.ok && api.remaining === 0) return 'scrape.diag.verdict.ghQuota';
  return '';
}

// Причины «нет связи» из результатов источников: разные тексты, не больше limit.
// Distinct "no connection" reasons from source results, at most limit.
export function distinctNetworkReasons(results: Iterable<{ reasonCode?: string; reason?: string } | undefined>, limit = 3): string[] {
  const out: string[] = [];
  for (const r of results) {
    if (!r || r.reasonCode !== 'network' || !r.reason) continue;
    if (!out.includes(r.reason)) out.push(r.reason);
    if (out.length >= limit) break;
  }
  return out;
}

export async function fetchScrapeDiag(): Promise<HostCheck[] | null> {
  try {
    const r = await fetch('/api/scrape/diag');
    if (!r.ok) return null;
    const out = await r.json();
    return Array.isArray(out?.hosts) ? out.hosts : null;
  } catch {
    return null;
  }
}
