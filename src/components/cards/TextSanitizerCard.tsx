import React, { useState } from 'react';
import { Check, Copy, Eraser, Link2Off, ShieldAlert, Space, Trash2, WrapText } from 'lucide-react';
import { useApp } from '../../store/AppContext';

const TRACKING_PARAMS = new Set([
  'spm_id_from',
  'vd_source',
  'from_spmid',
  'from',
  'seid',
  'share_source',
  'share_medium',
  'share_plat',
  'share_session_id',
  'share_tag',
  'unique_k',
  'bbid',
  'ts',
  'xsec_token',
  'xsec_source',
  'xhsshare',
  'appuid',
  'apptime',
  'fbclid',
  'gclid',
  'igshid',
  'si',
  'feature',
  'ref',
  'ref_src',
]);

function cleanTrackingUrls(input: string): { text: string; count: number } {
  let count = 0;
  const text = input.replace(/https?:\/\/[^\s<>"']+/g, (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      const keys = Array.from(u.searchParams.keys());
      let removed = 0;
      for (const k of keys) {
        if (k.startsWith('utm_') || k.startsWith('spm') || TRACKING_PARAMS.has(k.toLowerCase())) {
          u.searchParams.delete(k);
          removed++;
        }
      }
      if (removed > 0) {
        count += removed;
        return u.toString();
      }
      return rawUrl;
    } catch {
      return rawUrl;
    }
  });
  return { text, count };
}

function fixBrokenLineBreaks(input: string): { text: string; count: number } {
  const before = input.split('\n').length;
  // Preserve paragraph breaks (\n\n), join single broken line wraps (typical PDF copy)
  const text = input
    .replace(/\r\n/g, '\n')
    .replace(/([^\n。！？.!?:：;；])\n([^\n•\-*\d])/g, '$1$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const after = text.split('\n').length;
  return { text, count: Math.max(0, before - after) };
}

function addCjkAsciiSpacing(input: string): { text: string; count: number } {
  let count = 0;
  const cjk = '\u4e00-\u9fa5';
  const r1 = new RegExp(`([${cjk}])([A-Za-z0-9@#&])`, 'g');
  const r2 = new RegExp(`([A-Za-z0-9%!])([${cjk}])`, 'g');
  const text = input
    .replace(r1, (_, a, b) => {
      count++;
      return `${a} ${b}`;
    })
    .replace(r2, (_, a, b) => {
      count++;
      return `${a} ${b}`;
    });
  return { text, count };
}

function maskPrivacy(input: string): { text: string; count: number } {
  let count = 0;
  let text = input;
  // 18-digit Mainland ID
  text = text.replace(/\b(\d{6})\d{8}(\d{3}[\dXx])\b/g, (_, a, b) => {
    count++;
    return `${a}********${b}`;
  });
  // 11-digit phone number
  text = text.replace(/(?<!\d)(1[3-9]\d)\d{4}(\d{4})(?!\d)/g, (_, a, b) => {
    count++;
    return `${a}****${b}`;
  });
  // Email
  text = text.replace(/\b([A-Za-z0-9._%+-]{2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, (_, a, dom) => {
    count++;
    return `${a}***@${dom}`;
  });
  return { text, count };
}

export const TextSanitizerCard: React.FC = () => {
  const { state, updateData } = useApp();
  const text = state.data.sanitizerDraft;
  const [statusMsg, setStatusMsg] = useState('待清洗');
  const [copied, setCopied] = useState(false);

  const setText = (next: string) => updateData('sanitizerDraft', next);

  const runAction = (
    fn: (s: string) => { text: string; count: number },
    label: string
  ) => {
    const res = fn(text);
    setText(res.text);
    setStatusMsg(res.count > 0 ? `${label} · 处理 ${res.count} 处` : `${label} · 已经很干净`);
  };

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setStatusMsg('复制失败，请手动 Ctrl+C');
    }
  };

  return (
    <div className="flex flex-col h-full gap-2.5">
      <div className="relative flex-1 min-h-[120px]">
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setStatusMsg('待清洗');
          }}
          placeholder="粘贴 B站/小红书追踪链接、PDF 乱换行文本，或含手机号/邮箱的内容…"
          className="w-full h-full min-h-[125px] resize-none rounded-xl nhp-tile p-3 pr-16 text-xs leading-relaxed text-[var(--nhp-text)] placeholder:text-[var(--nhp-muted)] outline-none border border-transparent focus:border-[var(--nhp-border-strong)] nhp-scroll"
        />
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            title="复制结果"
            className="w-7 h-7 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--nhp-success)]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setText('');
              setStatusMsg('已清空');
            }}
            title="清空"
            className="w-7 h-7 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Status + Word Count */}
      <div className="flex items-center justify-between text-[11px] text-[var(--nhp-muted)] px-0.5">
        <span className="inline-flex items-center gap-1">
          <Eraser className="w-3 h-3 text-[var(--nhp-accent)]" />
          {statusMsg}
        </span>
        <span className="tabular-nums">{text.length} 字</span>
      </div>

      {/* 4 One-Click Sanitize Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => runAction(cleanTrackingUrls, '洗净链接')}
          className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-semibold nhp-tile text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
        >
          <Link2Off className="w-3.5 h-3.5 shrink-0" /> 洗净链接
        </button>
        <button
          type="button"
          onClick={() => runAction(fixBrokenLineBreaks, '去乱换行')}
          className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-semibold nhp-tile text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
        >
          <WrapText className="w-3.5 h-3.5 shrink-0" /> 去乱换行
        </button>
        <button
          type="button"
          onClick={() => runAction(addCjkAsciiSpacing, '中英加空格')}
          className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-semibold nhp-tile text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
        >
          <Space className="w-3.5 h-3.5 shrink-0" /> 中英空格
        </button>
        <button
          type="button"
          onClick={() => runAction(maskPrivacy, '隐私打码')}
          className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-semibold nhp-tile text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> 隐私打码
        </button>
      </div>
    </div>
  );
};
