/*
 * Lấy dữ liệu trang chủ từ API và đưa vào đúng chỗ website đang dùng:
 *   - dự án (GET /projects) → thẻ "Dự án F1" (.project-card) và cửa sổ chi tiết dự án;
 *   - tin "Độc quyền" (GET /collections/doc-quyen-asteria) → thẻ .verified-card và cửa sổ chi tiết.
 * PROPERTIES_DB của app.js được cập nhật tại chỗ từng mục; thẻ chỉ sửa chữ/ảnh khác với API,
 * không đổi bố cục.
 * Trang hiện dữ liệu tĩnh ngay; API lỗi, chậm hoặc rỗng thì giữ nguyên dữ liệu tĩnh.
 *
 * app.js gọi window.AsteriaProjectsApi.attach(PROPERTIES_DB) ngay sau khi khai báo dữ liệu.
 */
(function () {
  var TIMEOUT_MS = 10000; // Database ở xa (vd. máy dev ↔ Supabase Tokyo) có thể cần vài giây cho nhiều trang dữ liệu.
  var PRICE_UNIT = 1e9; // giá dự án trên website tính bằng tỷ
  var RENT_PRICE_UNIT = 1e6; // giá thuê tính bằng triệu/tháng
  var DEVELOPER_PREFIX = 'CĐT: ';
  var SHOWCASE_COLLECTION = 'doc-quyen-asteria';
  var CITY = 'TP. Hồ Chí Minh';

  function apiBase() {
    if (window.ASTERIA_API_BASE) return window.ASTERIA_API_BASE;
    var host = window.location && window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost'
      ? 'http://127.0.0.1:4000/api/v1'
      : '/api/v1';
  }

  /** Dự án từ API → mục PROPERTIES_DB đúng định dạng app.js đang dùng. */
  function toProperty(project) {
    var advisor = project.advisor || { name: '', phone: '', avatarUrl: '' };
    return {
      id: project.slug,
      title: project.title,
      developer: DEVELOPER_PREFIX + project.developerName,
      address: project.address,
      exactAddress: project.exactAddress,
      mapQuery: project.mapQuery,
      price: project.price.text,
      priceNum: project.price.fromAmount / PRICE_UNIT,
      priceSqm: project.price.perSqmText,
      status: project.salesStatus,
      promo: project.promo,
      policy: project.policy,
      area: project.areaText,
      rooms: project.roomsText,
      view: project.viewText,
      door: project.doorText,
      legal: project.legalText,
      furnish: project.furnishText,
      floor: project.floorText,
      fee: project.feeText,
      desc: project.description.slice(),
      amenities: project.amenities.slice(),
      advisor: { name: advisor.name, phone: advisor.phone, avatar: advisor.avatarUrl || '' },
      floorplan: project.floorplanUrl,
      photos: project.photoUrls.slice()
    };
  }

  /** Tin "Độc quyền" từ API → mục PROPERTIES_DB đúng định dạng app.js đang dùng. */
  function toShowcaseProperty(item) {
    var advisor = item.advisor || { name: '', phone: '', avatarUrl: '' };
    var unit = item.price.unit === 'PER_MONTH' ? RENT_PRICE_UNIT : PRICE_UNIT;
    return {
      id: item.slug,
      title: item.title,
      developer: DEVELOPER_PREFIX + item.developerName,
      address: item.address,
      exactAddress: item.title + ', ' + item.address + ', ' + CITY,
      mapQuery: item.title + ', ' + item.address,
      price: item.price.text,
      priceNum: item.price.amount == null ? 0 : item.price.amount / unit,
      priceSqm: item.price.perSqmText,
      status: item.salesStatus,
      promo: item.promo,
      policy: item.policy,
      area: item.areaText,
      rooms: item.roomsText,
      view: item.viewText,
      door: item.doorText,
      legal: item.legalText,
      furnish: item.furnishText,
      floor: item.floorText,
      fee: item.feeText,
      desc: item.description.slice(),
      amenities: item.amenities.slice(),
      advisor: { name: advisor.name, phone: advisor.phone, avatar: advisor.avatarUrl || '' },
      floorplan: item.floorplanUrl,
      photos: item.photoUrls.slice()
    };
  }

  /** Nội dung một thẻ "Độc quyền" dựng từ API. */
  function toShowcaseCard(item) {
    var advisor = item.advisor;
    return {
      id: item.slug,
      imageUrl: item.card.imageUrl,
      imageAlt: item.title,
      badges: item.card.badges.map(function (b) { return { kind: b.kind, label: b.label }; }),
      photoCount: item.card.photoCount,
      title: item.title,
      location: item.address,
      specs: item.card.specs.slice(),
      price: item.price.text,
      pricePerSqm: item.price.perSqmText,
      negotiateTag: item.promo,
      agent: advisor ? { name: advisor.name, phone: advisor.phone, avatar: advisor.avatarUrl || '' } : null
    };
  }

  /** Nội dung một thẻ "Dự án F1" dựng từ API (null nếu dự án không có thẻ). */
  function toCard(project) {
    if (!project.card) return null;
    return {
      id: project.slug,
      imageUrl: project.card.imageUrl,
      imageAlt: project.title,
      badges: project.card.badges.map(function (b) { return { kind: b.kind, label: b.label }; }),
      photoCount: project.card.photoCount,
      developer: DEVELOPER_PREFIX + project.developerName,
      title: project.title,
      location: project.address,
      specs: project.card.specs.slice(),
      price: project.price.text,
      pricePerSqm: project.price.perSqmText,
      policyTag: project.promo
    };
  }

  function setText(el, value) {
    if (el && value != null && el.textContent !== String(value)) el.textContent = value;
  }

  function setAttr(el, name, value) {
    if (el && value != null && el.getAttribute(name) !== value) el.setAttribute(name, value);
  }

  /** Sửa tại chỗ một thẻ cho khớp API; phần giống hệt thì không động tới (không nháy). */
  function applyCard(cardEl, card) {
    var img = cardEl.querySelector('.prop-card-media img');
    setAttr(img, 'src', card.imageUrl);
    setAttr(img, 'alt', card.imageAlt);

    var badgeBox = cardEl.querySelector('.prop-badge-container');
    if (badgeBox) {
      var current = badgeBox.querySelectorAll('.prop-badge');
      var same = current.length === card.badges.length && card.badges.every(function (b, i) {
        return current[i].className === 'prop-badge badge-' + b.kind && current[i].textContent === b.label;
      });
      if (!same) {
        badgeBox.textContent = '';
        card.badges.forEach(function (b) {
          var span = document.createElement('span');
          span.className = 'prop-badge badge-' + b.kind;
          span.textContent = b.label;
          badgeBox.appendChild(span);
        });
      }
    }

    var count = cardEl.querySelector('.prop-photo-count');
    if (count && card.photoCount != null) {
      var last = count.lastChild;
      var wanted = ' ' + card.photoCount;
      if (last && last.nodeType === 3) {
        if (last.nodeValue.trim() !== String(card.photoCount)) last.nodeValue = wanted;
      } else {
        count.appendChild(document.createTextNode(wanted));
      }
    }

    setText(cardEl.querySelector('.prop-developer span'), card.developer);
    var title = cardEl.querySelector('.prop-title');
    setText(title, card.title);
    setAttr(title, 'title', card.title);
    setText(cardEl.querySelector('.prop-location span'), card.location);

    var specsRow = cardEl.querySelector('.prop-specs-row');
    if (specsRow) {
      var specEls = specsRow.querySelectorAll('span:not(.prop-dot)');
      var sameSpecs = specEls.length === card.specs.length && card.specs.every(function (s, i) {
        return specEls[i].textContent === s;
      });
      if (!sameSpecs) {
        specsRow.textContent = '';
        card.specs.forEach(function (s, i) {
          if (i > 0) {
            var dot = document.createElement('span');
            dot.className = 'prop-dot';
            dot.textContent = '·';
            specsRow.appendChild(dot);
          }
          var span = document.createElement('span');
          span.textContent = s;
          specsRow.appendChild(span);
        });
      }
    }

    setText(cardEl.querySelector('.price-val'), card.price);
    setText(cardEl.querySelector('.price-per-m2'), card.pricePerSqm);
    setText(cardEl.querySelector('.prop-policy-tag'), card.policyTag);
    setText(cardEl.querySelector('.prop-tag-negotiate'), card.negotiateTag);

    if (card.agent) {
      var avatar = cardEl.querySelector('.prop-agent-avatar');
      if (card.agent.avatar) setAttr(avatar, 'src', card.agent.avatar);
      setAttr(avatar, 'alt', card.agent.name);
      setText(cardEl.querySelector('.agent-name'), card.agent.name);
      setText(cardEl.querySelector('.agent-phone'), card.agent.phone);
    }
  }

  function fetchJson(path) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);
    return fetch(apiBase() + path, {
      signal: controller && controller.signal,
      headers: { accept: 'application/json' }
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (body) {
        clearTimeout(timer);
        return body;
      }, function (error) {
        clearTimeout(timer);
        throw error;
      });
  }

  /** Ghi đè tại chỗ một mục PROPERTIES_DB (giữ nguyên tham chiếu mà app.js đang giữ). */
  function mergeEntry(db, id, fresh) {
    var entry = db[id];
    if (entry) {
      Object.keys(fresh).forEach(function (key) { entry[key] = fresh[key]; });
    } else {
      db[id] = fresh;
    }
  }

  function findCard(selector, id) {
    return typeof document === 'undefined'
      ? null
      : document.querySelector(selector + '[data-prop-id="' + id + '"]');
  }

  /**
   * API trả lời thành công thì API là nguồn đúng: thẻ tĩnh không còn trên API (đã ẩn, hết hạn, đã bán)
   * bị ẩn đi và gỡ khỏi PROPERTIES_DB, thay vì tiếp tục hiện dữ liệu cũ.
   */
  function hideMissing(db, selector, liveIds) {
    if (typeof document === 'undefined') return;
    Array.prototype.forEach.call(document.querySelectorAll(selector + '[data-prop-id]'), function (cardEl) {
      var id = cardEl.getAttribute('data-prop-id');
      if (liveIds[id]) return;
      cardEl.hidden = true;
      cardEl.style.display = 'none';
      delete db[id];
    });
  }

  function attachProjects(db) {
    return fetchJson('/projects').then(function (body) {
      var projects = (body && body.projects) || [];
      var live = {};
      projects.forEach(function (project) {
        live[project.slug] = true;
        mergeEntry(db, project.slug, toProperty(project));
        var card = toCard(project);
        var cardEl = card && findCard('.project-card', project.slug);
        if (cardEl) applyCard(cardEl, card);
      });
      hideMissing(db, '.project-card', live);
      return 'api';
    });
  }

  function attachShowcase(db) {
    return fetchJson('/collections/' + SHOWCASE_COLLECTION).then(function (body) {
      var items = (body && body.items) || [];
      var live = {};
      items.forEach(function (item) {
        live[item.slug] = true;
        mergeEntry(db, item.slug, toShowcaseProperty(item));
        var cardEl = findCard('.verified-card', item.slug);
        if (cardEl) applyCard(cardEl, toShowcaseCard(item));
      });
      hideMissing(db, '.verified-card', live);
      return 'api';
    });
  }

  /**
   * Nhận PROPERTIES_DB của app.js. Dự án và tin "Độc quyền" được lấy độc lập: phần nào API lỗi hoặc
   * chậm thì phần đó giữ dữ liệu tĩnh; API trả lời thành công thì chỉ hiện đúng những gì API trả. Promise luôn resolve.
   */
  function attach(db) {
    if (typeof fetch !== 'function') return Promise.resolve({ projects: 'static', showcase: 'static' });
    var keepStatic = function () { return 'static'; };
    return Promise.all([
      attachProjects(db).catch(keepStatic),
      attachShowcase(db).catch(keepStatic)
    ]).then(function (sources) {
      return { projects: sources[0], showcase: sources[1] };
    });
  }

  window.AsteriaProjectsApi = {
    toProperty: toProperty,
    toCard: toCard,
    toShowcaseProperty: toShowcaseProperty,
    toShowcaseCard: toShowcaseCard,
    attach: attach
  };
})();
