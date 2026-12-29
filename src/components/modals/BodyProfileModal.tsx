import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Droplets, Flame, Sparkles, User, X } from 'lucide-react';
import { calculateNutritionTargets } from '../../services/nutritionService';
import { useApp } from '../../store/AppContext';
import type { BodyProfile } from '../../types';

interface BodyProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export const BodyProfileModal: React.FC<BodyProfileModalProps> = ({ open, onClose }) => {
  const { state, updateData } = useApp();
  const [draft, setDraft] = useState<BodyProfile>(state.data.bodyProfile);

  useEffect(() => {
    if (open) setDraft(state.data.bodyProfile);
  }, [open, state.data.bodyProfile]);

  if (!open) return null;

  const preview = calculateNutritionTargets(draft);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateData('bodyProfile', draft);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="nhp-modal w-full max-w-md max-h-[88vh] rounded-3xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--nhp-accent)]" />
            <h4 className="text-sm font-bold text-[var(--nhp-text)]">个人体征 & 智能营养推荐</h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto nhp-scroll">
          {/* Live Calculated Targets Preview */}
          <div
            className="rounded-2xl p-3.5 space-y-2 border"
            style={{ background: 'var(--nhp-accent-soft)', borderColor: 'var(--nhp-accent)' }}
          >
            <div className="text-[11px] font-semibold flex items-center gap-1" style={{ color: 'var(--nhp-accent)' }}>
              <Sparkles className="w-3.5 h-3.5" /> 根据身高体重实时科学推荐（蛋白质优先）
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-0.5">
              <div className="bg-[var(--nhp-card)] rounded-xl py-2 px-1">
                <div className="text-[10px] text-[var(--nhp-muted)]">每日蛋白质</div>
                <div className="text-base font-bold tabular-nums" style={{ color: 'var(--nhp-accent)' }}>
                  {preview.proteinG}g
                </div>
                <div className="text-[9px] text-[var(--nhp-muted)] tabular-nums">
                  {preview.proteinPerKg}g/kg
                </div>
              </div>
              <div className="bg-[var(--nhp-card)] rounded-xl py-2 px-1">
                <div className="text-[10px] text-[var(--nhp-muted)] inline-flex items-center gap-0.5">
                  <Droplets className="w-2.5 h-2.5 text-sky-500" /> 每日饮水
                </div>
                <div className="text-base font-bold tabular-nums text-[var(--nhp-text)]">
                  {preview.waterMl}ml
                </div>
                <div className="text-[9px] text-[var(--nhp-muted)] tabular-nums">
                  ≈{Math.round(preview.waterMl / 250)}杯
                </div>
              </div>
              <div className="bg-[var(--nhp-card)] rounded-xl py-2 px-1">
                <div className="text-[10px] text-[var(--nhp-muted)] inline-flex items-center gap-0.5">
                  <Flame className="w-2.5 h-2.5 text-[var(--nhp-accent)]" /> 每日热量
                </div>
                <div className="text-base font-bold tabular-nums text-[var(--nhp-text)]">
                  {preview.caloriesKcal}
                </div>
                <div className="text-[9px] text-[var(--nhp-muted)] tabular-nums">
                  碳{preview.carbsG}/脂{preview.fatG}g
                </div>
              </div>
            </div>
          </div>

          {/* Gender & Age */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">性别</span>
              <div className="grid grid-cols-2 gap-1 nhp-tile p-1 rounded-xl">
                {(
                  [
                    ['male', '男'],
                    ['female', '女'],
                  ] as const
                ).map(([g, label]) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setDraft({ ...draft, gender: g })}
                    className="py-1 rounded-lg font-semibold cursor-pointer"
                    style={
                      draft.gender === g
                        ? { background: 'var(--nhp-card)', color: 'var(--nhp-accent)' }
                        : { color: 'var(--nhp-muted)' }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">年龄（岁）</span>
              <input
                type="number"
                min={12}
                max={99}
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
              />
            </label>
          </div>

          {/* Height & Weight */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">身高（cm）</span>
              <input
                type="number"
                min={120}
                max={230}
                value={draft.heightCm}
                onChange={(e) => setDraft({ ...draft, heightCm: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">体重（kg）</span>
              <input
                type="number"
                min={30}
                max={200}
                step="0.5"
                value={draft.weightKg}
                onChange={(e) => setDraft({ ...draft, weightKg: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
              />
            </label>
          </div>

          {/* Goal */}
          <div className="space-y-1">
            <span className="text-[11px] text-[var(--nhp-muted)]">当前营养目标</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['cut', '减脂保肌'],
                  ['maintain', '健康维持'],
                  ['bulk', '增肌塑形'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDraft({ ...draft, goal: k })}
                  className="py-1.5 rounded-xl font-semibold cursor-pointer"
                  style={
                    draft.goal === k
                      ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                      : { background: 'var(--nhp-tile)', color: 'var(--nhp-text)' }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Activity Level */}
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--nhp-muted)] inline-flex items-center gap-1">
              <Activity className="w-3 h-3 text-[var(--nhp-accent)]" /> 运动活动量
            </span>
            <select
              value={draft.activity}
              onChange={(e) =>
                setDraft({ ...draft, activity: e.target.value as BodyProfile['activity'] })
              }
              className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none cursor-pointer"
            >
              <option value="sedentary">久坐办公（较少运动）</option>
              <option value="light">轻度活动（每周运动 1–2 次）</option>
              <option value="moderate">规律健身（每周运动 3–5 次）</option>
              <option value="active">高强度训练（每周 6 次以上）</option>
            </select>
          </label>

          {/* Optional Custom Overrides */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">手动覆盖蛋白目标(g，留空自动)</span>
              <input
                type="number"
                min={20}
                max={350}
                value={draft.customProteinG || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    customProteinG: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder={`自动 ${preview.proteinG}g`}
                className="w-full px-3 py-1.5 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--nhp-muted)]">手动覆盖饮水目标(ml，留空自动)</span>
              <input
                type="number"
                min={800}
                max={6000}
                step={50}
                value={draft.customWaterMl || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    customWaterMl: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder={`自动 ${preview.waterMl}ml`}
                className="w-full px-3 py-1.5 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--nhp-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl nhp-tile text-[var(--nhp-muted)] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              保存并同步到餐单与喝水
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
};
