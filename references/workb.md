# WorkB 채팅과 쪽지

별도 메신저 API 없이 JetKVM의 HDMI와 승인된 MCP 입력을 쓴다. 화면이 보이지 않거나 제어권이 거절되면 중단한다. 설정 화면으로 이동하지 않는다. 제어 거절만으로 사람의 입력이라고 단정하지 않는다.

## 요청과 수신자 확인

- `chat`: 개인 채팅만. `note`: 쪽지만. `both`: 채팅 성공이 확인된 뒤에만 쪽지를 보낸다. 사용자가 요청하지 않은 채널을 추가하지 않는다.
- 최신 수신자, 본문, 필수 제목과 발송 승인을 확인한다. 동명이인, 단체방, 불명확한 조직 정보, 기존 초안이 있으면 멈춘다. 실명·메시지·화면·좌표·토큰은 저장소에 남기지 않는다.
- 시작·재개 시 현재 HDMI의 원격 포인터부터 찾는다. 최소화 상태라면 작업표시줄의 앱을 식별해 복원하고, 최대화 전후에는 창 경계와 포인터를 다시 측정한다. 웹 커서를 기준으로 삼지 않는다.

## 실행

1. 채팅: 직원검색에 이름 입력 → Return → 유일한 직원의 말풍선 → 개인 대화방 제목·인원 확인 → 본문을 대조하고 Return 한 번. 새 발신 말풍선과 정확한 본문, 오류 없음까지 확인한다. 읽음 여부는 별개다.
2. 쪽지: 쪽지 메뉴 → 쪽지쓰기 → 필수 제목 → 수신자 검색과 추천 항목 대조 → Return으로 한 명 선택 → 본문 입력 → 수신자·제목·본문·첨부 없음 확인 → 보내기. 주의 사항을 실제로 검토하고 필요한 승인이 있을 때만 체크 및 최종 확인한다. 해당 작업의 성공 안내 또는 보낸 쪽지 기록을 검증한다. 채팅의 Return을 쪽지 발송에 쓰지 않는다.
3. 미확인 또는 부분 성공은 단계별로 보고하고 재전송하지 않는다. 새 세션에서도 발신 기록과 요청 ID부터 확인한다.

## 실행기 연결

`scripts/workb-fast.cjs`는 호스트 어댑터가 필요한 CommonJS 모듈이다. 설치만으로 화면을 판독하거나 발송하지 않는다. `create({call,read,align,ready,claim,points})`가 반환한 함수를 `{id,mode,recipient,chat,note,title,approved}`로 호출한다. `approved`는 실제 확인을 반영해야 한다. 쪽지 제목 생략 시 본문과 같으므로 이 방식이 승인된 경우에만 생략한다. 입력 변환은 두벌식 완성형 한글과 공백만 지원한다. 입력창마다 한글 모드를 확인한다.

- `call(method,params)`는 인증된 MCP `call_method`이며 거절 시 예외를 던진다. `ready()`는 장치·제어권·USB 키보드와 상대 마우스·영상 갱신을 검사한다.
- `points`는 현장에서 확인한 employee, chat, notes, compose, title, recipient, body, send, check, confirm 후보 좌표다. `align(name,[x,y])`는 클릭 없이 정렬한다.
- `read(stage,lastFrame)`는 새 영상에서 stage, frame, workb, layout, blocked와 단계별 판독값을 반환한다. pointer는 unique, 클릭은 target과 hit, 입력은 focus·value·korean, 수신자는 recipient·unique·count·personal·selected, 쪽지는 title·body·attachments, 안내는 standardNotice·privacyChecked·checked를 검증한다. 채팅 성공은 newOutgoing·body·sent, 쪽지 성공은 linked·successDialog·sent로 확인한다. 확인 불가능한 값을 참으로 채우지 않는다.
- `claim(id,channel)`은 요청별 채널을 영구 저장소에서 원자적으로 한 번만 확보한다. 실패·타임아웃 시 임의로 잠금을 풀지 않는다. 모의 테스트의 가짜 어댑터는 실기에 연결하지 않는다.
