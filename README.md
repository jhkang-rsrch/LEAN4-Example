# LEAN4-Example

Lean4 ↔ 자연어 샘플 뷰어.
3-패널(메타 / 자연어 / Lean4 코드)에서 원본 데이터셋의 statement·proof를 보여주고,
한 줄 클릭 시 GPT‑5(웹검색 포함)가 미리 만들어둔 **줄 단위 + 토큰 단위 한국어 설명**과 **충실 한국어 번역**을 띄웁니다.
LaTeX는 KaTeX로 렌더링.

> 데모 설명용 미니 프로젝트. 학습/평가 파이프라인이 아니라 *데이터 둘러보기* 용입니다.

## 바로 띄우기

브라우저에서 GitHub Pages가 켜져 있으면:

```
https://jhkang-rsrch.github.io/LEAN4-Example/
```

로컬에서:

```bash
git clone https://github.com/jhkang-rsrch/LEAN4-Example.git
cd LEAN4-Example
python -m http.server 8000
# → http://localhost:8000/
```

## 파일

| 파일 | 설명 |
|---|---|
| `index.html` | 3-패널 레이아웃 + KaTeX CDN |
| `app.js` | 샘플/설명 로딩, 줄 클릭 핸들러, KaTeX 렌더 |
| `style.css` | 패널/리사이즈/pill 스타일 |
| `glossary.js` | Lean4 키워드/심볼 사전(보조) |
| `samples.jsonl` | 69개 샘플 (다양한 소스: Lean Workbook, miniF2F, ProofNet, Carleson, PFR, NNG4, ...) |
| `explanations.jsonl` | gpt‑5 가 사전 생성한 줄 설명 + 토큰 설명 + 한국어 번역 |

샘플 스키마는 상위 레포(연구용 통합 데이터셋)의 `SCHEMA.md`를 따르고,
그 중 데모용 부분 집합만 잘라 둔 것입니다.

### 메타 패널 표기 주의

- `level: olympiad/undergrad/research/...` → **소스(데이터셋)별 큐레이터 라벨**입니다.
  원본 row 메타데이터에서 온 값이 아니라, 데이터셋 단위로 한 값을 부여한 것이라
  한 row가 정말 그 난이도라는 보장은 아닙니다. (`mixed`도 그대로 둠.)
- `difficulty`, `level_detail` → 원본에 값이 있을 때만 채움. 거의 전부 `unknown`/비어 있음.
  휴리스틱 추정으로 채우지 않습니다.

## GitHub Pages 켜기 (1회)

레포 Settings → Pages → Source: `Deploy from a branch` → Branch: `main` / `/ (root)` → Save.
1~2분 후 `https://jhkang-rsrch.github.io/LEAN4-Example/` 접속.

## License

코드(데모 UI): MIT.
샘플 데이터(`samples.jsonl`)와 LLM 설명(`explanations.jsonl`)은 각 원본 데이터셋의
라이선스를 따릅니다(샘플 row의 `license` 필드 참고).
