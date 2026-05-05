// Lean4 ↔ NL Sample Viewer

const G = window.LEAN_GLOSSARY;
const SAMPLES_URL = "samples.jsonl";
const EXPL_URL = "explanations.jsonl";

let DATA = [];
let FILTERED = [];
let IDX = 0;
let EXPL = {}; // id -> explanation
let CUR_LLM = { stmt: {}, proof: {} }; // line index -> explanation for current sample

const $ = (s) => document.querySelector(s);

async function loadData() {
  const r = await fetch(SAMPLES_URL);
  if (!r.ok) {
    document.body.innerHTML = `<p style="padding:20px;color:#991b1b">
      <code>${SAMPLES_URL}</code> 를 불러올 수 없습니다. 이 페이지는 다음처럼 띄워주세요:<br><br>
      <code>cd /data1/home/wngjs9155/workspace/lean/demo && python -m http.server 8765</code><br>
      → 브라우저에서 <code>http://localhost:8765/</code></p>`;
    return;
  }
  const text = await r.text();
  DATA = text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  // optional explanations
  try {
    const er = await fetch(EXPL_URL);
    if (er.ok) {
      const t = await er.text();
      for (const line of t.split("\n").filter(Boolean)) {
        try {
          const o = JSON.parse(line);
          EXPL[o.id] = o.explanation;
        } catch {}
      }
      console.log(`Loaded ${Object.keys(EXPL).length} LLM explanations`);
    }
  } catch {}
  buildFilters();
  applyFilters();
}

function buildFilters() {
  const sources = [...new Set(DATA.map((d) => d.source))].sort();
  const kinds = [...new Set(DATA.map((d) => d.kind))].sort();
  const sf = $("#src-filter"), kf = $("#kind-filter");
  for (const s of sources) sf.add(new Option(s, s));
  for (const k of kinds) kf.add(new Option(k, k));
  sf.addEventListener("change", applyFilters);
  kf.addEventListener("change", applyFilters);
  $("#nl-only").addEventListener("change", applyFilters);
}

function applyFilters() {
  const src = $("#src-filter").value;
  const kind = $("#kind-filter").value;
  const nlOnly = $("#nl-only").checked;
  FILTERED = DATA.filter((d) =>
    (!src || d.source === src) &&
    (!kind || d.kind === kind) &&
    (!nlOnly || d.nl_statement || d.nl_proof)
  );
  IDX = 0;
  render();
}

function render() {
  const r = FILTERED[IDX];
  $("#counter").textContent = `${FILTERED.length ? IDX + 1 : 0} / ${FILTERED.length}`;
  if (!r) {
    $("#meta-panel").innerHTML = "<em>해당 조건의 샘플이 없습니다.</em>";
    $("#nl-stmt").textContent = $("#nl-proof").textContent = "";
    $("#lean-stmt").innerHTML = $("#lean-proof").innerHTML = "";
    return;
  }

  // meta
  const tier = r.quality_tier || "unknown";
  const lvl = r.level || "unknown";
  const diff = r.difficulty || "unknown";
  // Only show level_detail pill if actually present in source.
  const lvlDetail = r.level_detail ? `<span class="pill level">📚 ${escape(r.level_detail)}</span>` : "";
  $("#meta-panel").innerHTML = `
    <span class="pill">${escape(r.source)}</span>
    <span class="pill">kind: ${escape(r.kind || "")}</span>
    <span class="pill level lvl-${escape(lvl)}" title="소스별 큐레이터 할당 (configs/hf_sources.yaml). 원본 row 메타데이터 아님.">level: ${escape(lvl)}</span>
    <span class="pill diff diff-${escape(diff)}" title="원본 데이터셋에 있는 값만 채움. 대부분 unknown.">difficulty: ${escape(diff)}</span>
    ${lvlDetail}
    <span class="pill">prov: ${escape(r.provenance || "")}</span>
    <span class="pill ${tier}">tier: ${escape(tier)}</span>
    <span class="pill">human_verified: ${r.human_verified ?? "null"}</span>
    <span class="pill">compile_verified: ${r.compile_verified ?? "null"}</span>
    <span class="pill">license: ${escape(r.license || "")}</span>
    <span class="pill">id: ${escape(r.id || "")}</span>
  `;

  $("#nl-stmt").innerHTML = r.nl_statement
    ? escape(r.nl_statement)
    : '<span style="color:#9ca3af">(이 샘플에는 nl_statement가 없습니다)</span>';
  $("#nl-proof").innerHTML = r.nl_proof
    ? escape(r.nl_proof)
    : '<span style="color:#9ca3af">(이 샘플에는 nl_proof가 없습니다)</span>';

  // wire up LLM explanations for this sample
  CUR_LLM = { stmt: {}, proof: {} };
  CUR_TOKENS = {};
  const ex = EXPL[r.id];
  if (ex) {
    for (const x of ex.statement_lines || []) CUR_LLM.stmt[x.line] = x.explanation;
    for (const x of ex.proof_lines || []) CUR_LLM.proof[x.line] = x.explanation;
    for (const t of ex.tokens || []) {
      if (t && t.token) CUR_TOKENS[t.token] = t;
    }
    $("#overall").innerHTML = `<b>✨ 전체 요약 (gpt-5)</b><br>${escape(ex.overall || "")}`;
    const tb = ex.nl_translation_korean || ex.nl_textbook_korean || "";
    const tbBlock = document.querySelector("#nl-textbook").parentElement; // .block
    if (tb.trim()) {
      $("#nl-textbook").textContent = tb;
      tbBlock.style.display = "";
    } else {
      // No NL source → hide the translation block (overall summary covers it)
      $("#nl-textbook").textContent = "";
      tbBlock.style.display = "none";
    }
  } else {
    $("#overall").innerHTML = "";
    $("#nl-textbook").textContent = "(아직 생성되지 않았습니다)";
  }
  CUR_GLOSSARY = (ex && ex.glossary) || [];

  renderCode("lean-stmt", r.lean4_statement, "stmt");
  renderCode("lean-proof", r.lean4_proof, "proof");

  $("#explain").innerHTML = "<em>왼쪽 코드의 한 줄을 클릭하세요.</em>";

  // Render LaTeX only in Korean translation + overall summary (원문 nl_statement/nl_proof 는 그대로)
  renderMath([$("#nl-textbook"), $("#overall")]);
}

function renderMath(els) {
  if (!window.renderMathInElement) return;
  const opts = {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false },
      { left: "\\(", right: "\\)", display: false },
      { left: "\\[", right: "\\]", display: true },
    ],
    throwOnError: false,
    strict: false,
  };
  for (const el of els) {
    if (el) {
      try { window.renderMathInElement(el, opts); } catch {}
    }
  }
}

function renderCode(elId, code, kind) {
  const el = $("#" + elId);
  el.innerHTML = "";
  if (!code) {
    el.innerHTML = '<div style="padding:8px 14px;color:#8b949e">(없음)</div>';
    return;
  }
  const lines = code.split("\n");
  const map = kind === "stmt" ? CUR_LLM.stmt : CUR_LLM.proof;
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    const div = document.createElement("div");
    div.className = "line" + (map[lineNo] ? " has-llm" : "");
    div.dataset.raw = line;
    div.dataset.kind = kind;
    div.dataset.lineno = lineNo;
    div.innerHTML = `<span class="ln">${lineNo}</span><span class="src">${highlight(line) || "&nbsp;"}</span>`;
    div.addEventListener("click", () => {
      document.querySelectorAll(".code .line.active").forEach((e) => e.classList.remove("active"));
      div.classList.add("active");
      explainLine(line, kind, lineNo);
    });
    el.appendChild(div);
  });
}

// ── 토크나이즈 + 하이라이트 ──
const TOKEN_RE = /([A-Za-zℕℤℚℝℂ_][A-Za-z0-9_'.]*)|(:=|→|↔|∀|∃|¬|∧|∨|≤|≥|≠|⊢|∘|·|\?_)|(--.*$|\/-.*?-\/)|("[^"]*")|(\d+)/gs;

function highlight(line) {
  let out = "";
  let last = 0;
  // process comments first as a sweep to avoid coloring within them.
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) out += escape(line.slice(last, m.index));
    const [_, ident, sym, cmnt, str, num] = m;
    if (cmnt) out += `<span class="cmnt">${escape(m[0])}</span>`;
    else if (str) out += `<span class="lit">${escape(m[0])}</span>`;
    else if (num) out += `<span class="lit">${escape(m[0])}</span>`;
    else if (sym) {
      const g = G[sym];
      const cls = g?.tag === "sym" ? "sym" : "sym";
      out += `<span class="${cls}">${escape(sym)}</span>`;
    } else if (ident) {
      const g = G[ident];
      let cls = "id";
      if (g) cls = g.tag;
      out += `<span class="${cls}">${escape(ident)}</span>`;
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) out += escape(line.slice(last));
  return out;
}

function explainLine(line, kind, lineNo) {
  const target = $("#explain");

  // Collect tokens occurring in this line, by walking TOKEN_RE
  const occurred = []; // [{tok}]
  const seen = new Set();
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    const t = m[0];
    if (m[3] || m[4] || m[5]) continue; // comment/str/num
    if (!seen.has(t)) {
      seen.add(t);
      occurred.push(t);
    }
  }
  // Also catch multi-char unicode tokens from CUR_TOKENS that TOKEN_RE may miss
  for (const tk of Object.keys(CUR_TOKENS)) {
    if (!seen.has(tk) && line.includes(tk)) {
      seen.add(tk);
      occurred.push(tk);
    }
  }

  // Resolve each occurred token: prefer LLM tokens map, else static glossary
  const llmRows = [];
  const staticRows = [];
  for (const tk of occurred) {
    if (CUR_TOKENS[tk]) {
      llmRows.push(CUR_TOKENS[tk]);
    } else if (G[tk]) {
      staticRows.push({ token: tk, explanation: G[tk].kr });
    }
  }

  // LLM line explanation if available
  const llm = (kind === "stmt" ? CUR_LLM.stmt : CUR_LLM.proof)[lineNo];

  let html = `<div class="raw">${escape(line) || "(빈 줄)"}</div>`;
  if (llm) {
    html += `<div class="llm-block"><div class="label">✨ gpt-5 줄 설명</div>${escape(llm)}</div>`;
  }
  if (llmRows.length) {
    html += `<h4>✨ 이 줄에 등장한 토큰 (gpt-5)</h4><ul class="tok-list">`;
    for (const g of llmRows) {
      html += `<li><span class="tok">${escape(g.token)}</span> <small style="color:#6b7280">(${escape(g.kind || "")})</small> — ${escape(g.explanation || "")}</li>`;
    }
    html += "</ul>";
  }
  if (staticRows.length) {
    html += `<h4>사전 등록 토큰 (보조)</h4><ul class="tok-list">`;
    for (const t of staticRows) {
      html += `<li><span class="tok">${escape(t.token)}</span> — ${escape(t.explanation)}</li>`;
    }
    html += "</ul>";
  }
  if (!llm && !llmRows.length && !staticRows.length) {
    html += `<p style="color:#6b7280;font-size:12px">이 줄에는 설명할 토큰이 없습니다 (또는 LLM 설명이 아직 생성되지 않음).</p>`;
  }
  target.innerHTML = html;
  renderMath([target]);
}

let CUR_GLOSSARY = [];
let CUR_TOKENS = {}; // token string -> {token, kind, explanation}

function summarize(line, toks) {
  const has = (k) => toks.some((t) => t.tok === k);
  if (/^\s*$/.test(line)) return "(빈 줄)";
  if (/^\s*--/.test(line) || /^\s*\/-/.test(line)) return "주석 줄.";
  if (has("theorem") || has("lemma")) {
    return "<b>정리/보조정리 선언</b>: 이름과 형(type)이 따라옵니다. <code>:</code> 뒤가 명제, <code>:=</code> 또는 <code>by</code> 뒤가 증명.";
  }
  if (has("def")) return "<b>정의</b>: 새로운 함수/개념을 도입.";
  if (has("instance")) return "<b>인스턴스 등록</b>: 어떤 타입이 특정 타입클래스의 멤버임을 선언.";
  if (has("example")) return "<b>익명 예시</b>: 컴파일러가 검증만 하고 이름 붙이지 않음.";
  if (has("by")) return "<b>증명 시작</b>: 이 뒤로는 tactic으로 한 단계씩 목표를 줄여나갑니다.";
  if (has("intro") || has("intros")) return "가정을 도입해 가설로 옮깁니다 (∀/→ 풀기).";
  if (has("exact")) return "단번에 증명 끝내기 — 뒤의 식이 정확히 목표를 증명.";
  if (has("apply")) return "정리를 역방향으로 적용해 목표를 부분목표들로 분해.";
  if (has("rw")) return "등식으로 목표(또는 가설)를 다시 쓰기. 자동 단순화는 아님.";
  if (has("simp") || has("simp_all")) return "단순화기를 돌려 목표를 줄이거나 닫습니다.";
  if (has("ring") || has("ring_nf")) return "다항식 항등식을 자동 증명/정리.";
  if (has("linarith") || has("nlinarith") || has("omega") || has("norm_num") || has("decide"))
    return "수치/산술 자동 결정자로 목표를 끝냅니다.";
  if (has("refine")) return "exact의 일반화: 빈칸 <code>?_</code> 으로 부분 증명을 남깁니다.";
  if (has("have")) return "중간 보조 사실을 도입.";
  if (has("obtain") || has("rcases") || has("cases")) return "구조 분해 — 존재명제·곱·합·inductive 타입을 케이스별로 분해.";
  if (has("use")) return "∃ 의 증인을 제시.";
  if (has("induction")) return "귀납법으로 분기.";
  if (has("calc")) return "단계별 계산 증명: <code>a = b = c</code> 식으로 묶음.";
  if (has(":=")) return "정의/증명의 본문이 우변. (왼쪽 = 무엇인지, 오른쪽 = 어떻게)";
  if (/^\s*\|/.test(line)) return "match 또는 inductive의 케이스 한 줄.";
  if (/^\s*import\b/.test(line)) return "다른 모듈을 가져오는 줄.";
  if (/^\s*open\b/.test(line)) return "namespace를 열어 이름을 짧게 사용.";
  return null;
}

function escape(s) {
  return String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

// ── 네비 ──
$("#prev").addEventListener("click", () => { if (FILTERED.length) { IDX = (IDX - 1 + FILTERED.length) % FILTERED.length; render(); } });
$("#next").addEventListener("click", () => { if (FILTERED.length) { IDX = (IDX + 1) % FILTERED.length; render(); } });
$("#rand").addEventListener("click", () => { if (FILTERED.length) { IDX = Math.floor(Math.random() * FILTERED.length); render(); } });
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
  if (e.key === "ArrowLeft") $("#prev").click();
  else if (e.key === "ArrowRight") $("#next").click();
  else if (e.key === "r") $("#rand").click();
});

loadData();
