/**
 * Museum & Cosmic API Universe
 * Integrates 4 Real Public APIs:
 *  1. Art Institute of Chicago (via Flask backend proxy /api/data & /api/image)
 *  2. The Metropolitan Museum of Art Open Access API
 *  3. NASA Image & Video Library API
 *  4. DummyJSON Random Quotes API
 */
document.addEventListener('DOMContentLoaded', () => {
  const SOURCE_CONFIG = {
    artic: {
      label: 'Art Institute of Chicago',
      endpoint: 'API: api.artic.edu (via Flask proxy)',
      placeholder: 'Search artworks by title or artist (e.g. Monet, Landscape, Flowers)...',
      meta2Label: 'Medium & Materials',
      meta3Label: 'Place of Origin',
      filters: [
        { label: 'All Masterpieces', query: '' },
        { label: 'Landscapes & Nature', query: 'landscape' },
        { label: 'Gardens & Flowers', query: 'flowers' },
        { label: 'Architecture & Cities', query: 'architecture' },
        { label: 'Still Life', query: 'still life' }
      ]
    },
    books: {
      label: 'Bookmark Library',
      endpoint: 'API: openlibrary.org',
      placeholder: 'Search books or authors (e.g. Dune, Austen, Harry Potter, Classic)...',
      meta2Label: 'Subjects / Genre',
      meta3Label: 'Edition Count',
      filters: [
        { label: 'Classics', query: 'classic literature' },
        { label: 'Fantasy', query: 'fantasy fiction' },
        { label: 'Science Fiction', query: 'science fiction' },
        { label: 'Romance', query: 'romance novel' },
        { label: 'Mystery & Thriller', query: 'mystery thriller' }
      ]
    },
    nasa: {
      label: 'NASA Space Archive',
      endpoint: 'API: images-api.nasa.gov',
      placeholder: 'Search cosmos (e.g. Nebula, Galaxy, Saturn, Hubble, Aurora)...',
      meta2Label: 'Mission / Center',
      meta3Label: 'Media Type',
      filters: [
        { label: 'Nebulae', query: 'nebula' },
        { label: 'Galaxies', query: 'galaxy' },
        { label: 'Saturn & Planets', query: 'saturn' },
        { label: 'Earth & Aurora', query: 'aurora' },
        { label: 'Hubble Deep Space', query: 'hubble' }
      ]
    }
  };

  // DOM References
  const sourceTabs = document.querySelectorAll('.source-tab');
  const filterPillsEl = document.getElementById('filter-pills');
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const surpriseBtn = document.getElementById('surprise-btn');

  const artworkGrid = document.getElementById('artwork-grid');
  const resultsMeta = document.getElementById('results-meta');
  const endpointTag = document.getElementById('source-endpoint-tag');

  const loadingState = document.getElementById('loading-state');
  const errorState = document.getElementById('error-state');
  const errorMessage = document.getElementById('error-message');
  const emptyState = document.getElementById('empty-state');
  const retryBtn = document.getElementById('retry-btn');
  const resetSearchBtn = document.getElementById('reset-search-btn');

  // Quote elements
  const quoteTextEl = document.getElementById('quote-text');
  const quoteAuthorEl = document.getElementById('quote-author');
  const refreshQuoteBtn = document.getElementById('refresh-quote-btn');

  // Modal elements
  const detailModal = document.getElementById('detail-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const modalSourceTag = document.getElementById('modal-source-tag');
  const modalImage = document.getElementById('modal-image');
  const modalTitle = document.getElementById('modal-title');
  const modalArtist = document.getElementById('modal-artist');
  const modalDesc = document.getElementById('modal-desc');
  const modalDate = document.getElementById('modal-date');
  const modalMeta2Label = document.getElementById('modal-meta2-label');
  const modalMedium = document.getElementById('modal-medium');
  const modalMeta3Label = document.getElementById('modal-meta3-label');
  const modalPlace = document.getElementById('modal-place');
  const modalId = document.getElementById('modal-id');
  const modalFavBtn = document.getElementById('modal-fav-btn');
  const modalReadBtn = document.getElementById('modal-read-btn');
  const modalExtLink = document.getElementById('modal-ext-link');

  // Bookmark Reader elements
  const bookReader = document.getElementById('book-reader');
  const bmReaderClose = document.getElementById('bm-reader-close');
  const bmReaderTitle = document.getElementById('bm-reader-title');
  const bmReaderAuthor = document.getElementById('bm-reader-author');
  const bmReaderCover = document.getElementById('bm-reader-cover');
  const bmReaderH1 = document.getElementById('bm-reader-h1');
  const bmReaderByline = document.getElementById('bm-reader-byline');
  const bmReaderDetails = document.getElementById('bm-reader-details');
  const bmReaderText = document.getElementById('bm-reader-text');
  const bmZoomIn = document.getElementById('bm-zoom-in');
  const bmZoomOut = document.getElementById('bm-zoom-out');
  const bmZoomVal = document.getElementById('bm-zoom-val');
  const bmVoiceBtn = document.getElementById('bm-voice-btn');
  const bmOpenLibLink = document.getElementById('bm-openlib-link');
  const bmThemeBtns = document.querySelectorAll('.bm-theme-btn');

  // Favorites drawer elements
  const openFavBtn = document.getElementById('open-favorites-btn');
  const closeFavBtn = document.getElementById('close-fav-btn');
  const favDrawerBackdrop = document.getElementById('fav-drawer-backdrop');
  const favListEl = document.getElementById('fav-list');
  const favCountEl = document.getElementById('fav-count');
  const clearFavsBtn = document.getElementById('clear-favs-btn');

  // State
  let activeSource = 'artic';
  let activeQuery = '';
  let activeCategory = '';
  let currentItems = [];
  let activeModalItem = null;
  const FAV_KEY = 'digital_world_api_favorites_v1';
  let favorites = loadFavorites();

  // -------------------------------------------------------------------------
  // Favorites Persistence
  // -------------------------------------------------------------------------
  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {}
    updateFavCount();
  }

  function favKeyOf(item) {
    return `${item.source}:${item.id}`;
  }

  function isFavorited(item) {
    const k = favKeyOf(item);
    return favorites.some(f => favKeyOf(f) === k);
  }

  function toggleFavorite(item) {
    if (!item) return;
    const k = favKeyOf(item);
    if (isFavorited(item)) {
      favorites = favorites.filter(f => favKeyOf(f) !== k);
    } else {
      favorites.unshift(item);
    }
    saveFavorites();
    renderFavoritesList();
    syncHeartButtons();
    if (activeModalItem && favKeyOf(activeModalItem) === k) {
      updateModalFavBtn(activeModalItem);
    }
  }

  function updateFavCount() {
    favCountEl.textContent = favorites.length;
  }

  function syncHeartButtons() {
    document.querySelectorAll('.card-fav-toggle').forEach(btn => {
      const idx = Number(btn.dataset.index);
      const item = currentItems[idx];
      if (!item) return;
      const saved = isFavorited(item);
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '♥' : '♡';
    });
  }

  function renderFavoritesList() {
    if (favorites.length === 0) {
      favListEl.innerHTML = `<div class="fav-empty">Your curated collection is empty.<br>Click the <strong>♡</strong> heart on any artwork or cosmic photo to save it here!</div>`;
      return;
    }
    favListEl.innerHTML = favorites.map((item, i) => `
      <div class="fav-item">
        <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}">
        <div class="fav-item-info">
          <div class="fav-item-title">${escapeHtml(item.title)}</div>
          <div class="fav-item-sub">${escapeHtml(item.sourceLabel)} · ${escapeHtml(item.artist)}</div>
        </div>
        <button type="button" class="fav-remove-btn" data-fav-idx="${i}" title="Remove">✕</button>
      </div>
    `).join('');

    favListEl.querySelectorAll('.fav-remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.favIdx);
        favorites.splice(idx, 1);
        saveFavorites();
        renderFavoritesList();
        syncHeartButtons();
      });
    });
  }

  // -------------------------------------------------------------------------
  // API #4: Live Inspirational Quote (DummyJSON Quotes)
  // -------------------------------------------------------------------------
  async function loadRandomQuote() {
    quoteAuthorEl.textContent = '— Fetching live wisdom...';
    try {
      const res = await fetch('https://dummyjson.com/quotes/random');
      if (!res.ok) throw new Error('Quote unavailable');
      const data = await res.json();
      if (data && data.quote) {
        quoteTextEl.textContent = data.quote;
        quoteAuthorEl.textContent = `— ${data.author || 'Unknown'} · Live Quote API`;
      }
    } catch {
      quoteTextEl.textContent = 'Imagination is more important than knowledge.';
      quoteAuthorEl.textContent = '— Albert Einstein';
    }
  }

  refreshQuoteBtn.addEventListener('click', loadRandomQuote);

  // -------------------------------------------------------------------------
  // API #1: Art Institute of Chicago (Existing Flask Proxy)
  // -------------------------------------------------------------------------
  async function fetchArtic(query, category) {
    const params = new URLSearchParams();
    if (query.trim()) params.append('q', query.trim());
    if (category.trim()) params.append('category', category.trim());

    const res = await fetch(`/api/data?${params.toString()}`);
    if (!res.ok) throw new Error(`Art Institute proxy returned HTTP ${res.status}`);
    const data = await res.json();
    if (data.status === 'error') throw new Error(data.message || 'Error fetching artworks');

    return (data.artworks || []).map(art => ({
      source: 'artic',
      sourceLabel: 'Art Institute of Chicago',
      id: art.id,
      title: art.title || 'Untitled Work',
      artist: art.artist || 'Artist Unknown',
      date: art.date || 'Date Unrecorded',
      medium: art.medium || 'Medium not documented',
      place: art.place_of_origin || 'Origin unspecified',
      description: '',
      image_url: art.image_url,
      ext_url: art.id ? `https://www.artic.edu/artworks/${art.id}` : ''
    }));
  }

  // -------------------------------------------------------------------------
  // API #2: The Metropolitan Museum of Art Open Access API
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // API #2: Open Library Books API (Bookmark Live Library)
  // -------------------------------------------------------------------------
  async function fetchBooks(query, category) {
    const q = (query || category || 'classic literature').trim();
    const res = await fetch(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=28&fields=key,title,author_name,first_publish_year,cover_i,subject,edition_count,first_sentence`
    );
    if (!res.ok) throw new Error(`Open Library API returned HTTP ${res.status}`);
    const data = await res.json();
    const docs = data.docs || [];

    return docs
      .filter(d => d.title && d.cover_i)
      .slice(0, 24)
      .map(d => {
        const author = (d.author_name && d.author_name.slice(0, 2).join(', ')) || 'Unknown Author';
        const subjects = (d.subject && d.subject.slice(0, 3).join(' · ')) || 'Literature';
        const sentence = Array.isArray(d.first_sentence)
          ? d.first_sentence[0]
          : (typeof d.first_sentence === 'string' ? d.first_sentence : '');
        return {
          source: 'books',
          sourceLabel: 'Bookmark Library',
          id: d.key || d.cover_i,
          workKey: d.key || '',
          title: d.title,
          artist: author,
          date: d.first_publish_year ? String(d.first_publish_year) : 'Edition',
          medium: subjects,
          place: d.edition_count ? `${d.edition_count} editions` : 'Open Library',
          description: sentence || 'Click "Open Reader & AI Voice" to load the full description, zoom text, change library color palette, and listen aloud.',
          image_url: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,
          ext_url: d.key ? `https://openlibrary.org${d.key}` : ''
        };
      });
  }

  // -------------------------------------------------------------------------
  // API #3: NASA Image & Video Library API
  // -------------------------------------------------------------------------
  async function fetchNasa(query, category) {
    const q = (query || category || 'nebula').trim();
    const res = await fetch(
      `https://images-api.nasa.gov/search?media_type=image&page_size=30&q=${encodeURIComponent(q)}`
    );
    if (!res.ok) throw new Error(`NASA API returned HTTP ${res.status}`);
    const data = await res.json();
    const items = (data.collection && data.collection.items) || [];

    return items
      .filter(it => it.data && it.data[0] && it.links && it.links.length > 0)
      .slice(0, 24)
      .map(it => {
        const meta = it.data[0];
        const rawDate = meta.date_created ? meta.date_created.slice(0, 10) : 'Archive';
        const bestLink = it.links.find(l => l.href && l.href.includes('~medium'))
          || it.links.find(l => l.rel === 'preview')
          || it.links[0];
        return {
          source: 'nasa',
          sourceLabel: 'NASA Space Archive',
          id: meta.nasa_id,
          title: meta.title || 'Deep Space Capture',
          artist: meta.photographer || meta.center || 'NASA / ESA',
          date: rawDate,
          medium: meta.center ? `NASA ${meta.center}` : 'Deep Space Imagery',
          place: 'Image · Public Domain',
          description: (meta.description || '').replace(/<[^>]+>/g, '').slice(0, 360),
          image_url: bestLink.href,
          ext_url: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}`
        };
      });
  }

  // -------------------------------------------------------------------------
  // Unified Loader & Renderer
  // -------------------------------------------------------------------------
  function renderFilters() {
    const cfg = SOURCE_CONFIG[activeSource];
    searchInput.placeholder = cfg.placeholder;
    endpointTag.textContent = cfg.endpoint;

    filterPillsEl.innerHTML = cfg.filters.map((f, i) => `
      <button type="button" class="filter-pill ${i === 0 ? 'active' : ''}" data-query="${escapeHtml(f.query)}">
        ${escapeHtml(f.label)}
      </button>
    `).join('');

    activeCategory = cfg.filters[0] ? cfg.filters[0].query : '';

    filterPillsEl.querySelectorAll('.filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        filterPillsEl.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        activeCategory = pill.dataset.query || '';
        loadCurrentSource();
      });
    });
  }

  async function loadCurrentSource() {
    showLoading();
    try {
      let items = [];
      if (activeSource === 'artic') {
        items = await fetchArtic(activeQuery, activeCategory);
      } else if (activeSource === 'books') {
        items = await fetchBooks(activeQuery, activeCategory);
      } else {
        items = await fetchNasa(activeQuery, activeCategory);
      }
      currentItems = items;
      renderGallery(items);
    } catch (err) {
      console.error('API Universe Error:', err);
      showError(err.message);
    }
  }

  function renderGallery(items) {
    hideAllStates();
    if (!items || items.length === 0) {
      emptyState.style.display = 'block';
      resultsMeta.textContent = 'Showing 0 results';
      return;
    }

    resultsMeta.textContent = `Displaying ${items.length} live discoveries from ${SOURCE_CONFIG[activeSource].label}`;
    artworkGrid.innerHTML = '';

    items.forEach((item, index) => {
      const saved = isFavorited(item);
      const card = document.createElement('article');
      card.className = item.source === 'books' ? 'art-card book-card' : 'art-card';
      card.style.animationDelay = `${Math.min(index * 40, 480)}ms`;

      card.innerHTML = `
        <div class="art-thumb-wrapper">
          <img
            src="${escapeHtml(item.image_url)}"
            alt="${escapeHtml(item.title)}"
            class="art-thumb"
            loading="lazy"
            onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
          >
          <div class="art-img-fallback" style="display:none;">
            <span style="font-size:1.7rem;">🖼️</span>
            <span>Archive Preview Unavailable</span>
          </div>
          <span class="art-card-badge">${escapeHtml(item.sourceLabel)}</span>
          <button type="button" class="card-fav-toggle ${saved ? 'saved' : ''}" data-index="${index}" title="Save to favorites">
            ${saved ? '♥' : '♡'}
          </button>
        </div>
        <div class="art-card-body">
          <h3 class="art-title">${escapeHtml(item.title)}</h3>
          <p class="art-artist">${escapeHtml(item.artist)}</p>
          <p class="art-date">${escapeHtml(item.date)}</p>
          <div class="art-card-footer">
            <button type="button" class="btn-details" data-index="${index}">Inspect Details</button>
          </div>
        </div>
      `;
      artworkGrid.appendChild(card);
    });

    artworkGrid.querySelectorAll('.btn-details').forEach(btn => {
      btn.addEventListener('click', () => {
        openModal(currentItems[Number(btn.dataset.index)]);
      });
    });

    artworkGrid.querySelectorAll('.card-fav-toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(currentItems[Number(btn.dataset.index)]);
      });
    });
  }

  // -------------------------------------------------------------------------
  // Modal Controls
  // -------------------------------------------------------------------------
  function updateModalFavBtn(item) {
    const saved = isFavorited(item);
    modalFavBtn.classList.toggle('saved', saved);
    modalFavBtn.innerHTML = saved ? '<span>♥</span> Saved in Favorites' : '<span>♡</span> Save to Favorites';
  }

  function openModal(item) {
    if (!item) return;
    activeModalItem = item;
    const cfg = SOURCE_CONFIG[item.source] || SOURCE_CONFIG.artic;

    modalSourceTag.textContent = item.sourceLabel;
    modalImage.src = item.image_url;
    modalImage.alt = item.title;
    modalTitle.textContent = item.title;
    modalArtist.textContent = item.artist;
    modalDate.textContent = item.date;
    modalMeta2Label.textContent = cfg.meta2Label;
    modalMedium.textContent = item.medium;
    modalMeta3Label.textContent = cfg.meta3Label;
    modalPlace.textContent = item.place;
    modalId.textContent = item.id || 'N/A';

    if (item.description) {
      modalDesc.textContent = item.description;
      modalDesc.hidden = false;
    } else {
      modalDesc.hidden = true;
    }

    if (item.ext_url) {
      modalExtLink.href = item.ext_url;
      modalExtLink.hidden = false;
    } else {
      modalExtLink.hidden = true;
    }

    if (modalReadBtn) {
      modalReadBtn.hidden = item.source !== 'books';
    }

    updateModalFavBtn(item);
    detailModal.classList.add('open');
    detailModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    detailModal.classList.remove('open');
    detailModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  modalFavBtn.addEventListener('click', () => toggleFavorite(activeModalItem));
  if (modalReadBtn) {
    modalReadBtn.addEventListener('click', () => {
      if (activeModalItem && activeModalItem.source === 'books') {
        closeModal();
        openBookReader(activeModalItem);
      }
    });
  }
  closeModalBtn.addEventListener('click', closeModal);

  // -------------------------------------------------------------------------
  // Bookmark Live Reader (Zoom In/Out, 5 Color Palettes, AI Voice Reader)
  // -------------------------------------------------------------------------
  let bmFontSize = Number(localStorage.getItem('bm_reader_font') || 18);
  let bmPalette = localStorage.getItem('bm_reader_palette') || 'parchment';
  let bmSpeaking = false;

  function applyReaderPalette(p) {
    bmPalette = p;
    bookReader.classList.remove('parchment', 'sepia', 'cozy', 'midnight', 'rainy');
    bookReader.classList.add(p);
    bmThemeBtns.forEach(b => b.classList.toggle('active', b.dataset.palette === p));
    try { localStorage.setItem('bm_reader_palette', p); } catch {}
  }

  function applyReaderZoom(sz) {
    bmFontSize = Math.max(14, Math.min(30, sz));
    bmReaderText.style.fontSize = `${bmFontSize}px`;
    bmZoomVal.textContent = `${bmFontSize}px`;
    try { localStorage.setItem('bm_reader_font', String(bmFontSize)); } catch {}
  }

  function stopVoice() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    bmSpeaking = false;
    bmVoiceBtn.classList.remove('speaking');
    bmVoiceBtn.textContent = '🔊 AI Voice Reader';
  }

  async function openBookReader(book) {
    stopVoice();
    bmReaderTitle.textContent = book.title;
    bmReaderAuthor.textContent = book.artist;
    bmReaderCover.src = book.image_url;
    bmReaderCover.alt = `${book.title} cover`;
    bmReaderH1.textContent = book.title;
    bmReaderByline.textContent = `by ${book.artist}`;
    bmReaderDetails.textContent = `${book.date} · ${book.place} · ${book.medium}`;
    bmOpenLibLink.href = book.ext_url || 'https://openlibrary.org';
    bmReaderText.innerHTML = `<p>${escapeHtml(book.description)}</p><p style="opacity:0.65;">Fetching extended synopsis from Open Library...</p>`;

    applyReaderPalette(bmPalette);
    applyReaderZoom(bmFontSize);
    bookReader.classList.add('open');
    bookReader.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (book.workKey) {
      try {
        const res = await fetch(`https://openlibrary.org${book.workKey}.json`);
        if (res.ok) {
          const data = await res.json();
          let desc = '';
          if (typeof data.description === 'string') desc = data.description;
          else if (data.description && typeof data.description.value === 'string') desc = data.description.value;
          const subjects = Array.isArray(data.subjects) ? data.subjects.slice(0, 8).join(' • ') : '';
          if (desc) {
            const paras = desc.split(/\n\n+/).map(p => `<p>${escapeHtml(p.trim())}</p>`).join('');
            bmReaderText.innerHTML = paras + (subjects ? `<p><strong>Topics:</strong> ${escapeHtml(subjects)}</p>` : '');
          } else {
            bmReaderText.innerHTML = `<p>${escapeHtml(book.description)}</p>` + (subjects ? `<p><strong>Topics:</strong> ${escapeHtml(subjects)}</p>` : '');
          }
        }
      } catch {
        bmReaderText.innerHTML = `<p>${escapeHtml(book.description)}</p>`;
      }
    }
  }

  function closeBookReader() {
    stopVoice();
    bookReader.classList.remove('open');
    bookReader.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  bmReaderClose.addEventListener('click', closeBookReader);
  bmZoomIn.addEventListener('click', () => applyReaderZoom(bmFontSize + 2));
  bmZoomOut.addEventListener('click', () => applyReaderZoom(bmFontSize - 2));
  bmThemeBtns.forEach(btn => btn.addEventListener('click', () => applyReaderPalette(btn.dataset.palette)));
  bmVoiceBtn.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) {
      alert('AI Voice Reader is not supported in this browser.');
      return;
    }
    if (bmSpeaking) { stopVoice(); return; }
    const content = `${bmReaderH1.textContent} by ${bmReaderAuthor.textContent}. ${bmReaderText.innerText.trim()}`;
    const utter = new SpeechSynthesisUtterance(content);
    utter.rate = 0.94;
    utter.onend = stopVoice;
    utter.onerror = stopVoice;
    window.speechSynthesis.speak(utter);
    bmSpeaking = true;
    bmVoiceBtn.classList.add('speaking');
    bmVoiceBtn.textContent = '⏹ Stop Reading';
  });
  detailModal.addEventListener('click', (e) => { if (e.target === detailModal) closeModal(); });

  // Favorites drawer events
  openFavBtn.addEventListener('click', () => {
    renderFavoritesList();
    favDrawerBackdrop.classList.add('open');
    favDrawerBackdrop.setAttribute('aria-hidden', 'false');
  });
  closeFavBtn.addEventListener('click', () => {
    favDrawerBackdrop.classList.remove('open');
    favDrawerBackdrop.setAttribute('aria-hidden', 'true');
  });
  favDrawerBackdrop.addEventListener('click', (e) => {
    if (e.target === favDrawerBackdrop) {
      favDrawerBackdrop.classList.remove('open');
      favDrawerBackdrop.setAttribute('aria-hidden', 'true');
    }
  });
  clearFavsBtn.addEventListener('click', () => {
    favorites = [];
    saveFavorites();
    renderFavoritesList();
    syncHeartButtons();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      favDrawerBackdrop.classList.remove('open');
    }
  });

  // -------------------------------------------------------------------------
  // Tab, Search & Surprise Events
  // -------------------------------------------------------------------------
  sourceTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const next = tab.dataset.source;
      if (!next || next === activeSource) return;
      sourceTabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      activeSource = next;
      activeQuery = '';
      searchInput.value = '';
      clearSearchBtn.hidden = true;
      renderFilters();
      loadCurrentSource();
    });
  });

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    activeQuery = searchInput.value.trim();
    loadCurrentSource();
  });

  searchInput.addEventListener('input', () => {
    clearSearchBtn.hidden = !searchInput.value.trim();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.hidden = true;
    activeQuery = '';
    loadCurrentSource();
  });

  surpriseBtn.addEventListener('click', () => {
    if (currentItems.length === 0) return;
    const pick = currentItems[Math.floor(Math.random() * currentItems.length)];
    openModal(pick);
  });

  retryBtn.addEventListener('click', loadCurrentSource);

  resetSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.hidden = true;
    activeQuery = '';
    renderFilters();
    loadCurrentSource();
  });

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  function hideAllStates() {
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    emptyState.style.display = 'none';
  }
  function showLoading() {
    hideAllStates();
    artworkGrid.innerHTML = '';
    resultsMeta.textContent = `Connecting to ${SOURCE_CONFIG[activeSource].label}...`;
    loadingState.style.display = 'grid';
  }
  function showError(msg) {
    hideAllStates();
    artworkGrid.innerHTML = '';
    resultsMeta.textContent = '';
    errorMessage.textContent = msg || 'Archive service unavailable.';
    errorState.style.display = 'block';
  }
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Boot
  updateFavCount();
  loadRandomQuote();
  renderFilters();
  loadCurrentSource();
});
