// Asteria Property — District Split-View Controller with Google Maps
(function() {
  const districtKey = document.body.dataset.district || 'thao-dien';
  const districtInfo = DISTRICT_DATA[districtKey];
  if (!districtInfo) return;

  let allListings = generateDistrictListings(districtKey);
  let filteredListings = [...allListings];
  let currentPage = 1;
  const itemsPerPage = 24;

  // Tin từ API do thành viên nhập (tiêu đề, mô tả...): escape mọi chuỗi trước khi ghép vào HTML (chống XSS).
  // Chỉ dùng khi dựng HTML; popup chi tiết dùng textContent nên nhận item gốc.
  const escapeHtml = (value) => String(value).replace(/[&<>"'`]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[ch]);
  const escItem = (value) => {
    if (typeof value === 'string') return escapeHtml(value);
    if (Array.isArray(value)) return value.map(escItem);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, escItem(v)]));
    return value;
  };

  let map = null;
  let markerMap = new Map();
  let markerCluster = null;
  let mapIntroDone = false;

  // DOM elements
  const catalogGrid = document.getElementById('catalog-grid');
  const paginationControls = document.getElementById('pagination-controls');
  const paginationInfo = document.getElementById('pagination-info');
  const resultsBadge = document.getElementById('results-count');
  const typeFilter = document.getElementById('filter-type');
  const priceFilter = document.getElementById('filter-price');
  const bedsFilter = document.getElementById('filter-beds');
  const areaFilter = document.getElementById('filter-area');
  const sortSelect = document.getElementById('sort-select');
  const resetBtn = document.getElementById('reset-filters');
  const mapToggleBtn = document.getElementById('map-toggle-btn');
  const splitContainer = document.querySelector('.split-view-container');
  const catalogPane = document.querySelector('.catalog-pane');

  function formatPrice(val) {
    return val >= 1 ? `${val} tỷ` : `${Math.round(val * 1000)} triệu`;
  }

  function applyFilters() {
    const typeVal = typeFilter ? typeFilter.value : '';
    const priceVal = priceFilter ? priceFilter.value : '';
    const bedsVal = bedsFilter ? bedsFilter.value : '';
    const areaVal = areaFilter ? areaFilter.value : '';
    const sortVal = sortSelect ? sortSelect.value : 'featured';

    filteredListings = allListings.filter(item => {
      if (typeVal && !item.type.includes(typeVal)) return false;

      if (priceVal === 'under-5' && item.price >= 5) return false;
      if (priceVal === '5-15' && (item.price < 5 || item.price > 15)) return false;
      if (priceVal === '15-30' && (item.price < 15 || item.price > 30)) return false;
      if (priceVal === 'above-30' && item.price <= 30) return false;

      if (bedsVal && item.beds < parseInt(bedsVal, 10)) return false;

      if (areaVal === 'under-70' && item.area >= 70) return false;
      if (areaVal === '70-120' && (item.area < 70 || item.area > 120)) return false;
      if (areaVal === 'above-120' && item.area <= 120) return false;

      return true;
    });

    if (sortVal === 'price-asc') {
      filteredListings.sort((a, b) => a.price - b.price);
    } else if (sortVal === 'price-desc') {
      filteredListings.sort((a, b) => b.price - a.price);
    } else if (sortVal === 'area-desc') {
      filteredListings.sort((a, b) => b.area - a.area);
    } else {
      filteredListings.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    currentPage = 1;
    render();
    updateMapMarkers();
  }

  function render() {
    const total = filteredListings.length;
    const totalPages = Math.max(1, Math.ceil(total / itemsPerPage));
    if (currentPage > totalPages) currentPage = totalPages;

    const startIdx = (currentPage - 1) * itemsPerPage;
    const pageItems = filteredListings.slice(startIdx, startIdx + itemsPerPage);

    if (resultsBadge) resultsBadge.textContent = total;
    if (paginationInfo) {
      const endIdx = Math.min(startIdx + itemsPerPage, total);
      paginationInfo.textContent = total > 0 
        ? `Hiển thị ${startIdx + 1} – ${endIdx} trong số ${total} bất động sản xác thực`
        : 'Không tìm thấy bất động sản phù hợp với bộ lọc';
    }

    if (!catalogGrid) return;

    if (pageItems.length === 0) {
      catalogGrid.innerHTML = `
        <div style="grid-column: 1/-1; padding: 60px 20px; text-align: center; background: #fff; border-radius: 12px; border: 1px solid var(--border);">
          <p style="font-size: 16px; font-weight: 700; margin-bottom: 8px;">Không có bất động sản nào phù hợp</p>
          <p style="font-size: 13.5px; color: var(--text-muted); margin-bottom: 20px;">Hãy thử nới lỏng mức giá hoặc chọn loại hình khác.</p>
          <button id="empty-reset-btn" style="padding: 10px 20px; border-radius: 6px; background: var(--coral); color: #fff; border: 0; font-weight: 700; cursor: pointer;">Đặt lại tất cả bộ lọc</button>
        </div>
      `;
      document.getElementById('empty-reset-btn')?.addEventListener('click', resetAll);
    } else {
      catalogGrid.innerHTML = pageItems.map(escItem).map(item => `
        <article class="catalog-card" id="card-${item.id}" data-id="${item.id}">
          <div class="catalog-card-media">
            <img src="${item.image}" alt="${item.title}" loading="lazy">
            <div class="badge-row">
              <span class="badge-verified">✓ Verified</span>
              ${item.has3D ? '<span class="badge-3d">3D TOUR</span>' : ''}
            </div>
            <button class="card-save-btn" type="button" aria-label="Lưu tin" aria-pressed="false" data-id="${item.id}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
            </button>
          </div>
          <div class="catalog-card-body">
            <div class="catalog-card-price-row">
              <span class="catalog-card-price">${formatPrice(item.price)}</span>
              <span class="catalog-card-m2">~${item.priceM2} tr/m²</span>
            </div>
            <h3 class="catalog-card-title">${item.title}</h3>
            <p class="catalog-card-address">${item.address}</p>
            <div class="catalog-card-facts">
              <span><svg viewBox="0 0 24 24"><path d="M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7"></path><path d="M21 10H3"></path><path d="M7 10V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"></path></svg>${item.beds} PN</span>
              <span><svg viewBox="0 0 24 24"><path d="M4 12h16a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-3a1 1 0 0 1 1-1Z"></path><path d="M6 12V5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"></path></svg>${item.baths} WC</span>
              <span><svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M3 9h18M9 21V9"></path></svg>${item.area} m²</span>
            </div>
          </div>
        </article>
      `).join('');
    }

    bindCardEvents();
    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    if (!paginationControls) return;
    if (totalPages <= 1) {
      paginationControls.innerHTML = '';
      return;
    }

    let html = `
      <button class="page-btn" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}">←</button>
    `;

    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || (p >= currentPage - 1 && p <= currentPage + 1)) {
        html += `<button class="page-btn ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
      } else if (p === currentPage - 2 || p === currentPage + 2) {
        html += `<span style="padding: 0 4px; color: #888;">…</span>`;
      }
    }

    html += `
      <button class="page-btn" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}">→</button>
    `;

    paginationControls.innerHTML = html;

    paginationControls.querySelectorAll('.page-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = parseInt(btn.dataset.page, 10);
        if (p && p !== currentPage) {
          currentPage = p;
          render();
          updateMapMarkers();
          catalogPane?.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  }

  function bindCardEvents() {
    document.querySelectorAll('.catalog-card').forEach(card => {
      const id = card.dataset.id;

      card.addEventListener('mouseenter', () => {
        const marker = markerMap.get(id);
        if (marker && marker._icon) {
          marker._icon.classList.add('active');
        }
      });

      card.addEventListener('mouseleave', () => {
        const marker = markerMap.get(id);
        if (marker && marker._icon) {
          marker._icon.classList.remove('active');
        }
      });

      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-save-btn')) return;
        const marker = markerMap.get(id);
        // Bản đồ đang ẩn (danh sách trên di động): không di chuyển bản đồ kích thước 0.
        if (marker && map && map.getSize().x > 0 && map.getSize().y > 0) {
          const open = () => {
            map.panTo(marker.getLatLng(), { animate: true, duration: 0.5 });
            marker.openPopup();
            if (marker._icon) marker._icon.classList.add('active');
          };
          if (markerCluster) markerCluster.reveal(marker, open);
          else open();
        }
      });
    });

    document.querySelectorAll('.card-save-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const active = btn.getAttribute('aria-pressed') === 'true';
        btn.setAttribute('aria-pressed', String(!active));
        btn.style.color = !active ? '#ffffff' : '';
        btn.style.background = !active ? 'var(--coral)' : '';
        
        const counters = document.querySelectorAll('.saved-count');
        const currentCount = parseInt(counters[0]?.textContent || '0', 10);
        const next = Math.max(0, currentCount + (!active ? 1 : -1));
        counters.forEach(c => c.textContent = String(next));
      });
    });
  }

  // Google Maps Tile Integration
  function initMap() {
    const mapContainer = document.getElementById('district-map');
    if (!mapContainer || typeof L === 'undefined') return;

    map = L.map('district-map', {
      center: districtInfo.center,
      zoom: districtInfo.zoom,
      zoomControl: true,
      scrollWheelZoom: true
    });

    // Google Maps Layer (Standard Street Map, 100% Google Maps synchronization)
    L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    }).addTo(map);

    markerCluster = window.AsteriaMapCluster
      ? window.AsteriaMapCluster.create(map, { padding: [40, 40], maxZoom: 15 })
      : null;
    updateMapMarkers();
  }

  // Update Markers for Current Visible Page
  function updateMapMarkers() {
    if (!map) return;

    if (!markerCluster) markerMap.forEach(marker => marker.remove());
    markerMap.clear();

    const startIdx = (currentPage - 1) * itemsPerPage;
    const pageItems = filteredListings.slice(startIdx, startIdx + itemsPerPage);
    if (pageItems.length === 0) {
      if (markerCluster) markerCluster.show([]);
      return;
    }

    const latLngs = [];

    const isValid = window.AsteriaMapCluster ? window.AsteriaMapCluster.isValidLatLng : (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng);
    const skipped = pageItems.filter(item => !isValid(item.lat, item.lng)).map(item => item.id);
    // Tin thiếu / sai toạ độ: không đặt ghim (không dùng toạ độ giả); tin vẫn hiện trong danh sách.
    if (skipped.length) console.warn(`[bản đồ] Bỏ qua ${skipped.length} tin không có toạ độ hợp lệ:`, skipped);

    pageItems.filter(item => isValid(item.lat, item.lng)).map(escItem).forEach(item => {
      const pinHtml = `<div class="map-price-pin" id="pin-${item.id}">${formatPrice(item.price)}</div>`;
      const icon = L.divIcon({
        className: 'custom-leaflet-pin',
        html: pinHtml,
        iconSize: [64, 26],
        iconAnchor: [32, 13]
      });

      const marker = L.marker([item.lat, item.lng], { icon: icon });
      if (!markerCluster) marker.addTo(map);

      const popupHtml = `
        <div class="map-popup-card">
          <img src="${item.image}" alt="${item.title}">
          <div class="map-popup-info">
            <div class="map-popup-price">${formatPrice(item.price)}</div>
            <div class="map-popup-title">${item.projectName}</div>
            <div class="map-popup-facts">${item.beds} PN · ${item.baths} WC · ${item.area} m²</div>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml, { offset: [0, -10] });

      marker.on('click', () => {
        // If mobile split-view is currently showing map, switch back to list
        if (splitContainer && splitContainer.classList.contains('show-map')) {
          splitContainer.classList.remove('show-map');
          if (mapToggleBtn) mapToggleBtn.textContent = '🗺️ Xem bản đồ';
        }

        const card = document.getElementById(`card-${item.id}`);
        if (card && catalogPane) {
          // Calculate relative scroll offset within catalogPane
          const paneRect = catalogPane.getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          const targetScroll = catalogPane.scrollTop + (cardRect.top - paneRect.top) - (catalogPane.clientHeight / 2) + (card.clientHeight / 2);
          
          catalogPane.scrollTo({
            top: Math.max(0, targetScroll),
            behavior: 'smooth'
          });

          // Highlight card
          document.querySelectorAll('.catalog-card.highlighted').forEach(c => c.classList.remove('highlighted'));
          card.classList.add('highlighted');
          setTimeout(() => {
            card.classList.remove('highlighted');
          }, 3500);
        }
      });

      markerMap.set(item.id, marker);
      latLngs.push([item.lat, item.lng]);
    });

    // Ghim từ một cụm dãn ra ở lần mở đầu; thu nhỏ bản đồ thì chụm lại.
    if (markerCluster) {
      markerCluster.show(Array.from(markerMap.values()), { intro: !mapIntroDone });
      mapIntroDone = true;
    } else if (latLngs.length > 0 && map.getSize().x > 0 && map.getSize().y > 0) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }

  function resetAll() {
    if (typeFilter) typeFilter.value = '';
    if (priceFilter) priceFilter.value = '';
    if (bedsFilter) bedsFilter.value = '';
    if (areaFilter) areaFilter.value = '';
    if (sortSelect) sortSelect.value = 'featured';
    applyFilters();
  }

  typeFilter?.addEventListener('change', applyFilters);
  priceFilter?.addEventListener('change', applyFilters);
  bedsFilter?.addEventListener('change', applyFilters);
  areaFilter?.addEventListener('change', applyFilters);
  sortSelect?.addEventListener('change', applyFilters);
  resetBtn?.addEventListener('click', resetAll);

  mapToggleBtn?.addEventListener('click', () => {
    const isMapShowing = splitContainer?.classList.toggle('show-map');
    mapToggleBtn.textContent = isMapShowing ? '📋 Xem danh sách' : '🗺️ Xem bản đồ';
    if (isMapShowing && map) {
      setTimeout(() => map.invalidateSize(), 150);
    }
  });

  applyFilters();
  initMap();

  // Tin lấy từ API khi có (district-api.js); API lỗi, chậm hoặc rỗng thì giữ tin tĩnh ở trên.
  if (window.AsteriaDistrictApi) {
    window.AsteriaDistrictApi.load(districtKey).then(items => {
      if (!items || window.AsteriaDistrictApi.sameListings(items, allListings)) return;
      allListings = items;
      applyFilters();
    });
  }
})();
