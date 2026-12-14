// Dedicated modal controller: sidebar filters, minimized thumbnail rail,
// series dropdowns, profile panel, alt switching, extra-images gallery, and lightbox.

import {
  assetUrl,
  displayName,
  escapeHtml,
  filterBots,
  getAltsForBot,
  getSeriesList,
  hasBotExtras,
  isAltBot,
  shortName,
  VALID_FILTERS,
} from './data.js';

const DESKTOP_BREAKPOINT = 960;

export function setupModal(bots, modal) {
  const els = {
    sidebar: modal.querySelector('#modal-sidebar'),
    sidebarToggle: modal.querySelector('#modal-sidebar-toggle'),
    search: modal.querySelector('#modal-search'),
    filterPills: modal.querySelector('#modal-filter-pills'),
    sidebarList: modal.querySelector('#modal-sidebar-list'),

    title: modal.querySelector('#modal-title'),
    subtitle: modal.querySelector('#modal-subtitle'),
    closeBtn: modal.querySelector('#modal-close'),

    portrait: modal.querySelector('#modal-portrait'),
    portraitZoom: modal.querySelector('#modal-portrait-zoom'),
    badges: modal.querySelector('#modal-badges'),
    dates: modal.querySelector('#modal-dates'),
    altsBox: modal.querySelector('#modal-alts'),
    altsList: modal.querySelector('#modal-alts-list'),
    downloadsPrimary: modal.querySelector('#modal-downloads-primary'),
    lorebookWrap: modal.querySelector('#modal-lorebook-wrap'),
    lorebookList: modal.querySelector('#modal-lorebook-list'),
    tags: modal.querySelector('#modal-tags'),

    detailsPane: modal.querySelector('.modal-details'),
    previewQuote: modal.querySelector('#modal-preview-quote'),
    description: modal.querySelector('#modal-description'),
    extrasSection: modal.querySelector('#modal-extras-section'),
    extrasGrid: modal.querySelector('#modal-extras-grid'),
  };

  const lightbox = {
    root: document.querySelector('#image-lightbox'),
    img: document.querySelector('#lightbox-img'),
    closeBtn: document.querySelector('#lightbox-close'),
  };

  const state = {
    currentBotId: null,
    filter: 'all',
    query: '',
    sidebarExpanded: window.innerWidth >= DESKTOP_BREAKPOINT,
    collapsedSeries: new Set(),
  };

  function isDesktop() {
    return window.innerWidth >= DESKTOP_BREAKPOINT;
  }

  function getFilteredBots() {
    return filterBots(bots, {
      filter: state.filter,
      query: state.query,
    });
  }

  function applySidebarState() {
    if (!els.sidebar || !els.sidebarToggle) return;
    // Desktop: expanded <-> minimized thumbnail rail.
    // Mobile: open drawer <-> hidden.
    els.sidebar.classList.toggle('is-minimized', isDesktop() && !state.sidebarExpanded);
    els.sidebar.classList.toggle('is-open', !isDesktop() && state.sidebarExpanded);
    els.sidebarToggle.setAttribute('aria-expanded', String(state.sidebarExpanded));
  }

  function renderCornerIndicators(bot) {
    const dots = [];
    if (bot.legacy) {
      dots.push('<span class="corner-dot dot-legacy" title="Legacy">L</span>');
    }
    if (isAltBot(bot)) {
      dots.push('<span class="corner-dot dot-alt" title="Alt version">A</span>');
    }
    if (hasBotExtras(bot)) {
      dots.push('<span class="corner-dot dot-extras" title="Includes scripts or extra images">+</span>');
    }
    return dots.length ? `<span class="sidebar-corner-dots">${dots.join('')}</span>` : '';
  }

  function renderSidebarItem(bot) {
    const isActive = bot.id === state.currentBotId;
    const first = escapeHtml(shortName(bot));
    const alt = bot.altName ? `<span class="sidebar-bot-alt">${escapeHtml(bot.altName)}</span>` : '';
    const series = bot.series ? `<small class="sidebar-bot-series">${escapeHtml(bot.series)}</small>` : '';
    const tooltip = escapeHtml(displayName(bot));

    return `
      <button
        type="button"
        class="sidebar-bot-item ${isActive ? 'is-active' : ''}"
        data-modal-bot-id="${escapeHtml(bot.id)}"
        title="${tooltip}"
        aria-current="${isActive ? 'true' : 'false'}"
      >
        <span class="sidebar-thumb-wrap">
          <img src="${assetUrl(bot.image)}" alt="${tooltip}" loading="lazy">
          ${renderCornerIndicators(bot)}
        </span>
        <span class="sidebar-bot-text">
          <span class="sidebar-bot-primary">
            <strong>${first}</strong>
            ${alt}
          </span>
          ${series}
        </span>
      </button>`;
  }

  function renderSidebarList() {
    if (els.filterPills) {
      els.filterPills.querySelectorAll('[data-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === state.filter);
      });
    }

    if (!els.sidebarList) return;
    const visibleBots = getFilteredBots();

    if (!visibleBots.length) {
      els.sidebarList.innerHTML = '<p class="modal-empty-note">No matching characters.</p>';
      return;
    }

    // In Series view when expanded, group characters into collapsible series dropdown boxes.
    if (state.filter === 'series' && !(isDesktop() && !state.sidebarExpanded)) {
      const seriesNames = getSeriesList(visibleBots);
      els.sidebarList.innerHTML = seriesNames
        .map(seriesName => {
          const members = visibleBots.filter(b => (b.series || '').trim() === seriesName);
          const isOpen = !state.collapsedSeries.has(seriesName);
          return `
            <details class="sidebar-series-group" data-series-group="${escapeHtml(seriesName)}" ${isOpen ? 'open' : ''}>
              <summary class="sidebar-series-summary">
                <span>${escapeHtml(seriesName)}</span>
                <span class="sidebar-series-count">${members.length}</span>
              </summary>
              <div class="sidebar-series-items">
                ${members.map(renderSidebarItem).join('')}
              </div>
            </details>`;
        })
        .join('');
    } else {
      els.sidebarList.innerHTML = visibleBots.map(renderSidebarItem).join('');
    }

    els.sidebarList
      .querySelector('.sidebar-bot-item.is-active')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function renderProfile(bot) {
    const title = displayName(bot);
    const safeId = escapeHtml(bot.id);
    const imageUrl = assetUrl(bot.image);
    const cardUrl = assetUrl(bot.card);

    if (els.portrait) {
      els.portrait.src = imageUrl;
      els.portrait.alt = title;
    }

    if (els.badges) {
      const badgeItems = [];
      if (bot.legacy) badgeItems.push('<span class="badge">Legacy</span>');
      if (bot.altLabel) badgeItems.push(`<span class="badge">${escapeHtml(bot.altLabel)}</span>`);
      if (bot.series) badgeItems.push(`<span class="tag">${escapeHtml(bot.series)}</span>`);
      els.badges.innerHTML = badgeItems.join('');
      els.badges.classList.toggle('hidden', badgeItems.length === 0);
    }

    if (els.dates) {
      const created = bot.dateCreated ? `<span>Created <strong>${escapeHtml(bot.dateCreated)}</strong></span>` : '';
      const added = bot.dateAdded ? `<span>Added <strong>${escapeHtml(bot.dateAdded)}</strong></span>` : '';
      els.dates.innerHTML = `${created}${added}`;
    }

    const alts = getAltsForBot(bots, bot);
    if (els.altsBox && els.altsList) {
      const hasAlts = alts.length > 1;
      els.altsBox.classList.toggle('hidden', !hasAlts);
      if (hasAlts) {
        els.altsList.innerHTML = alts
          .map(alt => {
            const isCurrent = alt.id === bot.id;
            const chipLabel = alt.altLabel || alt.characterVersion || alt.id;
            return `
              <button
                type="button"
                class="alt-chip ${isCurrent ? 'is-active' : ''}"
                data-modal-bot-id="${escapeHtml(alt.id)}"
                title="${escapeHtml(alt.id)}"
              >
                ${escapeHtml(chipLabel)}
              </button>`;
          })
          .join('');
      }
    }

    // Vertical downloads column (.png, .json, and .zip bundle only if built)
    if (els.downloadsPrimary) {
      const bundleLink = bot.bundle
        ? `<a class="btn" href="${assetUrl(bot.bundle)}" download="${safeId}.zip">Download Bundle (.zip)</a>`
        : '';

      els.downloadsPrimary.innerHTML = `
        <a class="btn" href="${imageUrl}" download="${safeId}.png">Download Card (.png)</a>
        <a class="btn" href="${cardUrl}" download="${safeId}.json">Download Data (.json)</a>
        ${bundleLink}
      `;
    }

    if (els.lorebookWrap && els.lorebookList) {
      const lorebook = bot.lorebook;
      els.lorebookWrap.classList.toggle('hidden', !lorebook?.path);
      if (lorebook?.path) {
        const label = lorebook.bookName || lorebook.name;
        const count = lorebook.entries ? ` (${lorebook.entries})` : '';
        els.lorebookList.innerHTML = `
          <a class="btn-outline modal-script-btn" href="${assetUrl(lorebook.path)}" download="${escapeHtml(lorebook.name)}">
            ${escapeHtml(label)}${escapeHtml(count)}
          </a>`;
      } else {
        els.lorebookList.innerHTML = '';
      }
    }

    if (els.tags) {
      const tags = (bot.tags || []).filter(Boolean);
      els.tags.innerHTML = tags.length
        ? tags.map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')
        : '<span class="modal-empty-note">No tags</span>';
    }
  }

  function renderDetails(bot) {
    if (els.previewQuote) {
      const hasPreview = Boolean(bot.previewText && bot.previewText.trim());
      els.previewQuote.classList.toggle('hidden', !hasPreview);
      els.previewQuote.innerHTML = hasPreview ? bot.previewText : '';
    }

    if (els.description) {
      const hasDescription = Boolean(bot.fullDescription && bot.fullDescription.trim());
      els.description.innerHTML = hasDescription
        ? bot.fullDescription
        : '<p class="modal-empty-note">Coming soon...</p>';

      els.description.querySelectorAll('a[href]').forEach(link => {
        if (!link.getAttribute('target')) link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      });
    }

    if (els.extrasSection && els.extrasGrid) {
      const extras = bot.extraImages || [];
      els.extrasSection.classList.toggle('hidden', extras.length === 0);
      els.extrasGrid.innerHTML = extras
        .map((path, index) => {
          const url = assetUrl(path);
          return `
            <button type="button" class="extra-thumb-btn" data-lightbox-src="${url}" data-lightbox-alt="${escapeHtml(displayName(bot))} extra ${index + 1}">
              <img src="${url}" alt="${escapeHtml(displayName(bot))} extra ${index + 1}" loading="lazy">
            </button>`;
        })
        .join('');
    }
  }

  function buildBotUrl(botId) {
    const params = new URLSearchParams({ bot: botId });
    if (state.filter && state.filter !== 'all') {
      params.set('filter', state.filter);
    }
    return `?${params.toString()}`;
  }

  function openBot(botId, { pushHistory = true, filter = null } = {}) {
    const bot = bots.find(b => b.id === botId);
    if (!bot) return false;

    if (filter && VALID_FILTERS.has(filter)) {
      state.filter = filter;
    }

    state.currentBotId = bot.id;

    if (els.title) els.title.textContent = displayName(bot);
    if (els.subtitle) {
      els.subtitle.textContent = bot.altName || '';
      els.subtitle.classList.toggle('hidden', !bot.altName);
    }

    renderProfile(bot);
    renderDetails(bot);
    renderSidebarList();

    if (pushHistory) {
      const nextUrl = buildBotUrl(bot.id);
      if (location.search !== nextUrl) {
        history.pushState({ botId: bot.id, filter: state.filter }, '', nextUrl);
      }
    }

    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    if (els.detailsPane) els.detailsPane.scrollTop = 0;

    return true;
  }

  function hideModal() {
    modal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    state.currentBotId = null;
    closeLightbox();
  }

  function closeModal({ pushHistory = true } = {}) {
    if (pushHistory && new URLSearchParams(location.search).has('bot')) {
      history.pushState({}, '', location.pathname);
    }
    hideModal();
  }

  function stepBot(delta) {
    const list = getFilteredBots();
    const pool = list.length ? list : bots;
    if (!pool.length) return;
    const currentIndex = pool.findIndex(b => b.id === state.currentBotId);
    const nextIndex = currentIndex === -1
      ? 0
      : (currentIndex + delta + pool.length) % pool.length;
    openBot(pool[nextIndex].id);
  }

  function openLightbox(src, alt = '') {
    if (!lightbox.root || !lightbox.img || !src) return;
    lightbox.img.src = src;
    lightbox.img.alt = alt;
    lightbox.root.classList.remove('hidden');
  }

  function closeLightbox() {
    if (!lightbox.root || !lightbox.img) return;
    lightbox.root.classList.add('hidden');
    lightbox.img.src = '';
  }

  function syncWithURL() {
    const params = new URLSearchParams(location.search);
    const botId = params.get('bot');
    const urlFilter = params.get('filter');
    if (botId) {
      const opened = openBot(botId, {
        pushHistory: false,
        filter: VALID_FILTERS.has(urlFilter) ? urlFilter : null,
      });
      if (!opened) hideModal();
    } else {
      hideModal();
    }
  }

  document.addEventListener('click', event => {
    const galleryTrigger = event.target.closest('[data-bot-id]');
    if (galleryTrigger) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const sourceGallery = galleryTrigger.closest('[data-gallery-filter]');
      const sourceFilter = sourceGallery?.dataset.galleryFilter || 'all';
      openBot(galleryTrigger.dataset.botId, { filter: sourceFilter });
      return;
    }

    const modalSwitch = event.target.closest('[data-modal-bot-id]');
    if (modalSwitch && modal.contains(modalSwitch)) {
      openBot(modalSwitch.dataset.modalBotId);
      if (!isDesktop() && state.sidebarExpanded && els.sidebar.contains(modalSwitch)) {
        state.sidebarExpanded = false;
        applySidebarState();
      }
      return;
    }

    const filterBtn = event.target.closest('[data-filter]');
    if (filterBtn && els.filterPills?.contains(filterBtn)) {
      state.filter = filterBtn.dataset.filter;
      renderSidebarList();
      return;
    }

    const lbTrigger = event.target.closest('[data-lightbox-src]');
    if (lbTrigger) {
      openLightbox(lbTrigger.dataset.lightboxSrc, lbTrigger.dataset.lightboxAlt || '');
      return;
    }

    if (event.target.closest('#modal-portrait-zoom') && els.portrait?.src) {
      openLightbox(els.portrait.src, els.portrait.alt);
      return;
    }

    if (lightbox.root && !lightbox.root.classList.contains('hidden')) {
      if (event.target === lightbox.root || event.target.closest('#lightbox-close')) {
        closeLightbox();
        return;
      }
    }

    if (event.target.closest('#modal-sidebar-toggle')) {
      state.sidebarExpanded = !state.sidebarExpanded;
      applySidebarState();
      renderSidebarList();
      return;
    }

    if (event.target.closest('#modal-close') || event.target === modal) {
      closeModal();
    }
  });

  // Track collapsed series dropdowns inside the sidebar
  if (els.sidebarList) {
    els.sidebarList.addEventListener('toggle', event => {
      const group = event.target.closest('[data-series-group]');
      if (!group) return;
      const name = group.dataset.seriesGroup;
      if (group.open) state.collapsedSeries.delete(name);
      else state.collapsedSeries.add(name);
    }, true);
  }

  if (els.search) {
    els.search.addEventListener('input', event => {
      state.query = event.target.value;
      renderSidebarList();
    });
  }

  document.addEventListener('keydown', event => {
    if (lightbox.root && !lightbox.root.classList.contains('hidden')) {
      if (event.key === 'Escape') closeLightbox();
      return;
    }

    if (modal.classList.contains('hidden')) return;

    if (event.key === 'Escape') {
      closeModal();
    } else if (event.key === 'ArrowUp' && document.activeElement !== els.search) {
      event.preventDefault();
      stepBot(-1);
    } else if (event.key === 'ArrowDown' && document.activeElement !== els.search) {
      event.preventDefault();
      stepBot(1);
    }
  });

  let wasDesktop = isDesktop();
  window.addEventListener('resize', () => {
    const nowDesktop = isDesktop();
    if (nowDesktop !== wasDesktop) {
      wasDesktop = nowDesktop;
      state.sidebarExpanded = nowDesktop;
      applySidebarState();
      renderSidebarList();
    }
  });

  window.addEventListener('popstate', syncWithURL);

  applySidebarState();
  syncWithURL();
}
