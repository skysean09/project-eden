# Project.Eden — 살아움직이는 섬

첫 화면에는 현지 날짜·시각과 파스텔 로우폴리 3D 섬이 표시됩니다. 데스크톱에서는 시계를 왼쪽에 두고, 좁은 창에서는 섬 위에 배치합니다.

## M02 확인

시계 아래의 **×1**, **×10**, **×50**으로 섬의 진행 속도를 바꿀 수 있습니다. 기본은 ×1이며, 각 배속에서 목표 진행 간격은 세계 1시간당 약 2.5초, 250ms, 50ms입니다. 탭을 숨기면 진행을 멈추고 돌아왔을 때 선택한 배속으로 이어갑니다. 현실 시계는 세계 배속의 영향을 받지 않으며, 새로고침하면 세계가 처음부터 ×1로 시작합니다.

순수 TypeScript 코어는 안정적인 월드·지역 ID, 버전별 난수 스트림, 시간 틱과 이벤트를 제공합니다. Worker가 명령을 검증하고 월드 스냅샷을 보냅니다. 기본 시드는 `eden`입니다. 카메라 조작은 M03, 저장은 M07의 범위입니다.

## 실행

Node.js 20.19+ 또는 22.12+가 필요합니다.

```sh
cd web
npm ci
npm run dev
```

터미널에 출력되는 주소를 브라우저에서 엽니다. 기본 주소는 http://localhost:5173/ 입니다. 3D 표시에는 WebGL 2가 필요합니다.

## 검증

```sh
cd web
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

설치된 Chromium을 사용하려면 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`에 실행 파일 경로를 지정합니다. E2E 스크린샷은 `test-results/`에 저장됩니다.

## 배포

[Project.Eden 열기](https://skysean09.github.io/project-eden/)

GitHub Pages는 `main` 브랜치의 루트에 있는 정적 빌드를 게시합니다. 소스를 수정한 뒤 `web`에서 `npm run build`를 실행하고, `web/dist`에서 생성된 `index.html`, `assets/`, `fonts/`를 저장소 루트에 갱신합니다. 소스와 새 빌드를 함께 커밋하고, 새 빌드에서 더 이상 사용하는 곳이 없는 이전 해시 자산은 제거합니다. Gasoek One은 로컬 웹폰트로 제공하며 [OFL 라이선스](web/public/fonts/OFL.txt)를 포함합니다.
