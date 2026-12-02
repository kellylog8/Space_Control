# WebSocket 메시지 규격 (Space Control)

엔진과 무관한 규격이다. 웹 패널, 웹 3D 뷰, Unity, 나중에 Unreal까지 같은 규격으로 같은 서버에 접속한다.
서버가 현재 상태의 유일한 기준(source of truth)이다. 클라이언트는 서버가 보낸 상태를 화면에 반영만 한다.

## 메시지

```jsonc
// 접속 직후 (모든 클라이언트 → 서버)
{ "type": "hello", "role": "panel" | "web3d" | "unity" | "unreal", "name": "Screen-A" }

// 서버 → 방금 접속한 클라이언트: 현재 상태 전체
{ "type": "snapshot", "seq": 12, "state": { ... }, "clients": [ ... ] }

// 패널 → 서버: 바꿀 부분만
{ "type": "command", "patch": { "preset": "evening", "rain": 0.6, "spotlight": true } }

// 패널 → 서버: 자연어 (B단계)
{ "type": "nl_command", "text": "비 오는 밤, 차분한 분위기로" }

// 서버 → 모두: 변경 후 상태
{ "type": "state", "seq": 13, "state": { ... }, "by": "Panel-1", "source": "button" | "preset" | "ai" | "mcp" }

// 서버 → 요청한 클라이언트: 거부 (검증 실패, AI 변환 실패 등)
{ "type": "error", "code": "invalid_patch", "message": "rain must be between 0 and 1" }
```

## 상태 모양

```jsonc
{
  "siteId": "seongsu-01",
  "preset": "morning" | "evening" | "night",
  "rain": 0.0,            // 0.0 ~ 1.0
  "spotlight": true,
  "display": "logo" | "product" | "ai_image",
  "camera": "front" | "top" | "detail"
}
```

## 규칙
- `seq`는 상태가 바뀔 때마다 1씩 증가한다. 클라이언트는 받은 `seq`보다 작은 메시지를 무시한다.
- 서버는 모든 `command`의 `patch`를 zod로 검증한다. 통과한 것만 상태에 반영하고, 실패하면 보낸 클라이언트에게만 `error`를 보낸다.
- 새로 접속하거나 재접속한 클라이언트는 `hello` 직후 `snapshot`을 받는다.
- 이 규격을 바꿔야 하면 먼저 제안하고 승인받은 뒤, 이 문서와 코드를 함께 고친다.
