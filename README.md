# 오늘의 청모 🍶

청첩장 모임에서 각자 휴대폰으로 접속해 캐릭터 이동과 OX 투표를 함께 하는 작은 웹 게임입니다.

## 실행

```sh
npm install
npm run dev
```

개발 모드에서는 화면이 `http://localhost:5173`, 실시간 중계가 `8787` 포트에서 실행됩니다. 같은 와이파이의 다른 기기는 개발 컴퓨터의 LAN 주소와 `:5173`을 사용합니다. 참가자끼리 같은 네트워크에 있어야 하며, 공개 인터넷 주소는 별도 배포가 필요합니다.

정적 앱 빌드 후 서버 실행:

```sh
npm run build
npm run start
```

현재 서버 상태는 메모리에만 보관합니다. 서버 재시작 시 방이 초기화됩니다.

## 공개 배포 (Render)

GitHub 저장소를 Render의 **Web Service**로 연결한 뒤 다음 값으로 배포합니다.

- Runtime: Node
- Build Command: `npm install && npm run build`
- Start Command: `npm start`
- Instance Type: Free

Render가 제공하는 HTTPS 주소로 접속하면 실시간 WebSocket도 같은 주소에서 연결됩니다. 무료 인스턴스는 일정 시간 유휴 상태면 잠들 수 있어, 오랜만에 처음 접속할 때 기동을 기다릴 수 있습니다. 게임 상태는 메모리에만 있으므로 인스턴스가 재시작되면 초기화됩니다.
