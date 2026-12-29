import type { AIConfig, CustomAICardDefinition } from '../types';

export const SAMPLE_AI_CARDS: CustomAICardDefinition[] = [
  {
    title: '喝水打卡环',
    description: '每日 8 杯水环形进度打卡，支持数据云同步',
    html: `
      <div class="wrap">
        <div class="ring-box">
          <svg viewBox="0 0 100 100" width="96" height="96">
            <circle cx="50" cy="50" r="40" stroke="var(--nhp-tile)" stroke-width="9" fill="none"/>
            <circle id="arc" cx="50" cy="50" r="40" stroke="var(--nhp-accent)" stroke-width="9"
              stroke-linecap="round" fill="none" stroke-dasharray="251.2" stroke-dashoffset="251.2"
              transform="rotate(-90 50 50)" style="transition:stroke-dashoffset .35s ease"/>
          </svg>
          <div class="pct" id="pct">0%</div>
        </div>
        <div class="info">
          <div class="meta" id="meta">今日已喝 0 / 8 杯 (0 ml)</div>
          <div class="actions">
            <button id="drinkBtn" class="primary">+ 喝一杯 (250ml)</button>
            <button id="resetBtn" class="ghost">清零</button>
          </div>
        </div>
      </div>
    `,
    css: `
      .wrap{display:flex;align-items:center;gap:16px;height:100%;padding:4px 2px}
      .ring-box{position:relative;width:96px;height:96px;flex-shrink:0}
      .pct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;font-variant-numeric:tabular-nums}
      .info{flex:1;display:flex;flex-direction:column;gap:10px}
      .meta{font-size:12px;color:var(--nhp-muted)}
      .actions{display:flex;gap:8px;flex-wrap:wrap}
      button{border:none;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer}
      .primary{background:var(--nhp-accent);color:#fff}
      .ghost{background:var(--nhp-tile);color:var(--nhp-text)}
    `,
    js: `
      const GOAL = 8;
      const today = new Date().toISOString().slice(0, 10);
      let state = NHP.getData() || {};
      if (state.date !== today) state = { date: today, cups: 0 };

      const arc = root.querySelector('#arc');
      const pct = root.querySelector('#pct');
      const meta = root.querySelector('#meta');

      function render() {
        const ratio = Math.min(1, state.cups / GOAL);
        arc.style.strokeDashoffset = String(251.2 * (1 - ratio));
        pct.textContent = Math.round(ratio * 100) + '%';
        meta.textContent = '今日已喝 ' + state.cups + ' / ' + GOAL + ' 杯 (' + (state.cups * 250) + ' ml)';
      }

      root.querySelector('#drinkBtn').onclick = () => {
        state.cups = Math.min(20, (state.cups || 0) + 1);
        NHP.saveData(state);
        render();
      };
      root.querySelector('#resetBtn').onclick = () => {
        state.cups = 0;
        NHP.saveData(state);
        render();
      };
      render();
    `,
    data: { date: '', cups: 2 },
  },
  {
    title: '4-7-8 呼吸放松器',
    description: '1 分钟深呼吸减压动画节拍器，纯离线运行',
    html: `
      <div class="box">
        <div class="orb" id="orb"><span id="phase">准备</span></div>
        <div class="ctrl">
          <div class="hint" id="hint">吸气 4s · 屏息 7s · 呼气 8s</div>
          <button id="btn">开始放松</button>
        </div>
      </div>
    `,
    css: `
      .box{display:flex;align-items:center;gap:18px;height:100%;padding:4px}
      .orb{width:88px;height:88px;border-radius:50%;background:var(--nhp-accent);opacity:.9;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;transition:transform 3.5s ease-in-out, opacity 1s ease;flex-shrink:0}
      .orb.in{transform:scale(1.16);opacity:1}
      .orb.hold{transform:scale(1.16);opacity:.85}
      .orb.out{transform:scale(.82);opacity:.65}
      .ctrl{display:flex;flex-direction:column;gap:10px}
      .hint{font-size:12px;color:var(--nhp-muted)}
      button{border:none;border-radius:10px;padding:7px 14px;font-size:12px;font-weight:600;cursor:pointer;background:var(--nhp-tile);color:var(--nhp-text);width:fit-content}
    `,
    js: `
      const orb = root.querySelector('#orb');
      const phase = root.querySelector('#phase');
      const btn = root.querySelector('#btn');
      let running = false, timer = null;
      const steps = [
        { label: '吸气 4s', cls: 'in', ms: 4000 },
        { label: '屏息 7s', cls: 'hold', ms: 7000 },
        { label: '呼气 8s', cls: 'out', ms: 8000 }
      ];
      let idx = 0;
      function tick() {
        if (!running) return;
        const s = steps[idx % steps.length];
        orb.className = 'orb ' + s.cls;
        phase.textContent = s.label;
        idx++;
        timer = setTimeout(tick, s.ms);
      }
      btn.onclick = () => {
        running = !running;
        btn.textContent = running ? '停止' : '开始放松';
        if (running) { idx = 0; tick(); }
        else { clearTimeout(timer); orb.className = 'orb'; phase.textContent = '准备'; }
      };
    `,
  },
  {
    title: '常用汇率速算',
    description: '人民币 / 美元 / 日元 / 欧元 离线即时换算',
    html: `
      <div class="fx">
        <div class="row">
          <input id="amt" type="number" value="100" />
          <select id="cur">
            <option value="CNY">CNY 人民币</option>
            <option value="USD">USD 美元</option>
            <option value="JPY">JPY 日元</option>
            <option value="EUR">EUR 欧元</option>
          </select>
        </div>
        <div class="grid" id="out"></div>
      </div>
    `,
    css: `
      .fx{display:flex;flex-direction:column;gap:10px}
      .row{display:flex;gap:8px}
      input,select{border:1px solid var(--nhp-border);background:var(--nhp-tile);color:var(--nhp-text);border-radius:10px;padding:7px 10px;font-size:13px;outline:none}
      input{flex:1;min-width:0}
      .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
      .cell{background:var(--nhp-tile);border-radius:10px;padding:8px 10px}
      .k{font-size:11px;color:var(--nhp-muted)}
      .v{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px}
    `,
    js: `
      const rates = { CNY: 1, USD: 7.25, EUR: 7.85, JPY: 0.048 };
      const amt = root.querySelector('#amt');
      const cur = root.querySelector('#cur');
      const out = root.querySelector('#out');
      function calc() {
        const val = parseFloat(amt.value) || 0;
        const cny = val * rates[cur.value];
        out.innerHTML = Object.entries(rates).map(([k, r]) =>
          '<div class="cell"><div class="k">' + k + '</div><div class="v">' + (cny / r).toFixed(k === 'JPY' ? 0 : 2) + '</div></div>'
        ).join('');
      }
      amt.oninput = calc;
      cur.onchange = calc;
      calc();
    `,
  },
];

const SYSTEM_PROMPT = `You build compact interactive dashboard widget cards for "newHomePage".
Return ONLY valid JSON (no markdown fence, no commentary) with exact keys:
{
  "title": "Short Chinese card title (2-10 chars)",
  "description": "One-sentence Chinese description",
  "html": "Clean semantic HTML fragment inside #app",
  "css": "Scoped CSS using CSS variables: var(--nhp-text), var(--nhp-muted), var(--nhp-tile), var(--nhp-accent), var(--nhp-border)",
  "js": "Vanilla JS using provided variables 'root' (DOM container) and 'NHP' ({ getData(), saveData(obj) }) for persistence"
}
Rules:
- Zero external scripts/CDNs/images.
- Must look refined, minimal, mobile-friendly, and fit a compact 240px height Bento card.
- Use var(--nhp-*) tokens so the card automatically adapts to Warm Cream, Dark, and Glass themes.`;

export async function generateAICard(
  config: AIConfig,
  userPrompt: string
): Promise<CustomAICardDefinition> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = config.apiKey.trim();
  const model = config.model.trim() || 'deepseek-chat';

  if (!baseUrl || !apiKey) {
    throw new Error('请先填写你的 API Base URL 和 API Key（仅保存在本地浏览器，不会上传）');
  }

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `请为我制作一张交互式小卡片：${userPrompt}` },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI 接口请求失败 (${res.status})：${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = json.choices?.[0]?.message?.content?.trim() || '';
  if (!raw) throw new Error('AI 未返回有效内容');

  // Strip optional markdown code fences if the model included them
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<CustomAICardDefinition>;
  if (!parsed.title || !parsed.html) {
    throw new Error('AI 返回的卡片 JSON 缺少 title 或 html 字段，请重试');
  }

  return {
    title: parsed.title,
    description: parsed.description || userPrompt.slice(0, 40),
    html: parsed.html,
    css: parsed.css || '',
    js: parsed.js || '',
    data: {},
  };
}
