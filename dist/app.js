const $$=(selector,scope=document)=>[...scope.querySelectorAll(selector)];
const $=(selector,scope=document)=>scope.querySelector(selector);

// ==========================================================================
// LEAD API — gửi form tư vấn về backend (POST /api/v1/leads)
// ==========================================================================
// Ghi đè bằng window.ASTERIA_API_BASE nếu API nằm ở domain khác.
const LEAD_API_BASE = window.ASTERIA_API_BASE
  || (['127.0.0.1', 'localhost'].includes(location.hostname) ? 'http://127.0.0.1:4000/api/v1' : '/api/v1');
const LEAD_CONSENT_VERSION = '2026-12';
// Hotline trong thông báo lỗi: số từ phần Cài đặt (site-settings.js), không có thì dùng số tĩnh.
const currentHotline = () => (typeof window.asteriaHotline === 'function' ? window.asteriaHotline() : '028 7302 3456');

/**
 * Gửi một yêu cầu tư vấn. Trả { ok: true } hoặc { ok: false, message } để hiển thị cho khách.
 * Không ghi thông tin khách ra console.
 */
async function submitLead(form, payload) {
  const button = form.querySelector('[type="submit"]');
  if (button) button.disabled = true;
  try {
    const response = await fetch(`${LEAD_API_BASE}/leads`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        consent: form.querySelector('input[name="consent"]')?.checked === true,
        consentVersion: LEAD_CONSENT_VERSION,
        pagePath: location.pathname,
        website: form.querySelector('input[name="website"]')?.value || undefined,
      }),
    });
    if (response.status === 202) return { ok: true };
    if (response.status === 429) return { ok: false, message: 'Quý khách đã gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút hoặc gọi hotline ' + currentHotline() + '.' };
    if (response.status === 400) return { ok: false, message: 'Vui lòng kiểm tra lại họ tên, số điện thoại Việt Nam và ô đồng ý chính sách.' };
    return { ok: false, message: 'Hệ thống đang bận. Vui lòng thử lại hoặc gọi hotline ' + currentHotline() + '.' };
  } catch {
    return { ok: false, message: 'Không kết nối được máy chủ. Vui lòng thử lại hoặc gọi hotline ' + currentHotline() + '.' };
  } finally {
    if (button) button.disabled = false;
  }
}

function showLeadStatus(el, text, isError) {
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-error', Boolean(isError));
}

const menuButton=$('.menu-button');
const mobileNav=$('.mobile-nav');
menuButton?.addEventListener('click',()=>{
  const open=menuButton.getAttribute('aria-expanded')!=='true';
  menuButton.setAttribute('aria-expanded',String(open));
  mobileNav.classList.toggle('open',open);
  document.body.classList.toggle('menu-open',open);
});
$$('.mobile-nav a').forEach(link=>link.addEventListener('click',()=>{
  menuButton.setAttribute('aria-expanded','false');mobileNav.classList.remove('open');document.body.classList.remove('menu-open');
}));

const tabs=$$('.search-tabs button');
const locationInput=$('#location');
const placeholders={Mua:'Thảo Điền, Quận 1, The Metropole…',Thuê:'Khu vực, tòa nhà hoặc ngân sách…','Dự án':'Tên dự án hoặc chủ đầu tư…'};
tabs.forEach(tab=>tab.addEventListener('click',()=>{
  tabs.forEach(item=>item.setAttribute('aria-selected','false'));
  tab.setAttribute('aria-selected','true');
  locationInput.placeholder=placeholders[tab.dataset.mode];
}));

$$('.suggestions button').forEach(button=>button.addEventListener('click',()=>{
  locationInput.value=button.dataset.location||'';
  locationInput.focus();
}));

const filterToggle=$('.filter-toggle');
const filters=$('.advanced-filters');
filterToggle?.addEventListener('click',()=>{
  const open=filterToggle.getAttribute('aria-expanded')!=='true';
  filterToggle.setAttribute('aria-expanded',String(open));
  filters.setAttribute('aria-hidden',String(!open));
  filters.classList.toggle('open',open);
  $('span',filterToggle).textContent=open?'−':'＋';
});

$('#property-search')?.addEventListener('submit',event=>{
  event.preventDefault();
  const mode=$('.search-tabs button[aria-selected=true]').dataset.mode.toLowerCase();
  const place=locationInput.value.trim()||'khu vực bạn chọn';
  $('.search-status').textContent=`Demo đã tìm 24 lựa chọn để ${mode} tại ${place}.`;
  $('#properties').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
});

let saved=0;
$$('.save-button').forEach(button=>button.addEventListener('click',()=>{
  const active=button.getAttribute('aria-pressed')==='true';
  button.setAttribute('aria-pressed',String(!active));
  saved+=active?-1:1;
  $$('.saved-count').forEach(counter=>counter.textContent=String(saved));
}));
$('.saved-trigger')?.addEventListener('click',()=>{
  $('.search-status').textContent=saved?`Bạn đã lưu ${saved} bất động sản trong phiên demo này.`:'Bạn chưa lưu bất động sản nào.';
  $('#property-search').scrollIntoView({behavior:'smooth',block:'center'});
});

// MORTIVA INTERACTIVE CALCULATOR (JIRO.BUILD COMPONENT)
const currency = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const fmtBillions = val => (val / 1000000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' Tỷ ₫';
const fmtMillions = val => (val / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu ₫';

let calcState = {
  price: 12000000000,
  down: 4000000000,
  years: 20,
  rate: 7.2,
  method: 'declining'
};

function calculateMortgage() {
  const { price, down, years, rate, method } = calcState;
  const principal = Math.max(price - down, 0);
  const months = years * 12;
  const monthlyRate = rate / 1200;
  const monthlyPrincipal = months ? principal / months : 0;

  // Update Input Displays
  const pct = price ? Math.round((down / price) * 100) : 0;
  const priceDisplay = $('#home-price-display');
  const downDisplay = $('#down-payment-display');
  const termDisplay = $('#term-display');
  const rateDisplay = $('#rate-display');

  if (priceDisplay) priceDisplay.textContent = fmtBillions(price);
  if (downDisplay) downDisplay.innerHTML = `${fmtBillions(down)} <small>(${pct}%)</small>`;
  if (termDisplay) termDisplay.textContent = `${years} năm (${months} tháng)`;
  if (rateDisplay) rateDisplay.textContent = `${rate}% / năm`;

  let firstMonthPayment = 0;
  let firstMonthInterest = 0;
  let totalInterest = 0;

  if (method === 'declining') {
    firstMonthInterest = principal * monthlyRate;
    firstMonthPayment = monthlyPrincipal + firstMonthInterest;
    totalInterest = ((months + 1) * principal * monthlyRate) / 2;
  } else {
    firstMonthPayment = monthlyRate ? (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1) : monthlyPrincipal;
    firstMonthInterest = principal * monthlyRate;
    totalInterest = Math.max((firstMonthPayment * months) - principal, 0);
  }

  // Update Stacked Bar and Numbers
  const paymentAmountEl = $('#monthly-payment-amount');
  const principalAmountEl = $('#principal-amount');
  const interestAmountEl = $('#interest-amount');
  const principalBar = $('#principal-bar');
  const interestBar = $('#interest-bar');
  const loanStat = $('#loan-amount-stat');
  const totalInterestStat = $('#total-interest-stat');
  const totalPaymentStat = $('#total-payment-stat');

  if (paymentAmountEl) paymentAmountEl.textContent = fmtMillions(firstMonthPayment);
  if (principalAmountEl) principalAmountEl.textContent = fmtMillions(monthlyPrincipal);
  if (interestAmountEl) interestAmountEl.textContent = fmtMillions(firstMonthInterest);

  const principalPct = firstMonthPayment ? Math.min(Math.max(Math.round((monthlyPrincipal / firstMonthPayment) * 100), 5), 95) : 50;
  const interestPct = 100 - principalPct;
  if (principalBar) principalBar.style.width = `${principalPct}%`;
  if (interestBar) interestBar.style.width = `${interestPct}%`;

  if (loanStat) loanStat.textContent = fmtBillions(principal);
  if (totalInterestStat) totalInterestStat.textContent = fmtBillions(totalInterest);
  if (totalPaymentStat) totalPaymentStat.textContent = fmtBillions(principal + totalInterest);

  // Update Amortization Table preview (first 5 periods)
  const tbody = $('#schedule-table-body');
  if (tbody) {
    let rows = '';
    let remaining = principal;
    for (let i = 1; i <= 5; i++) {
      const curInterest = remaining * monthlyRate;
      const curPayment = method === 'declining' ? monthlyPrincipal + curInterest : firstMonthPayment;
      const curPrincipal = method === 'declining' ? monthlyPrincipal : curPayment - curInterest;
      remaining = Math.max(remaining - curPrincipal, 0);
      rows += `<tr>
        <td><strong>Tháng ${i}</strong></td>
        <td>${fmtMillions(curPrincipal)}</td>
        <td>${fmtMillions(curInterest)}</td>
        <td><strong>${fmtMillions(curPayment)}</strong></td>
        <td>${fmtBillions(remaining)}</td>
      </tr>`;
    }
    tbody.innerHTML = rows;
  }
}

// Event Listeners for Calculator
const priceSlider = $('#home-price-range');
const downSlider = $('#down-payment-range');

priceSlider?.addEventListener('input', e => {
  calcState.price = Number(e.target.value);
  if (downSlider) {
    downSlider.max = String(calcState.price);
    if (calcState.down > calcState.price) {
      calcState.down = calcState.price;
      downSlider.value = String(calcState.down);
    }
  }
  $$('.quick-chip[data-target="home-price"]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.val) === calcState.price);
  });
  calculateMortgage();
});

downSlider?.addEventListener('input', e => {
  calcState.down = Number(e.target.value);
  $$('.quick-chip[data-target="down-payment-pct"]').forEach(btn => btn.classList.remove('active'));
  calculateMortgage();
});

// Price Quick Chips
$$('.quick-chip[data-target="home-price"]').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.quick-chip[data-target="home-price"]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calcState.price = Number(btn.dataset.val);
    if (priceSlider) priceSlider.value = String(calcState.price);
    if (downSlider) {
      downSlider.max = String(calcState.price);
      if (calcState.down > calcState.price) {
        calcState.down = calcState.price * 0.3;
        downSlider.value = String(calcState.down);
      }
    }
    calculateMortgage();
  });
});

// Down Payment Pct Quick Chips
$$('.quick-chip[data-target="down-payment-pct"]').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.quick-chip[data-target="down-payment-pct"]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calcState.down = Math.round(calcState.price * Number(btn.dataset.pct));
    if (downSlider) downSlider.value = String(calcState.down);
    calculateMortgage();
  });
});

// Term Pills
$$('#term-pills .term-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('#term-pills .term-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calcState.years = Number(btn.dataset.years);
    calculateMortgage();
  });
});

// Bank Partner Chips
$$('#bank-chips .bank-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('#bank-chips .bank-chip').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calcState.rate = Number(btn.dataset.rate);
    calculateMortgage();
  });
});

// Payment Method Toggle (Dư nợ giảm dần vs Trả đều cố định)
$$('.payment-method-toggle .method-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.payment-method-toggle .method-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    calcState.method = btn.dataset.method;
    calculateMortgage();
  });
});

// Toggle Amortization Schedule Drawer
$('#btn-show-schedule')?.addEventListener('click', function() {
  const drawer = $('#amortization-drawer');
  if (!drawer) return;
  const isHidden = drawer.style.display === 'none';
  drawer.style.display = isHidden ? 'block' : 'none';
  this.querySelector('span').textContent = isHidden ? '↑' : '↓';
});

calculateMortgage();

// Concierge Contact Intent & Channel Selector
let selectedIntent = 'Mua dự án F1 mở bán';
let selectedChannel = 'Zalo VIP';

$$('.intent-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    $$('.intent-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    selectedIntent = chip.dataset.intent || chip.textContent.trim();
  });
});

$$('.channel-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    $$('.channel-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    selectedChannel = pill.dataset.channel || 'Zalo VIP';
    const input = $('#contact-input');
    if (input && pill.dataset.placeholder) {
      input.placeholder = pill.dataset.placeholder;
    }
    const iconContainer = $('#input-type-icon');
    if (iconContainer) {
      if (selectedChannel.includes('Zalo')) {
        iconContainer.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#c5a880" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
      } else if (selectedChannel.includes('Cuộc gọi')) {
        iconContainer.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#16a34a" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
      } else {
        iconContainer.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#2563eb" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>';
      }
    }
  });
});

$('#contact-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const inputVal = $('#contact-input')?.value || '';
  const statusEl = $('#contact-status');
  if (statusEl) {
    // Dựng bằng DOM: lựa chọn lấy từ chữ trên trang, không được diễn giải lại thành HTML.
    const strongText = (text) => { const el = document.createElement('strong'); el.textContent = text; return el; };
    statusEl.replaceChildren('✓ Cảm ơn Quý khách! Cố vấn cấp cao phụ trách ', strongText(selectedIntent), ' sẽ kết nối qua ', strongText(selectedChannel), ' trong vòng 30 phút.');
  }
  event.currentTarget.reset();
  setTimeout(() => {
    if (statusEl) statusEl.innerHTML = '';
  }, 7000);
});

// Advisor Dossier Direct Booking Handler
$$('.btn-dossier-consult').forEach(btn => {
  btn.addEventListener('click', () => {
    const advisor = btn.dataset.advisor;
    if (advisor) {
      const input = $('#contact-input');
      if (input) {
        input.placeholder = `Nhập số Zalo / ĐT để kết nối riêng với cố vấn ${advisor}...`;
        setTimeout(() => input.focus(), 400);
      }
    }
  });
});

const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(reduced){$$('.reveal').forEach(item=>item.classList.add('visible'));}
else{
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target);}
  }),{threshold:.13,rootMargin:'0px 0px -40px'});
  $$('.reveal').forEach(item=>observer.observe(item));
}

// Carousel navigation arrows
$$('.carousel-arrow').forEach(btn => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.carousel;
    const carousel = $(`#${id}`);
    if (!carousel) return;
    const direction = btn.classList.contains('prev') ? -1 : 1;
    const scrollAmount = 315;
    carousel.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
  });
});

// Category tab pills filter (Agency Model)
$$('.prop-filter-tabs .tab-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    $$('.prop-filter-tabs .tab-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    const target = pill.dataset.target;
    const groups = {
      'projects-f1': $('#group-projects-f1'),
      'exclusive-portfolio': $('#group-exclusive-portfolio'),
      'advisors': $('#group-advisors'),
      'consignment': $('#group-consignment')
    };
    if (target === 'all') {
      Object.values(groups).forEach(g => { if (g) g.style.display = ''; });
    } else {
      Object.entries(groups).forEach(([key, g]) => {
        if (!g) return;
        g.style.display = key === target ? '' : 'none';
      });
      groups[target]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
});

// Consignment / Horizontal Lead registration form handling
$('#lead-horizontal-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = $('#lh-name')?.value.trim() || '';
  const statusEl = $('.lead-banner-status');
  showLeadStatus(statusEl, 'Đang gửi thông tin...', false);
  const result = await submitLead(form, {
    source: 'CONSULTATION',
    fullName: name,
    phone: $('#lh-phone')?.value || '',
    interest: 'Nhận tài liệu dự án',
  });
  if (!result.ok) {
    showLeadStatus(statusEl, result.message, true);
    return;
  }
  showLeadStatus(statusEl, `✓ Cảm ơn ${name || 'Quý khách'}! Asteria đã tiếp nhận thông tin. Chuyên viên F1 sẽ liên hệ gửi trọn bộ tài liệu dự án trong 15 phút.`, false);
  form.reset();
  setTimeout(() => showLeadStatus(statusEl, '', false), 10000);
});

$('#consignment-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#cs-name')?.value || 'Quý khách';
  $('.consignment-status').textContent = `Cảm ơn ${name}! Asteria đã tiếp nhận hồ sơ ký gửi. Chuyên viên sẽ liên hệ khảo sát trong 30 phút.`;
  event.currentTarget.reset();
});

// CSBH Modal popup
const csbhModal = $('#csbh-modal');
const modalClose = $('.modal-close', csbhModal);
let csbhProject = '';
$$('.btn-project-csbh').forEach(btn => {
  btn.addEventListener('click', () => {
    const project = btn.dataset.project || 'Dự án';
    csbhProject = btn.dataset.project || '';
    $('#modal-project-title').textContent = `Tải bảng giá & CSBH ${project}`;
    $('.modal-status').textContent = '';
    csbhModal?.classList.add('open');
    csbhModal?.setAttribute('aria-hidden', 'false');
  });
});

modalClose?.addEventListener('click', () => {
  csbhModal?.classList.remove('open');
  csbhModal?.setAttribute('aria-hidden', 'true');
});

csbhModal?.addEventListener('click', event => {
  if (event.target === csbhModal) {
    csbhModal.classList.remove('open');
    csbhModal.setAttribute('aria-hidden', 'true');
  }
});

$('#csbh-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const statusEl = $('.modal-status');
  showLeadStatus(statusEl, 'Đang gửi yêu cầu...', false);
  const result = await submitLead(event.target, {
    source: 'PRICE_LIST',
    fullName: $('#modal-name')?.value.trim() || '',
    phone: $('#modal-phone')?.value || '',
    email: $('#modal-email')?.value || undefined,
    interest: csbhProject ? `Bảng giá & CSBH ${csbhProject}` : 'Bảng giá & CSBH',
  });
  if (!result.ok) {
    showLeadStatus(statusEl, result.message, true);
    return;
  }
  showLeadStatus(statusEl, '✓ Đã tiếp nhận yêu cầu. Chuyên viên sẽ gửi bảng giá & chính sách bán hàng qua Zalo/Email cho Quý khách.', false);
  setTimeout(() => {
    csbhModal?.classList.remove('open');
    csbhModal?.setAttribute('aria-hidden', 'true');
    event.target.reset();
  }, 1500);
});

// Expanding Accordion Panels (Jiro.build component)
const accordionPanels = $$('.neighborhood-accordion .accordion-panel');
accordionPanels.forEach(panel => {
  panel.addEventListener('mouseenter', () => {
    accordionPanels.forEach(p => p.classList.remove('active'));
    panel.classList.add('active');
  });
});

// Dynamic Editorial Showcase (Jiro.build component)
const editorialItems = $$('.editorial-nav-item');
const heroImg = $('#editorial-hero-img');
const heroBadgeText = $('#editorial-badge-text');
const heroTag = $('#editorial-hero-tag');
const heroTitle = $('#editorial-hero-title');
const heroSummary = $('#editorial-hero-summary');
const heroMetricValue = $('#editorial-metric-value');
const heroMetricLabel = $('#editorial-metric-chip small');

function switchEditorialStory(item) {
  if (!item || item.classList.contains('active')) return;
  editorialItems.forEach(i => i.classList.remove('active'));
  item.classList.add('active');

  const { tag, badge, title, summary, img, metricLabel, metricVal } = item.dataset;

  if (heroImg && img) {
    heroImg.style.opacity = '0.35';
    setTimeout(() => {
      heroImg.src = img;
      heroImg.style.opacity = '1';
    }, 140);
  }
  if (heroTag && tag) heroTag.textContent = tag;
  if (heroBadgeText && badge) heroBadgeText.textContent = badge;
  if (heroTitle && title) heroTitle.textContent = title;
  if (heroSummary && summary) heroSummary.textContent = summary;
  if (heroMetricLabel && metricLabel) heroMetricLabel.textContent = metricLabel;
  if (heroMetricValue && metricVal) heroMetricValue.textContent = metricVal;
}

editorialItems.forEach(item => {
  item.addEventListener('mouseenter', () => switchEditorialStory(item));
  item.addEventListener('click', () => switchEditorialStory(item));
});

// Footer Live Clock & Interactions (Jiro.build component)
function updateFooterClock() {
  const clockEl = $('#footer-live-time');
  if (!clockEl) return;
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  clockEl.textContent = `${hours}:${minutes}:${seconds}`;
}
setInterval(updateFooterClock, 1000);
updateFooterClock();

// Back to top button
$('#btn-back-to-top')?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Footer Newsletter form
$('#footer-newsletter-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const statusEl = $('#newsletter-status');
  if (statusEl) {
    statusEl.textContent = '✓ Quý khách đã đăng ký thành công! Báo cáo nghiên cứu quý mới nhất sẽ được gửi vào hộp thư.';
  }
  event.target.reset();
  setTimeout(() => {
    if (statusEl) statusEl.textContent = '';
  }, 5000);
});

// Editorial Hotspot Showcase (Jiro.build component)
const viewHotspotData = {
  panorama: [
    {
      left: '28%', top: '56%', core: '1',
      tag: 'Hạ tầng kết nối',
      title: 'Cầu Ba Son (Thủ Thiêm 2)',
      desc: 'Kết nối trực tiếp trung tâm Quận 1 chỉ 3 phút di chuyển'
    },
    {
      left: '66%', top: '68%', core: '2',
      tag: 'Tiện ích đặc quyền',
      title: 'Bến du thuyền & Công viên ven sông',
      desc: 'Dải cảnh quan sinh thái dài 1.2km tiếp giáp mặt nước'
    },
    {
      left: '48%', top: '38%', core: '3',
      tag: 'Quy hoạch biểu tượng',
      title: 'Khu tài chính & Nhà hát Opera',
      desc: 'Biểu tượng văn hóa - kinh tế quy mô 1.700 chỗ ngồi'
    }
  ],
  amenities: [
    {
      left: '42%', top: '52%', core: '1',
      tag: 'Tiện ích mặt nước',
      title: 'Hồ bơi điện phân muối 50m',
      desc: 'Tầm nhìn trực diện Landmark 81 & trung tâm Quận 1'
    },
    {
      left: '74%', top: '36%', core: '2',
      tag: 'Đặc quyền cư dân',
      title: 'Cigar Lounge & Wine Cellar',
      desc: 'Không gian thưởng lãm xa hoa trên tầng 28'
    }
  ],
  interior: [
    {
      left: '36%', top: '42%', core: '1',
      tag: 'Thiết kế không gian',
      title: 'Trần cao 6.5m & Kính Low-E',
      desc: 'Đón ánh sáng tự nhiên, cách âm cách nhiệt 3 lớp'
    },
    {
      left: '68%', top: '62%', core: '2',
      tag: 'Tiêu chuẩn hoàn thiện',
      title: 'Bếp nhập khẩu Ý & Đức',
      desc: 'Trọn bộ thiết bị Miele, đá tự nhiên Marble Calacatta'
    }
  ]
};

const viewTabButtons = $$('.view-tab-btn');
const projectViewImg = $('#project-view-img');
const viewIndicatorText = $('#view-indicator-text');
const hotspotsLayer = $('#hotspots-layer');

function renderHotspots(viewKey) {
  if (!hotspotsLayer) return;
  const pins = viewHotspotData[viewKey] || [];
  hotspotsLayer.innerHTML = pins.map(p => `
    <div class="hotspot-pin" style="left: ${p.left}; top: ${p.top};">
      <span class="pin-pulse"></span>
      <span class="pin-core">${p.core}</span>
      <div class="hotspot-popover">
        <span class="popover-tag">${p.tag}</span>
        <strong>${p.title}</strong>
        <p>${p.desc}</p>
      </div>
    </div>
  `).join('');
}

viewTabButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    viewTabButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const { view, img, label } = btn.dataset;

    if (projectViewImg && img) {
      projectViewImg.style.opacity = '0.35';
      setTimeout(() => {
        projectViewImg.src = img;
        projectViewImg.style.opacity = '1';
      }, 150);
    }

    if (viewIndicatorText && label) {
      viewIndicatorText.textContent = label;
    }

    renderHotspots(view);
  });
});




/* ============================================
   LUXTERRA HERO — TILE MOSAIC SLIDESHOW WITH THUMBNAILS
   ============================================ */
(function() {
  const GRID_COLS = 8;
  const GRID_ROWS = 5;
  const TOTAL_TILES = GRID_COLS * GRID_ROWS;
  const INTERVAL_MS = 6000;
  const TRANSITION_MS = 1100;

  const SLIDES = [
    {
      bg: 'assets/hero-villa.png',
      thumb: 'assets/hero-villa.png',
      category: 'Dinh thự ven sông',
      city: 'Thảo Điền',
      region: 'TP. Thủ Đức',
      price: 'Từ 92 tỷ'
    },
    {
      bg: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=2000&q=85',
      thumb: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=300&q=75',
      category: 'Holm Residences',
      city: 'Thảo Điền',
      region: 'TP. Thủ Đức',
      price: 'Từ 135 tỷ'
    },
    {
      bg: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=2000&q=85',
      thumb: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=300&q=75',
      category: 'Lâu đài Chateau',
      city: 'Phú Mỹ Hưng',
      region: 'Quận 7',
      price: 'Từ 85 tỷ'
    },
    {
      bg: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=2000&q=85',
      thumb: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=300&q=75',
      category: 'Saroma Villa Sala',
      city: 'Thủ Thiêm',
      region: 'TP. Thủ Đức',
      price: 'Từ 168 tỷ'
    }
  ];

  let activeIdx = 0;
  let isAnimating = false;
  let autoTimer = null;

  const bgLayer = document.getElementById('lx-bg-layer');
  const tileGrid = document.getElementById('lx-tile-grid');
  const thumbRow = document.getElementById('lx-thumb-row');
  const counter = document.getElementById('lx-thumb-counter');
  const infoCategory = document.getElementById('lx-info-category');
  const infoCity = document.getElementById('lx-info-city');
  const infoRegion = document.getElementById('lx-info-region');
  const infoPrice = document.getElementById('lx-info-price');

  if (!bgLayer || !tileGrid) return;

  // Build tile grid once
  function buildTiles() {
    tileGrid.innerHTML = '';
    for (let i = 0; i < TOTAL_TILES; i++) {
      const tile = document.createElement('div');
      tile.className = 'lx-tile';
      tile.dataset.index = i;
      tileGrid.appendChild(tile);
    }
  }

  // Build thumbnail strip (prev, active, next)
  function buildThumbs() {
    if (!thumbRow) return;
    thumbRow.innerHTML = '';
    const prev = (activeIdx - 1 + SLIDES.length) % SLIDES.length;
    const next = (activeIdx + 1) % SLIDES.length;
    [prev, activeIdx, next].forEach((slideIdx, pos) => {
      const isActive = pos === 1;
      const btn = document.createElement('button');
      btn.className = 'lx-thumb-btn' + (isActive ? ' is-active' : '');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Chuyển đến ' + SLIDES[slideIdx].city);
      btn.innerHTML =
        '<img class="lx-thumb-img" src="' + SLIDES[slideIdx].thumb + '" alt="" loading="lazy">' +
        (isActive ? '<div class="lx-thumb-active-bar"></div>' : '');
      btn.addEventListener('click', () => {
        if (!isAnimating) {
          clearAutoTimer();
          goTo(slideIdx);
          startAutoTimer();
        }
      });
      thumbRow.appendChild(btn);
    });
    if (counter) {
      counter.textContent = '0' + (activeIdx + 1) + ' / 0' + SLIDES.length;
    }
  }

  function updateInfoCard(slide) {
    if (infoCategory) infoCategory.textContent = slide.category;
    if (infoCity) infoCity.textContent = slide.city;
    if (infoRegion) infoRegion.textContent = slide.region;
    if (infoPrice) infoPrice.textContent = slide.price;
  }

  // Optimized Tile Mosaic Transition
  function runTileTransition(prevBg, newBg, onDone) {
    const tiles = tileGrid.querySelectorAll('.lx-tile');

    tiles.forEach((tile, i) => {
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      const bgPosX = (col / (GRID_COLS - 1)) * 100;
      const bgPosY = (row / (GRID_ROWS - 1)) * 100;
      tile.style.backgroundImage = 'linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)),url("' + prevBg + '")';
      tile.style.backgroundSize = (GRID_COLS * 100) + '% ' + (GRID_ROWS * 100) + '%';
      tile.style.backgroundPosition = bgPosX + '% ' + bgPosY + '%';
      tile.style.opacity = '1';
      tile.style.transform = 'translate3d(0,0,0) scale(1) rotate(0deg)';
      tile.style.borderRadius = '0';
      tile.style.transition = 'none';
    });

    bgLayer.style.backgroundImage = 'url("' + newBg + '")';

    // Force reflow
    void tileGrid.offsetHeight;

    requestAnimationFrame(() => {
      tiles.forEach((tile, i) => {
        const col = i % GRID_COLS;
        const row = Math.floor(i / GRID_COLS);
        const centerX = (GRID_COLS - 1) / 2;
        const centerY = (GRID_ROWS - 1) / 2;
        const dist = Math.sqrt(Math.pow(col - centerX, 2) + Math.pow(row - centerY, 2));
        const delay = dist * 30 + (col + row) % 3 * 20;
        const rotDir = col % 2 === 0 ? 1 : -1;
        const rotDeg = rotDir * (12 + (i % 4) * 8);
        tile.style.transition = 'opacity 0.65s cubic-bezier(.25,1,.5,1) ' + delay + 'ms, transform 0.65s cubic-bezier(.25,1,.5,1) ' + delay + 'ms';
        tile.style.opacity = '0';
        tile.style.transform = 'translate3d(0,0,0) scale(0.2) rotate(' + rotDeg + 'deg)';
        tile.style.borderRadius = '8px';
      });

      setTimeout(() => {
        tiles.forEach(tile => {
          tile.style.transition = 'none';
          tile.style.opacity = '0';
        });
        if (onDone) onDone();
      }, TRANSITION_MS);
    });
  }

  function goTo(newIdx) {
    if (newIdx === activeIdx || isAnimating) return;
    isAnimating = true;
    const prevBg = SLIDES[activeIdx].bg;
    const newSlide = SLIDES[newIdx];
    activeIdx = newIdx;

    buildThumbs();
    updateInfoCard(newSlide);

    runTileTransition(prevBg, newSlide.bg, () => {
      isAnimating = false;
    });
  }

  function startAutoTimer() {
    clearAutoTimer();
    autoTimer = setInterval(() => {
      const next = (activeIdx + 1) % SLIDES.length;
      goTo(next);
    }, INTERVAL_MS);
  }

  function clearAutoTimer() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
  }

  // Init
  buildTiles();
  bgLayer.style.backgroundImage = 'url("' + SLIDES[0].bg + '")';
  buildThumbs();
  updateInfoCard(SLIDES[0]);
  startAutoTimer();
})();


// ==========================================================================
// LUXURY PROPERTY DETAIL VIEW (Redfin x Rever Style)
// ==========================================================================
(function initPropertyDetailView() {
  const modal = document.getElementById('property-detail-modal');
  if (!modal) return;

  const lightbox = document.getElementById('property-gallery-lightbox');
  const backdrop = document.getElementById('pdt-backdrop');
  const backBtn = document.getElementById('pdt-back-btn');
  const closeBtn = document.getElementById('pdt-close-btn');
  const favBtn = document.getElementById('pdt-fav-btn');
  const shareBtn = document.getElementById('pdt-share-btn');
  const viewAllPhotosBtn = document.getElementById('btn-view-all-photos');
  const quickCsbhBtn = document.getElementById('pdt-btn-quick-csbh');

  // Lightbox elements
  const lbCloseBtn = document.getElementById('lightbox-close-btn');
  const lbBackdrop = document.getElementById('lightbox-backdrop');
  const lbPrevBtn = document.getElementById('lightbox-prev-btn');
  const lbNextBtn = document.getElementById('lightbox-next-btn');
  const lbActiveImg = document.getElementById('lightbox-active-img');
  const lbCounter = document.getElementById('lightbox-counter');
  const lbTitle = document.getElementById('lightbox-property-title');
  const lbThumbsStrip = document.getElementById('lightbox-thumbs-strip');

  // Curated Luxury Architectural Image Pool for Gallery
  const LUXURY_PHOTO_POOL = [
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1565538810643-b5bdb714032a?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1400&q=85',
    'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85'
  ];

  // Specific Custom Properties Database (Redfin & Rever URLs referenced)
  const escapeHtml = (value) => String(value).replace(/[&<>"'`]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[ch]);

  const PROPERTIES_DB = {
    'p-1': {
      "id": "p-1",
      "title": "Lumière Riverside Thảo Điền – Căn hộ hạng sang mặt tiền Xa Lộ Hà Nội",
      "developer": "CĐT: Masterise Homes",
      "address": "Thảo Điền, TP. Thủ Đức",
      "exactAddress": "Lumière Riverside Thảo Điền, Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Lumière Riverside Thảo Điền, Thảo Điền, TP. Thủ Đức",
      "price": "Từ 5.2 tỷ",
      "priceNum": 5.2,
      "priceSqm": "~95 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "CK đến 9%",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Thảo Điền, TP. Thủ Đức, Lumière Riverside Thảo Điền – Căn hộ hạng sang mặt tiền Xa Lộ Hà Nội là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-2': {
      "id": "p-2",
      "title": "The OpusK – The Metropole Thủ Thiêm trực diện Nhà Hát Nhạc Vũ Kịch",
      "developer": "CĐT: Sơn Kim Land",
      "address": "KĐT Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "The OpusK, KĐT Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The OpusK, KĐT Thủ Thiêm, TP. Thủ Đức",
      "price": "Từ 9.8 tỷ",
      "priceNum": 9.8,
      "priceSqm": "~160 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT 3 năm",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại KĐT Thủ Thiêm, TP. Thủ Đức, The OpusK – The Metropole Thủ Thiêm trực diện Nhà Hát Nhạc Vũ Kịch là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-3': {
      "id": "p-3",
      "title": "Eaton Park Mai Chí Thọ – Đô thị sinh thái chuẩn nghỉ dưỡng quốc tế",
      "developer": "CĐT: Gamuda Land (Malaysia)",
      "address": "Mai Chí Thọ, TP. Thủ Đức",
      "exactAddress": "Eaton Park Mai Chí Thọ, Mai Chí Thọ, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Eaton Park Mai Chí Thọ, Mai Chí Thọ, TP. Thủ Đức",
      "price": "Từ 6.5 tỷ",
      "priceNum": 6.5,
      "priceSqm": "~120 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT 5% / 6T",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Mai Chí Thọ, TP. Thủ Đức, Eaton Park Mai Chí Thọ – Đô thị sinh thái chuẩn nghỉ dưỡng quốc tế là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1565538810643-b5bdb714032a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-4': {
      "id": "p-4",
      "title": "Celesta Rise Nam Sài Gòn – Căn hộ xanh biểu tượng của Keppel Land",
      "developer": "CĐT: Keppel Land (Singapore)",
      "address": "Nguyễn Hữu Thọ, Nam Sài Gòn",
      "exactAddress": "Celesta Rise Nam Sài Gòn, Nguyễn Hữu Thọ, Nam Sài Gòn, TP. Hồ Chí Minh",
      "mapQuery": "Celesta Rise Nam Sài Gòn, Nguyễn Hữu Thọ, Nam Sài Gòn",
      "price": "Từ 3.1 tỷ",
      "priceNum": 3.1,
      "priceSqm": "~58 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT linh hoạt",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Nguyễn Hữu Thọ, Nam Sài Gòn, Celesta Rise Nam Sài Gòn – Căn hộ xanh biểu tượng của Keppel Land là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-5': {
      "id": "p-5",
      "title": "The Global City – Trung tâm mới Downtown thứ 2 của TP. Hồ Chí Minh",
      "developer": "CĐT: Masterise Homes",
      "address": "An Phú, TP. Thủ Đức",
      "exactAddress": "The Global City, An Phú, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The Global City, An Phú, TP. Thủ Đức",
      "price": "Từ 36 tỷ",
      "priceNum": 36,
      "priceSqm": "~105 tr/m² sàn",
      "status": "Đại lý F1 phân phối",
      "promo": "Sở hữu lâu dài",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại An Phú, TP. Thủ Đức, The Global City – Trung tâm mới Downtown thứ 2 của TP. Hồ Chí Minh là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-shophouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-6': {
      "id": "p-6",
      "title": "Grand Marina Saigon – Bất động sản hàng hiệu Marriott lớn nhất thế giới",
      "developer": "CĐT: Masterise Homes",
      "address": "Bến Nghé, Quận 1",
      "exactAddress": "Grand Marina Saigon, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      "mapQuery": "Grand Marina Saigon, Bến Nghé, Quận 1",
      "price": "Từ 14.5 tỷ",
      "priceNum": 14.5,
      "priceSqm": "~280 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Chuẩn 5 sao",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Bến Nghé, Quận 1, Grand Marina Saigon – Bất động sản hàng hiệu Marriott lớn nhất thế giới là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-7': {
      "id": "p-7",
      "title": "Empire City Thủ Thiêm – Tòa tháp biểu tượng tương lai Empire 88 tầng",
      "developer": "CĐT: Keppel Land & Tiến Phước",
      "address": "KĐT Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "Empire City Thủ Thiêm, KĐT Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Empire City Thủ Thiêm, KĐT Thủ Thiêm, TP. Thủ Đức",
      "price": "Từ 9.2 tỷ",
      "priceNum": 9.2,
      "priceSqm": "~145 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "View trực diện Q1",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại KĐT Thủ Thiêm, TP. Thủ Đức, Empire City Thủ Thiêm – Tòa tháp biểu tượng tương lai Empire 88 tầng là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-8': {
      "id": "p-8",
      "title": "The Rivus Elie Saab – Dinh thự nghệ thuật Haute Couture ven sông Đồng Nai",
      "developer": "CĐT: Masterise Homes",
      "address": "Phước Thiện, TP. Thủ Đức",
      "exactAddress": "The Rivus Elie Saab, Phước Thiện, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The Rivus Elie Saab, Phước Thiện, TP. Thủ Đức",
      "price": "Từ 180 tỷ",
      "priceNum": 180,
      "priceSqm": "~320 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Bến du thuyền",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Phước Thiện, TP. Thủ Đức, The Rivus Elie Saab – Dinh thự nghệ thuật Haute Couture ven sông Đồng Nai là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-9': {
      "id": "p-9",
      "title": "Lotte Eco Smart City Thủ Thiêm – Khu phức hợp sinh thái thông minh chuẩn quốc tế",
      "developer": "CĐT: Lotte Group (Hàn Quốc)",
      "address": "Khu chức năng 2A, Thủ Thiêm",
      "exactAddress": "Lotte Eco Smart City Thủ Thiêm, Khu chức năng 2A, Thủ Thiêm, TP. Hồ Chí Minh",
      "mapQuery": "Lotte Eco Smart City Thủ Thiêm, Khu chức năng 2A, Thủ Thiêm",
      "price": "Từ 9.5 tỷ",
      "priceNum": 9.5,
      "priceSqm": "~155 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Suất VIP F1",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Khu chức năng 2A, Thủ Thiêm, Lotte Eco Smart City Thủ Thiêm – Khu phức hợp sinh thái thông minh chuẩn quốc tế là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-10': {
      "id": "p-10",
      "title": "Akari City Võ Văn Kiệt – Đô thị ánh sáng hiện đại phong cách Nhật Bản",
      "developer": "CĐT: Nam Long Group & Hankyu Hanshin",
      "address": "An Dương Vương, Bình Tân",
      "exactAddress": "Akari City Võ Văn Kiệt, An Dương Vương, Bình Tân, TP. Hồ Chí Minh",
      "mapQuery": "Akari City Võ Văn Kiệt, An Dương Vương, Bình Tân",
      "price": "Từ 3.2 tỷ",
      "priceNum": 3.2,
      "priceSqm": "~52 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Vay 70% 0% LS",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại An Dương Vương, Bình Tân, Akari City Võ Văn Kiệt – Đô thị ánh sáng hiện đại phong cách Nhật Bản là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-11': {
      "id": "p-11",
      "title": "The Classia Khang Điền – Quần thể nhà phố biệt thự cổ điển phong cách Tân Cổ Điển",
      "developer": "CĐT: Khang Điền",
      "address": "Võ Chí Công, TP. Thủ Đức",
      "exactAddress": "The Classia Khang Điền, Võ Chí Công, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The Classia Khang Điền, Võ Chí Công, TP. Thủ Đức",
      "price": "Từ 18.5 tỷ",
      "priceNum": 18.5,
      "priceSqm": "~195 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Tặng NT 1 tỷ",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Võ Chí Công, TP. Thủ Đức, The Classia Khang Điền – Quần thể nhà phố biệt thự cổ điển phong cách Tân Cổ Điển là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-12': {
      "id": "p-12",
      "title": "Sunshine Horizon Quận 4 – Bộ sưu tập căn hộ nghỉ dưỡng công nghệ 4.0",
      "developer": "CĐT: Sunshine Group",
      "address": "230 Nguyễn Trãi, Quận 1",
      "exactAddress": "Sunshine Horizon Quận 4, 230 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh",
      "mapQuery": "Sunshine Horizon Quận 4, 230 Nguyễn Trãi, Quận 1",
      "price": "Từ 8.8 tỷ",
      "priceNum": 8.8,
      "priceSqm": "~175 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "CK 8% mở bán",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại 230 Nguyễn Trãi, Quận 1, Sunshine Horizon Quận 4 – Bộ sưu tập căn hộ nghỉ dưỡng công nghệ 4.0 là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-13': {
      "id": "p-13",
      "title": "Vinhomes Grand Park – Phân khu The Beverly căn hộ phong cách Hollywood",
      "developer": "CĐT: Vinhomes",
      "address": "TP. Thủ Đức, TP.HCM",
      "exactAddress": "Vinhomes Grand Park, TP. Thủ Đức, TP.HCM, TP. Hồ Chí Minh",
      "mapQuery": "Vinhomes Grand Park, TP. Thủ Đức, TP.HCM",
      "price": "Từ 2.9 tỷ",
      "priceNum": 2.9,
      "priceSqm": "~55 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "0% LS 18 tháng",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại TP. Thủ Đức, TP.HCM, Vinhomes Grand Park – Phân khu The Beverly căn hộ phong cách Hollywood là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-14': {
      "id": "p-14",
      "title": "The River Thủ Thiêm – Không gian sống chuẩn resort bên bờ sông Sài Gòn",
      "developer": "CĐT: Refico & CII",
      "address": "Lô 3.11 Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "The River Thủ Thiêm, Lô 3.11 Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The River Thủ Thiêm, Lô 3.11 Thủ Thiêm, TP. Thủ Đức",
      "price": "Từ 7.8 tỷ",
      "priceNum": 7.8,
      "priceSqm": "~135 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT 30% nhận nhà",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Lô 3.11 Thủ Thiêm, TP. Thủ Đức, The River Thủ Thiêm – Không gian sống chuẩn resort bên bờ sông Sài Gòn là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-15': {
      "id": "p-15",
      "title": "King Crown Infinity Thủ Đức – Phức hợp căn hộ thương mại cao cấp tháp đôi",
      "developer": "CĐT: BCG Land",
      "address": "Võ Văn Ngân, TP. Thủ Đức",
      "exactAddress": "King Crown Infinity Thủ Đức, Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "King Crown Infinity Thủ Đức, Võ Văn Ngân, TP. Thủ Đức",
      "price": "Từ 5.5 tỷ",
      "priceNum": 5.5,
      "priceSqm": "~90 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Free 2 năm PQL",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Võ Văn Ngân, TP. Thủ Đức, King Crown Infinity Thủ Đức – Phức hợp căn hộ thương mại cao cấp tháp đôi là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-16': {
      "id": "p-16",
      "title": "The Opera Residence – The Metropole Thủ Thiêm giai đoạn 3 tinh hoa kiến trúc",
      "developer": "CĐT: Sơn Kim Land",
      "address": "Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "The Opera Residence, Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "The Opera Residence, Thủ Thiêm, TP. Thủ Đức",
      "price": "Từ 8.5 tỷ",
      "priceNum": 8.5,
      "priceSqm": "~150 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Quỹ VIP tầng cao",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Thủ Thiêm, TP. Thủ Đức, The Opera Residence – The Metropole Thủ Thiêm giai đoạn 3 tinh hoa kiến trúc là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-17': {
      "id": "p-17",
      "title": "Vạn Phúc City – Đại đô thị bán đảo sinh thái ven sông Sài Gòn 198 ha",
      "developer": "CĐT: Vạn Phúc Group",
      "address": "Hiệp Bình Phước, TP. Thủ Đức",
      "exactAddress": "Vạn Phúc City, Hiệp Bình Phước, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Vạn Phúc City, Hiệp Bình Phước, TP. Thủ Đức",
      "price": "Từ 16.8 tỷ",
      "priceNum": 16.8,
      "priceSqm": "~62 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "CK 7% mở bán",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Hiệp Bình Phước, TP. Thủ Đức, Vạn Phúc City – Đại đô thị bán đảo sinh thái ven sông Sài Gòn 198 ha là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-18': {
      "id": "p-18",
      "title": "The Grand Manhattan – Biểu tượng sống thịnh vượng trung tâm Quận 1",
      "developer": "CĐT: Phát Đạt Corporation",
      "address": "Tôn Thất Thuyết, Quận 4",
      "exactAddress": "The Grand Manhattan, Tôn Thất Thuyết, Quận 4, TP. Hồ Chí Minh",
      "mapQuery": "The Grand Manhattan, Tôn Thất Thuyết, Quận 4",
      "price": "Từ 6.2 tỷ",
      "priceNum": 6.2,
      "priceSqm": "~85 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "Full NT Châu Âu",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Tôn Thất Thuyết, Quận 4, The Grand Manhattan – Biểu tượng sống thịnh vượng trung tâm Quận 1 là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1515263487990-61b07816b324?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-19': {
      "id": "p-19",
      "title": "Define CapitaLand – Căn hộ siêu sang chỉ 88 căn với hồ bơi riêng từng căn",
      "developer": "CĐT: CapitaLand (Singapore)",
      "address": "Thạnh Mỹ Lợi, TP. Thủ Đức",
      "exactAddress": "Define CapitaLand, Thạnh Mỹ Lợi, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Define CapitaLand, Thạnh Mỹ Lợi, TP. Thủ Đức",
      "price": "Từ 24.5 tỷ",
      "priceNum": 24.5,
      "priceSqm": "~125 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "4 căn/tầng",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Thạnh Mỹ Lợi, TP. Thủ Đức, Define CapitaLand – Căn hộ siêu sang chỉ 88 căn với hồ bơi riêng từng căn là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600607688969-a5bfcd646154?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-20': {
      "id": "p-20",
      "title": "The Sun Avenue – Khu phức hợp hiện đại trải dài mặt tiền Mai Chí Thọ",
      "developer": "CĐT: Novaland",
      "address": "Võ Văn Kiệt, Quận 1",
      "exactAddress": "The Sun Avenue, Võ Văn Kiệt, Quận 1, TP. Hồ Chí Minh",
      "mapQuery": "The Sun Avenue, Võ Văn Kiệt, Quận 1",
      "price": "Từ 4.3 tỷ",
      "priceNum": 4.3,
      "priceSqm": "~60 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT 20% nhận nhà",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Võ Văn Kiệt, Quận 1, The Sun Avenue – Khu phức hợp hiện đại trải dài mặt tiền Mai Chí Thọ là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1567496898669-ee935f5f647a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-21': {
      "id": "p-21",
      "title": "Biệt thự ven sông Compound Thảo Điền có hồ bơi biệt lập, sân vườn...",
      "developer": "CĐT: Asteria Partner",
      "address": "Nguyễn Văn Hưởng, Thảo Điền, TP. Thủ Đức",
      "exactAddress": "Biệt thự ven sông Compound Thảo Điền có hồ bơi biệt lập, sân vườn..., Nguyễn Văn Hưởng, Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Biệt thự ven sông Compound Thảo Điền có hồ bơi biệt lập, sân vườn..., Nguyễn Văn Hưởng, Thảo Điền, TP. Thủ Đức",
      "price": "92 tỷ",
      "priceNum": 92,
      "priceSqm": "~219 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Thương lượng chính chủ",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "420 m²",
      "rooms": "5 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Nguyễn Văn Hưởng, Thảo Điền, TP. Thủ Đức, Biệt thự ven sông Compound Thảo Điền có hồ bơi biệt lập, sân vườn... là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "assets/hero-villa.png",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-22': {
      "id": "p-22",
      "title": "Penthouse Horizon Panorama Quận 1 sân vườn riêng ngắm hoàng hôn 360°",
      "developer": "CĐT: Asteria Partner",
      "address": "Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      "exactAddress": "Penthouse Horizon Panorama Quận 1 sân vườn riêng ngắm hoàng hôn 360°, Bến Nghé, Quận 1, TP. Hồ Chí Minh, TP. Hồ Chí Minh",
      "mapQuery": "Penthouse Horizon Panorama Quận 1 sân vườn riêng ngắm hoàng hôn 360°, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      "price": "78 tỷ",
      "priceNum": 78,
      "priceSqm": "~202 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Tặng toàn bộ nội thất Ý",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "385 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Bến Nghé, Quận 1, TP. Hồ Chí Minh, Penthouse Horizon Panorama Quận 1 sân vườn riêng ngắm hoàng hôn 360° là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-23': {
      "id": "p-23",
      "title": "Nhà phố Mỹ Hưng, Phú Mỹ Hưng đường đôi 24m, tiện vừa ở vừa làm văn phòng",
      "developer": "CĐT: Asteria Partner",
      "address": "Tân Phong, Quận 7, TP. Hồ Chí Minh",
      "exactAddress": "Nhà phố Mỹ Hưng, Phú Mỹ Hưng đường đôi 24m, tiện vừa ở vừa làm văn phòng, Tân Phong, Quận 7, TP. Hồ Chí Minh, TP. Hồ Chí Minh",
      "mapQuery": "Nhà phố Mỹ Hưng, Phú Mỹ Hưng đường đôi 24m, tiện vừa ở vừa làm văn phòng, Tân Phong, Quận 7, TP. Hồ Chí Minh",
      "price": "42.5 tỷ",
      "priceNum": 42.5,
      "priceSqm": "~229 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "HĐ thuê sẵn 80tr/tháng",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "185 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Tân Phong, Quận 7, TP. Hồ Chí Minh, Nhà phố Mỹ Hưng, Phú Mỹ Hưng đường đôi 24m, tiện vừa ở vừa làm văn phòng là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-shophouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600585153490-76fb20a32601?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-24': {
      "id": "p-24",
      "title": "Căn hộ The Metropole Thủ Thiêm 3PN view sông Sài Gòn, ban công rộng",
      "developer": "CĐT: Asteria Partner",
      "address": "KĐT Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "Căn hộ The Metropole Thủ Thiêm 3PN view sông Sài Gòn, ban công rộng, KĐT Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ The Metropole Thủ Thiêm 3PN view sông Sài Gòn, ban công rộng, KĐT Thủ Thiêm, TP. Thủ Đức",
      "price": "22.8 tỷ",
      "priceNum": 22.8,
      "priceSqm": "~207 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Bao phí sang tên",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m²",
      "rooms": "3 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại KĐT Thủ Thiêm, TP. Thủ Đức, Căn hộ The Metropole Thủ Thiêm 3PN view sông Sài Gòn, ban công rộng là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-25': {
      "id": "p-25",
      "title": "Căn hộ The River Thủ Thiêm 2PN view sông thoáng mát, quản lý chuyên nghiệp",
      "developer": "CĐT: Asteria Partner",
      "address": "Đại lộ Vòng Cung, Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "Căn hộ The River Thủ Thiêm 2PN view sông thoáng mát, quản lý chuyên nghiệp, Đại lộ Vòng Cung, Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ The River Thủ Thiêm 2PN view sông thoáng mát, quản lý chuyên nghiệp, Đại lộ Vòng Cung, Thủ Thiêm, TP. Thủ Đức",
      "price": "38 tr/tháng",
      "priceNum": 38,
      "priceSqm": "Giá thuê dài hạn",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Cọc 2 tháng thanh toán 1",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "85 m²",
      "rooms": "2 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Đại lộ Vòng Cung, Thủ Thiêm, TP. Thủ Đức, Căn hộ The River Thủ Thiêm 2PN view sông thoáng mát, quản lý chuyên nghiệp là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-26': {
      "id": "p-26",
      "title": "Dinh thự lâu đài Chateau Phú Mỹ Hưng kiến trúc cổ điển ven sông cảnh quan",
      "developer": "CĐT: Asteria Partner",
      "address": "Khu Chateau, Tân Phú, Quận 7",
      "exactAddress": "Dinh thự lâu đài Chateau Phú Mỹ Hưng kiến trúc cổ điển ven sông cảnh quan, Khu Chateau, Tân Phú, Quận 7, TP. Hồ Chí Minh",
      "mapQuery": "Dinh thự lâu đài Chateau Phú Mỹ Hưng kiến trúc cổ điển ven sông cảnh quan, Khu Chateau, Tân Phú, Quận 7",
      "price": "185 tỷ",
      "priceNum": 185,
      "priceSqm": "~284 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Chính chủ kín tiếng",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "650 m²",
      "rooms": "6 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Khu Chateau, Tân Phú, Quận 7, Dinh thự lâu đài Chateau Phú Mỹ Hưng kiến trúc cổ điển ven sông cảnh quan là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-27': {
      "id": "p-27",
      "title": "Penthouse The Nassim Thảo Điền thang máy riêng tận cửa, trần cao 6 mét",
      "developer": "CĐT: Asteria Partner",
      "address": "Đường số 11, Thảo Điền, TP. Thủ Đức",
      "exactAddress": "Penthouse The Nassim Thảo Điền thang máy riêng tận cửa, trần cao 6 mét, Đường số 11, Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Penthouse The Nassim Thảo Điền thang máy riêng tận cửa, trần cao 6 mét, Đường số 11, Thảo Điền, TP. Thủ Đức",
      "price": "85 tỷ",
      "priceNum": 85,
      "priceSqm": "~207 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Giao nhà ngay",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "410 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Đường số 11, Thảo Điền, TP. Thủ Đức, Penthouse The Nassim Thảo Điền thang máy riêng tận cửa, trần cao 6 mét là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600585154363-67eb9e2e2099?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-28': {
      "id": "p-28",
      "title": "Căn hộ Serenity Sky Villas Điện Biên Phủ có hồ bơi riêng ban công",
      "developer": "CĐT: Asteria Partner",
      "address": "Điện Biên Phủ, Phường 7, Quận 3",
      "exactAddress": "Căn hộ Serenity Sky Villas Điện Biên Phủ có hồ bơi riêng ban công, Điện Biên Phủ, Phường 7, Quận 3, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ Serenity Sky Villas Điện Biên Phủ có hồ bơi riêng ban công, Điện Biên Phủ, Phường 7, Quận 3",
      "price": "56 tỷ",
      "priceNum": 56,
      "priceSqm": "~260 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Pháp lý minh bạch",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "215 m²",
      "rooms": "3 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Điện Biên Phủ, Phường 7, Quận 3, Căn hộ Serenity Sky Villas Điện Biên Phủ có hồ bơi riêng ban công là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-29': {
      "id": "p-29",
      "title": "Dinh thự ven sông Saigon Mystery Villas mặt tiền sông Giồng Ông Tố",
      "developer": "CĐT: Asteria Partner",
      "address": "Bát Nàn, Thạnh Mỹ Lợi, TP. Thủ Đức",
      "exactAddress": "Dinh thự ven sông Saigon Mystery Villas mặt tiền sông Giồng Ông Tố, Bát Nàn, Thạnh Mỹ Lợi, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Dinh thự ven sông Saigon Mystery Villas mặt tiền sông Giồng Ông Tố, Bát Nàn, Thạnh Mỹ Lợi, TP. Thủ Đức",
      "price": "68 tỷ",
      "priceNum": 68,
      "priceSqm": "~212 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Có bến du thuyền",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "320 m²",
      "rooms": "5 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Bát Nàn, Thạnh Mỹ Lợi, TP. Thủ Đức, Dinh thự ven sông Saigon Mystery Villas mặt tiền sông Giồng Ông Tố là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-30': {
      "id": "p-30",
      "title": "Biệt thự Lan Anh Village Bình An nhìn thẳng Landmark 81 cực đẹp",
      "developer": "CĐT: Asteria Partner",
      "address": "Đường 45, Bình An, TP. Thủ Đức",
      "exactAddress": "Biệt thự Lan Anh Village Bình An nhìn thẳng Landmark 81 cực đẹp, Đường 45, Bình An, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Biệt thự Lan Anh Village Bình An nhìn thẳng Landmark 81 cực đẹp, Đường 45, Bình An, TP. Thủ Đức",
      "price": "88 tỷ",
      "priceNum": 88,
      "priceSqm": "~231 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Chủ nhà thiện chí",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "380 m²",
      "rooms": "5 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Đường 45, Bình An, TP. Thủ Đức, Biệt thự Lan Anh Village Bình An nhìn thẳng Landmark 81 cực đẹp là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-31': {
      "id": "p-31",
      "title": "Căn hộ Cove Residences Empire City 3PN thang máy riêng view sông 180°",
      "developer": "CĐT: Asteria Partner",
      "address": "KĐT Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "Căn hộ Cove Residences Empire City 3PN thang máy riêng view sông 180°, KĐT Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ Cove Residences Empire City 3PN thang máy riêng view sông 180°, KĐT Thủ Thiêm, TP. Thủ Đức",
      "price": "46.5 tỷ",
      "priceNum": 46.5,
      "priceSqm": "~270 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Thương lượng cho khách VIP",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "172 m²",
      "rooms": "3 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại KĐT Thủ Thiêm, TP. Thủ Đức, Căn hộ Cove Residences Empire City 3PN thang máy riêng view sông 180° là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-32': {
      "id": "p-32",
      "title": "Shophouse Nguyễn Cơ Thạch KĐT Sala Đại Quang Minh kinh doanh sầm uất",
      "developer": "CĐT: Asteria Partner",
      "address": "Nguyễn Cơ Thạch, An Lợi Đông, Thủ Thiêm",
      "exactAddress": "Shophouse Nguyễn Cơ Thạch KĐT Sala Đại Quang Minh kinh doanh sầm uất, Nguyễn Cơ Thạch, An Lợi Đông, Thủ Thiêm, TP. Hồ Chí Minh",
      "mapQuery": "Shophouse Nguyễn Cơ Thạch KĐT Sala Đại Quang Minh kinh doanh sầm uất, Nguyễn Cơ Thạch, An Lợi Đông, Thủ Thiêm",
      "price": "95 tỷ",
      "priceNum": 95,
      "priceSqm": "~565 tr/m² đất",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Đang cho ngân hàng thuê",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Nguyễn Cơ Thạch, An Lợi Đông, Thủ Thiêm, Shophouse Nguyễn Cơ Thạch KĐT Sala Đại Quang Minh kinh doanh sầm uất là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-shophouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-33': {
      "id": "p-33",
      "title": "Sky Villa Diamond Island Đảo Kim Cương 3 mặt sông, sân vườn riêng",
      "developer": "CĐT: Asteria Partner",
      "address": "Bình Trưng Tây, TP. Thủ Đức",
      "exactAddress": "Sky Villa Diamond Island Đảo Kim Cương 3 mặt sông, sân vườn riêng, Bình Trưng Tây, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Sky Villa Diamond Island Đảo Kim Cương 3 mặt sông, sân vườn riêng, Bình Trưng Tây, TP. Thủ Đức",
      "price": "65 tỷ",
      "priceNum": 65,
      "priceSqm": "~144 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Nội thất nhập khẩu",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "450 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Bình Trưng Tây, TP. Thủ Đức, Sky Villa Diamond Island Đảo Kim Cương 3 mặt sông, sân vườn riêng là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600565193348-f74bd3c7ccdf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-34': {
      "id": "p-34",
      "title": "Biệt thự Riviera An Phú compound an ninh bậc nhất ven sông Sài Gòn",
      "developer": "CĐT: Asteria Partner",
      "address": "Giang Văn Minh, An Phú, TP. Thủ Đức",
      "exactAddress": "Biệt thự Riviera An Phú compound an ninh bậc nhất ven sông Sài Gòn, Giang Văn Minh, An Phú, TP. Thủ Đức, TP. Hồ Chí Minh",
      "mapQuery": "Biệt thự Riviera An Phú compound an ninh bậc nhất ven sông Sài Gòn, Giang Văn Minh, An Phú, TP. Thủ Đức",
      "price": "75 tỷ",
      "priceNum": 75,
      "priceSqm": "~214 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Chủ nhà định cư Mỹ",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "350 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Giang Văn Minh, An Phú, TP. Thủ Đức, Biệt thự Riviera An Phú compound an ninh bậc nhất ven sông Sài Gòn là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-35': {
      "id": "p-35",
      "title": "Penthouse City Garden tháp đôi Bình Thạnh view panorama Quận 1",
      "developer": "CĐT: Asteria Partner",
      "address": "Ngô Tất Tố, Bình Thạnh",
      "exactAddress": "Penthouse City Garden tháp đôi Bình Thạnh view panorama Quận 1, Ngô Tất Tố, Bình Thạnh, TP. Hồ Chí Minh",
      "mapQuery": "Penthouse City Garden tháp đôi Bình Thạnh view panorama Quận 1, Ngô Tất Tố, Bình Thạnh",
      "price": "48 tỷ",
      "priceNum": 48,
      "priceSqm": "~147 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Bao gồm 2 ô đậu xe",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "325 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Ngô Tất Tố, Bình Thạnh, Penthouse City Garden tháp đôi Bình Thạnh view panorama Quận 1 là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-penthouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-36': {
      "id": "p-36",
      "title": "Biệt thự Song lập Green Valley Phú Mỹ Hưng kề cận sân golf Nam Sài Gòn",
      "developer": "CĐT: Asteria Partner",
      "address": "Tân Phú, Quận 7",
      "exactAddress": "Biệt thự Song lập Green Valley Phú Mỹ Hưng kề cận sân golf Nam Sài Gòn, Tân Phú, Quận 7, TP. Hồ Chí Minh",
      "mapQuery": "Biệt thự Song lập Green Valley Phú Mỹ Hưng kề cận sân golf Nam Sài Gòn, Tân Phú, Quận 7",
      "price": "49.5 tỷ",
      "priceNum": 49.5,
      "priceSqm": "~198 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Tặng toàn bộ nội thất gỗ",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "250 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Tân Phú, Quận 7, Biệt thự Song lập Green Valley Phú Mỹ Hưng kề cận sân golf Nam Sài Gòn là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-37': {
      "id": "p-37",
      "title": "Căn hộ Thủ Thiêm Zeit River 4PN góc 2 mặt thoáng view công viên",
      "developer": "CĐT: Asteria Partner",
      "address": "Lô 3.11 KĐT Thủ Thiêm",
      "exactAddress": "Căn hộ Thủ Thiêm Zeit River 4PN góc 2 mặt thoáng view công viên, Lô 3.11 KĐT Thủ Thiêm, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ Thủ Thiêm Zeit River 4PN góc 2 mặt thoáng view công viên, Lô 3.11 KĐT Thủ Thiêm",
      "price": "34.5 tỷ",
      "priceNum": 34.5,
      "priceSqm": "~190 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Chuyển nhượng HĐMB",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "181 m²",
      "rooms": "4 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Lô 3.11 KĐT Thủ Thiêm, Căn hộ Thủ Thiêm Zeit River 4PN góc 2 mặt thoáng view công viên là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-38': {
      "id": "p-38",
      "title": "Căn hộ Masteri Thảo Điền 3PN đã có sổ hồng vĩnh viễn, tầng cao mát mẻ",
      "developer": "CĐT: Asteria Partner",
      "address": "159 Xa Lộ Hà Nội, Thảo Điền",
      "exactAddress": "Căn hộ Masteri Thảo Điền 3PN đã có sổ hồng vĩnh viễn, tầng cao mát mẻ, 159 Xa Lộ Hà Nội, Thảo Điền, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ Masteri Thảo Điền 3PN đã có sổ hồng vĩnh viễn, tầng cao mát mẻ, 159 Xa Lộ Hà Nội, Thảo Điền",
      "price": "7.9 tỷ",
      "priceNum": 7.9,
      "priceSqm": "~80.6 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Hỗ trợ vay ngân hàng 70%",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "98 m²",
      "rooms": "3 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại 159 Xa Lộ Hà Nội, Thảo Điền, Căn hộ Masteri Thảo Điền 3PN đã có sổ hồng vĩnh viễn, tầng cao mát mẻ là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-39': {
      "id": "p-39",
      "title": "Nhà phố di sản thương mại Mạc Thị Bưởi Quận 1 đoạn gần Đồng Khởi",
      "developer": "CĐT: Asteria Partner",
      "address": "Mạc Thị Bưởi, Bến Nghé, Quận 1",
      "exactAddress": "Nhà phố di sản thương mại Mạc Thị Bưởi Quận 1 đoạn gần Đồng Khởi, Mạc Thị Bưởi, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      "mapQuery": "Nhà phố di sản thương mại Mạc Thị Bưởi Quận 1 đoạn gần Đồng Khởi, Mạc Thị Bưởi, Bến Nghé, Quận 1",
      "price": "135 tỷ",
      "priceNum": 135,
      "priceSqm": "~1.42 tỷ/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Tài sản sưu tầm độc bản",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Mạc Thị Bưởi, Bến Nghé, Quận 1, Nhà phố di sản thương mại Mạc Thị Bưởi Quận 1 đoạn gần Đồng Khởi là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Nguyễn Quỳnh Chi",
            "phone": "091 234 5678",
            "avatar": "assets/advisor-quynh-chi.jpg",
            "rating": "5.0",
            "deals": "38 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-shophouse.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'p-40': {
      "id": "p-40",
      "title": "Căn hộ The Marq Quận 1 căn góc 3PN thang máy riêng nội thất cao cấp",
      "developer": "CĐT: Asteria Partner",
      "address": "29B Nguyễn Đình Chiểu, Đa Kao, Quận 1",
      "exactAddress": "Căn hộ The Marq Quận 1 căn góc 3PN thang máy riêng nội thất cao cấp, 29B Nguyễn Đình Chiểu, Đa Kao, Quận 1, TP. Hồ Chí Minh",
      "mapQuery": "Căn hộ The Marq Quận 1 căn góc 3PN thang máy riêng nội thất cao cấp, 29B Nguyễn Đình Chiểu, Đa Kao, Quận 1",
      "price": "26.5 tỷ",
      "priceNum": 26.5,
      "priceSqm": "~240 tr/m²",
      "status": "Độc quyền ký gửi Asteria",
      "promo": "Thương lượng chính chủ",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m²",
      "rooms": "3 PN",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại 29B Nguyễn Đình Chiểu, Đa Kao, Quận 1, Căn hộ The Marq Quận 1 căn góc 3PN thang máy riêng nội thất cao cấp là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'the-opusk': {
      "id": "p-2",
      "title": "The OpusK – The Metropole Thủ Thiêm trực diện Nhà Hát Nhạc Vũ Kịch",
      "developer": "CĐT: Sơn Kim Land",
      "address": "KĐT Thủ Thiêm, TP. Thủ Đức",
      "exactAddress": "Lô 1-13, Khu chức năng số 1, KĐT Thủ Thiêm, TP. Thủ Đức, TP.HCM",
      "mapQuery": "The OpusK Metropole Thủ Thiêm, TP. Thủ Đức, TP. Hồ Chí Minh",
      "price": "Từ 9.8 tỷ",
      "priceNum": 9.8,
      "priceSqm": "~160 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT 3 năm",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại KĐT Thủ Thiêm, TP. Thủ Đức, The OpusK – The Metropole Thủ Thiêm trực diện Nhà Hát Nhạc Vũ Kịch là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Lê Hoàng Long",
            "phone": "090 892 8888",
            "avatar": "assets/advisor-hoang-long.jpg",
            "rating": "4.9",
            "deals": "48 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-opusk.svg",
      "photos": [
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512915922686-57c11dde9b6b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512916194211-3f2b7f5f7de3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'van-phuc-city': {
      "id": "p-17",
      "title": "Vạn Phúc City – Đại đô thị bán đảo sinh thái ven sông Sài Gòn 198 ha",
      "developer": "CĐT: Vạn Phúc Group",
      "address": "Hiệp Bình Phước, TP. Thủ Đức",
      "exactAddress": "Khu Đô Thị Vạn Phúc City, Quốc Lộ 13, Phường Hiệp Bình Phước, TP. Thủ Đức, TP.HCM",
      "mapQuery": "Khu đô thị Vạn Phúc, Quốc lộ 13, Hiệp Bình Phước, Thủ Đức, TP. Hồ Chí Minh",
      "price": "Từ 16.8 tỷ",
      "priceNum": 16.8,
      "priceSqm": "~62 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "CK 7% mở bán",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Hiệp Bình Phước, TP. Thủ Đức, Vạn Phúc City – Đại đô thị bán đảo sinh thái ven sông Sài Gòn 198 ha là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Trần Tuấn Anh",
            "phone": "090 918 8999",
            "avatar": "assets/advisor-tuan-anh.jpg",
            "rating": "4.9",
            "deals": "52 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-vanphuc.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1400&q=85"
      ]
},
    'sunrise-riverside': {
      "id": "p-4",
      "title": "Căn hộ Sunrise Riverside – View sông Quận 1 & Bitexco thoáng đãng",
      "developer": "CĐT: Novaland Group",
      "address": "Đường Nguyễn Hữu Thọ, Xã Phước Kiển, Nhà Bè (Liền kề Phú Mỹ Hưng)",
      "exactAddress": "Chung cư Sunrise Riverside, Đường Nguyễn Hữu Thọ, Xã Phước Kiển, Nhà Bè, TP.HCM",
      "mapQuery": "Sunrise Riverside, Đường Nguyễn Hữu Thọ, Phước Kiển, Nhà Bè, TP. Hồ Chí Minh",
      "price": "Từ 3.1 tỷ",
      "priceNum": 3.1,
      "priceSqm": "~58 tr/m²",
      "status": "Đại lý F1 phân phối",
      "promo": "TT linh hoạt",
      "policy": "Hỗ trợ thủ tục pháp lý trọn gói · Xem nhà 24/7 cùng chuyên viên F1",
      "area": "110 m² (Thông thủy: 102 m²)",
      "rooms": "3 Phòng ngủ · 2 WC",
      "view": "View sông & công viên nội khu thoáng mát",
      "door": "Đông Nam / Tây Bắc (Hợp phong thủy)",
      "legal": "Sổ hồng sở hữu lâu dài / Chuẩn pháp lý 100%",
      "furnish": "Bàn giao hoàn thiện cao cấp thiết bị nhập khẩu Châu Âu",
      "floor": "Tầng cao thoáng mát · Tầm nhìn không giới hạn",
      "fee": "18.000 đ/m²/tháng (Tiêu chuẩn quản lý 5 sao)",
      "desc": [
            "Tọa lạc tại vị trí đắc địa tại Nguyễn Hữu Thọ, Nam Sài Gòn, Celesta Rise Nam Sài Gòn – Căn hộ xanh biểu tượng của Keppel Land là một trong những bất động sản danh giá sở hữu giá trị tích lũy tài sản và chất lượng sống vượt trội.",
            "Không gian sống được quy hoạch khoa học, đón trọn ánh sáng tự nhiên và gió mát đối lưu sinh thái, trần cao thoáng đãng cùng tầm nhìn khoáng đạt.",
            "Hệ sinh thái tiện ích đẳng cấp khép kín phục vụ trọn vẹn nhu cầu nghỉ dưỡng và an cư lâu dài của cộng đồng cư dân tinh hoa."
      ],
      "amenities": [
            "Hồ bơi vô cực chuẩn resort 5 sao",
            "Phòng Gym & Yoga huấn luyện viên 1-1",
            "Công viên dạo bộ ven sông trong lành",
            "Sảnh đón lễ tân Lounge sang trọng",
            "Hệ thống an ninh đa lớp 24/7",
            "Bãi đỗ xe định danh thông minh"
      ],
      "advisor": {
            "name": "Vũ Thị Mai",
            "phone": "093 888 9922",
            "avatar": "assets/advisor-thi-mai.jpg",
            "rating": "4.8",
            "deals": "41 giao dịch thành công"
      },
      "floorplan": "assets/floorplan-sunrise.svg",
      "photos": [
            "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?auto=format&fit=crop&w=1400&q=85",
            "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=85"
      ]
}
  };

  // Dự án trang chủ lấy từ API khi có (projects-api.js); không có thì giữ dữ liệu tĩnh ở trên.
  if (window.AsteriaProjectsApi) window.AsteriaProjectsApi.attach(PROPERTIES_DB);

  let currentProperty = PROPERTIES_DB['van-phuc-city'];
  let currentActivePhotoIdx = 0;

  // Extract property data from DOM card if not in DB
  function extractDataFromCard(card) {
    const propId = card.dataset.propId;
    if (propId && PROPERTIES_DB[propId]) {
      return PROPERTIES_DB[propId];
    }
    const titleEl = card.querySelector('.prop-title');
    const title = titleEl ? titleEl.textContent.trim() : 'Bất động sản Asteria';

    // Check if matches predefined
    const lower = title.toLowerCase();
    if (lower.includes('opusk') || lower.includes('metropole')) {
      return PROPERTIES_DB['the-opusk'];
    }
    if (lower.includes('vạn phúc') || lower.includes('van phuc')) {
      return PROPERTIES_DB['van-phuc-city'];
    }
    if (lower.includes('sunrise') || lower.includes('riverside')) {
      return PROPERTIES_DB['sunrise-riverside'];
    }

    // Extract fields from card markup
    const devEl = card.querySelector('.prop-developer span');
    const developer = devEl ? devEl.textContent.trim() : 'CĐT: Asteria Partner';

    const locEl = card.querySelector('.prop-location span');
    const address = locEl ? locEl.textContent.trim() : 'TP. Hồ Chí Minh';

    const priceEl = card.querySelector('.price-val');
    const price = priceEl ? priceEl.textContent.trim() : 'Liên hệ';
    const priceNum = parseFloat(price.replace(/[^0-9.]/g, '')) || 12;

    const priceSqmEl = card.querySelector('.price-per-m2');
    const priceSqm = priceSqmEl ? priceSqmEl.textContent.trim() : '~85 tr/m²';

    const promoEl = card.querySelector('.prop-policy-tag, .badge-promo, .badge-exclusive');
    const promo = promoEl ? promoEl.textContent.trim() : 'Chính sách F1 ưu đãi';

    const mainImgEl = card.querySelector('.prop-card-media img');
    const mainImg = mainImgEl ? mainImgEl.src : LUXURY_PHOTO_POOL[0];

    // Build photos array with card image as first
    const photos = [mainImg, ...LUXURY_PHOTO_POOL.filter(p => p !== mainImg)].slice(0, 16);

    return {
      title,
      developer,
      address,
      price,
      priceNum,
      priceSqm,
      status: 'Đại lý F1 phân phối',
      promo,
      policy: 'Hỗ trợ vay ngân hàng 70% · Tiến độ thanh toán linh hoạt',
      area: '105 m² (Thông thủy: 98 m²)',
      rooms: '3 Phòng ngủ · 2 WC',
      view: 'Đông Nam · View sông thoáng mát',
      door: 'Tây Bắc (Hợp phong thủy)',
      legal: 'Sổ hồng lâu dài / HĐMB chuẩn CĐT',
      furnish: 'Bàn giao hoàn thiện cao cấp',
      floor: 'Tầng cao thoáng mát · Tầm nhìn vô cực',
      fee: '18.000 đ/m²/tháng',
      desc: [
        'Tọa lạc tại vị trí đắc địa tại ' + address + ', bất động sản mang đến phong cách sống thượng lưu, hài hòa giữa thiên nhiên sinh thái và sự tiện nghi vượt bậc.',
        'Mỗi không gian được kiến tạo tỉ mỉ với ngôn ngữ thiết kế đương đại, ánh sáng tự nhiên ngập tràn và tầm nhìn khoáng đạt không giới hạn.',
        'Hệ thống an ninh đa lớp 24/7 cùng chuỗi tiện ích đẳng cấp quốc tế phục vụ riêng cho cộng đồng cư dân tinh hoa.'
      ],
      amenities: [
        'Hồ bơi vô cực view thành phố',
        'Phòng Gym & Yoga chuẩn Technogym',
        'Công viên cảnh quan nội khu',
        'Khu vui chơi trẻ em cao cấp',
        'Sảnh đón Lounge 5 sao có lễ tân',
        'Hầm đỗ xe thông minh an ninh 24/7'
      ],
      advisor: {
        name: 'Trần Tuấn Anh',
        phone: '090 918 8999',
        avatar: 'assets/advisor-tuan-anh.jpg',
        rating: '4.9',
        deals: '45 giao dịch thành công'
      },
      floorplan: 'assets/floorplan-opusk.svg',
      photos
    };
  }

  // Populate Modal with Property Data
  
  // Dynamic Real-time Date Pills Generator (Auto-updates every day)
  function renderDynamicDatePills() {
    const container = document.getElementById('pdt-date-pills');
    if (!container) return;

    const daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const now = new Date();

    let html = '';
    for (let i = 0; i < 4; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);

      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const dateFormatted = day + '/' + month;

      let label = '';
      if (i === 0) {
        label = 'Hôm nay';
      } else if (i === 1) {
        label = 'Ngày mai';
      } else {
        label = daysOfWeek[d.getDay()];
      }

      const isActive = i === 0 ? 'active' : '';
      html += '<button type="button" class="date-chip ' + isActive + '" data-date="' + dateFormatted + '">' +
                label + '<small>' + dateFormatted + '</small>' +
              '</button>';
    }
    container.innerHTML = html;

    // Bind click events on date chips
    container.querySelectorAll('.date-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.date-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  function populateModal(prop) {
    
    renderDynamicDatePills();
  initBreakdownAndMapHandlers();
    currentProperty = prop;

    // Breadcrumbs & Title
    const bName = document.getElementById('pdt-breadcrumb-name');
    if (bName) bName.textContent = prop.title;

    const titleEl = document.getElementById('pdt-title');
    if (titleEl) titleEl.textContent = prop.title;

    const devEl = document.getElementById('pdt-cdd');
    if (devEl) devEl.textContent = prop.developer;

    const statusEl = document.getElementById('pdt-status');
    if (statusEl) statusEl.textContent = prop.status;

    const promoEl = document.getElementById('pdt-badge-promo');
    if (promoEl) promoEl.textContent = prop.promo;

    const addrEl = document.getElementById('pdt-address');
    if (addrEl) addrEl.textContent = prop.address;

    // Price
    const priceEl = document.getElementById('pdt-price');
    if (priceEl) priceEl.textContent = prop.price;

    const sqmEl = document.getElementById('pdt-price-sqm');
    if (sqmEl) sqmEl.textContent = prop.priceSqm;

    const policyEl = document.getElementById('pdt-policy-pill');
    if (policyEl) policyEl.textContent = prop.policy;

    // Specs
    const sArea = document.getElementById('pdt-spec-area');
    if (sArea) sArea.textContent = prop.area;

    const sRooms = document.getElementById('pdt-spec-rooms');
    if (sRooms) sRooms.textContent = prop.rooms;

    const sView = document.getElementById('pdt-spec-view');
    if (sView) sView.textContent = prop.view;

    const sDoor = document.getElementById('pdt-spec-door');
    if (sDoor) sDoor.textContent = prop.door;

    const sLegal = document.getElementById('pdt-spec-legal');
    if (sLegal) sLegal.textContent = prop.legal;

    const sFurnish = document.getElementById('pdt-spec-furnish');
    if (sFurnish) sFurnish.textContent = prop.furnish;

    const sFloor = document.getElementById('pdt-spec-floor');
    if (sFloor) sFloor.textContent = prop.floor;

    const sFee = document.getElementById('pdt-spec-fee');
    if (sFee) sFee.textContent = prop.fee;

    // Description
    const descEl = document.getElementById('pdt-desc');
    if (descEl && Array.isArray(prop.desc)) {
      // Mô tả / tiện ích có thể đến từ API (tin do thành viên nhập): escape trước khi ghép HTML (chống XSS).
      descEl.innerHTML = prop.desc.map(p => '<p>' + escapeHtml(p) + '</p>').join('');
    }

    // Amenities
    const amenEl = document.getElementById('pdt-amenities');
    if (amenEl && Array.isArray(prop.amenities)) {
      amenEl.innerHTML = prop.amenities.map(a => 
        '<div class="amenity-chip"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> ' + escapeHtml(a) + '</div>'
      ).join('');
    }

    // Advisor
    if (prop.advisor) {
      const advName = document.getElementById('pdt-advisor-name');
      if (advName) advName.textContent = prop.advisor.name;

      const advAvatar = document.getElementById('pdt-advisor-avatar');
      if (advAvatar && prop.advisor.avatar) advAvatar.src = prop.advisor.avatar;

      const advPhone = document.getElementById('pdt-advisor-phone');
      if (advPhone) {
        advPhone.href = 'tel:' + prop.advisor.phone.replace(/\s+/g, '');
        advPhone.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg> <span>' + prop.advisor.phone + ' · Gọi ngay</span>';
      }
    }

    // Mosaic Photos
    for (let i = 0; i < 5; i++) {
      const imgEl = document.getElementById('pdt-img-' + i);
      if (imgEl && prop.photos && prop.photos[i]) {
        imgEl.src = prop.photos[i];
      }
    }

    const totalEl = document.getElementById('pdt-photos-total');
    if (totalEl) totalEl.textContent = (prop.photos ? prop.photos.length : 16);

    // Update mortgage calculation
    updateMortgageEstimator(prop.priceNum || 16.8);

    // Update Map Address & Google Maps Iframe
    const mapAddrEl = document.getElementById('pdt-map-address-text');
    const gmapIframe = document.getElementById('pdt-google-map-iframe');
    const gmapLink = document.getElementById('pdt-map-open-link');

    const exactAddr = prop.exactAddress || prop.address || 'TP. Hồ Chí Minh';
    if (mapAddrEl) mapAddrEl.textContent = exactAddr;

    const query = prop.mapQuery || (prop.title.split('–')[0].trim() + ', ' + (prop.address || 'TP. Hồ Chí Minh'));
    const encodedQuery = encodeURIComponent(query);

    if (gmapIframe) {
      gmapIframe.src = 'https://maps.google.com/maps?q=' + encodedQuery + '&t=&z=15&ie=UTF8&iwloc=&output=embed';
    }
    if (gmapLink) {
      gmapLink.href = 'https://www.google.com/maps/search/?api=1&query=' + encodedQuery;
    }


    // Update room thumbnail preview images to match property
    if (prop.photos && prop.photos.length >= 4) {
      const kImg = document.getElementById('pdt-room-kitchen-img');
      const bImg = document.getElementById('pdt-room-bath-img');
      const bdImg = document.getElementById('pdt-room-bed-img');
      const lImg = document.getElementById('pdt-room-living-img');
      if (kImg && prop.photos[2]) kImg.src = prop.photos[2];
      if (bImg && prop.photos[5]) bImg.src = prop.photos[5];
      else if (bImg && prop.photos[1]) bImg.src = prop.photos[1];
      if (bdImg && prop.photos[3]) bdImg.src = prop.photos[3];
      if (lImg && prop.photos[1]) lImg.src = prop.photos[1];
    }

    // Update Floor Plan image to match property
    const fpImg = document.getElementById('pdt-floorplan-img');
    if (fpImg) {
      fpImg.src = prop.floorplan || 'assets/floorplan-opusk.svg';
      fpImg.alt = 'Bản vẽ mặt bằng kiến trúc ' + prop.title;
    }

    // Update map pin label
    
    const mapPin = document.getElementById('pdt-map-pin-label');
    if (mapPin) mapPin.textContent = prop.title.split('–')[0].trim();
  }

  // Open & Close Modal
  function openModal(prop) {
    populateModal(prop);
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const scrollBody = modal.querySelector('.pdetail-dialog') || modal;
    if (scrollBody) scrollBody.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }

  function closeModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  backBtn?.addEventListener('click', closeModal);
  closeBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', closeModal);

  // Esc key closes modal & lightbox
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lightbox?.classList.contains('open')) {
        closeLightbox();
      } else if (modal.classList.contains('open')) {
        closeModal();
      }
    }
  });

  // Favorite button
  favBtn?.addEventListener('click', () => {
    favBtn.classList.toggle('saved');
    const isSaved = favBtn.classList.contains('saved');
    favBtn.querySelector('span').textContent = isSaved ? 'Đã lưu tin' : 'Lưu tin';
  });

  // Share button
  shareBtn?.addEventListener('click', () => {
    if (navigator.share) {
      navigator.share({
        title: currentProperty.title,
        text: currentProperty.title + ' - ' + currentProperty.price,
        url: window.location.href
      }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(window.location.href);
      const span = shareBtn.querySelector('span');
      const old = span.textContent;
      span.textContent = 'Đã chép link!';
      setTimeout(() => { span.textContent = old; }, 1800);
    }
  });

  // Quick CSBH download button in modal opens #csbh-modal
  quickCsbhBtn?.addEventListener('click', () => {
    const csbhModal = document.getElementById('csbh-modal');
    if (csbhModal) {
      const title = document.getElementById('modal-project-title');
      if (title) title.textContent = 'Tải bảng giá & CSBH ' + currentProperty.title.split('–')[0].trim();
      csbhModal.classList.add('open');
      csbhModal.setAttribute('aria-hidden', 'false');
    }
  });

  // Bind click listeners to all property cards on page
  function bindPropertyCardClicks() {
    document.querySelectorAll('.prop-card, .project-card').forEach(card => {
      card.addEventListener('click', (e) => {
        // Ignore if clicked on save heart button or csbh button
        if (e.target.closest('.save-button') || e.target.closest('.btn-project-csbh')) {
          return;
        }
        e.preventDefault();
        const data = extractDataFromCard(card);
        openModal(data);
      });
    });
  }
  bindPropertyCardClicks();
  renderDynamicDatePills();

  // Redfin Mosaic Photo Click -> Opens Lightbox
  document.querySelectorAll('.mosaic-main, .mosaic-thumb').forEach((el, idx) => {
    el.addEventListener('click', () => {
      openLightbox(idx);
    });
  });
  viewAllPhotosBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openLightbox(0);
  });

  // LIGHTBOX LOGIC
  function openLightbox(startIdx = 0) {
    if (!lightbox) return;
    currentActivePhotoIdx = startIdx;
    updateLightboxView();
    renderLightboxThumbs();
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  }

  function updateLightboxView() {
    const photos = currentProperty.photos || LUXURY_PHOTO_POOL;
    if (currentActivePhotoIdx < 0) currentActivePhotoIdx = photos.length - 1;
    if (currentActivePhotoIdx >= photos.length) currentActivePhotoIdx = 0;

    if (lbActiveImg) lbActiveImg.src = photos[currentActivePhotoIdx];
    if (lbCounter) {
      const pad = (n) => String(n).padStart(2, '0');
      lbCounter.textContent = pad(currentActivePhotoIdx + 1) + ' / ' + pad(photos.length);
    }
    if (lbTitle) lbTitle.textContent = currentProperty.title;

    // Highlight thumb
    document.querySelectorAll('.lightbox-thumb-item').forEach((item, idx) => {
      item.classList.toggle('active', idx === currentActivePhotoIdx);
    });
  }

  function renderLightboxThumbs() {
    if (!lbThumbsStrip) return;
    const photos = currentProperty.photos || LUXURY_PHOTO_POOL;
    lbThumbsStrip.innerHTML = photos.map((p, idx) => 
      '<div class="lightbox-thumb-item ' + (idx === currentActivePhotoIdx ? 'active' : '') + '" data-idx="' + idx + '"><img src="' + escapeHtml(p) + '" alt="Ảnh thu nhỏ ' + (idx + 1) + '"></div>'
    ).join('');

    lbThumbsStrip.querySelectorAll('.lightbox-thumb-item').forEach(item => {
      item.addEventListener('click', () => {
        currentActivePhotoIdx = parseInt(item.dataset.idx, 10);
        updateLightboxView();
      });
    });
  }

  lbPrevBtn?.addEventListener('click', () => {
    currentActivePhotoIdx--;
    updateLightboxView();
  });

  lbNextBtn?.addEventListener('click', () => {
    currentActivePhotoIdx++;
    updateLightboxView();
  });

  lbCloseBtn?.addEventListener('click', closeLightbox);
  lbBackdrop?.addEventListener('click', closeLightbox);

  window.addEventListener('keydown', (e) => {
    if (!lightbox?.classList.contains('open')) return;
    if (e.key === 'ArrowLeft') {
      currentActivePhotoIdx--;
      updateLightboxView();
    } else if (e.key === 'ArrowRight') {
      currentActivePhotoIdx++;
      updateLightboxView();
    }
  });

  // GALLERY SUBNAV (Tabs)
  document.querySelectorAll('.gallery-subtab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.gallery-subtab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const view = tab.dataset.subview;
      if (view === 'floorplan') {
        document.getElementById('pdt-floorplan-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (view === 'virtual3d') {
        openLightbox(0);
      } else if (view === 'map') {
        document.querySelector('.pdetail-amenities-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  // FLOORPLAN CLICK -> Open in Lightbox
  document.getElementById('pdt-floorplan-container')?.addEventListener('click', () => {
    if (lbActiveImg) lbActiveImg.src = document.getElementById('pdt-floorplan-img')?.src || '';
    if (lbTitle) lbTitle.textContent = currentProperty.title + ' – Bản vẽ mặt bằng kỹ thuật';
    if (lbCounter) lbCounter.textContent = 'Mặt bằng 2D/3D';
    lightbox?.classList.add('open');
  });

  // TOUR FORM (Redfin "Go Tour This Home")
  // Toggle Tour Type
  document.querySelectorAll('.tour-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tour-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Date chips
  document.querySelectorAll('#pdt-date-pills .date-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#pdt-date-pills .date-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Time chips
  document.querySelectorAll('#pdt-time-pills .time-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#pdt-time-pills .time-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Submit Tour Form
  document.getElementById('pdt-tour-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const name = document.getElementById('pdt-tour-name')?.value.trim() || '';
    const phone = document.getElementById('pdt-tour-phone')?.value || '';
    const activeDate = document.querySelector('#pdt-date-pills .date-chip.active')?.textContent.trim() || 'Hôm nay';
    const activeTime = document.querySelector('#pdt-time-pills .time-chip.active')?.textContent.trim() || '09:00';
    const activeType = document.querySelector('.tour-tab-btn.active')?.textContent.trim() || 'Xem thực tế';

    const statusEl = document.getElementById('pdt-tour-status');
    showLeadStatus(statusEl, 'Đang gửi yêu cầu đặt lịch...', false);
    const result = await submitLead(form, {
      source: 'VIEWING_REQUEST',
      fullName: name,
      phone,
      interest: (document.getElementById('pdt-title')?.textContent || '').trim().slice(0, 255) || undefined,
      preferredSchedule: `${activeDate} ${activeTime} — ${activeType}`.slice(0, 120),
    });
    if (!result.ok) {
      showLeadStatus(statusEl, result.message, true);
      return;
    }
    // Đây là yêu cầu đặt lịch; chuyên viên sẽ gọi xác nhận lịch thật.
    showLeadStatus(statusEl, '✓ Đã nhận yêu cầu ' + activeType + ' lúc ' + activeTime + ' (' + activeDate + ') của ' + (name || 'Quý khách') + '. Chuyên viên sẽ gọi Zalo để xác nhận lịch.', false);
    setTimeout(() => {
      showLeadStatus(statusEl, '', false);
      form.reset();
    }, 6000);
  });

  // MORTGAGE ESTIMATOR LOGIC
  const downRange = document.getElementById('pdt-calc-down-range');
  const yearsRange = document.getElementById('pdt-calc-years-range');
  const downText = document.getElementById('pdt-downpayment-pct-text');
  const yearsText = document.getElementById('pdt-years-text');
  const monthlyEl = document.getElementById('pdt-calc-monthly');
  const principalEl = document.getElementById('pdt-calc-principal');
  const interestEl = document.getElementById('pdt-calc-interest');

  function updateMortgageEstimator(basePriceTỷ = 16.8) {
    if (!downRange || !yearsRange) return;
    const downPct = parseInt(downRange.value, 10);
    const years = parseInt(yearsRange.value, 10);

    const downAmountTỷ = (basePriceTỷ * downPct) / 100;
    const loanAmountTỷ = basePriceTỷ - downAmountTỷ;
    const loanAmountTriệu = loanAmountTỷ * 1000;
    const months = years * 12;

    if (downText) downText.textContent = downPct + '% (' + downAmountTỷ.toFixed(2) + ' tỷ)';
    if (yearsText) yearsText.textContent = years + ' năm (' + months + ' tháng)';

    // Approximate monthly: Principal + Interest (interest ~7.5%/year)
    const monthlyPrincipal = loanAmountTriệu / months;
    const monthlyInterest = (loanAmountTriệu * 0.075) / 12;
    const totalMonthly = monthlyPrincipal + monthlyInterest;

    if (monthlyEl) monthlyEl.textContent = totalMonthly.toFixed(1) + ' tr/tháng';
    if (principalEl) principalEl.textContent = monthlyPrincipal.toFixed(1) + ' tr';
    if (interestEl) interestEl.textContent = monthlyInterest.toFixed(1) + ' tr';
  }

  downRange?.addEventListener('input', () => updateMortgageEstimator(currentProperty.priceNum || 16.8));
  yearsRange?.addEventListener('input', () => updateMortgageEstimator(currentProperty.priceNum || 16.8));


  // ==========================================================================
  // BREAKDOWN TABS, ROOM THUMBS, COMMUTE & SCHOOLS HANDLERS
  // ==========================================================================
  function initBreakdownAndMapHandlers() {
    // 1. Property Breakdown Tabs (Nội thất | Ngoại thất | Tài chính)
    const breakdownTabs = document.querySelectorAll('.pdt-subtab-btn');
    const breakdownContent = document.getElementById('pdt-tab-content-interior');

    const breakdownData = {
      interior: [
        { icon: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>', title: 'Đặc điểm nội thất', items: ['Trần thạch cao giật cấp cao 3.4m có khe hắt LED', 'Sàn gỗ sồi tự nhiên nhập khẩu tại phòng ngủ', 'Hệ kính Low-E cản nhiệt 2 lớp tràn viền', 'Khóa thông minh vân tay Bosch & video intercom'] },
        { icon: '<path d="M9 6h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h1"/><path d="M9 12V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8"/>', title: 'Phòng tắm & Vệ sinh', items: ['3 phòng tắm hoàn thiện đầy đủ trang thiết bị', 'Bồn tắm nằm cẩm thạch view panorama (phòng master)', 'Vách kính tắm đứng cường lực phụ kiện mạ đồng', 'Thiết bị vệ sinh tự động thông minh Duravit'] },
        { icon: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>', title: 'Phòng ngủ', items: ['3 phòng ngủ rộng thoáng đón ánh sáng tự nhiên', 'Phòng ngủ master có walk-in closet riêng', 'Cửa phòng bằng gỗ đặc cách âm 42dB'] },
        { icon: '<path d="M18 2v20M6 2v7a3 3 0 0 0 3 3h0a3 3 0 0 0 3-3V2M9 12v10"/>', title: 'Phòng bếp', items: ['Đảo bếp mặt đá cẩm thạch Vicostone nguyên khối', 'Hệ tủ bếp acrylic An Cường bản lề giảm chấn Hafele', 'Trang bị sẵn bếp từ, máy hút mùi âm tủ & lò nướng'] },
        { icon: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>', title: 'Hệ thống làm mát & kỹ thuật', items: ['Điều hòa trung tâm âm trần Inverter Daikin tiết kiệm điện', 'Hệ thống cấp khí tươi lọc bụi mịn PM2.5', 'Bình nước nóng trung tâm dung tích lớn'] }
      ],
      exterior: [
        { icon: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', title: 'Kiến trúc & Cảnh quan mặt ngoài', items: ['Sơn ngoại thất chống thấm kháng muối biển Jotun cao cấp', 'Lan can kính cường lực 15mm không trụ cản tầm nhìn', 'Ban công trồng hoa và tiểu cảnh có hệ thống tưới tự động', 'Mặt tiền ốp đá Granite tự nhiên nhập khẩu'] },
        { icon: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/>', title: 'Tiện ích khối đế & Khuôn viên', items: ['Hồ bơi tràn viền nước mặn chuẩn 5 sao', 'Đường dạo bộ sinh thái ven sông rợp bóng cây xanh', 'Khu vườn nướng BBQ phong cách nhiệt đới', 'Sảnh đón tiếp khách chuẩn khách sạn quốc tế'] }
      ],
      financial: [
        { icon: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 15h0M2 10h20"/>', title: 'Chính sách tài chính & Vay vốn', items: ['Hỗ trợ vay đến 70% giá trị hợp đồng', 'Ân hạn nợ gốc & lãi suất 0% lên đến 24 tháng', 'Chiết khấu thanh toán sớm lên đến 7%'] },
        { icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', title: 'Pháp lý & Quyền sở hữu', items: ['Sổ hồng sở hữu lâu dài cho người Việt Nam', 'Sở hữu 50 năm theo luật định cho người nước ngoài', 'Bảo lãnh tiến độ xây dựng bởi Vietcombank'] }
      ]
    };

    breakdownTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        breakdownTabs.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        const data = breakdownData[tab] || breakdownData.interior;
        if (breakdownContent) {
          breakdownContent.innerHTML = data.map(group => `
            <div class="pdt-feat-block">
              <div class="feat-icon-title">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">${group.icon}</svg>
                <strong>${group.title}</strong>
              </div>
              <ul class="feat-list">
                ${group.items.map(it => '<li>' + it + '</li>').join('')}
              </ul>
            </div>
          `).join('');
        }
      });
    });

    // 2. Room Thumbnails -> Open Lightbox
    document.querySelectorAll('.room-thumb-card').forEach((card, idx) => {
      card.addEventListener('click', () => {
        openLightbox(idx < 5 ? idx : 0);
      });
    });

    // 3. Commute Travel Time Mode Toggle
    const commuteTimes = {
      car: { q1: '10', airport: '18', thuthiem: '5' },
      bike: { q1: '14', airport: '22', thuthiem: '7' },
      transit: { q1: '18', airport: '30', thuthiem: '12' },
      walk: { q1: '50', airport: '110', thuthiem: '20' }
    };

    const commuteBtns = document.querySelectorAll('.commute-mode-btn');
    commuteBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        commuteBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.dataset.mode;
        const times = commuteTimes[mode] || commuteTimes.car;

        const elQ1 = document.getElementById('time-dest-q1');
        const elAirport = document.getElementById('time-dest-airport');
        const elThuthiem = document.getElementById('time-dest-thuthiem');

        if (elQ1) elQ1.innerHTML = '<strong>' + times.q1 + '</strong> phút';
        if (elAirport) elAirport.innerHTML = '<strong>' + times.airport + '</strong> phút';
        if (elThuthiem) elThuthiem.innerHTML = '<strong>' + times.thuthiem + '</strong> phút';
      });
    });

    // 4. Map Zoom Buttons
    let mapZoomScale = 1;
    const mapCanvas = document.querySelector('.pdt-map-view-canvas');
    document.getElementById('map-zoom-in')?.addEventListener('click', () => {
      if (mapZoomScale < 1.5) {
        mapZoomScale += 0.15;
        if (mapCanvas) mapCanvas.style.transform = 'scale(' + mapZoomScale + ')';
      }
    });
    document.getElementById('map-zoom-out')?.addEventListener('click', () => {
      if (mapZoomScale > 0.85) {
        mapZoomScale -= 0.15;
        if (mapCanvas) mapCanvas.style.transform = 'scale(' + mapZoomScale + ')';
      }
    });
    document.getElementById('map-center-btn')?.addEventListener('click', () => {
      mapZoomScale = 1;
      if (mapCanvas) mapCanvas.style.transform = 'scale(1)';
    });

    // 5. School Filter Tabs (K - 12 | Mầm non & Quốc tế)
    const schoolTabs = document.querySelectorAll('.school-tab-btn');
    const schoolsList = document.getElementById('pdt-schools-list');

    const schoolsData = {
      k12: [
        { name: 'Trường Quốc tế Emasi (Song ngữ Cambridge)', meta: 'Quốc tế K-12 · Chuẩn đầu ra Cambridge · 0,6 km', rating: '9/10', class: 'high' },
        { name: 'Trường Quốc tế Anh Quốc (British International School - BIS)', meta: 'Quốc tế K-12 · Tú tài quốc tế IB · 1,4 km', rating: '10/10', class: 'high' },
        { name: 'Trường Tiểu học & THCS Trọng điểm Khu vực', meta: 'Công lập chuẩn Quốc gia · Được chỉ định tuyến · 0,8 km', rating: '8/10', class: 'mid' }
      ],
      preschool: [
        { name: 'Trường Mầm non Quốc tế Kinderland', meta: 'Mầm non song ngữ Singapore · 0,3 km', rating: '9/10', class: 'high' },
        { name: 'Hệ thống Mầm non Vinschool Green', meta: 'Mầm non chuẩn Cambridge · 0,9 km', rating: '9/10', class: 'high' },
        { name: 'Trường Mầm non Song ngữ Blue Sky', meta: 'Phương pháp Montessori · 0,5 km', rating: '8/10', class: 'mid' }
      ]
    };

    schoolTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        schoolTabs.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const schoolKey = btn.dataset.school;
        const list = schoolsData[schoolKey] || schoolsData.k12;
        if (schoolsList) {
          schoolsList.innerHTML = list.map(item => `
            <div class="school-item">
              <div class="school-info">
                <strong class="school-name">${item.name}</strong>
                <p class="school-meta">${item.meta}</p>
              </div>
              <div class="school-rating-badge ${item.class}">
                <span class="rating-num">${item.rating}</span>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
              </div>
            </div>
          `).join('');
        }
      });
    });
  }

})();
