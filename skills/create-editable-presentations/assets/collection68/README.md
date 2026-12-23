# 6.8에서 다시 만든 가상 발표자료 12종

[51장 PDF](Collection-v6.8.pdf)와 [원고 목차](index.json)를 제공한다. 이 소스 배포본에는 편집본이 포함되지 않는다. 아래 명령으로 출력 폴더에 `deck.hybrid.pptx`를 만든다. 목차의 `baseline` 경로에 6.7 편집 원본이 있으면 재생성할 때 원본과도 비교한다. 6.7의 원고, 근거 텍스트와 노트는 같은 경로를 참조한다. 표지의 도서관, 강의실, 드릴 이미지는 이 작업에서 만든 가상 장면이다.

설치한 패키지 루트에서 다음과 같이 두 버전을 순서대로 만들 수 있다. 기존 결과를 덮어쓰지 않도록 매번 비어 있는 새 경로를 쓴다. 기존 6.7 실행본을 보유하고 있다면 첫 줄은 그 버전에서 실행해도 된다.

```sh
node assets/collection67/rebuild.mjs conference old-conference
node assets/collection68/rebuild.mjs conference new-conference
```

각 폴더의 `deck.hybrid.pptx`가 편집할 수 있는 결과 파일입니다.
