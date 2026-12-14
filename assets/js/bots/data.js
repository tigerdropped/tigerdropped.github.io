// Shared constants, data fetching, and pure helpers for the Bots section.

export const BOTS_ROOT = '/bots';
export const BOTS_JSON = `${BOTS_ROOT}/data.json`;
export const RECENT_COUNT = 5;
export const VALID_FILTERS = new Set(['all', 'latest', 'series', 'legacy']);

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

export function newestFirst(field) {
  return (a, b) => (Date.parse(b[field]) || 0) - (Date.parse(a[field]) || 0);
}

export function displayName(bot) {
  const base = bot.id || bot.name || 'Unnamed';
  return bot.altLabel ? `${base} · ${bot.altLabel}` : base;
}

export function shortName(bot) {
  return bot.name || bot.id || 'Unnamed';
}

export function assetUrl(relativePath) {
  return `${BOTS_ROOT}/${relativePath}`;
}

export function botPageUrl(botId, filter = '') {
  const params = new URLSearchParams({ bot: botId });
  if (filter && filter !== 'all' && VALID_FILTERS.has(filter)) {
    params.set('filter', filter);
  }
  return `${BOTS_ROOT}/index.html?${params.toString()}`;
}

export function getSeriesList(bots) {
  const names = new Set(
    bots.map(bot => (bot.series || '').trim()).filter(Boolean)
  );
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function getAltsForBot(bots, bot) {
  if (!bot?.altGroup) return [];
  return bots
    .filter(candidate => candidate.altGroup === bot.altGroup)
    .sort((a, b) => {
      if (Boolean(a.isAlt) !== Boolean(b.isAlt)) return a.isAlt ? 1 : -1;
      return (Date.parse(a.dateCreated) || 0) - (Date.parse(b.dateCreated) || 0);
    });
}

export function hasBotExtras(bot) {
  return Boolean(bot?.scripts?.length || bot?.extraImages?.length);
}

export function isAltBot(bot) {
  return Boolean(bot?.isAlt || bot?.altLabel);
}

export function filterBots(bots, { filter = 'all', query = '' } = {}) {
  let result = [...bots];

  if (filter === 'latest') {
    result = result.sort(newestFirst('dateAdded')).slice(0, RECENT_COUNT);
  } else {
    result = result.sort(newestFirst('dateCreated'));
  }

  if (filter === 'legacy') {
    result = result.filter(bot => Boolean(bot.legacy));
  } else if (filter === 'series') {
    result = result.filter(bot => Boolean((bot.series || '').trim()));
  }

  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery) {
    result = result.filter(bot => {
      const haystack = [
        bot.id,
        bot.name,
        bot.altName,
        bot.altLabel,
        bot.series,
        ...(bot.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }

  return result;
}

export async function fetchBots() {
  const res = await fetch(BOTS_JSON);
  if (!res.ok) {
    throw new Error(`Could not load ${BOTS_JSON} (${res.status})`);
  }
  const payload = await res.json();
  return Array.isArray(payload.bots) ? payload.bots : [];
}
