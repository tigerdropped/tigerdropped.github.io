// Gallery card & series group templates (kept separate from the modal UI).

import { assetUrl, botPageUrl, displayName, escapeHtml, getSeriesList, newestFirst } from './data.js';

export function renderBotCard(bot, galleryFilter = 'all') {
  const image = assetUrl(bot.image);
  const card = assetUrl(bot.card);
  const title = escapeHtml(displayName(bot));
  const safeId = escapeHtml(bot.id);

  const tags = (bot.tags || [])
    .filter(Boolean)
    .map(tag => `<span class="tag">${escapeHtml(tag)}</span>`)
    .join('');

  const analyticsParts = [];
  if (bot.alts) analyticsParts.push('<span class="alt-count">Alts available</span>');
  if (bot.scripts?.length) analyticsParts.push(`<span class="script-count">${bot.scripts.length} Script(s)</span>`);
  if (bot.extraImages?.length) analyticsParts.push(`<span class="extra-count">${bot.extraImages.length} Extra(s)</span>`);

  const bundleAction = bot.bundle
    ? `<a class="btn" href="${assetUrl(bot.bundle)}" download="${safeId}.zip">Get .zip</a>`
    : '';

  return `
    <article class="card ${bot.legacy ? 'legacy' : ''}">
      <img src="${image}" alt="${title}" loading="lazy">
      <a class="redirect-overlay" href="${botPageUrl(bot.id, galleryFilter)}" data-bot-id="${safeId}">
        <h3>Click for details</h3>
        <p>Trope, backstory, scenario, extra images &amp; more.</p>
      </a>
      <div class="char-name">
        <h3>${title}</h3>
        ${bot.altName ? `<h5>${escapeHtml(bot.altName)}</h5>` : ''}
        ${bot.series ? `<h6>${escapeHtml(bot.series)}</h6>` : ''}
      </div>
      <section class="char-description">
        <div class="char-tags flex-row">
          ${bot.legacy ? '<span class="badge">Legacy</span>' : ''}
          ${bot.altLabel ? `<span class="badge">${escapeHtml(bot.altLabel)}</span>` : ''}
          ${tags}
        </div>
        <div class="char-analytics flex-row">${analyticsParts.join('')}</div>
        ${bot.previewText ? `<p>${bot.previewText}</p>` : ''}
      </section>
      <div class="char-actions flex-row">
        <a class="btn" href="${image}" download="${safeId}.png">Get .png</a>
        <a class="btn" href="${card}" download="${safeId}.json">Get .json</a>
        ${bundleAction}
      </div>
    </article>`;
}

export function renderBotCards(bots, galleryFilter = 'all') {
  if (!bots.length) {
    return '<p class="empty-state">No characters here yet.</p>';
  }
  return bots.map(bot => renderBotCard(bot, galleryFilter)).join('');
}

export function renderSeriesGroups(bots) {
  const seriesNames = getSeriesList(bots);
  if (!seriesNames.length) {
    return '<p class="empty-state">No series groups yet.</p>';
  }

  return seriesNames
    .map(seriesName => {
      const members = bots
        .filter(bot => (bot.series || '').trim() === seriesName)
        .sort(newestFirst('dateCreated'));

      return `
        <div class="series-group">
          <div class="series-group-header flex-row">
            <h3>${escapeHtml(seriesName)}</h3>
            <span class="tag">${members.length} bot${members.length === 1 ? '' : 's'}</span>
          </div>
          <div class="flex-auto-scroll">
            ${members.map(bot => renderBotCard(bot, 'series')).join('')}
          </div>
        </div>`;
    })
    .join('');
}
