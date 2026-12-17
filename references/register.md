# Codex에 로컬 JetKVM 등록

1. `codex mcp list` 또는 Codex의 MCP 설정에서 기존 서버와 실제 기기를 대조한다. 다른 기기의 항목을 덮어쓰지 않는다. 등록된 서버가 정상이라면 새 토큰을 만들지 않는다.
2. 기기 설정과 권한은 [연결 문서](connection.md)의 3절을 따른다. 소유자 승인 후 Settings → Agents and API에서 필요한 최소 권한과 만료 기간을 선택한다. 일반 입력은 Control부터 검토하고 필요한 메서드가 없으면 중단한다. Admin으로 자동 변경하지 않는다.
3. 신뢰된 전용망에서만 사용한다. 토큰은 비밀 저장소를 통해 Codex 프로세스의 `JETKVM_TOKEN` 환경 변수로 주입한다. GUI 앱은 셸 환경을 상속하지 않을 수 있다. 값을 출력하거나 파일에 직접 쓰지 않는다. `codex mcp add --help`에서 HTTP와 bearer 환경 변수 옵션을 확인한다. 아래 주소는 실제로 검증한 기기 원본으로 교체한다. HTTP는 암호화되지 않는다.

```sh
codex mcp add jetkvm --url 'http://<verified-device>/api/mcp' --bearer-token-env-var JETKVM_TOKEN
codex mcp list
```

4. 새 Codex 세션에서 같은 서버가 표시되고 MCP 초기화와 도구 목록 조회가 성공해야 한다. 제공되는 읽기 전용 도구로 기기와 현재 HDMI 화면을 대조한다. 인증 실패는 토큰 만료와 환경 전달부터 점검한다. 화면만 보이면 입력까지 성공한 것이 아니다. USB 상태 확인 후 요청 범위에서 무클릭 이동으로 검증한다.
5. 등록 해제 요청 시 이번에 만든 항목만 `codex mcp remove jetkvm`으로 제거한다. 토큰 폐기는 별도이며 다른 클라이언트 사용 여부와 승인을 먼저 확인한다.
