import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy } from 'lucide-react';

type ToolTab = 'json' | 'time' | 'codec' | 'qr';

export const DevToolboxCard: React.FC = () => {
  const [tab, setTab] = useState<ToolTab>('json');
  const [copied, setCopied] = useState(false);

  // JSON tab
  const [jsonInput, setJsonInput] = useState('{"app":"newHomePage","sync":"cloudflare-kv","ios":true}');
  const [jsonMsg, setJsonMsg] = useState('');

  // Timestamp tab
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [tsInput, setTsInput] = useState(() => String(Math.floor(Date.now() / 1000)));

  // Codec tab
  const [codecInput, setCodecInput] = useState('https://newhomepage.app/?name=你好');
  const [codecOut, setCodecOut] = useState('');

  // QR tab
  const [qrInput, setQrInput] = useState('https://github.com');
  const [qrSvg, setQrSvg] = useState('');

  useEffect(() => {
    if (tab !== 'time') return;
    const t = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [tab]);

  useEffect(() => {
    if (tab !== 'qr') return;
    const text = qrInput.trim() || 'newHomePage';
    QRCode.toString(text, {
      type: 'svg',
      margin: 1,
      width: 128,
      color: { dark: '#18181b', light: '#ffffff' },
    })
      .then(setQrSvg)
      .catch(() => setQrSvg(''));
  }, [tab, qrInput]);

  const copyText = async (s: string) => {
    await navigator.clipboard.writeText(s).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const formatJson = (pretty: boolean) => {
    try {
      const obj = JSON.parse(jsonInput);
      setJsonInput(JSON.stringify(obj, null, pretty ? 2 : 0));
      setJsonMsg(pretty ? '已格式化' : '已压缩');
    } catch (err) {
      setJsonMsg(`语法错误: ${err instanceof Error ? err.message : ''}`);
    }
  };

  const parsedDate = (() => {
    const n = Number(tsInput.trim());
    if (!tsInput.trim() || Number.isNaN(n)) return '请输入有效秒/毫秒时间戳';
    const ms = tsInput.trim().length >= 12 ? n : n * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '无效时间';
    return d.toLocaleString('zh-CN', { hour12: false });
  })();

  const runCodec = (mode: 'b64e' | 'b64d' | 'urle' | 'urld') => {
    try {
      if (mode === 'b64e') {
        const bytes = new TextEncoder().encode(codecInput);
        let bin = '';
        bytes.forEach((b) => (bin += String.fromCharCode(b)));
        setCodecOut(btoa(bin));
      } else if (mode === 'b64d') {
        const bin = atob(codecInput.trim());
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        setCodecOut(new TextDecoder().decode(bytes));
      } else if (mode === 'urle') {
        setCodecOut(encodeURIComponent(codecInput));
      } else {
        setCodecOut(decodeURIComponent(codecInput));
      }
    } catch {
      setCodecOut('编解码失败，请检查输入格式');
    }
  };

  return (
    <div className="flex flex-col h-full gap-2.5">
      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 nhp-tile p-1 rounded-xl text-[11px]">
        {(
          [
            ['json', 'JSON'],
            ['time', '时间戳'],
            ['codec', '编解码'],
            ['qr', '二维码'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className="py-1 rounded-lg font-medium cursor-pointer transition-colors"
            style={
              tab === k
                ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                : { color: 'var(--nhp-muted)' }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Bodies */}
      {tab === 'json' && (
        <div className="flex flex-col flex-1 gap-2">
          <textarea
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            className="flex-1 min-h-[115px] resize-none rounded-xl nhp-tile p-2.5 font-mono text-[11px] text-[var(--nhp-text)] outline-none nhp-scroll"
          />
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] text-[var(--nhp-muted)] truncate">{jsonMsg || '离线解析'}</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => formatJson(true)}
                className="px-2 py-1 rounded-lg text-[11px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
              >
                美化
              </button>
              <button
                type="button"
                onClick={() => formatJson(false)}
                className="px-2 py-1 rounded-lg text-[11px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
              >
                压缩
              </button>
              <button
                type="button"
                onClick={() => copyText(jsonInput)}
                className="p-1.5 rounded-lg nhp-tile text-[var(--nhp-text)] cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[var(--nhp-success)]" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'time' && (
        <div className="flex flex-col justify-between flex-1 gap-2.5 text-xs">
          <div className="nhp-tile rounded-xl p-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-[var(--nhp-muted)]">当前 Unix 时间戳（秒）</div>
              <div className="font-mono font-bold text-base tabular-nums text-[var(--nhp-accent)]">
                {nowSec}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTsInput(String(nowSec));
                void copyText(String(nowSec));
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--nhp-card)] text-[11px] font-medium text-[var(--nhp-text)] cursor-pointer"
            >
              {copied ? '已复制' : '复制'}
            </button>
          </div>
          <div className="space-y-1.5">
            <input
              type="text"
              value={tsInput}
              onChange={(e) => setTsInput(e.target.value)}
              placeholder="输入 10 位或 13 位时间戳…"
              className="w-full px-2.5 py-2 rounded-xl nhp-tile font-mono text-xs text-[var(--nhp-text)] outline-none"
            />
            <div className="nhp-tile rounded-xl px-2.5 py-2 text-[11px] text-[var(--nhp-text)] tabular-nums">
              本地时间：<span className="font-semibold">{parsedDate}</span>
            </div>
          </div>
        </div>
      )}

      {tab === 'codec' && (
        <div className="flex flex-col flex-1 gap-2 text-xs">
          <input
            type="text"
            value={codecInput}
            onChange={(e) => setCodecInput(e.target.value)}
            placeholder="输入文本或编码串…"
            className="w-full px-2.5 py-2 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] outline-none"
          />
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => runCodec('b64e')}
              className="py-1 rounded-lg text-[10px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
            >
              B64编
            </button>
            <button
              type="button"
              onClick={() => runCodec('b64d')}
              className="py-1 rounded-lg text-[10px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
            >
              B64解
            </button>
            <button
              type="button"
              onClick={() => runCodec('urle')}
              className="py-1 rounded-lg text-[10px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
            >
              URL编
            </button>
            <button
              type="button"
              onClick={() => runCodec('urld')}
              className="py-1 rounded-lg text-[10px] font-medium nhp-tile text-[var(--nhp-text)] cursor-pointer"
            >
              URL解
            </button>
          </div>
          <div
            onClick={() => codecOut && void copyText(codecOut)}
            title="点击复制结果"
            className="flex-1 nhp-tile rounded-xl p-2.5 font-mono text-[11px] break-all text-[var(--nhp-text)] overflow-y-auto nhp-scroll cursor-pointer"
          >
            {codecOut || '点击上方按钮转换（点此可复制结果）'}
          </div>
        </div>
      )}

      {tab === 'qr' && (
        <div className="flex items-center gap-3 flex-1">
          <div
            className="w-[116px] h-[116px] rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 border border-[var(--nhp-border)]"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            <textarea
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="输入任意链接或文本，手机秒扫…"
              className="w-full h-20 resize-none rounded-xl nhp-tile p-2 text-xs text-[var(--nhp-text)] outline-none"
            />
            <span className="text-[10px] text-[var(--nhp-muted)]">
              纯离线本地生成，手机直接扫即可传链接到 iPhone
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
