# Safety-First Portfolio Optimizer — AI 재구현 명세서

> **이 문서의 목적**: 어떤 코딩 AI(Claude Code, Cursor, Codex 등)가 이 문서만 보고
> Safety-First Portfolio Optimizer 프로젝트를 처음부터 동일하게 재현할 수 있도록
> 작성된 실행 가능한 빌드 스펙입니다.

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|------|------|
| 이름 | Safety-First Portfolio Optimizer |
| 버전 | v2.4 |
| 목적 | 자산 배분 비중(%)을 조절하면서 MDD(최대낙폭)와 수익률의 트레이드오프를 분석하고, 파레토 최적 포트폴리오를 찾아주는 투자 분석 도구 |
| 언어 | 한국어 UI |
| 스타일 | 다크 테마, 금융 데이터 대시보드 |

### 부속 도구 (동일 디렉터리)

`graph.html` — "부부 자산 증식 로드맵": 맞벌이 부부의 20년 자산 증식을 시뮬레이션하는 별도 단일 HTML 파일. 메인 앱과 데이터·코드를 공유하지 않음. 독립적으로 재현 가능해야 함.

---

## 2. 해결하려는 문제 & 핵심 사용자

**문제**: 개인 투자자가 여러 자산(일본 펀드, 미국 ETF, 금 ETF 등)을 어떤 비율로 섞었을 때
- 과거 최악의 낙폭(MDD)이 어느 수준이었는지
- 수익률과 방어력의 최적 균형점(파레토 프론티어)은 어디인지
- 적립식 투자 시 리밸런싱이 실제로 효과가 있는지
를 직관적으로 비교 분석하기 어렵다.

**핵심 사용자**: 일본 거주, 일본 펀드(eMAXIS Slim, iFreeNEXT) + 미국 ETF(SCHD, GLD, SPY 등)를 혼합 투자하는 개인 투자자.

---

## 3. 기술 스택

| 항목 | 내용 |
|------|------|
| 언어 | HTML5, Vanilla JavaScript (ES2020+), CSS3 |
| 차트 | Chart.js `4.4.1` (CDN: `cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js`) |
| 줌 플러그인 | chartjs-plugin-zoom `2.0.1` (CDN: `cdn.jsdelivr.net/npm/chartjs-plugin-zoom@2.0.1`) |
| 폰트 | Noto Sans KR (Google Fonts CDN), JetBrains Mono (Google Fonts CDN) |
| 외부 API | Yahoo Finance Proxy (`https://yahoo-finance-api-seven.vercel.app/history`) |
| 번들러 | 없음 |
| 패키지 관리자 | 없음 (node_modules는 adjust_schd.js 전처리 전용) |
| 상태 관리 | 전역 변수 (프레임워크 없음) |
| 반응형 | 480px 미만 → 모바일 전용 레이아웃 전환 |
| 데이터 저장 | 로컬 JSON 파일 (fetch API로 로드) |

---

## 4. 로컬 실행 방법

```bash
# 1. 레포 클론 후 프로젝트 디렉터리로 이동
cd portfolio-jp

# 2. 로컬 HTTP 서버 실행 (fetch() 때문에 file:// 직접 열기 불가)
npx http-server . -p 8080
# 또는 Python 3
python -m http.server 8080

# 3. 브라우저에서 접근
# http://localhost:8080/index.html
# http://localhost:8080/graph.html
```

> **주의**: JSON 데이터 파일을 fetch()로 로드하기 때문에 반드시 HTTP 서버를 통해 열어야 함.

### 데이터 전처리 (최초 1회만 필요)

```bash
# SCHD 배당 재투자 반영 조정 JSON 생성
node index.js
# → intersection_finance_data_adjusted.json 생성됨
# app.js는 이 파일을 실제 사용함
```

---

## 5. 환경 제약사항 & 금지사항

- **Node.js 불필요** (index.js 전처리 스크립트만 예외)
- **빌드 단계 없음** — Webpack, Vite, Rollup, TypeScript 컴파일 없음
- **React/Vue/Angular 사용 금지** — 순수 Vanilla JS만 허용
- **외부 상태 라이브러리 금지** (Redux, Zustand 등)
- **CSS 프레임워크 금지** (Tailwind, Bootstrap 등) — 순수 CSS만
- **추가 CDN 라이브러리 금지** — Chart.js와 chartjs-plugin-zoom만 허용
- **단일 파일 원칙**: `index.html`, `app.js`, `style.css` 3파일 구조 유지
  - `graph.html`은 CSS/JS 인라인 포함 완전 독립 단일 파일
- **이벤트 핸들링**: HTML `onclick=""` 속성 방식 사용 (addEventListener 혼용 최소화)

---

## 6. 주요 사용자 플로우

### 플로우 1: 포트폴리오 비중 조정 → 수익률 확인
1. 좌측 패널의 슬라이더 4개(eMAXIS Slim / iFreeNEXT / SCHD / GLD)로 비중 조정
2. 합계 = 100%가 되면 [확인] 버튼 클릭
3. 우측 "통합 그래프" 탭에 해당 비중의 누적 수익률 라인 추가됨
4. 하단 MDD 통계 테이블 자동 갱신

### 플로우 2: 최적 포트폴리오 탐색
1. [방어력 중심] 탭 클릭
2. 10% 단위 전체 조합 탐색 (4자산 기준 ~286 조합) → 산점도 렌더
3. X축: 최악 MDD(%), Y축: 최종 수익률(%)
4. 파레토 프론티어 조합은 다이아몬드 마커로 강조
5. 원하는 점 클릭 → 해당 비중 자동으로 좌측 슬라이더에 반영

### 플로우 3: 외부 티커 추가 비교
1. 상단 입력란에 Yahoo Finance 티커 입력 (예: `QQQ`, `BND`, `VTI`)
2. [추가] 클릭 → Yahoo Finance API fetch → 모든 비중 폼에 슬라이더 자동 추가
3. [티커 전용 비교] 클릭 → apiOnlyMode 진입, 정적 자산 비활성화 + 동적 자산만 비교

### 플로우 4: 적립식 투자 시뮬레이션
1. [적립식 투자] 탭 클릭
2. 월 100만원 적립 시뮬레이션 자동 실행 (파레토 근방 조합 대상)
3. 기본 산점도: X=적립 중 최대 하락(%), Y=최종 수익률(%)
4. [리밸런싱 비교] 버튼 클릭 → 리밸런싱 vs 비리밸런싱 오버레이 비교
5. 점 클릭 → 최종 자산 비율 컬러 바 + 코호트 상세 테이블 표시

### 플로우 5: 현금 버퍼 전략 시뮬레이션
1. [현금 버퍼] 탭 클릭
2. 현금 유보 비율(5~40%), 1차/2차 추가투입 트리거(낙폭 %) 설정
3. [적용 / 재계산] 클릭 → 현금버퍼 전략 vs 순수 DCA 비교 차트 렌더

---

## 7. 화면 / 라우트 구조

```
/ (index.html)
├── 데스크톱 레이아웃 (min-width: 480px)
│   ├── .topbar
│   │   ├── 브랜드 마크 + 제목 "Safety-First Portfolio Optimizer"
│   │   ├── 버전 v2.4
│   │   └── 연결 상태 pill (Yahoo Finance 연결됨 · 최종 동기화 시각)
│   │
│   └── .main-layout (flex row)
│       ├── .left-panel (420px 고정)
│       │   ├── .ratio-form-container
│       │   │   ├── .condition-strip (목표수익률 / 최대하락폭 / 연속년수 입력 + 그래프 추가 버튼)
│       │   │   ├── .api-add-box (티커 입력 + 추가 + 티커전용비교 버튼)
│       │   │   └── #forms-list (포트폴리오 비중 폼 1개 이상)
│       │   │       └── .ratio-form (슬라이더 그룹 + 합계 + 확인/제거 버튼)
│       │   ├── #optimizer-result (최적화 결과 텍스트)
│       │   ├── #rolling-portfolio-table (롤링 구간별 성과 테이블)
│       │   └── .stats-container (MDD 하락 구간 통계 테이블)
│       │
│       └── .right-panel (flex 1, sticky)
│           └── .right-card
│               ├── .controls (탭 버튼 5개 + 줌 초기화 + 파레토/리밸런싱 버튼 + 힌트)
│               ├── #portfolio-wrapper → <canvas id="portfolioChart"> (통합 그래프)
│               ├── #dca-sub-tab (적립식 서브탭: 포트폴리오 비교 / 자산 증감 그래프)
│               ├── #dca-wrapper → <canvas id="dcaChart"> (적립식 산점도)
│               ├── #dca-growth-wrapper → <canvas id="dcaGrowthChart">
│               ├── #dca-drawdown-wrapper → <canvas id="dcaDrawdownChart">
│               ├── #dca-detail-table (클릭 시 상세 테이블)
│               ├── #cashbuffer-wrapper (현금버퍼 전략 컨트롤 + 차트)
│               │   ├── <canvas id="cbChart"> (현금버퍼 vs DCA 자산 그래프)
│               │   └── <canvas id="cbDrawdownChart"> (낙폭 비교)
│               └── #pareto-wrapper → <canvas id="paretoChart"> (산점도: 방어력/이동수익률)
│                   └── #rolling-year-slider-wrap (이동수익률 탭 연수 슬라이더)
│
├── 모바일 레이아웃 (max-width: 479px)  ← .mobile-wrapper
│   ├── .m-header (로고 + 설정 아이콘)
│   ├── .m-sync-pill (연결 상태)
│   ├── .m-tabs (통합 그래프 / 방어력 중심 / 이동수익률 / 적립식 투자)
│   └── .m-content
│       ├── 차트 카드 (canvas 4개: m-chart-line, m-chart-defense, m-chart-rolling, m-chart-dca)
│       ├── KPI strip (연평균 수익률, 최악 MDD, 최종 수익률, 파레토 조합, 하락 횟수)
│       ├── 조건 입력 카드
│       ├── 자산 배분 슬라이더 카드
│       ├── 최적 포트폴리오 카드 (m-opt-card)
│       └── 주요 하락 구간 카드 (m-mdd-section)
│
graph.html (독립 단일 파일)
└── 부부 자산 증식 로드맵
    ├── 설정 카드 (수입/지출/자산/투자전략 4열 입력)
    ├── KPI 요약 (월 수입 / 고정지출 / 투자여력 / 연간 투자 / 시드)
    ├── 월별 가계 현금흐름 테이블
    ├── 개인 용돈 세분화 (본인/파트너 2열)
    ├── 포트폴리오 전략 (iFreeNEXT FANG+ : GLD 백테스트 비교)
    ├── 자산 증식 시뮬레이션 테이블
    ├── 자산 증식 그래프 (Chart.js + chartjs-plugin-annotation)
    ├── 배당금 계산 구조 / SCHD 역산표
    ├── 3단계 실행 로드맵 (타임라인)
    ├── 연도별 마일스톤 테이블
    └── 전제 조건 및 리스크 테이블
```

---

## 8. 핵심 컴포넌트 구조

### 8-1. 정적 자산 정의 (`STATIC_ASSETS` 상수)

```javascript
const STATIC_ASSETS = [
  { id: 'emaxis', label: 'eMAXIS Slim', color: '#e74c3c', dsIdx: 0, navKey: 'emaxis_nav' },
  { id: 'ifree',  label: 'iFreeNEXT',   color: '#3498db', dsIdx: 1, navKey: 'ifree_nav'  },
  { id: 'schd',   label: 'SCHD',        color: '#27ae60', dsIdx: 2, navKey: 'schd_close' },
  { id: 'gld',    label: 'GLD',         color: '#f0a500', dsIdx: 5, navKey: 'gld_close'  },
];
```

> dsIdx는 Chart.js datasets 배열 고정 인덱스. SPY(3), QQQ(4)는 비교용 고정 데이터셋.

### 8-2. 전역 상태 변수

```javascript
let globalData = [];              // 날짜별 통합 레코드 배열
let originalGlobalData = null;    // 티커전용모드 전환 시 백업
let dynamicAssets = {};           // { symbol: { dateMap, sortedDates, color } }
let comboConfigs = {};            // { formId: { weights, mddId } }
let currentMDD = {};              // 자산별 MDD 구간 배열
let disabledStaticAssets = new Set();
let lastParetoData = [];          // 현재 산점도 데이터
let lastParetoSet = new Set();    // 파레토 프론티어 가중치 키 집합
let defenseCache = null;          // 방어력 탭 계산 결과 캐시
let rollingCache = null;          // 이동수익률 탭 캐시
let rollingCacheByYear = {};      // { yr: rollingCache }
let dcaCache = null;              // DCA 시뮬레이션 결과 캐시
let dcaShowRebalance = false;     // 리밸런싱 비교 토글
let apiOnlyMode = false;          // 티커 전용 모드
let currentTab = 'portfolio';     // 현재 탭
let cbCashRatio = 0.2;            // 현금 버퍼 비율
let cbTriggers = [-15, -25];      // 추가투입 트리거 낙폭(%)
```

### 8-3. Chart.js 인스턴스

```javascript
let chartInstance = null;          // Line Chart (portfolioChart canvas)
let paretoChartInstance = null;    // Scatter Chart (paretoChart canvas)
let dcaChartInstance = null;       // Scatter Chart (dcaChart canvas)
let dcaGrowthChartInstance = null;
let cbChartInstance = null;        // 현금버퍼 Line Chart
```

### 8-4. 탭 구조

| 탭 ID | 캔버스 | 차트 타입 | 표시 버튼 |
|-------|--------|-----------|-----------|
| `portfolio` | `portfolioChart` | Line | 줌 초기화 |
| `defense` | `paretoChart` | Scatter | 줌 초기화 + 파레토 근방 |
| `rolling` | `paretoChart` | Scatter | 줌 초기화 + 파레토 근방 + 연수 슬라이더 |
| `dca` | `dcaChart` / `dcaGrowthChart` | Scatter / Line | 줌 초기화 + 리밸런싱 비교 |
| `cashbuffer` | `cbChart` / `cbDrawdownChart` | Line | (줌 숨김) + 적용/재계산 |

---

## 9. 데이터 모델

### 9-1. `globalData` 레코드 스키마

```javascript
{
  date: "YYYY-MM-DD",       // 거래일 (문자열)
  emaxis_nav: number,       // eMAXIS Slim 기준가
  ifree_nav: number,        // iFreeNEXT 기준가
  schd_close: number,       // SCHD Total Return Index (배당 재투자 포함)
  spy_close: number,        // SPY 종가
  qqq_close: number,        // QQQ 종가
  gld_close: number,        // GLD 종가
  kospi_close: number       // KOSPI (데이터에는 있으나 STATIC_ASSETS에서 제외됨)
}
```

> `schd_close`는 원본 종가가 아닌 TRI값: `TRI[t] = TRI[t-1] × (P[t] + D[t]) / P[t-1]`
> `index.js`(Node.js)로 전처리해 `intersection_finance_data_adjusted.json`에 저장됨.

### 9-2. 소스 데이터 파일 구조

```json
// emaxis_slim_developed.json, ifreeNEXT.json
[{ "date": "YYYY-MM-DD", "nav": 12345.67 }]

// schd_data.json, spy_data.json, qqq_data.json, gld_data.json
{ "SYMBOL": [{ "date": "YYYY-MM-DD", "close": 98.76 }] }

// kospi_data.json
{ "^KS11": [{ "date": "YYYY-MM-DD", "close": 2500.0 }] }

// schd_dividends.json
{ "SCHD": { "dividends": [{ "date": "YYYY-MM-DD", "amount": 0.524 }] } }
```

### 9-3. `DCAPoint` 스키마

```javascript
{
  x: number,                // worstMDD (%)
  y: number,                // finalReturn (%)
  label: string,            // "30/20/30/20"
  cagr: number,
  finalValue: number,
  totalInvested: number,
  totalMonths: number,
  isPareto: boolean,
  weights: number[],
  finalAssetValues: { [assetId]: number },  // 최종일 자산별 평가액(원)
  rebalanced: boolean,
}
```

### 9-4. 외부 API

```
GET https://yahoo-finance-api-seven.vercel.app/history?symbols={TICKER}&period={10y|20y}

응답: { "TICKER": [{ "date": "YYYY-MM-DD", "close": 123.45, ... }] }
- 일반 모드: period=10y
- 티커 전용 비교 모드: period=20y
```

---

## 10. 비즈니스 규칙

### 10-1. 정규화 포트폴리오 가치 계산

```
normVal(record, basePoint, weights[]):
  = Σ (weights[i]/100) × (record.navKey[i] / basePoint.navKey[i])
  기준일 대비 현재 포트폴리오 가치 (1.0 = 원금 유지)
```

### 10-2. MDD 구간 계산 (-10% 임계값)

```
- 전고점(peak) 대비 현재가가 임계값(기본 -10%) 이하로 떨어지면 하락 구간 시작
- 현재가가 전고점 경신하면 하락 구간 종료
- value 필드: 음수 %, 예: -25.3
- 회복일(recoveryIdx): -1이면 미회복
```

### 10-3. 파레토 프론티어 최적화

```
- 10% 단위 가중치 조합 완전 탐색 (재귀)
- 4자산 → 286 조합 / 5자산 → 1,001 조합
- 파레토 프론티어:
    A가 B를 지배 ≡ (A.worstMDD ≥ B.worstMDD AND A.return > B.return)
                    OR (A.worstMDD > B.worstMDD AND A.return ≥ B.return)
  어떤 조합에도 지배당하지 않는 조합이 프론티어
```

### 10-4. 롤링 윈도우 분석

```
- WINDOW_SIZE = round(years × 252) 영업일
- STEP = 21 거래일 (약 1개월 간격으로 윈도우 슬라이딩)
- 각 가중치 조합의 finalReturn, worstMDD, profitableCount를 모든 윈도우에서 집계
- 대표값: 윈도우 평균
```

### 10-5. DCA 시뮬레이션

```
- 월 1,000,000원 정기 적립 (매 21거래일마다 투자)
- 리밸런싱: 매 12번째 투자월 직후, 목표 비율로 재조정
- 투자 대상: 파레토 근방(filterNearPareto) 조합만 (성능 최적화)
- DCA와 리밸런싱 결과를 동시에 계산 → dcaCache에 양쪽 보관
```

### 10-6. 현금 버퍼 전략

```
- 총 투자금의 cbCashRatio(기본 20%)를 현금으로 유보
- 낙폭이 cbTriggers[0](기본 -15%) 이하 시 1차 추가투입
- 낙폭이 cbTriggers[1](기본 -25%) 이하 시 2차 추가투입
- 비교 대상: 현금버퍼 총자산 vs 순수 DCA
```

### 10-7. 슬라이더 자동 배분 규칙

```
자산 추가 시: 균등 배분, snapTo5(100 / n) — 5% 단위 반올림, 마지막에 오차 보정
자산 제거 시: 나머지 자산을 비례 확장 (proportionalScale)
모든 슬라이더: min=0, max=100, step=5
```

### 10-8. 날짜 정렬 규칙

```
- 형식: "YYYY-MM-DD" 문자열
- 정렬: String.localeCompare() (Date 변환 없음)
- 날짜 차이 계산: (new Date(end) - new Date(start)) / (365.25 * 24 * 60 * 60 * 1000)
```

---

## 11. 상태 변화 & 예외 처리 규칙

### 11-1. 캐시 무효화

```
포트폴리오 비중 변경 / 자산 추가·제거 시:
  defenseCache = null
  rollingCache = null
  rollingCacheByYear = {}
  rollingAllYearsParetoSet = null
  dcaCache = null
  → findBestRatio() / findBestRatioRolling() 즉시 재실행

리밸런싱 비교 토글 시:
  캐시 무효화 없음 (dcaCache에 기본/리밸런싱 양쪽 이미 보관)
  → drawDCAScatter() 재호출만
```

### 11-2. 에러 처리

```
- 외부 API 실패: try-catch → alert() → 버튼 disabled 해제
- 비중 합계 ≠ 100%: applyRatio() 내 alert() 후 조기 return
- null/undefined: ?? 연산자 + 조건 가드 (if (!v) return)
- 동적 자산 날짜 불일치: 가장 가까운 날짜 종가로 대체 (getBaseClose)
```

### 11-3. 티커 전용 모드 전환

```
진입:
  1. originalGlobalData = globalData 백업
  2. 정적 자산 슬라이더 값 백업 → 0 초기화
  3. disabledStaticAssets에 전체 정적 자산 추가
  4. buildApiOnlyGlobalData() → 동적 자산 날짜 교집합으로 globalData 재구성

복귀:
  동적 자산 전부 제거 시 자동 복원
  globalData = originalGlobalData, disabledStaticAssets 복원
```

### 11-4. 모바일 ↔ 데스크톱 레이아웃 분기

```
CSS:
  max-width: 479px → .container { display: none !important }
                   → .mobile-wrapper { display: block !important }

JS (index.html 인라인 스크립트):
  (function(){ if (window.innerWidth > 479) return; ... })()  ← IIFE로 격리

app.js → 모바일 연동:
  window.dispatchEvent(new CustomEvent('app:lineUpdated'))
  window.dispatchEvent(new CustomEvent('app:scatterUpdated'))
  window.dispatchEvent(new CustomEvent('app:mddUpdated'))
  window.dispatchEvent(new CustomEvent('app:dcaUpdated'))
```

---

## 12. 테스트 전략

현재 자동화 테스트 없음. 재현 시 아래 수동 검증 기준으로 확인할 것.

### 수동 검증 체크리스트

1. **데이터 로드**: 페이지 오픈 시 JSON 파일 정상 fetch, globalData 길이 > 0
2. **슬라이더 합계**: 4개 슬라이더 합산 = 100 → 초록, ≠ 100 → 빨강
3. **통합 그래프**: [확인] 클릭 시 새 포트폴리오 라인 추가됨
4. **방어력 탭**: 286개 이상 점 렌더, 파레토 프론티어 다이아몬드 마커 표시
5. **이동수익률 탭**: 연수 슬라이더 조작 시 차트 재렌더, "N년" 표시 갱신
6. **DCA 탭**: 월 100만원 적립 시뮬, 리밸런싱 버튼 ON/OFF 오버레이
7. **현금 버퍼 탭**: 적용/재계산 후 차트 2개(자산 + 낙폭 비교) 표시
8. **티커 추가**: 티커 입력 → 슬라이더 추가됨, API 실패 시 alert
9. **모바일**: 479px 이하에서 모바일 레이아웃, 탭 전환, KPI 스트립 동작
10. **graph.html**: 입력값 변경 → [계산하기] → 전체 섹션 즉시 갱신

---

## 13. Acceptance Criteria

### index.html (Safety-First Portfolio Optimizer)

- [ ] 페이지 로드 즉시 `intersection_finance_data_adjusted.json` fetch 성공, 라인 차트 표시
- [ ] 4개 정적 자산 슬라이더 기본값 각 25%, 합계 100% 초록으로 표시
- [ ] [확인] 클릭 시 합계 != 100이면 alert, 정상이면 포트폴리오 라인 추가
- [ ] [방어력 중심] 탭: Scatter Chart에 색상별 점(녹/황/적) + 파레토 다이아몬드 마커
- [ ] [이동수익률] 탭: 연수 슬라이더(1~7) 조작 시 "N년" 표시 + 차트 재렌더
- [ ] [적립식 투자] 탭: 점 클릭 시 자산 비율 컬러 바 + 상세 테이블 표시
- [ ] [현금 버퍼] 탭: 3개 컨트롤 조작 후 [적용] 클릭 → 차트 갱신
- [ ] [티커 전용 비교]: 정적 자산 비활성화, 동적 자산만 표시
- [ ] 480px 미만: 모바일 레이아웃 표시, 4개 탭 전환 동작
- [ ] 더블클릭 / [초기화] 버튼: 줌 리셋 동작

### graph.html (부부 자산 증식 로드맵)

- [ ] 페이지 로드 시 [계산하기] 자동 실행, 모든 KPI/테이블/차트 기본값으로 렌더
- [ ] 16개 입력 필드 값 변경 후 [계산하기] → 모든 섹션 즉시 업데이트
- [ ] 월 투자 여력 <= 0이면 경고 박스 표시
- [ ] 자산 증식 그래프에 변곡점 어노테이션 수직선 표시 (chartjs-plugin-annotation)
- [ ] 반응형: 700px 미만에서 2열 → 1열 전환

---

## 14. AI 구현 규칙

이 문서를 받은 AI가 반드시 따라야 할 규칙:

### 파일 구조 규칙c
1. `index.html` / `app.js` / `style.css` 3파일로 메인 앱 구성
2. `graph.html`은 CSS와 JS 전부 인라인 포함 단일 파일로 작성
3. `index.js`는 Node.js 전처리 스크립트 (브라우저에서 실행하지 않음)
4. `node_modules/` 없이도 앱이 동작해야 함 (CDN만 사용)

### 코딩 스타일 규칙
5. 전역 `function` 선언 방식 사용 (HTML `onclick=""` 속성에서 직접 호출 가능해야 함)
6. CSS 클래스명: kebab-case, JS 변수/함수: camelCase
7. 동적으로 생성하는 HTML 내 인라인 스타일은 허용
8. Chart.js 애니메이션 전역 비활성화: `Chart.defaults.animation = false`
9. Chart.js 다크 테마 전역 설정: `Chart.defaults.color = '#9aa0c3'`, `Chart.defaults.borderColor = '#23233f'`

### 데이터 규칙
10. `fetch('./intersection_finance_data_adjusted.json')` — app.js에서 이 파일을 실제 사용
11. `schd_close` 필드는 배당 재투자 TRI값 (`index.js`로 생성)
12. 날짜 정렬은 `String.localeCompare()` (Date 객체 변환 없음)
13. 동적 자산 날짜 불일치 시 가장 가까운 날짜 종가 사용

### UI 규칙
14. MDD 색상 분기: > -15% 초록 `#27ae60`, -15%~-25% 주황 `#e67e22`, < -25% 빨강 `#e74c3c`
15. 합계 100% OK: `#27ae60`, 오류: `#e74c3c` bold
16. 현재 포트폴리오 마커: 주황 별 `#ff6600cc` (기본), 파란 별 `#00aaff99` (리밸런싱)
17. 480px 미만: `.container { display: none }`, `.mobile-wrapper { display: block }`
18. 모바일 JS는 `(function(){ if (window.innerWidth > 479) return; ... })()` IIFE로 격리

### 성능 규칙
19. 파레토/DCA 계산 결과는 반드시 캐시 (비중 변경 시 무효화)
20. 롤링 분석 STEP = 21 거래일 (매일 계산 금지)
21. DCA 계산 대상: `filterNearPareto()` 결과 조합만
22. 차트 업데이트 시 `chart.update('none')` (애니메이션 없이 즉시 갱신)

### 금지사항
23. 프레임워크 도입 금지 (React, Vue, Angular, Svelte 등)
24. CSS 프레임워크 금지 (Tailwind, Bootstrap 등)
25. Chart.js / chartjs-plugin-zoom 외 추가 CDN 라이브러리 금지
26. TypeScript 컴파일 단계 도입 금지
27. `file://` 직접 열기로 동작한다고 가정하지 말 것 (로컬 HTTP 서버 필요)
