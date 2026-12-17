# USB 상대 마우스와 키보드

## 경로를 먼저 선택한다

- MCP의 `tools/list`로 지원 도구를 확인한다. `list_methods`가 허용되면 `relMouseReport`가 있는지 확인한다. `tools/call`에 아래 `params`를 전달한다. 자동으로 관리자 역할을 만들지 않는다.

```json
{"name":"call_method","arguments":{"method":"relMouseReport","params":{"dx":12,"dy":0,"buttons":0}}}
```

- 기기 자체 웹 세션의 승인된 JSON-RPC를 사용하는 경우에도 같은 메서드와 매개변수를 사용한다. UI 내부 훅 이름을 고정하지 않는다. 웹 세션이나 저장된 토큰이 사라지면 정식 인증을 다시 확인한다. 사람 조작 중, 원격 제어 거절, 인증 실패 상태에서는 다른 경로를 사용해 계속하지 않는다.
- MCP 일반 `move_mouse`와 `click`은 캡처 픽셀에 해당하는 **절대 좌표**를 보낸다. 여러 모니터에서 원격 포인터가 보이지 않는 다른 화면으로 튈 수 있다. 상대 이동 후에는 제자리 버튼 보고서만 사용한다. MCP `zoom`의 확대 좌표 자체를 명령에 넣지 않는다.

## 입력 보고서

|목적|메서드와 파라미터|확인 근거|
|---|---|---|
|이동만|`relMouseReport {dx,dy,buttons:0}`|작은 정수로 시작. 전송 범위는 보수적으로 축마다 -127..127. 실제 방향과 가속을 프레임에서 측정|
|왼쪽 누름|`relMouseReport {dx:0,dy:0,buttons:1}`|방금 관측한 핫스폿이 목표 안일 때 한 번|
|왼쪽 해제|`relMouseReport {dx:0,dy:0,buttons:0}`|누름 실패 시에도 `finally`에서 전송하고 해제 오류 시 중단|
|MCP 문자열|`type_text {text:"0012345"}`|앞의 0과 전체 길이를 확인. 붙여넣기와 다른 기능|
|MCP 단일 키|`press_key {keys:"enter"}`|`key`가 아니라 `keys`. 돋보기 요청이면 사용하지 않음|
|USB 단일 키|`keyboardReport {modifier:0,keys:[code,0,0,0,0,0]}`|항상 6개 정수. 해제는 `modifier:0` 및 6개의 0|

USB 상단 숫자열의 사용 코드는 1..9 → 30..38, 0 → 39, Enter → 40, Esc → 41이다. ASCII가 아니다. 키 배열 길이가 0 또는 1이면 `Invalid params`가 될 수 있다. 언어 배열과 Shift 상태도 확인한다. 아래 예시는 **승인된** 호출 함수를 주입하는 패턴이며 장치 탐색이나 인증을 수행하지 않는다. `send`는 전송 실패·시간 초과·RPC 오류·MCP `isError`를 모두 예외로 처리해야 한다.

```js
async function clickInPlace(send) {
  const button = buttons => send('relMouseReport', {dx: 0, dy: 0, buttons});
  try { await button(1); } finally { await button(0); }
}
async function digit(send, d) {
  if (typeof d !== 'string' || !/^[0-9]$/.test(d)) throw Error('digit only');
  const key = code => send('keyboardReport', {modifier: 0, keys: [code, 0, 0, 0, 0, 0]});
  try { await key(d === '0' ? 39 : 29 + Number(d)); } finally { await key(0); }
}
```

연속 이벤트는 직렬로 보낸다. 누름과 해제가 너무 가까워 유실되면 장치 응답을 기다리고 짧은 간격을 둔다. 재전송 전에 기존 값과 포커스를 읽는다. `null`, `Typed`, `Pressed`, LED 왕복은 운반 증거일 뿐 앱의 결과가 아니다. `OS Services`가 연결되지 않았다면 클립보드와 화면 요소 API가 동작한다고 가정하지 않는다.

## 위치 교정

- 원본 크기 `(W,H)`의 전체 화면이 크롭·여백 없이 `(w,h)`로 축소됐다는 근거가 있을 때만 `(x·W/w, y·H/h)`로 변환한다. 확대 컷은 원점과 배율을 별도로 적용한다. 이 값은 영상의 위치이지 `dx,dy`가 아니다.
- 매번 이동 전후의 포인터 끝과 프레임 번호를 비교한다. 목표 내부에서 같은 포인터가 확인되지 않으면 클릭을 허용하지 않는다. 머리글의 손 모양, 입력칸의 I자, 버튼의 손 모양은 서로 다른 목표다.
- 통합검색을 열고 값이 정확히 보이더라도 돋보기 클릭 전에는 다른 창이 가리지 않았는지, 값이 그대로인지, 흰색 손끝이 해당 버튼 안에 있는지 **같은 새 프레임에서** 확인한다.

검증 당시 구현: [Mini USB RPC](https://github.com/jetkvm/mini/blob/release/0.5.26/components/control_protocol/rpc_usb.c), [Mini MCP](https://github.com/jetkvm/mini/blob/release/0.5.26/components/webrtc_transport/api_mcp.c). 실제 연결의 도구 스키마를 우선한다.
