/**
 * The Digital Art Museum - Client Script
 * Handles real-time artwork browsing, search, filtering, and modal display.
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const filterPills = document.querySelectorAll('.filter-pill');
  const artworkGrid = document.getElementById('artwork-grid');
  const resultsMeta = document.getElementById('results-meta');
  
  const loadingState = document.getElementById('loading-state');
  const errorState = document.getElementById('error-state');
  const errorMessage = document.getElementById('error-message');
  const emptyState = document.getElementById('empty-state');
  
  const retryBtn = document.getElementById('retry-btn');
  const resetSearchBtn = document.getElementById('reset-search-btn');
  
  // Modal Elements
  const detailModal = document.getElementById('detail-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const modalImage = document.getElementById('modal-image');
  const modalTitle = document.getElementById('modal-title');
  const modalArtist = document.getElementById('modal-artist');
  const modalDate = document.getElementById('modal-date');
  const modalMedium = document.getElementById('modal-medium');
  const modalPlace = document.getElementById('modal-place');
  const modalId = document.getElementById('modal-id');

  // Application State
  let currentArtworks = [];
  let activeQuery = '';
  let activeCategory = '';

  // --------------------------------------------------------------------------
  // Data Fetching Function
  // --------------------------------------------------------------------------
  async function fetchArtworks(query = '', category = '') {
    showLoading();

    try {
      const params = new URLSearchParams();
      if (query.trim()) params.append('q', query.trim());
      if (category.trim()) params.append('category', category.trim());

      const url = `/api/data?${params.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.status === 'error') {
        throw new Error(data.message || 'Error fetching artworks');
      }

      currentArtworks = data.artworks || [];
      renderGallery(currentArtworks);

    } catch (err) {
      console.error('Gallery Fetch Error:', err);
      showError(err.message);
    }
  }

  // --------------------------------------------------------------------------
  // Render Gallery Cards
  // --------------------------------------------------------------------------
  function renderGallery(artworks) {
    hideAllStates();

    if (!artworks || artworks.length === 0) {
      emptyState.style.display = 'block';
      resultsMeta.textContent = 'Showing 0 artworks';
      return;
    }

    resultsMeta.textContent = `Displaying ${artworks.length} authenticated artwork${artworks.length === 1 ? '' : 's'}`;
    artworkGrid.innerHTML = '';

    artworks.forEach((art, index) => {
      const card = document.createElement('article');
      card.className = 'art-card';

      const title = escapeHtml(art.title || 'Untitled Work');
      const artist = escapeHtml(art.artist || 'Artist Unknown');
      const date = escapeHtml(art.date || 'Date Unrecorded');
      const imgUrl = art.image_url;
      const altText = `${title} by ${artist}`;

      card.innerHTML = `
        <div class="art-thumb-wrapper">
          <img 
            src="${imgUrl}" 
            alt="${altText}" 
            class="art-thumb" 
            loading="lazy"
            onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
          >
          <div class="art-img-fallback" style="display:none;" aria-label="Image unavailable">
            <span class="fallback-icon">🏛️</span>
            <span>Image in Museum Archive</span>
          </div>
        </div>
        <div class="art-card-body">
          <h3 class="art-title">${title}</h3>
          <p class="art-artist">${artist}</p>
          <p class="art-date">${date}</p>
          <div class="art-card-footer">
            <button type="button" class="btn-details" data-index="${index}" aria-label="View details for ${title}">
              View Details
            </button>
          </div>
        </div>
      `;

      artworkGrid.appendChild(card);
    });

    // Attach Details Click Listeners
    artworkGrid.querySelectorAll('.btn-details').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.getAttribute('data-index'), 10);
        openDetailsModal(currentArtworks[idx]);
      });
    });
  }

  // --------------------------------------------------------------------------
  // Detail Modal Controls
  // --------------------------------------------------------------------------
  function openDetailsModal(art) {
    if (!art) return;

    modalImage.src = art.image_url;
    modalImage.alt = `${art.title || 'Artwork'} by ${art.artist || 'Artist'}`;
    modalTitle.textContent = art.title || 'Untitled Work';
    modalArtist.textContent = art.artist || 'Artist Unknown';
    modalDate.textContent = art.date || 'Date Unrecorded';
    modalMedium.textContent = art.medium || 'Medium information not documented';
    modalPlace.textContent = art.place_of_origin || 'Provenance origin unspecified';
    modalId.textContent = art.id || 'N/A';

    detailModal.classList.add('open');
    detailModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeDetailsModal() {
    detailModal.classList.remove('open');
    detailModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  closeModalBtn.addEventListener('click', closeDetailsModal);
  
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) {
      closeDetailsModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && detailModal.classList.contains('open')) {
      closeDetailsModal();
    }
  });

  // --------------------------------------------------------------------------
  // Search & Filter Interactions
  // --------------------------------------------------------------------------
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    activeQuery = searchInput.value.trim();
    fetchArtworks(activeQuery, activeCategory);
  });

  searchInput.addEventListener('input', () => {
    clearSearchBtn.hidden = !searchInput.value.trim();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.hidden = true;
    activeQuery = '';
    fetchArtworks('', activeCategory);
  });

  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');

      activeCategory = pill.getAttribute('data-query') || '';
      fetchArtworks(activeQuery, activeCategory);
    });
  });

  resetSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.hidden = true;
    activeQuery = '';
    activeCategory = '';

    filterPills.forEach(p => p.classList.remove('active'));
    if (filterPills[0]) filterPills[0].classList.add('active');

    fetchArtworks('', '');
  });

  retryBtn.addEventListener('click', () => {
    fetchArtworks(activeQuery, activeCategory);
  });

  // --------------------------------------------------------------------------
  // UI State Helpers
  // --------------------------------------------------------------------------
  function hideAllStates() {
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    emptyState.style.display = 'none';
  }

  function showLoading() {
    hideAllStates();
    artworkGrid.innerHTML = '';
    resultsMeta.textContent = '';
    loadingState.style.display = 'block';
  }

  function showError(msg) {
    hideAllStates();
    artworkGrid.innerHTML = '';
    resultsMeta.textContent = '';
    errorMessage.textContent = msg || 'Could not connect to the museum archive. Please try again.';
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

  // Initial Load: Fetch highlights
  fetchArtworks();
});
