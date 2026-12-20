# 원문으로 만드는 27가지 배치

[기본 브리프](guided-authoring.md)의 여섯 가지 `kind`를 그대로 사용합니다. 각 장에 `layout`을 추가하면 해당 배치를 지정할 수 있습니다. 생략하면 원고의 구조와 표현, 항목 수를 바탕으로 후보를 고르고 브라우저에서 실제 줄 수와 영역을 확인합니다. 자동 선택 시 첫 후보가 맞지 않으면 다른 후보를 확인합니다. 직접 선택한 배치에서 오류가 나면 해당 장과 항목을 확인하세요.

```sh
node scripts/create-presentation.mjs brief.json result --design=reference --source=source.txt --notes=notes.json --expected-slides=4
```

실제 장수와 파일 경로를 지정합니다. 지표와 기간을 직접 대조한 근거표가 있으면 `--facts=facts.json`을 추가합니다. `result/storyboard.json`에 장별 후보와 선택 결과, 직접 지정 여부가 남습니다. 명령 실행에는 레퍼런스 PPTX나 원본 이미지가 필요하지 않습니다.

## 내용에 맞는 배치 지정

모든 장에 `label`과 `title`을 넣습니다. `lead`에는 `value`, `caption`, `body`가 필요하고 나머지에는 `note`가 필요합니다. 출처는 브리프의 `source`를 따르며 장마다 따로 지정할 수 있습니다.

| 배치 | 지원하는 kind | 입력 순서와 쓰임 |
|---|---|---|
| `type-cover` | lead | 제목과 설명, 핵심 값과 조건을 옐로우 바탕에 배치 |
| `art-cover` | lead | 좌측 제목, 우측의 큰 문자나 숫자로 구성. 예제 사진이나 로고를 삽입하지 않음 |
| `hero-stat` | lead, metrics | 단일 값과 설명 또는 여러 지표의 값 강조 |
| `paired-stat` | metrics | 지표 2~3개를 행별로 정렬. 항목은 이름, 값, 근거 순서 |
| `evidence-pair` | metrics, actions, architecture | 두 항목을 나란히 비교. 공통 항목이 있는 경우 architecture의 첫 행을 공통 근거로 표시 |
| `cost-breakdown` | metrics, table | 항목별 비용 근거와 금액. 합계나 절감액은 원문에 있을 때만 입력 |
| `number-table` | table | 수치 대조표. 두 시점의 실측값을 비교하려면 `compare: true` 사용 |
| `comparison-table` | table | 공통 기준으로 대조하는 일반 표 |
| `decision-table` | table | 조건별 조치나 다음 확인 항목을 마지막 열에 배치 |
| `option-matrix` | table | 첫 열에 판단 기준, 이후 열에 대안별 내용 |
| `cost-comparison` | table | 첫 열에 비용 항목, 이후 열에 대안별 금액 |
| `monthly-schedule` | table | 첫 열에 작업명, 나머지 열에 각 월의 상태. 진행 중인 셀만 강조 |
| `bar-comparison` | table | 편집 가능한 세로 막대 차트. 아래 조건 참조 |
| `field-register` | table, actions | 필드명과 기록 방법, 확인 시점 등 |
| `grouped-register` | table, actions | 업무별 자료 목록이나 분류별 항목 |
| `branch-path` | architecture | 입력 한 건에서 시작하는 두 갈래 경로 |
| `scope-map` | architecture | 공통 대상, 강조할 범위, 대조 범위 순서 |
| `topology-map` | architecture | 공통 접점과 두 하위 영역. 실제 연결 관계가 있을 때 사용 |
| `ordered-flow` | steps | 단계 3개에 각각 시점, 작업, 확인 내용 입력 |
| `worked-example` | steps, actions | 사례 제목과 주의점, 검토 항목 또는 실행 순서 |
| `decision-split` | actions | 결정할 항목 2개를 대비. 선택적으로 세 번째 항목에 공통 의존 조건 표시 |
| `stop-go` | actions | 중단이나 재개 기준을 마지막 항목에 배치 |
| `decision-tree` | architecture, actions | 공통 조건에서 결과 두 개로 분기하거나 조건과 조치를 행별로 대응 |
| `readiness-checklist` | actions | 준비할 항목과 각각의 확인 방법 |
| `checklist` | actions | 점검 항목과 세부 기준을 넓은 행으로 배치 |
| `editorial-index` | actions | 안건이나 결정 요청을 왼쪽에 표시하고 세부 항목을 오른쪽에 정렬 |
| `handoff-log` | actions | 교대 시 남길 항목과 기록 내용을 순서대로 정리 |

`monthly-schedule`, `option-matrix`, `cost-comparison`에는 첫 열 외에 2~4개 열을 넣고 `compare`를 생략합니다. 월별 일정에서는 `진행`, `시행`, `작업`, `active`, `yes`, `x`, `●`, `■`, `✓`로 표시한 셀을 강조합니다. 범례가 다르면 원문 의미에 맞게 일반 표를 선택하세요. 도식의 경로가 더 복잡하거나 실제 삽화를 포함해야 할 때는 [직접 구성](composition.md)을 사용합니다.

## 차트와 표를 고르는 기준

- 같은 집단의 앞뒤 실측값을 비교할 때는 `kind`를 `table`로, `compare`를 `true`로 지정합니다. 헤더는 지표명, 앞 시점, 뒤 시점 순서입니다. 지표가 두 개이면 각각 자체 축과 Excel 데이터가 있는 차트를 만듭니다. 지표가 세 개이면 계산 열을 포함한 표를 사용합니다.
- 같은 단위의 범주별 값은 첫 열에 범주, 둘째 열에 수치를 넣습니다. 2~5개 범주를 지원합니다. `compare`를 생략하고 `layout`에 `bar-comparison`을 지정하면 한 차트에 표시합니다. 이름이나 식별자, 집계 기준이 다른 숫자는 표로 남기세요.
- 한 차트에서는 양수, 같은 단위, 같은 소수 자릿수와 천 단위 표기가 필요합니다. 단위 없는 수, %, 명, 개, 건, 회, 대, 초, 분, 시간, 원, ms, s, h, MB, GB, TB를 지원합니다. 실측값 비교에는 기본 브리프의 단위 제한도 적용됩니다. 0, 음수, 상한이나 하한, 최댓값의 2.5% 미만인 작은 값, 긴 라벨 등은 자동 선택 시 표로 유지합니다. 서로 다른 단위나 목표와 실적을 비교하는 표에서는 `compare`를 생략합니다.
- 명시적으로 선택한 차트를 만들 수 없으면 `layout`을 지우거나 `number-table`로 바꿉니다. 원문 수치나 단위, 비교 시점, 조사 대상을 바꾸지 마세요. 계산 결과를 검증하려면 원문에서 각 지표와 두 관측값의 관계가 분명해야 합니다. 원문과 연결해 확인한 근거표도 함께 사용할 수 있습니다.

아래는 가상 자료를 사용한 장별 입력 예시입니다. 새 자료에서는 값과 단위, 측정 범위, 출처를 모두 해당 원문에 맞게 작성합니다.

```json
{
  "kind": "table",
  "layout": "bar-comparison",
  "label": "평일 독서 모임",
  "title": "회차별 신청자와 출석률",
  "compare": true,
  "rows": [
    ["지표", "지난 회차", "이번 회차"],
    ["신청자", "40명", "50명"],
    ["출석률", "75%", "84%"]
  ],
  "note": "출석률은 회차별 신청자 기준"
}
```

최종 파일에서 차트의 데이터 편집 창과 표 셀, 제목, 조건 문구, 노트, 출처를 확인합니다. 원문과의 자동 대조에서 연결하지 못한 값은 원문을 보고 직접 확인합니다.
