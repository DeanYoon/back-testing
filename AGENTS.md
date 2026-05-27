# Back-Testing Project Context

## 위치
`/home/dean/.hermes/back-testing/`

## 프로젝트: Safety-First Portfolio Optimizer v2.4

### 목적
자산 배분 비중(%)을 조절하면서 MDD(최대낙폭)와 수익률의 트레이드오프를 분석하고, 파레토 최적 포트폴리오를 찾아주는 투자 분석 도구.

### 핵심 사용자
일본 거주, 일본 펀드(eMAXIS Slim, iFreeNEXT) + 미국 ETF(SCHD, GLD, SPY 등)를 혼합 투자하는 개인 투자자.

### 기술 스택
- HTML5, Vanilla JavaScript (ES2020+), CSS3
- Chart.js 4.4.1 (CDN)
- chartjs-plugin-zoom 2.0.1
- Yahoo Finance Proxy API
- 빌드 단계 없음, 번들러 없음, 프레임워크 없음

### 파일 구조
```
back-testing/
  prompt.md          ← 빌드 명세서 (이 파일을 보고 구현)
  index.html         ← 메인 앱 (앞으로 만들 파일)
  app.js             ← 메인 로직
  style.css          ← 스타일
  graph.html         ← 부부 자산 증식 로드맵 (독립)
  *.json             ← 데이터 파일들
```

### 빌드 명세서
`prompt.md` 파일 참고 — 541줄의 상세 스펙.

### 원칙
- React/Vue/Angular 금지 — 순수 Vanilla JS
- CSS 프레임워크 금지 — 순수 CSS
- 추가 CDN 라이브러리 금지 — Chart.js + zoom 플러그인만
- 한국어 UI
- 다크 테마
- 모바일 반응형 (480px 분기)

### 데이터 API
```
GET https://yahoo-finance-api-seven.vercel.app/history?symbols={TICKER}&period={10y|20y}
```

### 로컬 실행
```bash
cd /home/dean/.hermes/back-testing
npx http-server . -p 8080
# http://localhost:8080/index.html

### 스킬 연관
- hermes-feature-cleanup: 크론/스킬 정리
- alpha-agent-project-evolution: Next.js UI 통합 (참고용)
- trigger-vercel-rebuild: 배포 트리거 (향후)

### 배포 (향후)
Vercel 배포 고려 — static 파일이므로 간단히 배포 가능.
ALWAYS FREE 원칙.

### 상태
- [ ] 프로젝트 디렉토리 생성 완료
- [ ] prompt.md 위치 확인
- [ ] 구현 시작 전 — 슈퍼파워스 워크플로우 적용
