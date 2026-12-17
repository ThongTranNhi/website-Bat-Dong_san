/*
 * Gom / dãn ghim trên bản đồ (dùng chung cho trang danh mục và trang khu vực).
 *
 * - Mở trang hoặc bấm "căn giữa": ghim xuất phát từ một cụm rồi dãn ra đúng vị trí.
 * - Chỉ những ghim đè lên nhau mới gom thành cụm (có số đếm); ghim có chỗ trống thì hiện riêng.
 *   Thu nhỏ bản đồ thì ghim gom lại nhiều hơn.
 * - Bấm vào cụm MỘT LẦN: mọi ghim của cụm bung từ tâm cụm ra vị trí của chúng; ghim nào vẫn đè nhau
 *   được đẩy nhẹ ra cho đọc được giá, có đường mảnh chỉ về vị trí thật. Bản đồ chỉ phóng vừa đủ,
 *   tối đa CLICK_ZOOM_STEPS mức so với mức xem mặc định (không zoom sát một căn).
 *   Khách thu nhỏ bản đồ thấp hơn mức lúc bung thì các ghim đó chụm lại thành cụm như cũ.
 * - Mức xem mặc định chỉ ôm khu vực tập trung phần lớn tin; tin ở tỉnh xa vẫn có trên bản đồ, thu nhỏ là thấy.
 *
 * Cần Leaflet; dùng Leaflet.markercluster nếu tải được, nếu không thì hiển thị ghim như trước.
 *
 * Bản đồ đang ẩn (kích thước 0, ví dụ trên di động trước khi bấm "Xem bản đồ"): không chạy hiệu ứng bay
 * hay căn khung (Leaflet chia cho kích thước bản đồ → toạ độ NaN). Chỉ đặt tâm, rồi căn khung khi bản đồ
 * hiện ra (sự kiện resize sau map.invalidateSize()).
 */
(function () {
  var CORE_RADIUS_M = 25000; // tin cách tâm khu vực chính quá 25 km (tỉnh khác) không quyết định mức xem mặc định
  var INTRO_ZOOM_OUT = 3; // số mức thu nhỏ lúc bắt đầu hiệu ứng dãn
  var CLICK_ZOOM_STEPS = 2; // bấm cụm phóng tối đa 2 mức so với mức xem mặc định
  var ABSOLUTE_MAX_ZOOM = 16; // không bao giờ tự phóng quá mức đường phố
  var OVERLAP_RADIUS_PX = 45; // ghim giá cách nhau dưới khoảng này (px) thì gom cụm
  var BURST_MS = 550; // thời gian ghim bay từ tâm cụm ra vị trí thật
  var LABEL_W = 84; // kích thước gần đúng của nhãn giá (px) để biết hai ghim có đè nhau không
  var LABEL_H = 28;

  var STYLE = [
    '.asteria-cluster{background:transparent;}',
    '.asteria-cluster span{display:flex;align-items:center;justify-content:center;',
    'width:100%;height:100%;border-radius:50%;background:#0d1927;color:#fff;',
    'font:700 13px/1 inherit;border:2px solid #b39264;',
    'box-shadow:0 0 0 6px rgba(179,146,100,.28),0 4px 12px rgba(13,25,39,.35);',
    'transition:transform .2s ease;}',
    '.asteria-cluster:hover span{transform:scale(1.08);}',
    '.asteria-leg{pointer-events:none;}',
    '.asteria-burst{transition:transform ' + BURST_MS + 'ms cubic-bezier(.22,.9,.3,1.15),opacity ' + BURST_MS + 'ms ease;}'
  ].join('');

  function injectStyle() {
    if (document.getElementById('asteria-cluster-style')) return;
    var style = document.createElement('style');
    style.id = 'asteria-cluster-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  /** Toạ độ dùng được để đặt ghim: số hữu hạn, trong phạm vi. Không nhận chuỗi, null, rỗng. */
  function isValidLatLng(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' &&
      isFinite(lat) && isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  function isMapVisible(map) {
    var size = map.getSize();
    return size.x > 0 && size.y > 0;
  }

  function median(values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    return sorted[Math.floor(sorted.length / 2)];
  }

  /** Khung ôm khu vực tập trung phần lớn tin (bỏ các tin ở rất xa), hoặc tất cả nếu tin trải đều. */
  function coreBounds(latLngs) {
    var center = L.latLng(
      median(latLngs.map(function (p) { return p.lat; })),
      median(latLngs.map(function (p) { return p.lng; }))
    );
    var core = latLngs.filter(function (p) { return center.distanceTo(p) <= CORE_RADIUS_M; });
    return L.latLngBounds(core.length * 2 >= latLngs.length ? core : latLngs);
  }

  function clusterIcon(cluster) {
    var count = cluster.getChildCount();
    var size = count < 10 ? 38 : count < 50 ? 46 : 54;
    return L.divIcon({
      html: '<span>' + count + '</span>',
      className: 'asteria-cluster',
      iconSize: L.point(size, size)
    });
  }

  /**
   * create(map, { padding: [x, y], maxZoom: 14 })
   *   .show(markers, { intro: true })  thay toàn bộ ghim; intro = chạy hiệu ứng từ cụm dãn ra
   *   .reveal(marker, callback)         bung cụm đang chứa ghim (để mở popup)
   */
  function create(map, options) {
    var padding = L.point((options && options.padding) || [45, 45]);
    var maxZoom = (options && options.maxZoom) || 14;
    var canCluster = typeof L.markerClusterGroup === 'function';
    var layer = null; // nhóm gom cụm
    var burstLayer = L.layerGroup(); // ghim đã bung ra khỏi cụm, hiện riêng
    var legLayer = L.layerGroup(); // đường mảnh nối ghim xếp tỏa với vị trí thật
    var burstZoom = Infinity; // thu nhỏ dưới mức này thì ghim đã bung chụm lại
    var introTimer = null;
    var pendingView = null; // khung cần căn khi bản đồ đang ẩn hiện ra
    var zoomCap = maxZoom;
    if (canCluster) injectStyle();

    function defaultZoom(bounds) {
      var size = map.getSize();
      if (!size.x || !size.y) return maxZoom - 1; // bản đồ đang ẩn (ví dụ trên di động)
      return Math.min(map.getBoundsZoom(bounds, false, padding.multiplyBy(2)), maxZoom);
    }

    /** Trả các ghim đã bung về nhóm gom cụm. */
    function home(marker) {
      return marker.__asteriaHome || marker.getLatLng();
    }

    /** Trả các ghim đã bung về vị trí thật và về nhóm gom cụm. */
    function collapseBurst() {
      var markers = burstLayer.getLayers();
      burstLayer.clearLayers();
      legLayer.clearLayers();
      burstZoom = Infinity;
      markers.forEach(function (marker) {
        if (marker.__asteriaHome) marker.setLatLng(marker.__asteriaHome);
        delete marker.__asteriaHome;
      });
      if (layer && markers.length) layer.addLayers(markers);
    }

    /**
     * Vị trí hiển thị cho các ghim đã bung ở mức phóng hiện tại. Ghim không đè ai giữ đúng chỗ;
     * ghim đè nhau được đẩy nhẹ ra xa nhau (chỉ vừa đủ để nhãn giá không chồng), nên vẫn ở sát vị trí thật.
     */
    function fanLayout(markers) {
      var homes = markers.map(function (m) { return map.latLngToLayerPoint(home(m)); });
      var pos = homes.map(function (p, i) {
        // Ghim trùng hẳn chỗ: tách sẵn một chút theo góc vàng để có hướng đẩy.
        var a = i * 2.39996;
        return { x: p.x + Math.cos(a) * 0.5, y: p.y + Math.sin(a) * 0.5 };
      });
      var gapX = LABEL_W + 6;
      var gapY = LABEL_H + 6;
      for (var iter = 0; iter < 120; iter++) {
        var moved = false;
        for (var i = 0; i < pos.length; i++) {
          for (var j = i + 1; j < pos.length; j++) {
            var dx = pos[j].x - pos[i].x;
            var dy = pos[j].y - pos[i].y;
            var ox = gapX - Math.abs(dx);
            var oy = gapY - Math.abs(dy);
            if (ox <= 0 || oy <= 0) continue;
            moved = true;
            // Đẩy theo trục chồng ít hơn (đường ngắn nhất để hết đè).
            if (ox / gapX < oy / gapY) {
              var sx = (dx >= 0 ? 1 : -1) * ox / 2;
              pos[i].x -= sx; pos[j].x += sx;
            } else {
              var sy = (dy >= 0 ? 1 : -1) * oy / 2;
              pos[i].y -= sy; pos[j].y += sy;
            }
          }
        }
        if (!moved) break;
      }
      return pos.map(function (p, i) {
        var shifted = Math.abs(p.x - homes[i].x) + Math.abs(p.y - homes[i].y) > 12;
        return {
          latlng: shifted ? map.layerPointToLatLng(L.point(p.x, p.y)) : home(markers[i]),
          fanned: shifted
        };
      });
    }

    function drawLegs(markers, positions) {
      legLayer.clearLayers();
      markers.forEach(function (marker, i) {
        if (!positions[i].fanned) return;
        L.polyline([home(marker), positions[i].latlng], {
          color: '#b39264', weight: 1.2, opacity: 0.85, interactive: false, className: 'asteria-leg'
        }).addTo(legLayer);
      });
    }

    /** Đặt lại vị trí xếp tỏa (khi phóng to sau lúc bung). */
    function relayoutBurst() {
      var markers = burstLayer.getLayers();
      if (!markers.length) return;
      var positions = fanLayout(markers);
      markers.forEach(function (marker, i) { marker.setLatLng(positions[i].latlng); });
      drawLegs(markers, positions);
    }

    map.on('resize', function () {
      if (!pendingView || !isMapVisible(map)) return;
      var view = pendingView;
      pendingView = null;
      // Lúc ẩn chưa tính được mức xem theo kích thước thật: tính lại.
      var zoom = defaultZoom(view.bounds);
      zoomCap = Math.min(zoom + CLICK_ZOOM_STEPS, ABSOLUTE_MAX_ZOOM);
      applyView(view.bounds, zoom, view.intro);
    });

    /** Căn khung cho ghim; hiệu ứng dãn từ cụm nếu intro. Chỉ gọi khi bản đồ có kích thước. */
    function applyView(bounds, zoom, intro) {
      if (introTimer) clearTimeout(introTimer);
      if (intro) {
        // Bắt đầu ở mức thu nhỏ (ghim đang chụm), rồi bay vào để cụm dãn ra.
        map.setView(bounds.getCenter(), Math.max(zoom - INTRO_ZOOM_OUT, map.getMinZoom() || 0), { animate: false });
        introTimer = setTimeout(function () {
          introTimer = null;
          if (isMapVisible(map)) map.flyToBounds(bounds, { padding: padding, maxZoom: zoom, duration: 1.2 });
          else pendingView = { bounds: bounds, zoom: zoom, intro: false };
        }, 350);
      } else {
        map.fitBounds(bounds, { padding: padding, maxZoom: zoom });
      }
    }

    map.on('zoomend', function () {
      if (map.getZoom() < burstZoom) collapseBurst();
      else relayoutBurst();
    });

    /**
     * Chạy fn khi thư viện gom cụm đã tách/gộp cụm xong sau khi phóng. Gỡ ghim giữa lúc thư viện
     * đang chạy hiệu ứng thì thư viện bỏ qua lệnh gỡ (ghim vừa nằm trong cụm vừa hiện riêng).
     */
    function afterClusterAnimation(fn) {
      var called = false;
      function run() {
        if (called) return;
        called = true;
        layer.off('animationend', run);
        fn();
      }
      layer.on('animationend', run);
      // Có trường hợp không có hiệu ứng nào (không đổi mức phóng): không có animationend.
      setTimeout(run, 700);
    }

    /** Gỡ các ghim khỏi cụm và cho chúng bay từ tâm cụm ra vị trí thật. */
    function burst(markers, center, done) {
      markers = markers.filter(function (marker) { return layer && layer.hasLayer(marker); });
      // Gỡ từng ghim: removeLayers (gỡ hàng loạt) của markercluster không gỡ handler 'move' của ghim,
      // nên setLatLng bên dưới sẽ khiến thư viện tự thêm ghim trở lại cụm.
      markers.forEach(function (marker) { layer.removeLayer(marker); });
      burstZoom = Math.min(burstZoom, map.getZoom());
      markers.forEach(function (marker) {
        marker.__asteriaHome = marker.getLatLng();
        marker.setLatLng(center);
        burstLayer.addLayer(marker);
        var icon = marker.getElement();
        if (icon) {
          icon.style.opacity = '0.2';
          icon.classList.add('asteria-burst');
        }
      });
      // Xếp lại cả các ghim đã bung trước đó để ghim mới không đè lên ghim cũ.
      var all = burstLayer.getLayers();
      var positions = fanLayout(all);
      all.forEach(function (marker) {
        var icon = marker.getElement();
        if (icon) icon.classList.add('asteria-burst');
      });
      legLayer.clearLayers();
      // Khung hình kế tiếp: đặt về vị trí hiển thị để CSS transition tạo hiệu ứng bay ra.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          all.forEach(function (marker, i) {
            marker.setLatLng(positions[i].latlng);
            var icon = marker.getElement();
            if (icon) icon.style.opacity = '';
          });
          setTimeout(function () {
            all.forEach(function (marker) {
              var icon = marker.getElement();
              // Bỏ transition để kéo / phóng bản đồ sau đó không bị trễ.
              if (icon) icon.classList.remove('asteria-burst');
            });
            drawLegs(all, positions);
            if (done) done();
          }, BURST_MS + 30);
        });
      });
    }

    /** Một lần bấm: phóng vừa đủ (có giới hạn) rồi bung toàn bộ ghim của cụm. */
    function expandCluster(cluster, done) {
      var markers = cluster.getAllChildMarkers();
      var bounds = cluster.getBounds();
      var center = cluster.getLatLng();
      if (!isMapVisible(map)) {
        if (done) done();
        return;
      }
      var target = Math.min(map.getBoundsZoom(bounds, false, padding.multiplyBy(2)), zoomCap);
      if (target <= map.getZoom()) {
        burst(markers, center, done);
        return;
      }
      map.once('moveend', function () {
        // Cụm cũ có thể đã tách: vẫn bung từ tâm cụm ban đầu cho đồng bộ.
        afterClusterAnimation(function () { burst(markers, center, done); });
      });
      map.flyToBounds(bounds, { padding: padding, maxZoom: zoomCap, duration: 0.7 });
    }

    function show(markers, showOptions) {
      if (introTimer) clearTimeout(introTimer);
      introTimer = null;
      pendingView = null;
      burstLayer.eachLayer(function (marker) { delete marker.__asteriaHome; });
      burstLayer.clearLayers();
      legLayer.clearLayers();
      burstZoom = Infinity;
      if (layer) map.removeLayer(layer);
      layer = null;
      if (!markers.length) return;

      var bounds = coreBounds(markers.map(function (m) { return m.getLatLng(); }));
      var zoom = defaultZoom(bounds);
      zoomCap = Math.min(zoom + CLICK_ZOOM_STEPS, ABSOLUTE_MAX_ZOOM);

      if (canCluster) {
        layer = L.markerClusterGroup({
          maxClusterRadius: OVERLAP_RADIUS_PX,
          showCoverageOnHover: false,
          zoomToBoundsOnClick: false,
          spiderfyOnMaxZoom: false,
          animate: true,
          animateAddingMarkers: false,
          iconCreateFunction: clusterIcon
        });
        layer.on('clusterclick', function (event) {
          expandCluster(event.layer);
        });
        layer.addLayers(markers);
        legLayer.addTo(map);
        burstLayer.addTo(map);
      } else {
        layer = L.layerGroup(markers);
      }
      layer.addTo(map);

      var intro = !!(canCluster && showOptions && showOptions.intro);
      if (isMapVisible(map)) {
        applyView(bounds, zoom, intro);
      } else {
        // Bản đồ đang ẩn: chỉ đặt tâm, căn khung khi bản đồ hiện ra.
        map.setView(bounds.getCenter(), zoom, { animate: false });
        pendingView = { bounds: bounds, zoom: zoom, intro: intro };
      }
    }

    function reveal(marker, callback) {
      var parent = canCluster && layer && layer.hasLayer(marker) ? layer.getVisibleParent(marker) : null;
      if (!parent || parent === marker || typeof parent.getAllChildMarkers !== 'function') {
        if (callback) callback();
        return;
      }
      expandCluster(parent, callback);
    }

    return { show: show, reveal: reveal };
  }

  var api = { create: create, isValidLatLng: isValidLatLng };
  if (typeof window !== 'undefined') window.AsteriaMapCluster = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
