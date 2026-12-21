# 오늘의 청모 🏮

청첩장 모임에서 휴대폰으로 즐기는 실시간 OX 퀴즈입니다. 한 서버에서 한 모임이 함께 플레이합니다.

## 모임 전 준비

1. [questions.json](./questions.json)에서 예시 네 문항을 두 사람의 이야기로 바꿉니다.
2. Node.js 24 환경에서 `npm ci`로 설치하고 `npm test`로 질문 형식과 게임 규칙을 확인합니다.
3. `npm run dev`로 화면(5173)과 실시간 서버(8787)를 실행합니다. 본인 컴퓨터에서는 [입장 화면](http://127.0.0.1:5173/)을 엽니다.
4. 진행자가 먼저 닉네임과 캐릭터를 선택해 입장합니다. 참가자가 들어오면 화면 위 인원수를 확인합니다.
5. 같은 Wi-Fi에서 개발 서버를 공유하려면 참가자는 컴퓨터의 LAN 주소와 5173 포트를 사용합니다. 두 포트가 모두 연결돼야 합니다. 실제 행사에는 아래의 빌드 실행 방식으로 한 포트만 사용하는 편이 간단합니다.

### 질문 바꾸기

```json
[
  {
    "title": "두 사람은 소개팅으로 처음 만났다?",
    "answer": "O",
    "detail": "친구의 소개로 처음 만나게 됐어요."
  }
]
```

- 배열에 문항을 한 개 이상 넣습니다. 배열 순서가 출제 순서입니다. 문항 사이는 쉼표로 구분합니다.
- `title`은 질문, `answer`는 영문 대문자 O 또는 X, `detail`은 공개할 해설입니다. 숫자 0은 사용할 수 없습니다.
- 서버를 시작하거나 최종 순위에서 **한 판 더 하기**를 누를 때 파일을 읽습니다. 진행 중인 판은 그대로 유지됩니다. 첫 판 전에 이미 서버를 실행했다면 서버를 다시 시작하세요.
- 재시작 버튼을 눌렀을 때 형식 오류가 있으면 기존 결과를 유지합니다. 파일을 고치고 다시 누르세요. 배포본은 배포 서버의 파일을 읽습니다.
- 공개 저장소에 올린 질문과 해설은 누구나 볼 수 있습니다. 공개하기 어려운 개인정보는 넣지 마세요.

## 게임 규칙

- 첫 입장자가 진행자이며 투표에도 참여합니다. 진행자가 나가면 접속 중인 사람 중 먼저 입장한 사람이 이어받습니다.
- 왼쪽은 O, 오른쪽은 X입니다. 캐릭터를 옮기거나 버튼을 눌러 선택합니다. 진행자가 **정답 공개하기**를 누르기 전까지 답을 바꿀 수 있습니다.
- 공개 순간 마지막 선택으로 한 번만 채점합니다. 정답은 1점, 오답과 미응답은 0점입니다. 다음 질문에서는 점수만 누적하고 투표를 초기화합니다.
- 마지막 해설을 읽고 진행자가 **최종 순위 보기**를 누르면 모두의 화면이 전환됩니다. 동점은 공동 순위로 표시합니다. 예를 들어 4점, 4점, 3점이면 1위, 1위, 3위입니다.
- 접속이 끊겨도 제출한 답과 점수는 남습니다. 같은 탭에서 다시 입장하면 기존 기록을 이어갑니다. 새 탭이나 다른 기기로 입장하면 별도 참가자로 집계될 수 있습니다.
- 순위가 확정된 뒤 입장한 사람은 다음 판부터 참가합니다. 한 판 더 하기를 누르면 접속 중인 사람만 남기고 점수를 초기화합니다. 서버를 종료하면 기록이 사라집니다.

## 전체 흐름

```mermaid
flowchart TD
  Boot["서버 시작"] --> Load["loadQuestions · questions.json 검증"]
  Load -->|성공| Lobby["닉네임과 캐릭터 선택"]
  Load -->|실패| Fix["파일 수정 후 서버 재실행"]
  Fix --> Boot
  Lobby --> Join["join · 티켓 확인과 진행자 지정"]
  Join --> Sync["snapshot → broadcast → render"]
  Sync --> Phase{"현재 phase"}
  Phase -->|voting| Vote["투표 화면 · move로 선택 변경"]
  Vote -->|진행자 reveal| Grade["투표 잠금과 1회 채점"]
  Grade --> Sync
  Phase -->|revealed| Answer["정답과 해설 표시"]
  Answer -->|진행자 next| Last{"마지막 질문인가?"}
  Last -->|아니오| Next["beginRound · 다음 문항과 투표 초기화"]
  Next --> Sync
  Last -->|예| Rank["standings · 점수순으로 공동 순위 확정"]
  Rank --> Sync
  Phase -->|results| End["최종 순위와 내 점수 표시"]
  End -->|진행자 restart| Reload{"질문 파일 다시 검증"}
  Reload -->|실패| End
  Reload -->|성공| Reset["접속자 점수 초기화 후 첫 문항 시작"]
  Reset --> Sync
  Sync -. 연결 종료 .-> Leave["leave · 진행자 승계와 기록 보관"]
  Leave -. 재입장 .-> Join
```

### 코드에서 확인할 위치

| 역할 | 구현 |
| --- | --- |
| 질문 파일 검증과 로드 | [game/questions.js](./game/questions.js) · `loadQuestions` |
| 입장, 이탈, 진행 권한 | [game/room.js](./game/room.js) · `Room.join`, `leave`, `host` |
| 투표, 채점, 다음 문항, 재시작 | [game/room.js](./game/room.js) · `Room.act`, `beginRound` |
| 순위 확정과 화면 데이터 | [game/room.js](./game/room.js) · `standings`, `snapshot` |
| HTTP, WebSocket, 리액션 만료와 상태 전송 | [server.js](./server.js) · `broadcast` |
| 입장 폼, 티켓 보관, 클릭과 메시지 처리 | [src/main.js](./src/main.js) |
| 단계별 화면, 캐릭터, 순위 | [src/view.js](./src/view.js) · `render`, `drawPlayers`, `drawResults` |
| 화면 구조, 색상, 고양이 일러스트 | [index.html](./index.html), [src/style.css](./src/style.css), [src/host.svg](./src/host.svg) |
| 진행 조건과 예외 동작 검증 | [test/room.test.js](./test/room.test.js) · `npm test` |

서버가 각 요청의 `round`를 검사해 이전 문항에서 늦게 도착한 입력을 무시합니다. 투표와 리액션은 현재 단계를 유지하며 화면을 갱신합니다. 정답과 해설은 `revealed` 단계에서만 전송합니다.

## 빌드와 배포

```sh
npm run build
npm start
```

[기본 주소](http://127.0.0.1:8787/) 하나에서 화면과 실시간 연결을 모두 제공합니다. 같은 네트워크의 휴대폰에서는 127.0.0.1 대신 서버 컴퓨터의 LAN 주소를 사용합니다.

Render Web Service 설정은 Node 런타임, 빌드 명령 `npm ci && npm run build`, 시작 명령 `npm start`입니다. 서버는 환경 변수 `PORT`를 따릅니다. 게임 상태가 메모리에 있으므로 인스턴스는 하나만 사용하세요. 별도 방 암호가 없어 링크를 아는 사람은 입장할 수 있습니다.
