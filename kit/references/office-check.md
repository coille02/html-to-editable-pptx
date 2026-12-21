# PPTX 편집과 렌더 대조

Python 3과 PyMuPDF를 준비하세요. 로컬 렌더 검사에는 LibreOffice도 필요합니다. 명령마다 새 결과 폴더를 지정하세요. 원본은 그대로 두고 복사본에서 검사합니다. `probe.pptx`에는 확인용 문구와 임시 수치가 들어가므로 발표 자료로 배포하지 마세요.

## 로컬 자동 검사

```sh
python3 scripts/office-check.py deck.hybrid.pptx --out office-test
```

첫 번째 텍스트를 `Q5X`로 바꾸고 표가 있으면 첫 번째 내용이 있는 셀을 `Z5Q`로 바꿉니다. 차트가 있으면 첫 차트의 내장 Excel 시트 `Sheet1!B2`와 같은 지점을 표시하는 차트 캐시를 함께 수정합니다. 파일을 다시 열어 차트별 연결과 참조 범위, 항목명, 계열명, 전체 데이터와 캐시의 일치를 확인합니다. 지정된 수정 이외에 텍스트, 셀, 표 구조, 차트 데이터, 발표자 노트가 바뀌면 실패합니다.

LibreOffice에서 원본과 편집본을 PDF로 내보냅니다. 예상한 장에서만 바뀌었는지 비교합니다. 각 표식의 글자마다 PDF에 그린 기록과 해당 위치의 명암 또는 색 차이, 편집 전후 픽셀 변화를 확인합니다. 차트는 해당 개체의 영역에서 픽셀이 달라졌는지 확인합니다. 이 비교만으로 레이블의 정확성이나 가림 여부를 판단할 수는 없습니다.

- `report.json`의 `counts`는 개체 수, `editTargets`는 수정 대상입니다. `editTargets.charts`에 장 번호와 그 장의 차트 순서, 셀 주소, 수정 전후 수치가 기록됩니다.
- `nativeEdits=verified`와 `chartData=xlsx-cache-verified`는 검사 복사본의 패키지 확인 결과입니다. 차트가 없으면 `chartData=not-applicable`입니다. `renderCheck`, `changedPages`, `changedChartPixels`는 PDF 비교 결과입니다. 로컬 검사에서는 `powerpoint=pending`이 유지됩니다.
- `--resave`를 추가하면 임시 폴더에서 LibreOffice로 검사본을 PPTX로 다시 저장하고 같은 편집 상태가 남아 있는지 확인합니다. 내장 Excel 파일의 연결이 사라지면 PDF 비교가 통과해도 `status=failed`, `resave=failed`로 기록하고 종료 코드 1을 반환합니다. `resaveError`에서 해당 장과 원인을 확인하세요. 저장에 실패한 PPTX는 보관하지 않습니다.

## 원본에서 차트 수치 한 개만 바꾼 복사본 만들기

```sh
python3 scripts/office-check.py deck.hybrid.pptx --out chart-edit --edit-chart 2:1:B2=42
```

예시는 2번 슬라이드의 첫 번째 차트에서 B2를 42로 바꿉니다. 장과 차트 순서는 1부터 셉니다. 퍼센트는 Excel 저장값으로 입력하세요. 예를 들어 0.7%는 `0.007`입니다. 이 도구로 생성한 단일 Sheet1의 숫자 셀만 지원합니다. 표제, 항목명, 수식 또는 기존 값과 같은 값은 거부합니다.

LibreOffice로 다시 저장하지 않고 내장 XLSX와 연결된 차트 캐시만 바꿉니다. 원본에 있던 텍스트, 표, 노트와 다른 차트는 유지합니다. 다시 읽어 검증하면 `status=edited`로 기록하고 검사 표식이 없는 `chart-edit/editable.pptx`를 만듭니다. 이미 통합 문서가 사라진 파일은 복구하지 못합니다. 이 명령은 PDF 검사와 별개입니다. 차트 축 범위나 슬라이드 본문의 수치도 자동으로 고치지 않으므로 결과를 열어 확인하세요.

## Mac 또는 Windows의 Microsoft PowerPoint로 확인

```sh
python3 scripts/office-check.py deck.hybrid.pptx --out pp-prep --prepare-only
```

1. `pp-prep/original.pptx`를 PowerPoint로 열어 전체 슬라이드를 `before.pdf`로 내보냅니다. 메모와 유인물은 제외합니다.
2. 원본을 다른 이름으로 저장해 `manual.pptx`를 만듭니다. `pp-prep/report.json`의 `editTargets`를 보고 같은 텍스트 상자의 내용 전체를 `Q5X`로 바꾸고, 표가 있다면 지정된 셀의 내용을 `Z5Q`로 바꿉니다. 차트가 있으면 지정한 차트의 **데이터 편집**에서 해당 셀에 `after` 값을 입력하고 시트를 닫으세요. 상자, 표, 차트 자체를 새로 만들지 마세요.
3. 저장하고 다시 연 후 같은 옵션으로 `after.pdf`를 내보냅니다. 텍스트를 그림으로 변환하면 확인할 수 없습니다.
4. 다음 명령으로 원본과 편집본, PowerPoint에서 내보낸 두 PDF를 대조합니다.

```sh
python3 scripts/office-check.py deck.hybrid.pptx --out pp-result \
  --powerpoint-pdf before.pdf --powerpoint-edited manual.pptx \
  --powerpoint-edited-pdf after.pdf
```

두 PDF에 PowerPoint 메타데이터가 있고 검사에 통과하면 `powerpoint=export-pair-verified`로 표시됩니다. 앱 정보가 빠진 경우 `export-pair-matched-app-unverified`로 구별합니다. 앱의 실행 자체나 파일 출처는 증명하지 않습니다. 실제 작업한 PowerPoint 버전과 조작 기록을 함께 남기세요.

셀의 원래 값과 차트 레이블을 함께 확인하세요. 예를 들어 0.34%가 0.3%로 표시되면 반올림 경고가 남습니다. 편집 전후에 표시 단위나 데이터 레이블 표시 여부가 달라지면 원본과 다시 대조하세요. 발표자 노트의 단어 사이 공백도 비교 대상입니다.

아주 작거나 대비가 낮은 글자, 글꼴 대체, 개체 재정렬, 내장 시트 구조나 참조 형식의 변경도 차이로 잡힐 수 있습니다. 실패 시 `report.json`의 `error`와 양쪽 PDF를 확인하세요. 실제 슬라이드에서 글자가 가려지지 않는지, 차트 데이터 편집 창이 열리는지는 직접 확인해야 합니다.
