# Perabel 체스 서버

자동 배포 설정은 [DEPLOYMENT.md](DEPLOYMENT.md)를 참고하세요. `master`에 push하면 검증 성공 후 해당 게임만 GCP에서 갱신합니다.

독립적으로 설치·빌드·배포하는 NATS 게임 서비스입니다. 중앙 `backend`가 로그인·방·채팅·Socket.IO를 처리하고, 이 프로젝트는 `chess` 게임 명령만 처리합니다. 다른 프로젝트의 소스나 `node_modules`가 필요하지 않습니다.

## 승리 규칙

체크메이트가 되면 그 수를 둔 사람이 바로 승리합니다. 킹이 공격받고 있고 어떤 수로도 벗어날 수 없으면 체크메이트이며, 캐슬링은 벗어나는 수로 보지 않습니다. 체크를 막지 않아 킹이 잡혀도 잡은 사람이 승리합니다. 공격받는 칸에 킹을 옮기거나 킹이 공격받을 때 다른 말을 움직일 수 있습니다. 캐슬링은 킹과 룩이 움직인 적이 없고 사이가 비어 있으면 가능합니다. 앙파상과 네 가지 승격을 지원합니다. 같은 국면 3회, 폰 이동과 포획 없이 양쪽 50수, 이동 가능한 수가 전혀 없는 경우는 무승부입니다. 킹 둘만 남아도 계속 진행합니다.

판정은 `src/chess/king-capture.ts`가 담당합니다. 중앙 서버의 로컬 테스트 엔진에도 같은 모듈을 유지합니다.

## 로컬 실행

Node.js 22.16 이상과 실행 중인 NATS가 필요합니다.

```powershell
npm ci
Copy-Item .env.example .env
# .env의 NATS_SERVERS와 NATS_TOKEN을 backend와 맞춥니다.
npm run build
npm start
npm test
```

개발 시 `npm run build:watch`와 `npm run start:dev`를 별도 터미널에서 실행합니다. 같은 컴퓨터에서 다른 게임 서버도 실행하면 `HEALTH_PORT`를 다르게 지정하세요. Docker에서는 컨테이너마다 3010을 사용하므로 충돌하지 않습니다.

## 연결과 상태

- Subject: `perabel.games.v1.chess.command`, queue: `perabel-chess-workers`.
- 계약: `@perabel-hub/game-core`. 계약 버전은 중앙 서버와 같아야 합니다.
- `src/chess`와 요청 타입은 이 서버가 담당하는 게임만 정의합니다. 방 스냅샷의 다른 필드는 그대로 돌려주므로 중앙 서버의 전체 방 타입을 복제할 필요가 없습니다.
- 요청에는 방·대국 스냅샷이 들어오고, 게임 규칙을 검증한 새 스냅샷을 응답합니다. 중앙 서버가 동시 변경 여부를 확인한 뒤 반영합니다.
- 워커 자체에는 방 상태를 저장하지 않으므로 여러 인스턴스로 확장할 수 있습니다. 현재 중앙 서버의 방·대국은 메모리에 있으므로 중앙 서버는 1개로 실행하며 재시작 시 대국이 사라집니다.
- HTTP 3010은 상태 확인용입니다. 프론트는 이 서버에 직접 연결하지 않습니다.

## Docker 및 통합 확인

전체 서비스는 `../backend`에서 `bash scripts/compose-build.sh up -d --build`로 실행합니다. 단독 배포는 이 프로젝트의 `.env`에 컨테이너에서 접근 가능한 NATS 주소와 토큰을 설정하고 호스트 환경 변수 GAME_CORE_READ_TOKEN을 준비한 뒤 `docker compose up -d --build`를 실행합니다.

```powershell
$env:NATS_TEST_SERVERS='nats://127.0.0.1:4222'
$env:NATS_TOKEN='설정한 NATS 토큰'
npm run test:nats
```

컨테이너의 `127.0.0.1`은 컨테이너 자신입니다. 별도 컴퓨터에서는 중앙 NATS의 사설 IP/DNS를 사용하세요. 인증 비밀키와 MongoDB 접속 정보는 backend에만 둡니다.

## 공통 게임 패키지

NATS 연결, 요청 검증, 게임 시작은 [game-core](https://github.com/Perabel-hub/game-core)에서 관리합니다. npm은 package.json과 package-lock.json에 고정된 Git 커밋을 비공개 저장소에서 직접 설치합니다. 로컬 Git 인증에 읽기 권한이 있으면 npm ci를 실행할 수 있습니다. CI/운영 인증 설정은 backend의 GAME_CORE.md와 DEPLOYMENT.md를 참고하세요.
