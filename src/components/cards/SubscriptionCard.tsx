import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Coffee, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import type { SubscriptionCycle, SubscriptionItem } from '../../types';

const CYCLE_MONTHS: Record<SubscriptionCycle, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

const CYCLE_LABELS: Record<SubscriptionCycle, string> = {
  monthly: '按月',
  quarterly: '按季',
  semiannual: '半年',
  yearly: '按年',
};

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  // Handle month-end rollover (e.g. Jan 31 + 1 month -> Feb 28)
  if (d.getDate() !== base.getDate()) {
    d.setDate(0);
  }
  return d;
}

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function formatShortDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function analyzeSubscription(sub: SubscriptionItem, todayIso: string) {
  const cycle: SubscriptionCycle = sub.billingCycle || 'monthly';
  const cycleMonths = CYCLE_MONTHS[cycle];
  const cyclePrice = typeof sub.price === 'number' ? sub.price : sub.priceMonthly;
  const effectiveMonthly = Math.round((cyclePrice / cycleMonths) * 10) / 10;

  const today = parseIsoLocal(todayIso);
  const start = sub.startDate
    ? parseIsoLocal(sub.startDate)
    : new Date(today.getFullYear(), today.getMonth(), Math.min(28, sub.billingDay || 1));

  const end =
    sub.durationMonths && sub.durationMonths > 0 ? addMonths(start, sub.durationMonths) : null;
  const expired = Boolean(end && today.getTime() > end.getTime());

  // Compute next billing date & elapsed periods since startDate
  let nextBill = new Date(start);
  let periodsBilled = 0;
  if (today.getTime() >= start.getTime()) {
    periodsBilled = 1;
    let guard = 0;
    while (nextBill.getTime() <= today.getTime() && guard < 240) {
      nextBill = addMonths(start, (periodsBilled) * cycleMonths);
      if (nextBill.getTime() <= today.getTime()) {
        periodsBilled++;
      }
      guard++;
    }
  }

  if (sub.durationMonths && sub.durationMonths > 0) {
    const maxPeriods = Math.max(1, Math.ceil(sub.durationMonths / cycleMonths));
    periodsBilled = Math.min(periodsBilled, maxPeriods);
  }

  const daysLeft = expired
    ? -1
    : Math.max(0, Math.round((nextBill.getTime() - today.getTime()) / 86400000));

  const remainingDaysToEnd = end
    ? Math.max(0, Math.round((end.getTime() - today.getTime()) / 86400000))
    : null;

  const totalSpent = Math.round(periodsBilled * cyclePrice);

  return {
    cycle,
    cyclePrice,
    effectiveMonthly,
    expired,
    daysLeft,
    endDateStr: end ? formatShortDate(end) : null,
    remainingDaysToEnd,
    totalSpent,
    startDateStr: formatShortDate(start),
  };
}

interface SubDraft {
  id?: string;
  name: string;
  billingCycle: SubscriptionCycle;
  price: string;
  startDate: string;
  fixedDuration: boolean;
  durationMonths: string;
}

export const SubscriptionCard: React.FC = () => {
  const { state, todayIso, updateData } = useApp();
  const subs = state.data.subscriptions;
  const coffeePrice = state.data.coffeePrice || 30;

  const [modalDraft, setModalDraft] = useState<SubDraft | null>(null);

  const enriched = useMemo(() => {
    return subs
      .map((s) => ({ sub: s, meta: analyzeSubscription(s, todayIso) }))
      .sort(
        (a, b) =>
          Number(a.sub.paused || a.meta.expired) - Number(b.sub.paused || b.meta.expired) ||
          a.meta.daysLeft - b.meta.daysLeft
      );
  }, [subs, todayIso]);

  const stats = useMemo(() => {
    const active = enriched.filter((e) => !e.sub.paused && !e.meta.expired);
    const monthly = Math.round(active.reduce((sum, e) => sum + e.meta.effectiveMonthly, 0) * 10) / 10;
    const yearly = Math.round(monthly * 12);
    const coffees = Math.round(yearly / coffeePrice);
    const cumulativeSpent = enriched.reduce((sum, e) => sum + e.meta.totalSpent, 0);
    return { monthly, yearly, coffees, activeCount: active.length, cumulativeSpent };
  }, [enriched, coffeePrice]);

  const openAddModal = () => {
    setModalDraft({
      name: '',
      billingCycle: 'monthly',
      price: '25',
      startDate: todayIso,
      fixedDuration: false,
      durationMonths: '3',
    });
  };

  const openEditModal = (item: SubscriptionItem) => {
    const meta = analyzeSubscription(item, todayIso);
    setModalDraft({
      id: item.id,
      name: item.name,
      billingCycle: meta.cycle,
      price: String(meta.cyclePrice),
      startDate: meta.startDateStr,
      fixedDuration: Boolean(item.durationMonths && item.durationMonths > 0),
      durationMonths: String(item.durationMonths || 3),
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalDraft || !modalDraft.name.trim()) return;
    const price = Math.max(0, Number(modalDraft.price) || 0);
    const cycleMonths = CYCLE_MONTHS[modalDraft.billingCycle];
    const effectiveMonthly = Math.round((price / cycleMonths) * 10) / 10;
    const startDate = modalDraft.startDate || todayIso;
    const billingDay = parseIsoLocal(startDate).getDate();
    const durationMonths = modalDraft.fixedDuration
      ? Math.max(1, Math.min(120, Math.round(Number(modalDraft.durationMonths) || 1)))
      : null;

    if (modalDraft.id) {
      updateData('subscriptions', (prev) =>
        prev.map((s) =>
          s.id === modalDraft.id
            ? {
                ...s,
                name: modalDraft.name.trim(),
                billingCycle: modalDraft.billingCycle,
                price,
                priceMonthly: effectiveMonthly,
                startDate,
                billingDay,
                durationMonths,
              }
            : s
        )
      );
    } else {
      updateData('subscriptions', (prev) => [
        ...prev,
        {
          id: `sub-${Date.now()}`,
          name: modalDraft.name.trim(),
          billingCycle: modalDraft.billingCycle,
          price,
          priceMonthly: effectiveMonthly,
          startDate,
          billingDay,
          durationMonths,
          paused: false,
          category: '订阅',
        },
      ]);
    }
    setModalDraft(null);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 h-full">
      {/* Left Hero Summary */}
      <div className="sm:col-span-5 nhp-tile rounded-xl p-3.5 flex flex-col justify-between gap-3">
        <div>
          <div className="text-[11px] text-[var(--nhp-muted)]">在扣月均支出（点右侧试算停用）</div>
          <div className="flex items-baseline gap-1 mt-1">
            <span
              className="text-3xl font-bold tabular-nums tracking-tight"
              style={{ color: 'var(--nhp-accent)' }}
            >
              ¥{stats.monthly}
            </span>
            <span className="text-xs text-[var(--nhp-muted)]">/月</span>
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--nhp-text)]">
            <Coffee className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--nhp-accent)' }} />
            <span className="tabular-nums">
              年吞 <strong>¥{stats.yearly.toLocaleString()}</strong> · {stats.coffees} 杯咖啡
            </span>
          </div>
          <div className="text-[11px] text-[var(--nhp-muted)] mt-1 tabular-nums">
            历史累计已扣约 ¥{stats.cumulativeSpent.toLocaleString()}
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
        >
          <Plus className="w-3.5 h-3.5" /> 新增订阅项
        </button>
      </div>

      {/* Right Scrollable List */}
      <div className="sm:col-span-7 flex flex-col gap-1.5 min-h-0 overflow-y-auto nhp-scroll max-h-[210px]">
        {enriched.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--nhp-muted)]">
            暂无订阅项，点左侧添加你的会员/软件订阅
          </div>
        ) : (
          enriched.map(({ sub, meta }) => {
            const inactive = sub.paused || meta.expired;
            const urgent = !inactive && meta.daysLeft <= 5;
            return (
              <div
                key={sub.id}
                onClick={() => {
                  if (meta.expired) return;
                  updateData('subscriptions', (prev) =>
                    prev.map((s) => (s.id === sub.id ? { ...s, paused: !s.paused } : s))
                  );
                }}
                className={`nhp-tile rounded-xl px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-opacity ${
                  inactive ? 'opacity-55' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-xs font-semibold truncate ${
                        inactive ? 'line-through text-[var(--nhp-muted)]' : 'text-[var(--nhp-text)]'
                      }`}
                    >
                      {sub.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--nhp-card)] text-[var(--nhp-muted)] shrink-0">
                      {CYCLE_LABELS[meta.cycle]}
                    </span>
                    <span
                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 tabular-nums"
                      style={
                        meta.expired
                          ? { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                          : urgent
                            ? { background: 'var(--nhp-danger-soft)', color: 'var(--nhp-danger)' }
                            : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                      }
                    >
                      {meta.expired
                        ? '已到期'
                        : sub.paused
                          ? '已停用'
                          : meta.daysLeft === 0
                            ? '今日扣费'
                            : `${meta.daysLeft}天后`}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--nhp-muted)] mt-0.5 tabular-nums flex items-center gap-1.5">
                    <span>{meta.startDateStr} 起</span>
                    <span>·</span>
                    <span>
                      {sub.durationMonths
                        ? meta.expired
                          ? `共 ${sub.durationMonths} 个月已结束`
                          : `持续 ${sub.durationMonths} 月 (至 ${meta.endDateStr})`
                        : '长期自动续费'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <div className="text-xs font-bold tabular-nums text-[var(--nhp-text)]">
                      ¥{meta.cyclePrice}
                    </div>
                    {meta.cycle !== 'monthly' && (
                      <div className="text-[10px] tabular-nums text-[var(--nhp-muted)]">
                        ≈¥{meta.effectiveMonthly}/月
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(sub);
                    }}
                    className="w-6 h-6 rounded-lg bg-[var(--nhp-card)] inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer"
                    title="编辑订阅"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateData('subscriptions', (prev) => prev.filter((s) => s.id !== sub.id));
                    }}
                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-danger)] cursor-pointer"
                    title="删除订阅"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Subscription Modal */}
      {modalDraft &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
            onClick={() => setModalDraft(null)}
          >
            <form
              onSubmit={handleSave}
              onClick={(e) => e.stopPropagation()}
              className="nhp-modal w-full max-w-md rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--nhp-border)]">
                <h4 className="text-sm font-bold text-[var(--nhp-text)]">
                  {modalDraft.id ? '编辑订阅项' : '新增订阅项'}
                </h4>
                <button
                  type="button"
                  onClick={() => setModalDraft(null)}
                  className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)]">服务名称</span>
                  <input
                    autoFocus
                    type="text"
                    required
                    value={modalDraft.name}
                    onChange={(e) => setModalDraft({ ...modalDraft, name: e.target.value })}
                    placeholder="例如：iCloud+、B站大会员、ChatGPT Plus"
                    className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[var(--nhp-muted)]">收费周期</span>
                    <select
                      value={modalDraft.billingCycle}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          billingCycle: e.target.value as SubscriptionCycle,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none cursor-pointer"
                    >
                      <option value="monthly">按月收费</option>
                      <option value="quarterly">按季收费（3个月）</option>
                      <option value="semiannual">按半年收费（6个月）</option>
                      <option value="yearly">按年收费（12个月）</option>
                    </select>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--nhp-muted)]">
                      {CYCLE_LABELS[modalDraft.billingCycle]}实付金额 (¥)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      required
                      value={modalDraft.price}
                      onChange={(e) => setModalDraft({ ...modalDraft, price: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] tabular-nums outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--nhp-muted)] flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[var(--nhp-accent)]" /> 开始扣费日期
                  </span>
                  <input
                    type="date"
                    required
                    value={modalDraft.startDate}
                    onChange={(e) => setModalDraft({ ...modalDraft, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl nhp-tile text-[var(--nhp-text)] outline-none"
                  />
                </label>

                <div className="nhp-tile rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--nhp-text)]">持续时长设置</span>
                    <div className="inline-flex items-center gap-1 bg-[var(--nhp-card)] p-0.5 rounded-lg text-[11px]">
                      <button
                        type="button"
                        onClick={() => setModalDraft({ ...modalDraft, fixedDuration: false })}
                        className="px-2 py-0.5 rounded-md font-medium cursor-pointer"
                        style={
                          !modalDraft.fixedDuration
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { color: 'var(--nhp-muted)' }
                        }
                      >
                        长期续费
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalDraft({ ...modalDraft, fixedDuration: true })}
                        className="px-2 py-0.5 rounded-md font-medium cursor-pointer"
                        style={
                          modalDraft.fixedDuration
                            ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                            : { color: 'var(--nhp-muted)' }
                        }
                      >
                        固定月数
                      </button>
                    </div>
                  </div>

                  {modalDraft.fixedDuration && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[1, 3, 6, 12, 24].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setModalDraft({ ...modalDraft, durationMonths: String(m) })
                          }
                          className="px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                          style={
                            modalDraft.durationMonths === String(m)
                              ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                              : { background: 'var(--nhp-card)', color: 'var(--nhp-text)' }
                          }
                        >
                          {m}个月
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={modalDraft.durationMonths}
                        onChange={(e) =>
                          setModalDraft({ ...modalDraft, durationMonths: e.target.value })
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[var(--nhp-text)] tabular-nums outline-none"
                      />
                      <span className="text-[11px] text-[var(--nhp-muted)]">月后到期</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--nhp-border)]">
                  <button
                    type="button"
                    onClick={() => setModalDraft(null)}
                    className="px-3 py-1.5 rounded-xl nhp-tile text-[var(--nhp-muted)] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl font-semibold cursor-pointer"
                    style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                  >
                    保存订阅
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
