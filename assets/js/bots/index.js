// Coordinates loading bot data and hydrating whichever bot containers exist on the current page.

import { fetchBots, newestFirst, RECENT_COUNT } from './data.js';
import { renderBotCards, renderSeriesGroups } from './cards.js';
import { setupModal } from './modal.js';

export async function initBots() {
  const recentFeed = document.querySelector('#recent-bots-feed');
  const fullGallery = document.querySelector('#full-bots-gallery');
  const seriesGallery = document.querySelector('#series-bots-gallery');
  const legacyGallery = document.querySelector('#legacy-bots-gallery');
  const modal = document.querySelector('#bot-modal');

  if (!recentFeed && !fullGallery && !seriesGallery && !legacyGallery && !modal) {
    return;
  }

  let bots = [];
  try {
    bots = await fetchBots();
  } catch (err) {
    console.error(err);
    return;
  }

  if (recentFeed) {
    const latest = [...bots].sort(newestFirst('dateAdded')).slice(0, RECENT_COUNT);
    recentFeed.innerHTML = renderBotCards(latest, 'latest');
  }

  const byCreated = [...bots].sort(newestFirst('dateCreated'));

  if (fullGallery) {
    fullGallery.innerHTML = renderBotCards(byCreated, 'all');
  }

  if (seriesGallery) {
    seriesGallery.innerHTML = renderSeriesGroups(byCreated);
  }

  if (legacyGallery) {
    legacyGallery.innerHTML = renderBotCards(byCreated.filter(bot => bot.legacy), 'legacy');
  }

  if (modal) {
    setupModal(bots, modal);
  }
}
