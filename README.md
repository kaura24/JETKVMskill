# JetKVM

**하나의 Codex 스킬 `$jetkvm`**: [연결](references/connection.md) → [MCP 등록](references/register.md) → [대상 PC 조작과 검증](SKILL.md).

## 설치

Git과 Codex가 있는 macOS/Linux 터미널에서 실행하세요. Windows에서는 저장소 전체를 사용자 홈의 `.agents/skills/jetkvm`에 복제하세요.

```sh
git clone https://github.com/kaura24/JETKVMskill.git "$HOME/.agents/skills/jetkvm"
```

새 Codex 세션에서 `$jetkvm 연결과 MCP 등록 상태를 확인해줘`로 시작하세요. 스킬 설치만으로 장치 인증이 완료되지는 않습니다. 예전 `jetkvm-local-access`, `jetkvm-pointer-verify` 설치본은 개인 설정을 백업하고 스킬 검색 경로 밖으로 옮기세요. 기존 설치 폴더에 덮어쓰지 마세요.

[Windows 전용 직결 도우미](references/windows.md)는 필요한 경우만 실행합니다. [빠른 조작 모듈](references/fast-path.md)은 호스트의 인증된 연결과 화면 판독기가 필요합니다. 업무별 화면과 고객 데이터는 포함하지 않습니다.

## 오프라인 검사 (Node.js 18+)

```sh
node scripts/verify.mjs --test
node scripts/test-fast.cjs
node scripts/test-runner.cjs
```

## WorkB 메시지와 쪽지

같은 `$jetkvm` 스킬 안에서 [개인 채팅, 쪽지, 채팅 성공 후 쪽지](references/workb.md)를 지원합니다. 실행기는 로컬 MCP 연결, HDMI 판독 및 좌표 어댑터가 필요합니다. 실제 발송 없이 `node scripts/test-workb-fast.cjs`로 검사할 수 있습니다.
