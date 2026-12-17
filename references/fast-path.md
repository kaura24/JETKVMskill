# 빠른 경로: 영상은 브라우저 안에서, 조작은 MCP로

`align.cjs`는 Playwright 페이지와 인증된 전송 함수를 주입받는다. 외부 패키지를 설치하거나 기기에 파일을 쓰지 않는다. 매 이동마다 스크린샷을 모델에 보내지 않고, 재생 중인 `video`의 이동 전후 픽셀 차이에서 작은 포인터 후보의 숫자 좌표만 반환한다. 안정된 화면 기준이며 표본이 모호하면 클릭하지 않고 멈춘다. I자가 배경에 숨거나 화면이 달라지면 새 프레임의 작은 영역만 눈으로 재확인한다.

## 정렬만 수행

`report`는 이미 인증한 MCP `tools/call`의 `call_method` 경로로 `relMouseReport`를 직렬 전송하는 함수다. `ready`는 대상 ID·제어권·USB 구성을 실측해 boolean을 반환한다. 오류를 정상으로 변환하지 않는다. 다음은 Node용 호출 예다. 호스트가 읽은 현재 영상 크기와 실측 사각형을 넣는다.

```js
const makeAlign = require('./scripts/align.cjs');
const a = makeAlign({page, width, height, ready, report});
const button = await a.learnButton(rect, observedLabel); // 포인터가 버튼 밖일 때만
if (await a.matches(button, expectedLabel)) {
  const { x, y, moves, ms } = await a.align(rect); // 클릭하지 않음
}
```

`rect`는 `[left,top,right,bottom]` 원본 픽셀이다. 글자를 읽어 확정한 **현재 세션의 버튼**만 학습한다. `matches`는 실측 레이블, 흰색 글자 형태의 중첩률 및 배경색을 함께 비교한다. OCR은 아니다. 포인터가 가렸거나 색·글꼴·창 위치·배율이 변하면 재확인한다. 버튼 모양만으로 읽지 못한 글자를 추측하지 않는다. `align`은 한 모니터에서 포인터 이동량을 측정하고 오차를 줄인다. 화면 밖이면 본문의 재정렬 절차부터 수행한다. `move`는 버튼 없는 탐색이며 `align` 결과를 나중에 재사용해 클릭하지 않는다.

## 한 번의 조회

`fast-search.cjs`는 검증된 빈 검색칸에 이미 포커스가 있고, 호스트가 해당 앱에 맞는 판독기 `read()`를 제공할 때 사용한다. 범용 OCR이나 로그인 기능은 포함하지 않는다. 판독기가 없으면 `align`만 자동화하고 입력값·행·결과를 필요한 최소 영역으로 확인한다. 판독 결과를 추측해서 채우지 않는다.

```js
const makeSearch = require('./scripts/fast-search.cjs');
const search = makeSearch({aligner:a, read, ready, sendKey, type,
  delay:ms=>new Promise(resolve=>setTimeout(resolve,ms))});
const result = await search({number, screen, mode, route:'query', button, rect});
```

- `sendKey(keys)`는 MCP `press_key`, `type(text)`는 `type_text`를 호출한다. `number`는 요청한 숫자 문자열 자체다. `screen`, `mode`는 기대 제목과 조회구분이다. `previous`는 사용자가 교체를 요청하고 이전 검색값을 확인했을 때만 넣는다. End와 Shift+Home 뒤 전체 선택이 보이지 않으면 중단한다. `query` 또는 `magnifier`는 템플릿을, `row`는 7자리 번호와 확인된 `title`, 결과 행의 `rect`를 사용한다. 결과 행이 동적으로 바뀌면 수동 재확인한다.
- 판독기는 새 원본 프레임의 `frame`, `screen`, `mode`, `clear`, `field:'search'`, `focused`, `text`, `selectedAll`, `enabled`를 제공한다. 클릭 직전에는 `label`과 포인터의 `hit`도 확인한다. 행 경로라면 `row:{code,title,rect,unique,highlighted}`를 준다. 동일 프레임이나 사람 제어 중이면 중단한다. 좌표 정렬과 버튼 누름 사이 검증은 400ms 이내에 끝나야 한다.
- 결과는 `frame`, `busy`, `linked`, `outcome`, `resultCode`, `active`, `title`로 판독한다. `linked`는 이번 요청과 연결된 새 응답에서만 참이다. 응답 지연 시 재클릭하지 않는다. `unverified`는 우선 재관찰한다. 등록·저장·변경은 검색 범위가 아니다. 사람이 사용하는 중이라는 거절이 오면 같은 전송을 반복하거나 웹 입력으로 전환하지 않는다. 5초 이상 뒤 **무클릭 위치 확인**부터 다시 시작한다.
- `node scripts/test-fast.cjs`는 합성 화면 판독과 가짜 전송기로 실행한다. 새 앱에서의 실제 테스트는 조회 없이 `align`을 먼저 실행하고, 승인된 한 건만 조회한다. 정렬·타이핑·앱 대기·결과 검증을 따로 측정한다. 정렬 시간만 전체 검색 시간으로 말하지 않는다.

## 세션 재사용

`const run = require('./scripts/runner.cjs')(host)`로 같은 연결에서 한 번만 만든다. host는 fast-search.cjs와 같은 어댑터다. `await run('align',{rect})`는 클릭하지 않는다. `await run('query',request)`는 매번 새 단일 조회를 만들며 입력과 클릭은 기존 검증 절차를 따른다. 동시에 들어오는 요청은 거부한다. 대기 중 `await run('stop')`은 이 실행기의 재사용만 막는다. 연결 종료는 호스트가 담당한다.
