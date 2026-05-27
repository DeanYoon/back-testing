// =====================================================
// Safety-First Portfolio Optimizer v2.4 — app.js
// Vanilla JS, no framework, no build step
// =====================================================

// ---------- STATIC ASSET DEFINITION ----------
const STATIC_ASSETS = [
  { id: 'emaxis', label: 'eMAXIS Slim', color: '#e74c3c', dsIdx: 0, navKey: 'emaxis_nav' },
  { id: 'ifree',  label: 'iFreeNEXT',  color: '#3498db', dsIdx: 1, navKey: 'ifree_nav'  },
  { id: 'schd',   label: 'SCHD',        color: '#27ae60', dsIdx: 2, navKey: 'schd_close' },
  { id: 'gld',    label: 'GLD',         color: '#f0a500', dsIdx: 5, navKey: 'gld_close'  },
];

const COLORS = ['#e74c3c','#3498db','#27ae60','#f0a500','#9b59b6','#1abc9c','#e67e22','#34495e'];

// ---------- GLOBAL STATE ----------
let globalData = [];
let originalGlobalData = null;
let dynamicAssets = {};
let comboConfigs = {};
let currentMDD = {};
let disabledStaticAssets = new Set();
let lastParetoData = [];
let lastParetoSet = new Set();
let defenseCache = null;
let rollingCache = null;
let rollingCacheByYear = {};
let dcaCache = null;
let dcaShowRebalance = false;
let apiOnlyMode = false;
let currentTab = 'portfolio';
let cbCashRatio = 0.2;
let cbTriggers = [-15, -25];
let formCounter = 0;

// ---------- CHART INSTANCES ----------
let chartInstance = null;
let paretoChartInstance = null;
let dcaChartInstance = null;
let dcaGrowthChartInstance = null;
let cbChartInstance = null;
let cbDrawdownChartInstance = null;

// Mobile chart instances
let mChartLine = null;
let mChartDefense = null;
let mChartDca = null;

// =====================
//  UTILITY FUNCTIONS
// =====================

function snapTo5(val) { return Math.round(val / 5) * 5; }

function getBasePoint(data) {
  if (!data || data.length === 0) return null;
  const base = { ...data[0] };
  // Add base prices for dynamic assets
  Object.keys(dynamicAssets).forEach(sym => {
    if (dynamicAssets[sym].dateMap) {
      // Find the first date in globalData that has data for this dynamic asset
      for (let i = 0; i < data.length; i++) {
        const price = dynamicAssets[sym].dateMap[data[i].date];
        if (price !== undefined && price !== null) {
          base[sym] = price;
          break;
        }
      }
    }
  });
  return base;
}

function normVal(record, basePoint, weights, assetKeys) {
  if (!record || !basePoint) return 1.0;
  let val = 0;
  for (let i = 0; i < assetKeys.length; i++) {
    const k = assetKeys[i];
    // Try static data first, then dynamic
    let price = record[k];
    if (price === undefined || price === null) {
      if (dynamicAssets[k] && dynamicAssets[k].dateMap) {
        price = dynamicAssets[k].dateMap[record.date];
      }
    }
    const basePrice = basePoint[k];
    if (!basePrice || basePrice === 0) continue;
    val += (weights[i] / 100) * (price / basePrice);
  }
  return val;
}

// Normalize with dynamic assets included
function normValFull(record, basePoint, formConfig) {
  const assets = formConfig.assets || STATIC_ASSETS;
  const weights = formConfig.weights;
  if (!record || !basePoint) return 1.0;
  let val = 0;
  for (let i = 0; i < assets.length; i++) {
    const k = assets[i].navKey;
    const w = weights[i] || 0;
    if (!basePoint[k] || basePoint[k] === 0) continue;
    val += (w / 100) * (record[k] / basePoint[k]);
  }
  return val;
}

function fmtPct(v) {
  if (v == null || isNaN(v)) return '--';
  return (v >= 0 ? '+' : '') + v.toFixed(1) + '%';
}

function fmtDate(d) {
  if (!d) return '--';
  return d;
}

// =====================
//  DATA LOADING
// =====================

async function loadData() {
  try {
    const resp = await fetch('intersection_finance_data_adjusted.json');
    const json = await resp.json();
    globalData = json.intersection_data || json || [];
    // Sort by date string
    globalData.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (globalData.length > 0) {
      const d = new Date();
      document.getElementById('syncTime').textContent =
        d.toLocaleDateString('ko-KR') + ' ' + d.toLocaleTimeString('ko-KR', {hour:'2-digit',minute:'2-digit'});
    }
    document.getElementById('syncPill').classList.add('connected');
    onDataReady();
  } catch (e) {
    console.error('Data load failed:', e);
    alert('데이터 로드 실패: ' + e.message);
  }
}

function onDataReady() {
  // Create default form
  createDefaultForm();
  // Compute initial defense cache
  computeDefense();
  // Draw charts
  drawPortfolioChart();
  switchTab('portfolio');
  // Mobile init
  initMobile();
}

// =====================
//  PORTFOLIO FORMS (SLIDERS)
// =====================

function createDefaultForm() {
  formCounter = 0;
  const list = document.getElementById('forms-list');
  list.innerHTML = '';
  addRatioForm();
}

function addRatioForm(existingWeights) {
  const list = document.getElementById('forms-list');
  const formId = 'form_' + (++formCounter);
  const assets = getActiveAssets();
  const n = assets.length;
  const weights = existingWeights || assets.map(() => snapTo5(100 / n));
  // Correct rounding error on last
  const sum = weights.reduce((a, b) => a + b, 0);
  weights[weights.length - 1] += (100 - sum);
  weights[weights.length - 1] = Math.max(0, snapTo5(weights[weights.length - 1]));

  const div = document.createElement('div');
  div.className = 'ratio-form';
  div.id = formId;
  div.dataset.formId = formId;

  let html = '<div class="form-header"><span class="form-title">포트폴리오 #' + formCounter + '</span>';
  html += '<button class="btn-remove" onclick="removeForm(\'' + formId + '\')">✕</button></div>';
  html += '<div class="sliders-wrap">';

  assets.forEach((asset, i) => {
    const disabled = disabledStaticAssets.has(asset.id) && !dynamicAssets[asset.id] ? 'disabled' : '';
    html += '<div class="slider-row">';
    html += '<span class="asset-label" style="color:' + asset.color + '">' + asset.label + '</span>';
    html += '<input type="range" min="0" max="100" step="5" value="' + weights[i] + '" ' + disabled;
    html += ' oninput="updateSliderSum(\'' + formId + '\')" data-idx="' + i + '">';
    html += '<span class="slider-val" data-idx="' + i + '">' + weights[i] + '%</span>';
    html += '</div>';
  });

  html += '</div>';
  html += '<div class="form-footer">';
  html += '<span class="sum-display" data-sum>합계: <strong>' + weights.reduce((a,b)=>a+b,0) + '%</strong></span>';
  html += '<button class="btn-confirm" onclick="applyRatio(\'' + formId + '\')">확인</button>';
  html += '</div>';

  div.innerHTML = html;
  list.appendChild(div);

  comboConfigs[formId] = { assets: assets.map(a=>({...a})), weights: [...weights], mddId: null };
}

function updateSliderSum(formId) {
  const form = document.getElementById(formId);
  if (!form) return;
  const inputs = form.querySelectorAll('input[type="range"]');
  const vals = form.querySelectorAll('.slider-val[data-idx]');
  let sum = 0;
  inputs.forEach((inp, i) => {
    vals[i].textContent = inp.value + '%';
    sum += parseInt(inp.value);
  });
  const sumEl = form.querySelector('[data-sum]');
  if (sumEl) {
    sumEl.className = 'sum-display ' + (sum === 100 ? 'sum-ok' : 'sum-bad');
    sumEl.innerHTML = '합계: <strong>' + sum + '%</strong>';
  }
}

function applyRatio(formId) {
  const form = document.getElementById(formId);
  if (!form) return;
  const inputs = form.querySelectorAll('input[type="range"]');
  let sum = 0;
  const w = [];
  inputs.forEach(inp => { v = parseInt(inp.value); w.push(v); sum += v; });
  if (sum !== 100) {
    alert('합계가 100%가 아닙니다. 현재: ' + sum + '%');
    return;
  }
  const cfg = comboConfigs[formId];
  if (cfg) { cfg.weights = w; }

  // Invalidate caches
  defenseCache = null;
  rollingCache = null;
  rollingCacheByYear = {};
  dcaCache = null;

  computeDefense();
  drawPortfolioChart();
  if (currentTab === 'defense') drawParetoChart();
  if (currentTab === 'rolling') drawRollingChart();
  if (currentTab === 'dca') runDCASimulation();
  if (currentTab === 'cashbuffer') applyCashBuffer();

  window.dispatchEvent(new CustomEvent('app:lineUpdated'));
}

function removeForm(formId) {
  const form = document.getElementById(formId);
  if (form) form.remove();
  delete comboConfigs[formId];
  drawPortfolioChart();
}

function getActiveAssets() {
  const assets = [];
  STATIC_ASSETS.forEach(a => {
    if (!disabledStaticAssets.has(a.id)) assets.push(a);
  });
  // Add dynamic assets
  Object.keys(dynamicAssets).forEach(sym => {
    assets.push({
      id: sym, label: sym, color: COLORS[assets.length % COLORS.length],
      dsIdx: assets.length, navKey: sym
    });
  });
  return assets;
}

// =====================
//  CONDITION STRIP — Add Line
// =====================

function addLineFromCondition() {
  // Add a new form with equal weights
  addRatioForm();
}

// =====================
//  TICKER ADD (API)
// =====================

async function addTicker() {
  const inp = document.getElementById('tickerInput');
  const sym = inp.value.trim().toUpperCase();
  if (!sym) return;

  const btn = document.querySelector('.btn-ticker-add');
  btn.disabled = true;
  btn.textContent = '로딩...';

  try {
    const resp = await fetch(
      'https://yahoo-finance-api-seven.vercel.app/history?symbols=' + encodeURIComponent(sym) + '&period=10y'
    );
    const json = await resp.json();
    const records = json[sym];
    if (!records || !records.length) {
      alert('티커 "' + sym + '" 데이터를 찾을 수 없습니다.');
      btn.disabled = false; btn.textContent = '＋ 추가';
      return;
    }

    const dateMap = {};
    const sortedDates = [];
    records.forEach(r => {
      const d = r.date;
      dateMap[d] = r.close;
      sortedDates.push(d);
    });
    sortedDates.sort();

    dynamicAssets[sym] = { dateMap, sortedDates, color: COLORS[Object.keys(dynamicAssets).length % COLORS.length] };

    // Redraw all forms with new asset set
    rebuildAllForms();
    inp.value = '';
  } catch (e) {
    alert('API 오류: ' + e.message);
  }
  btn.disabled = false;
  btn.textContent = '＋ 추가';
}

function rebuildAllForms() {
  const actives = getActiveAssets();
  const forms = document.querySelectorAll('.ratio-form');
  const allWeights = [];
  forms.forEach(f => {
    const cfg = comboConfigs[f.dataset.formId];
    if (cfg) {
      const oldW = cfg.weights;
      const newW = actives.map((a, i) => {
        const oldIdx = cfg.assets.findIndex(oa => oa.id === a.id);
        return oldIdx >= 0 ? oldW[oldIdx] : 0;
      });
      const s = newW.reduce((x,y)=>x+y,0);
      if (s === 0) {
        actives.forEach((_,i) => newW[i] = snapTo5(100/actives.length));
      } else {
        // Rescale to 100
        actives.forEach((_,i) => newW[i] = snapTo5(newW[i]*100/s));
      }
      const finalS = newW.reduce((x,y)=>x+y,0);
      newW[newW.length-1] += (100-finalS);
      newW[newW.length-1] = Math.max(0, newW[newW.length-1]);
      allWeights.push(newW);
    }
  });

  // Rebuild DOM
  const list = document.getElementById('forms-list');
  list.innerHTML = '';
  formCounter = 0;
  if (allWeights.length === 0) {
    addRatioForm();
  } else {
    allWeights.forEach(w => addRatioForm(w));
  }

  // Invalidate
  defenseCache = null; rollingCache = null; rollingCacheByYear = {}; dcaCache = null;
  computeDefense();
  drawPortfolioChart();
}

// =====================
//  API ONLY MODE
// =====================

function enterApiOnlyMode() {
  if (!Object.keys(dynamicAssets).length) {
    alert('먼저 티커를 추가해주세요.');
    return;
  }
  apiOnlyMode = true;
  originalGlobalData = globalData;
  disabledStaticAssets = new Set(STATIC_ASSETS.map(a => a.id));

  // Rebuild
  rebuildAllForms();
  document.querySelector('.btn-api-only').textContent = '복귀';
  document.querySelector('.btn-api-only').onclick = exitApiOnlyMode;
}

function exitApiOnlyMode() {
  apiOnlyMode = false;
  if (originalGlobalData) globalData = originalGlobalData;
  disabledStaticAssets = new Set();
  dynamicAssets = {};
  rebuildAllForms();
  document.querySelector('.btn-api-only').textContent = '티커 전용 비교';
  document.querySelector('.btn-api-only').onclick = enterApiOnlyMode;
}

// =====================
//  TAB SWITCHING
// =====================

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const btn = document.querySelector('.tab-btn[data-tab="' + tab + '"]');
  if (btn) btn.classList.add('active');

  const pw = document.getElementById('portfolio-wrapper');
  const dw = document.getElementById('pareto-wrapper');
  const dcaW = document.getElementById('dca-wrapper');
  const dcaGW = document.getElementById('dca-growth-wrapper');
  const dcaDW = document.getElementById('dca-drawdown-wrapper');
  const dcaDT = document.getElementById('dca-detail-table');
  const cbW = document.getElementById('cashbuffer-wrapper');
  const sub = document.getElementById('dca-sub-tab');
  const rsw = document.getElementById('rolling-year-slider-wrap');
  const extra = document.getElementById('tabExtraControls');

  [pw,dw,dcaW,dcaGW,dcaDW,dcaDT,cbW,sub,rsw].forEach(el => { if(el) el.classList.add('hidden'); });

  if (tab === 'portfolio') { pw.classList.remove('hidden'); drawPortfolioChart(); }
  if (tab === 'defense') { dw.classList.remove('hidden'); drawParetoChart(); }
  if (tab === 'rolling') { dw.classList.remove('hidden'); rsw.classList.remove('hidden'); drawRollingChart(); }
  if (tab === 'dca') { dcaW.classList.remove('hidden'); sub.classList.remove('hidden'); runDCASimulation(); switchDcaSub('scatter'); }
  if (tab === 'cashbuffer') { cbW.classList.remove('hidden'); applyCashBuffer(); }
}

function switchDcaSub(sub) {
  document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.sub-tab-btn')[sub==='scatter'?0:1].classList.add('active');
  document.getElementById('dca-wrapper').classList.toggle('hidden', sub!=='scatter');
  document.getElementById('dca-growth-wrapper').classList.toggle('hidden', sub!=='growth');
}

// =====================
//  CHART: PORTFOLINE (LINE)
// =====================

function drawPortfolioChart() {
  const canvas = document.getElementById('portfolioChart');
  const ctx = canvas.getContext('2d');

  if (chartInstance) chartInstance.destroy();

  const datasets = [];
  const labels = globalData.map(r => r.date);

  // Add SPY benchmark
  const spyBase = getBasePoint(globalData);
  if (spyBase && spyBase.spy_close) {
    datasets.push({
      label: 'SPY (참고)',
      data: globalData.map(r => ((r.spy_close / spyBase.spy_close) - 1) * 100),
      borderColor: '#7f8c8d',
      borderDash: [4,4],
      borderWidth: 1.5,
      pointRadius: 0,
      fill: false,
      tension: 0.1,
      order: 99
    });
  }

  // Add QQQ benchmark
  if (spyBase && spyBase.qqq_close) {
    datasets.push({
      label: 'QQQ (참고)',
      data: globalData.map(r => ((r.qqq_close / spyBase.qqq_close) - 1) * 100),
      borderColor: '#95a5a6',
      borderDash: [2,2],
      borderWidth: 1,
      pointRadius: 0,
      fill: false,
      tension: 0.1,
      order: 98
    });
  }

  // Portfolio lines
  Object.keys(comboConfigs).forEach((fid, fi) => {
    const cfg = comboConfigs[fid];
    if (!cfg) return;
    const base = getBasePoint(globalData);
    const assets = cfg.assets || STATIC_ASSETS;
    const w = cfg.weights;
    const key = assets.map(a => a.navKey);

    // Compute MDD for label
    const values = globalData.map(r => {
      let val = 0;
      for (let i = 0; i < assets.length; i++) {
        const k = key[i];
        // Try static data first (from globalData), then dynamic data
        let price = r[k];
        if (price === undefined || price === null) {
          // Try dynamic asset data
          if (dynamicAssets[k] && dynamicAssets[k].dateMap) {
            price = dynamicAssets[k].dateMap[r.date];
          }
        }
        const basePrice = base ? base[k] : undefined;
        if (!basePrice || basePrice === 0) continue;
        val += (w[i] / 100) * (price / basePrice);
      }
      return val;
    });

    const mdd = calcSeriesMDD(values);
    const finalReturn = values.length > 0 ? ((values[values.length-1] - 1) * 100) : 0;
    const mddStr = mdd != null ? mdd.toFixed(1) : '—';
    const lbl = w.map((v,i) => (assets[i]?assets[i].label:'?') + ':' + v + '%').join('/') + ' (MDD:' + mddStr + '%)';

    const color = COLORS[fi % COLORS.length];
    datasets.push({
      label: lbl,
      data: values.map(v => ((v) - 1) * 100),
      borderColor: color,
      borderWidth: 2.5,
      pointRadius: 0,
      fill: false,
      tension: 0.1,
      order: 10 - fi
    });
  });

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 }, boxWidth: 14 }
        },
        tooltip: {
          backgroundColor: 'rgba(30,30,40,0.95)',
          titleColor: '#eee',
          bodyColor: '#ccc',
          borderColor: '#444',
          borderWidth: 1,
          callbacks: {
            label: function(ctx) {
              return ctx.dataset.label + ': ' + fmtPct(ctx.parsed.y);
            }
          }
        },
        zoom: {
          zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' },
          pan: { enabled: true, mode: 'x' },
          limits: { x: { minRange: 5 } }
        }
      },
      scales: {
        x: {
          ticks: { color: '#666', maxTicksLimit: 12, font: { size: 10 } },
          grid: { color: 'rgba(255,255,255,0.04)' }
        },
        y: {
          ticks: { color: '#666', callback: v => v.toFixed(0) + '%', font: { size: 10 } },
          grid: { color: 'rgba(255,255,255,0.04)' },
          title: { display: true, text: '수익률 (%)', color: '#888', font: { size: 11 } }
        }
      }
    }
  });
}

function resetZoom() {
  if (chartInstance) chartInstance.resetZoom();
  if (paretoChartInstance) paretoChartInstance.resetZoom();
  if (dcaChartInstance) dcaChartInstance.resetZoom();
}

// =====================
//  MDD CALCULATION
// =====================

function calcSeriesMDD(values) {
  if (!values || values.length === 0) return 0;
  let peak = values[0];
  let maxDD = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] > peak) peak = values[i];
    const dd = (values[i] - peak) / peak;
    if (dd < maxDD) maxDD = dd;
  }
  return maxDD * 100; // negative %
}

function calcMDDIntervals(values, dates, threshold) {
  threshold = threshold || -0.10;
  const intervals = [];
  let peak = values[0];
  let peakIdx = 0;
  let inDrawdown = false;
  let ddStartIdx = 0;
  let ddMinVal = values[0];
  let ddMinIdx = 0;

  for (let i = 1; i < values.length; i++) {
    if (values[i] > peak) {
      if (inDrawdown) {
        intervals.push({
          startIdx: ddStartIdx,
          minIdx: ddMinIdx,
          endIdx: i,
          startDate: dates[ddStartIdx],
          minDate: dates[ddMinIdx],
          recoveryDate: dates[i],
          value: ((ddMinVal - peak) / peak) * 100,
          duration: i - ddStartIdx
        });
        inDrawdown = false;
      }
      peak = values[i];
      peakIdx = i;
    }
    const dd = (values[i] - peak) / peak;
    if (!inDrawdown && dd <= threshold) {
      inDrawdown = true;
      ddStartIdx = peakIdx;
      ddMinVal = values[i];
      ddMinIdx = i;
    }
    if (inDrawdown) {
      if (values[i] < ddMinVal) {
        ddMinVal = values[i];
        ddMinIdx = i;
      }
    }
  }
  // Unrecovered
  if (inDrawdown) {
    intervals.push({
      startIdx: ddStartIdx, minIdx: ddMinIdx, endIdx: -1,
      startDate: dates[ddStartIdx], minDate: dates[ddMinIdx],
      recoveryDate: null,
      value: ((ddMinVal - peak) / peak) * 100,
      duration: values.length - ddStartIdx
    });
  }
  return intervals;
}

function updateMDDTable() {
  const tbody = document.getElementById('mddTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const assets = getActiveAssets();
  const base = getBasePoint(globalData);
  const dates = globalData.map(r => r.date);

  assets.forEach(asset => {
    const values = globalData.map(r => r[asset.navKey] / (base ? base[asset.navKey] : 1));
    const intervals = calcMDDIntervals(values, dates, -0.10);
    intervals.slice(0, 3).forEach(iv => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td style="color:' + asset.color + '">' + asset.label + '</td>'
        + '<td>' + fmtDate(iv.startDate) + '</td>'
        + '<td>' + fmtDate(iv.minDate) + '</td>'
        + '<td>' + (iv.recoveryDate ? fmtDate(iv.recoveryDate) : '미회복') + '</td>'
        + '<td class="neg">' + fmtPct(iv.value) + '</td>'
        + '<td>' + iv.duration + '일</td>';
      tbody.appendChild(tr);
    });
  });
}

// =====================
//  PARETO OPTIMIZATION (DEFENSE TAB)
// =====================

function generateCombinations(nAssets, step, total) {
  const results = [];
  function recurse(idx, remaining, current) {
    if (idx === nAssets - 1) {
      current.push(remaining);
      results.push([...current]);
      current.pop();
      return;
    }
    for (let v = 0; v <= remaining; v += step) {
      current.push(v);
      recurse(idx + 1, remaining - v, current);
      current.pop();
    }
  }
  recurse(0, total, []);
  return results;
}

function isParetoDominated(a, b) {
  // a is dominated by b if:
  // (b.worstMDD >= a.worstMDD AND b.return > a.return) OR
  // (b.worstMDD > a.worstMDD AND b.return >= a.return)
  // Note: worstMDD is negative, so "higher" means less negative (better)
  return (b.worstMDD >= a.worstMDD && b.ret > a.ret) ||
         (b.worstMDD > a.worstMDD && b.ret >= a.ret);
}

function computeDefense() {
  const assets = getActiveAssets();
  const n = assets.length;
  if (n === 0 || globalData.length === 0) { defenseCache = []; return; }

  const combos = generateCombinations(n, 10, 100);
  const base = getBasePoint(globalData);
  const dates = globalData.map(r => r.date);
  const keys = assets.map(a => a.navKey);
  const results = [];

  combos.forEach(w => {
    const values = globalData.map(r => normVal(r, base, w, keys));
    const mdd = calcSeriesMDD(values);
    const finalRet = values.length > 0 ? ((values[values.length - 1] - 1) * 100) : 0;
    results.push({ worstMDD: mdd, ret: finalRet, weights: [...w], label: w.join('/') });
  });

  // Find pareto frontier
  const paretoSet = new Set();
  results.forEach((a, i) => {
    let dominated = false;
    results.forEach((b, j) => {
      if (i !== j && isParetoDominated(a, b)) dominated = true;
    });
    if (!dominated) paretoSet.add(i);
  });

  defenseCache = results.map((r, i) => ({ ...r, isPareto: paretoSet.has(i) }));
  lastParetoData = defenseCache;
  lastParetoSet = new Set(defenseCache.filter(d=>d.isPareto).map(d=>d.label));

  // Update optimizer text
  updateOptimizerResult();
  updateMDDTable();
  updateRollingTable();
}

function updateOptimizerResult() {
  const el = document.getElementById('optimizer-text');
  const container = document.getElementById('optimizer-result');
  if (!el || !container) return;
  if (!defenseCache || !defenseCache.length) { container.classList.add('hidden'); return; }

  container.classList.remove('hidden');
  // Best by return among pareto
  const pareto = defenseCache.filter(d => d.isPareto);
  if (!pareto.length) return;

  const bestRet = pareto.reduce((a,b) => a.ret > b.ret ? a : b);
  const bestDef = pareto.reduce((a,b) => a.worstMDD > b.worstMDD ? a : b); // least negative

  const assets = getActiveAssets();
  const wStr = (w) => w.map((v,i) => (assets[i]?assets[i].label:'?') + ':' + v + '%').join(' / ');

  el.innerHTML = '<div class="opt-block">'
    + '<div class="opt-label">🏆 최대 수익률 (파레토)</div>'
    + '<div class="opt-ratio">' + wStr(bestRet.weights) + '</div>'
    + '<div class="opt-stats">수익률: <span class="pos">' + fmtPct(bestRet.ret) + '</span> · MDD: <span class="neg">' + fmtPct(bestRet.worstMDD) + '</span></div>'
    + '</div>'
    + '<div class="opt-block">'
    + '<div class="opt-label">🛡 최대 방어력 (파레토)</div>'
    + '<div class="opt-ratio">' + wStr(bestDef.weights) + '</div>'
    + '<div class="opt-stats">수익률: <span class="pos">' + fmtPct(bestDef.ret) + '</span> · MDD: <span class="neg">' + fmtPct(bestDef.worstMDD) + '</span></div>'
    + '</div>';
}

// =====================
//  CHART: PARETO (SCATTER)
// =====================

function drawParetoChart() {
  const canvas = document.getElementById('paretoChart');
  const ctx = canvas.getContext('2d');
  if (paretoChartInstance) paretoChartInstance.destroy();

  if (!defenseCache) computeDefense();

  const paretoPoints = defenseCache.filter(d => d.isPareto).map(d => ({
    x: d.ret, y: d.worstMDD, label: d.label
  }));
  const otherPoints = defenseCache.filter(d => !d.isPareto).map(d => ({
    x: d.ret, y: d.worstMDD, label: d.label
  }));

  paretoChartInstance = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '기타 조합',
          data: otherPoints,
          backgroundColor: 'rgba(100,100,120,0.5)',
          pointRadius: 4,
          pointHoverRadius: 6,
        },
        {
          label: '파레토 프론티어',
          data: paretoPoints,
          backgroundColor: '#f1c40f',
          pointRadius: 7,
          pointHoverRadius: 10,
          pointStyle: 'rectRot',
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 } } },
        tooltip: {
          backgroundColor: 'rgba(30,30,40,0.95)',
          titleColor: '#eee', bodyColor: '#ccc',
          borderColor: '#444', borderWidth: 1,
          callbacks: {
            label: function(ctx) {
              const p = ctx.raw;
              return p.label + ' → 수익: ' + fmtPct(p.x) + ', MDD: ' + fmtPct(p.y);
            }
          }
        },
        zoom: { zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'xy' }, pan: { enabled: true, mode: 'xy' }, limits: { x: { minRange: 2 }, y: { minRange: 2 } } }
      },
      scales: {
        x: {
          title: { display: true, text: '최종 수익률 (%)', color: '#888', font: { size: 11 } },
          ticks: { color: '#666', callback: v => v.toFixed(0) + '%' },
          grid: { color: 'rgba(255,255,255,0.04)' }
        },
        y: {
          title: { display: true, text: '최대낙폭 MDD (%)', color: '#888', font: { size: 11 } },
          ticks: { color: '#666', callback: v => v.toFixed(0) + '%' },
          grid: { color: 'rgba(255,255,255,0.04)' }
        }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const dsIdx = elements[0].datasetIndex;
          const idx = elements[0].index;
          const pt = paretoChartInstance.data.datasets[dsIdx].data[idx];
          if (pt && pt.label) {
            const w = pt.label.split('/').map(Number);
            applyParetoToSliders(w);
          }
        }
      }
    }
  });
}

function applyParetoToSliders(weights) {
  // Update first form's sliders
  const form = document.querySelector('.ratio-form');
  if (!form) return;
  const formId = form.dataset.formId;
  const inputs = form.querySelectorAll('input[type="range"]');
  weights.forEach((w, i) => {
    if (inputs[i]) {
      inputs[i].value = w;
    }
  });
  updateSliderSum(formId);
}

// =====================
//  ROLLING WINDOW ANALYSIS
// =====================

function computeRolling(years) {
  const assets = getActiveAssets();
  const n = assets.length;
  if (n === 0 || globalData.length === 0) return [];

  const WINDOW = Math.round(years * 252);
  const STEP = 21;
  const combos = generateCombinations(n, 10, 100);
  const base = getBasePoint(globalData);
  const keys = assets.map(a => a.navKey);
  const results = [];

  combos.forEach(w => {
    const allReturns = [];
    const allMDDs = [];
    let profitableWindows = 0;

    for (let start = 0; start + WINDOW <= globalData.length; start += STEP) {
      const windowData = globalData.slice(start, start + WINDOW);
      const wBase = getBasePoint(windowData);
      const values = windowData.map(r => normVal(r, wBase, w, keys));
      const mdd = calcSeriesMDD(values);
      const ret = values.length > 0 ? ((values[values.length-1] - 1) * 100) : 0;
      allReturns.push(ret);
      allMDDs.push(mdd);
      if (ret > 0) profitableWindows++;
    }

    if (allReturns.length === 0) return;
    const avgRet = allReturns.reduce((a,b)=>a+b,0) / allReturns.length;
    const avgMDD = allMDDs.reduce((a,b)=>a+b,0) / allMDDs.length;
    const profCount = profitableWindows;

    results.push({
      worstMDD: avgMDD, ret: avgRet, weights: [...w], label: w.join('/'),
      profitableCount: profCount, totalWindows: allReturns.length
    });
  });

  // Pareto
  const paretoSet = new Set();
  results.forEach((a, i) => {
    let dominated = false;
    results.forEach((b, j) => {
      if (i !== j && isParetoDominated(a, b)) dominated = true;
    });
    if (!dominated) paretoSet.add(i);
  });

  return results.map((r, i) => ({ ...r, isPareto: paretoSet.has(i) }));
}

function drawRollingChart() {
  const yr = parseInt(document.getElementById('rollingYearSlider')?.value || 3);
  if (!rollingCacheByYear[yr]) {
    rollingCacheByYear[yr] = computeRolling(yr);
  }
  const data = rollingCacheByYear[yr];

  const canvas = document.getElementById('paretoChart');
  const ctx = canvas.getContext('2d');
  if (paretoChartInstance) paretoChartInstance.destroy();

  const paretoPts = data.filter(d=>d.isPareto).map(d=>({x:d.ret,y:d.worstMDD,label:d.label}));
  const otherPts = data.filter(d=>!d.isPareto).map(d=>({x:d.ret,y:d.worstMDD,label:d.label}));

  paretoChartInstance = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [
        { label: '기타 조합', data: otherPts, backgroundColor: 'rgba(100,100,120,0.5)', pointRadius: 4 },
        { label: '파레토 프론티어', data: paretoPts, backgroundColor: '#f1c40f', pointRadius: 7, pointStyle: 'rectRot' }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 } } },
        tooltip: {
          backgroundColor: 'rgba(30,30,40,0.95)', titleColor: '#eee', bodyColor: '#ccc',
          borderColor: '#444', borderWidth: 1,
          callbacks: {
            label: ctx => ctx.raw.label + ' → 수익: ' + fmtPct(ctx.raw.x) + ', MDD: ' + fmtPct(ctx.raw.y)
          }
        },
        zoom: { zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'xy' }, pan: { enabled: true, mode: 'xy' } }
      },
      scales: {
        x: { title: { display: true, text: yr + '년 윈도우 평균 수익률 (%)', color: '#888' }, ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { title: { display: true, text: yr + '년 윈도우 평균 MDD (%)', color: '#888' }, ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const dsIdx = elements[0].datasetIndex;
          const idx = elements[0].index;
          const pt = paretoChartInstance.data.datasets[dsIdx].data[idx];
          if (pt && pt.label) applyParetoToSliders(pt.label.split('/').map(Number));
        }
      }
    }
  });
}

function updateRollingYear() {
  const yr = parseInt(document.getElementById('rollingYearSlider').value);
  document.getElementById('rollingYearLabel').textContent = yr + '년';
  drawRollingChart();
}

function updateRollingTable() {
  const tbody = document.getElementById('rollingTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';
  // Show a few sample rolling windows
  const assets = getActiveAssets();
  const keys = assets.map(a => a.navKey);
  const w = assets.map(() => Math.floor(100/assets.length));
  const base = getBasePoint(globalData);
  const dates = globalData.map(r => r.date);
  const WINDOW = 63; // ~3 months
  const STEP = 21;
  let count = 0;
  for (let start = 0; start + WINDOW <= globalData.length && count < 8; start += STEP, count++) {
    const wd = globalData.slice(start, start+WINDOW);
    const wb = getBasePoint(wd);
    const vals = wd.map(r => normVal(r, wb, w, keys));
    const mdd = calcSeriesMDD(vals);
    const ret = vals.length > 0 ? ((vals[vals.length-1]-1)*100) : 0;
    const posCount = vals.filter((v,i) => i > 0 && vals[i] > vals[i-1]).length;
    const winRate = vals.length > 1 ? (posCount / (vals.length-1) * 100) : 0;
    const tr = document.createElement('tr');
    tr.innerHTML = '<td>' + dates[start] + ' ~ ' + dates[Math.min(start+WINDOW-1, dates.length-1)] + '</td>'
      + '<td>' + fmtPct(ret) + '</td>'
      + '<td class="neg">' + fmtPct(mdd) + '</td>'
      + '<td>' + winRate.toFixed(0) + '%</td>';
    tbody.appendChild(tr);
  }
}

// =====================
//  DCA SIMULATION
// =====================

function runDCASimulation() {
  const assets = getActiveAssets();
  const n = assets.length;
  if (n === 0 || globalData.length === 0) { dcaCache = []; return; }

  const combos = generateCombinations(n, 10, 100);
  const base = getBasePoint(globalData);
  const keys = assets.map(a => a.navKey);
  const dates = globalData.map(r => r.date);
  const MONTHLY_INVEST = 1000000; // 100만원
  const REBAL_INTERVAL = 12;
  const results = [];

  combos.forEach(w => {
    // Without rebalancing
    let cash_nrb = 0;
    let shares_nrb = new Array(n).fill(0);
    let peakValue_nrb = 0;
    let maxDD_nrb = 0;
    let totalInvested_nrb = 0;

    // With rebalancing
    let cash_rb = 0;
    let shares_rb = new Array(n).fill(0);
    let peakValue_rb = 0;
    let maxDD_rb = 0;
    let totalInvested_rb = 0;

    globalData.forEach((rec, di) => {
      if (di % 21 === 0) {
        // Invest monthly
        const investAmount = MONTHLY_INVEST;
        totalInvested_nrb += investAmount;
        totalInvested_rb += investAmount;

        for (let i = 0; i < n; i++) {
          const alloc = investAmount * (w[i] / 100);
          const price = rec[keys[i]] / (base[keys[i]]);
          shares_nrb[i] += alloc / price;
          shares_rb[i] += alloc / price;
        }

        // Rebalance every 12 months
        if ((di / 21) % REBAL_INTERVAL === REBAL_INTERVAL - 1) {
          let totalVal = cash_rb;
          for (let i = 0; i < n; i++) {
            totalVal += shares_rb[i] * (rec[keys[i]] / base[keys[i]]);
          }
          for (let i = 0; i < n; i++) {
            const targetVal = totalVal * (w[i] / 100);
            const currentVal = shares_rb[i] * (rec[keys[i]] / base[keys[i]]);
            shares_rb[i] = targetVal / (rec[keys[i]] / base[keys[i]]);
          }
          cash_rb = 0;
        }
      }

      // Track portfolio value
      let val_nrb = cash_nrb;
      let val_rb = cash_rb;
      for (let i = 0; i < n; i++) {
        const price = rec[keys[i]] / (base[keys[i]]);
        val_nrb += shares_nrb[i] * price;
        val_rb += shares_rb[i] * price;
      }

      if (val_nrb > peakValue_nrb) peakValue_nrb = val_nrb;
      if (val_rb > peakValue_rb) peakValue_rb = val_rb;
      const dd_nrb = peakValue_nrb > 0 ? (val_nrb - peakValue_nrb) / peakValue_nrb : 0;
      const dd_rb = peakValue_rb > 0 ? (val_rb - peakValue_rb) / peakValue_rb : 0;
      if (dd_nrb < maxDD_nrb) maxDD_nrb = dd_nrb;
      if (dd_rb < maxDD_rb) maxDD_rb = dd_rb;
    });

    const finalVal_nrb = cash_nrb + shares_nrb.reduce((s,sh,i) => s + sh * (globalData[globalData.length-1][keys[i]] / base[keys[i]]), 0);
    const finalVal_rb = cash_rb + shares_rb.reduce((s,sh,i) => s + sh * (globalData[globalData.length-1][keys[i]] / base[keys[i]]), 0);

    results.push({
      x: maxDD_nrb * 100,
      y: totalInvested_nrb > 0 ? ((finalVal_nrb - totalInvested_nrb) / totalInvested_nrb * 100) : 0,
      label: w.join('/'),
      cagr: 0,
      finalValue: finalVal_nrb,
      totalInvested: totalInvested_nrb,
      totalMonths: Math.floor(globalData.length / 21),
      isPareto: false,
      weights: [...w],
      rebalanced: false,
      x_rb: maxDD_rb * 100,
      y_rb: totalInvested_rb > 0 ? ((finalVal_rb - totalInvested_rb) / totalInvested_rb * 100) : 0,
      finalValue_rb: finalVal_rb,
    });
  });

  // Pareto on non-rebalanced
  const paretoSet = new Set();
  results.forEach((a, i) => {
    let dominated = false;
    results.forEach((b, j) => {
      if (i !== j) {
        const aDominated = (b.x >= a.x && b.y > a.y) || (b.x > a.x && b.y >= a.y);
        if (aDominated) dominated = true;
      }
    });
    if (!dominated) paretoSet.add(i);
  });

  dcaCache = results.map((r, i) => ({ ...r, isPareto: paretoSet.has(i) }));
  drawDCAScatter();
}

function drawDCAScatter() {
  const canvas = document.getElementById('dcaChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (dcaChartInstance) dcaChartInstance.destroy();

  if (!dcaCache) runDCASimulation();

  const data = dcaShowRebalance
    ? dcaCache.map(d => ({ x: d.x_rb, y: d.y_rb, label: d.label, isPareto: d.isPareto }))
    : dcaCache;

  const paretoPts = data.filter(d=>d.isPareto).map(d=>({x:d.y,y:d.x,label:d.label}));
  const otherPts = data.filter(d=>!d.isPareto).map(d=>({x:d.y,y:d.x,label:d.label}));

  dcaChartInstance = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [
        { label: '기타 조합', data: otherPts, backgroundColor: 'rgba(100,100,120,0.5)', pointRadius: 4 },
        { label: '파레토 프론티어', data: paretoPts, backgroundColor: '#f1c40f', pointRadius: 7, pointStyle: 'rectRot' }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 } } },
        tooltip: {
          backgroundColor: 'rgba(30,30,40,0.95)', titleColor: '#eee', bodyColor: '#ccc',
          borderColor: '#444', borderWidth: 1,
          callbacks: {
            label: ctx => ctx.raw.label + ' → 수익: ' + fmtPct(ctx.raw.x) + ', 최대하락: ' + fmtPct(ctx.raw.y)
          }
        },
        zoom: { zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'xy' }, pan: { enabled: true, mode: 'xy' } }
      },
      scales: {
        x: { title: { display: true, text: '최종 수익률 (%)', color: '#888' }, ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { title: { display: true, text: '적립 중 최대 하락 (%)', color: '#888' }, ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const dsIdx = elements[0].datasetIndex;
          const idx = elements[0].index;
          const pt = dcaChartInstance.data.datasets[dsIdx].data[idx];
          if (pt) showDCADetail(pt.label);
        }
      }
    }
  });
}

function showDCADetail(label) {
  const el = document.getElementById('dca-detail-table');
  const tbody = document.getElementById('dcaDetailBody');
  if (!el || !tbody) return;
  el.classList.remove('hidden');
  tbody.innerHTML = '';

  const pt = dcaCache.find(d => d.label === label);
  if (!pt) return;

  const tr = document.createElement('tr');
  tr.innerHTML = '<td>' + (pt.totalInvested/10000).toFixed(0) + '만원</td>'
    + '<td>' + (pt.finalValue/10000).toFixed(0) + '만원</td>'
    + '<td>' + fmtPct(pt.y) + '</td>'
    + '<td class="neg">' + fmtPct(pt.x) + '</td>'
    + '<td>' + (pt.totalInvested * (pt.totalMonths||1) / 10000).toFixed(0) + '만원</td>';
  tbody.appendChild(tr);
}

// Toggle rebalance comparison
function toggleRebalance() {
  dcaShowRebalance = !dcaShowRebalance;
  drawDCAScatter();
}

// =====================
//  CASH BUFFER STRATEGY
// =====================

function updateCbLabel() {
  const v = document.getElementById('cbCashRatio').value;
  document.getElementById('cbCashRatioLabel').textContent = v + '%';
}

function applyCashBuffer() {
  const assets = getActiveAssets();
  const n = assets.length;
  if (n === 0 || globalData.length === 0) return;

  cbCashRatio = parseInt(document.getElementById('cbCashRatio')?.value || 20) / 100;
  cbTriggers = [
    parseFloat(document.getElementById('cbTrigger1')?.value || -15),
    parseFloat(document.getElementById('cbTrigger2')?.value || -25)
  ];

  const w = assets.map(() => Math.floor(100/n));
  const base = getBasePoint(globalData);
  const keys = assets.map(a => a.navKey);
  const dates = globalData.map(r => r.date);
  const MONTHLY = 1000000;

  // Pure DCA
  let dcaValue = 1.0;
  let dcaPeak = 1.0;
  let dcaShares = new Array(n).fill(0);
  const dcaSeries = [];
  const cbSeries = [];
  const ddSeries = [];
  const cbDDSeries = [];

  // Cash Buffer
  let cbCash = cbCashRatio; // fraction kept as cash
  let cbInvested = 1 - cbCashRatio;
  let cbShares = new Array(n).fill(0);
  let cbPeak = 1.0;
  let cbDeployed = [false, false]; // trigger 1, 2 deployed

  globalData.forEach((rec, di) => {
    const prices = keys.map(k => rec[k] / base[k]);

    if (di % 21 === 0) {
      // DCA: invest equally
      for (let i = 0; i < n; i++) {
        dcaShares[i] += (MONTHLY * (w[i]/100)) / (prices[i] * 10000); // normalize
      }

      // CB: invest (1-cashRatio) portion
      for (let i = 0; i < n; i++) {
        cbShares[i] += (MONTHLY * (1-cbCashRatio) * (w[i]/100)) / (prices[i] * 10000);
      }
    }

    // DCA value
    let dcaVal = 0;
    for (let i = 0; i < n; i++) dcaVal += dcaShares[i] * prices[i];
    if (dcaVal > dcaPeak) dcaPeak = dcaVal;
    const dcaDD = dcaPeak > 0 ? ((dcaVal - dcaPeak) / dcaPeak) * 100 : 0;
    dcaSeries.push(((dcaVal - 1) * 100));
    ddSeries.push(dcaDD);

    // CB value
    let cbVal = cbCash; // remaining cash
    for (let i = 0; i < n; i++) cbVal += cbShares[i] * prices[i];

    // Check triggers
    const currentDD = cbPeak > 0 ? ((cbVal - cbPeak) / cbPeak) * 100 : 0;
    if (!cbDeployed[0] && currentDD <= cbTriggers[0]) {
      // Deploy 1st tranche
      const deployAmt = cbCashRatio * 0.5;
      for (let i = 0; i < n; i++) {
        cbShares[i] += (deployAmt * (w[i]/100)) / prices[i];
      }
      cbCash -= deployAmt;
      cbDeployed[0] = true;
    }
    if (!cbDeployed[1] && currentDD <= cbTriggers[1]) {
      const deployAmt = cbCashRatio * 0.5;
      for (let i = 0; i < n; i++) {
        cbShares[i] += (deployAmt * (w[i]/100)) / prices[i];
      }
      cbCash -= deployAmt;
      cbDeployed[1] = true;
    }

    if (cbVal > cbPeak) cbPeak = cbVal;
    const cbDD = cbPeak > 0 ? ((cbVal - cbPeak) / cbPeak) * 100 : 0;
    cbSeries.push(((cbVal - 1) * 100));
    cbDDSeries.push(cbDD);
  });

  // Draw CB chart
  const cbCanvas = document.getElementById('cbChart');
  if (cbCanvas) {
    const ctx = cbCanvas.getContext('2d');
    if (cbChartInstance) cbChartInstance.destroy();
    cbChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: dates,
        datasets: [
          { label: '순수 DCA', data: dcaSeries, borderColor: '#7f8c8d', borderWidth: 2, pointRadius: 0, tension: 0.1 },
          { label: '현금 버퍼 전략', data: cbSeries, borderColor: '#2ecc71', borderWidth: 2, pointRadius: 0, tension: 0.1 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 } } },
          tooltip: {
            backgroundColor: 'rgba(30,30,40,0.95)', titleColor: '#eee', bodyColor: '#ccc',
            borderColor: '#444', borderWidth: 1,
            callbacks: { label: ctx => ctx.dataset.label + ': ' + fmtPct(ctx.parsed.y) }
          }
        },
        scales: {
          x: { ticks: { color: '#666', maxTicksLimit: 10 }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' }, title: { display: true, text: '수익률 (%)', color: '#888' } }
        }
      }
    });
  }

  // Draw CB Drawdown chart
  const cbdCanvas = document.getElementById('cbDrawdownChart');
  if (cbdCanvas) {
    const ctx = cbdCanvas.getContext('2d');
    if (cbDrawdownChartInstance) cbDrawdownChartInstance.destroy();
    cbDrawdownChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: dates,
        datasets: [
          { label: '순수 DCA 낙폭', data: ddSeries, borderColor: '#e74c3c', borderWidth: 1.5, pointRadius: 0, tension: 0.1 },
          { label: '현금버퍼 낙폭', data: cbDDSeries, borderColor: '#f39c12', borderWidth: 1.5, pointRadius: 0, tension: 0.1 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#b0b0b0', font: { family: 'Noto Sans KR', size: 11 } } },
          tooltip: {
            backgroundColor: 'rgba(30,30,40,0.95)', titleColor: '#eee', bodyColor: '#ccc',
            borderColor: '#444', borderWidth: 1,
            callbacks: { label: ctx => ctx.dataset.label + ': ' + fmtPct(ctx.parsed.y) }
          }
        },
        scales: {
          x: { ticks: { color: '#666', maxTicksLimit: 10 }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' }, title: { display: true, text: '낙폭 (%)', color: '#888' } }
        }
      }
    });
  }
}

// =====================
//  MOBILE LAYOUT
// =====================

function initMobile() {
  if (window.innerWidth > 479) return;
  document.querySelector('.container').style.display = 'none';
  document.getElementById('mobileWrapper').style.display = 'block';

  // Build mobile sliders
  buildMobileSliders();
  // Draw mobile charts
  drawMobileCharts();
  updateMobileKPI();
}

function buildMobileSliders() {
  const wrap = document.getElementById('mSliders');
  if (!wrap) return;
  const assets = getActiveAssets();
  const n = assets.length;
  const w = assets.map(() => snapTo5(100/n));
  let sum = w.reduce((a,b)=>a+b,0);
  w[w.length-1] += (100-sum);

  let html = '';
  assets.forEach((a, i) => {
    html += '<div class="m-slider-row">';
    html += '<span class="m-asset-label" style="color:' + a.color + '">' + a.label + '</span>';
    html += '<input type="range" min="0" max="100" step="5" value="' + w[i] + '" oninput="updateMobileSum()">';
    html += '<span class="m-slider-val">' + w[i] + '%</span></div>';
  });
  wrap.innerHTML = html;
}

function updateMobileSum() {
  const wrap = document.getElementById('mSliders');
  if (!wrap) return;
  const inputs = wrap.querySelectorAll('input[type="range"]');
  const vals = wrap.querySelectorAll('.m-slider-val');
  let sum = 0;
  inputs.forEach((inp, i) => { vals[i].textContent = inp.value + '%'; sum += parseInt(inp.value); });
  const el = document.getElementById('mTotal');
  if (el) {
    el.className = sum === 100 ? 'total-ok' : 'total-bad';
    el.textContent = '합계: ' + sum + '%';
  }
}

function confirmMobileRatio() {
  // Sync to desktop form and apply
  const wrap = document.getElementById('mSliders');
  if (!wrap) return;
  const inputs = wrap.querySelectorAll('input[type="range"]');
  let sum = 0;
  const w = [];
  inputs.forEach(inp => { const v = parseInt(inp.value); w.push(v); sum += v; });
  if (sum !== 100) { alert('합계가 100%가 아닙니다: ' + sum + '%'); return; }

  // Update first desktop form
  const form = document.querySelector('.ratio-form');
  if (form) {
    const formId = form.dataset.formId;
    const dInputs = form.querySelectorAll('input[type="range"]');
    w.forEach((v, i) => { if (dInputs[i]) dInputs[i].value = v; });
    updateSliderSum(formId);
    applyRatio(formId);
  }
  drawMobileCharts();
  updateMobileKPI();
}

function switchMobileTab(tab) {
  document.querySelectorAll('.m-tab-btn').forEach(b => b.classList.remove('active'));
  event.target.classList.add('active');
  // Scroll to relevant section
  const map = { portfolio: 0, defense: 1, rolling: 2, dca: 3 };
  const cards = document.querySelectorAll('.m-chart-card, .m-card');
  if (cards[map[tab]]) cards[map[tab]].scrollIntoView({ behavior: 'smooth' });
}

function drawMobileCharts() {
  const assets = getActiveAssets();
  const w = assets.map(() => Math.floor(100/assets.length));
  const base = getBasePoint(globalData);
  const keys = assets.map(a => a.navKey);
  const labels = globalData.map(r => r.date);
  const values = globalData.map(r => {
    let val = 0;
    for (let i = 0; i < assets.length; i++) {
      const k = keys[i];
      let price = r[k];
      if (price === undefined || price === null) {
        if (dynamicAssets[k] && dynamicAssets[k].dateMap) {
          price = dynamicAssets[k].dateMap[r.date];
        }
      }
      const basePrice = base ? base[k] : undefined;
      if (!basePrice || basePrice === 0) continue;
      val += (w[i] / 100) * (price / basePrice);
    }
    return val;
  });

  // Line chart
  const ctxLine = document.getElementById('m-chart-line')?.getContext('2d');
  if (ctxLine) {
    if (mChartLine) mChartLine.destroy();
    mChartLine = new Chart(ctxLine, {
      type: 'line',
      data: { labels, datasets: [{ label: '수익률', data: values.map(v => (v - 1) * 100), borderColor: '#3498db', borderWidth: 2, pointRadius: 0, tension: 0.1 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { display: false },
          y: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
        }
      }
    });
  }

  // Defense scatter (simplified)
  const ctxDef = document.getElementById('m-chart-defense')?.getContext('2d');
  if (ctxDef && defenseCache) {
    if (mChartDefense) mChartDefense.destroy();
    const paretoPts = defenseCache.filter(d=>d.isPareto).map(d=>({x:d.ret,y:d.worstMDD}));
    const otherPts = defenseCache.filter(d=>!d.isPareto).map(d=>({x:d.ret,y:d.worstMDD}));
    mChartDefense = new Chart(ctxDef, {
      type: 'scatter',
      data: {
        datasets: [
          { data: otherPts, backgroundColor: 'rgba(100,100,120,0.5)', pointRadius: 3 },
          { data: paretoPts, backgroundColor: '#f1c40f', pointRadius: 5, pointStyle: 'rectRot' }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
        }
      }
    });
  }

  // DCA chart
  const ctxDca = document.getElementById('m-chart-dca')?.getContext('2d');
  if (ctxDca && dcaCache) {
    if (mChartDca) mChartDca.destroy();
    const paretoPts = dcaCache.filter(d=>d.isPareto).map(d=>({x:d.x,y:d.y}));
    const otherPts = dcaCache.filter(d=>!d.isPareto).map(d=>({x:d.x,y:d.y}));
    mChartDca = new Chart(ctxDca, {
      type: 'scatter',
      data: {
        datasets: [
          { data: otherPts, backgroundColor: 'rgba(100,100,120,0.5)', pointRadius: 3 },
          { data: paretoPts, backgroundColor: '#f1c40f', pointRadius: 5, pointStyle: 'rectRot' }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y: { ticks: { color: '#666', callback: v=>v.toFixed(0)+'%' }, grid: { color: 'rgba(255,255,255,0.04)' } }
        }
      }
    });
  }
}

function updateMobileKPI() {
  const assets = getActiveAssets();
  const w = assets.map(() => Math.floor(100/assets.length));
  const base = getBasePoint(globalData);
  const keys = assets.map(a => a.navKey);
  const values = globalData.map(r => normVal(r, base, w, keys));
  const mdd = calcSeriesMDD(values);
  const finalRet = values.length > 0 ? ((values[values.length-1] - 1) * 100) : 0;
  const days = globalData.length;
  const years = days / 252;
  const cagr = years > 0 ? (Math.pow(values[values.length-1], 1/years) - 1) * 100 : 0;

  const elCagr = document.getElementById('kpiCagr');
  const elMdd = document.getElementById('kpiMdd');
  const elRet = document.getElementById('kpiReturn');
  const elPar = document.getElementById('kpiPareto');

  if (elCagr) elCagr.textContent = fmtPct(cagr);
  if (elMdd) elMdd.textContent = fmtPct(mdd);
  if (elRet) elRet.textContent = fmtPct(finalRet);
  if (elPar) {
    const pareto = defenseCache?.filter(d=>d.isPareto) || [];
    elPar.textContent = pareto.length + '개';
  }

  // Mobile optimizer
  const mOpt = document.getElementById('mOptimizerResult');
  if (mOpt && defenseCache) {
    const pareto = defenseCache.filter(d=>d.isPareto);
    if (pareto.length > 0) {
      const best = pareto.reduce((a,b) => a.ret > b.ret ? a : b);
      mOpt.innerHTML = '<div class="m-opt-item"><span class="m-opt-label">최대 수익</span><span class="m-opt-val">' + best.label + '</span>'
        + '<span class="m-opt-sub">' + fmtPct(best.ret) + ' / MDD ' + fmtPct(best.worstMDD) + '</span></div>';
    }
  }
}

function toggleMobilePanel() {
  // Toggle settings panel (placeholder)
  alert('설정 패널 (예정)');
}

// =====================
//  INIT
// =====================

document.addEventListener('DOMContentLoaded', () => {
  loadData();
});

// Double-click zoom reset
document.addEventListener('dblclick', (e) => {
  if (e.target.closest('canvas')) resetZoom();
});
