import { createAvatar } from '@dicebear/core';
import { icons } from '@dicebear/collection';
import type { AgentFile, AuditRecord, TemplateCard } from '../../shared/api';
import { agentIconOptions } from '../../shared/agentVisuals';
import {
  actionTone,
  agentSummary,
  classNames,
  formatEventAge,
  modeTone,
  statusTone,
  toneClasses,
} from './formatters';

export function AgentAvatar(props: {
  agent: Pick<AgentFile, 'icon' | 'name' | 'category'>;
  className?: string;
  sizeClassName?: string;
}) {
  const svg = createAvatar(icons, agentIconOptions(props.agent)).toString();

  return (
    <div
      className={classNames(
        'agent-avatar grid place-items-center overflow-hidden rounded-[12px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)]',
        props.sizeClassName ?? 'h-16 w-16',
        props.className
      )}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function OnboardingIllustration() {
  return (
    <svg viewBox="0 0 520 320" className="h-full w-full" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="panel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF6EA" />
          <stop offset="100%" stopColor="#F6EFE5" />
        </linearGradient>
        <linearGradient id="accentA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E8792A" />
          <stop offset="100%" stopColor="#EEA242" />
        </linearGradient>
        <linearGradient id="accentB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#71B6F5" />
          <stop offset="100%" stopColor="#4E85E8" />
        </linearGradient>
        <linearGradient id="accentC" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#B784F8" />
          <stop offset="100%" stopColor="#D46FE1" />
        </linearGradient>
      </defs>
      <rect x="16" y="20" width="488" height="280" rx="34" fill="url(#panel)" />
      <rect x="36" y="40" width="108" height="240" rx="26" fill="#FFFFFF" />
      <rect x="56" y="66" width="68" height="12" rx="6" fill="#E7DDD0" />
      <rect x="56" y="96" width="68" height="40" rx="18" fill="#F7F2E8" />
      <rect x="56" y="148" width="68" height="40" rx="18" fill="#F7F2E8" />
      <rect x="56" y="200" width="68" height="40" rx="18" fill="#F7F2E8" />
      <rect x="166" y="40" width="182" height="170" rx="28" fill="#FFFFFF" />
      <circle cx="208" cy="96" r="26" fill="url(#accentA)" opacity=".18" />
      <rect x="188" y="148" width="124" height="14" rx="7" fill="#E7DDD0" />
      <rect x="188" y="172" width="92" height="12" rx="6" fill="#F1E8DC" />
      <rect x="166" y="228" width="182" height="52" rx="26" fill="#FFFFFF" />
      <rect x="184" y="246" width="72" height="12" rx="6" fill="#E7DDD0" />
      <rect x="366" y="40" width="118" height="240" rx="28" fill="#FFFFFF" />
      <rect x="388" y="66" width="74" height="74" rx="26" fill="#F4F9EF" />
      <circle cx="425" cy="103" r="20" fill="url(#accentB)" opacity=".18" />
      <rect x="388" y="156" width="74" height="34" rx="17" fill="#F7F2E8" />
      <rect x="388" y="200" width="74" height="34" rx="17" fill="#F7F2E8" />
      <circle cx="168" cy="24" r="24" fill="url(#accentC)" opacity=".14" />
      <circle cx="466" cy="272" r="26" fill="url(#accentA)" opacity=".12" />
    </svg>
  );
}

export function ToggleRow(props: {
  label: string;
  detail: string;
  enabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded border border-stone-200 bg-white px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-stone-900">{props.label}</p>
        <p className="mt-1 text-xs leading-5 text-stone-500">{props.detail}</p>
      </div>
      <Switch enabled={props.enabled} onChange={props.onChange} />
    </div>
  );
}

export function Switch(props: {
  enabled: boolean;
  onChange: (next: boolean) => void;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}) {
  const small = props.size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.enabled}
      aria-label={props.ariaLabel}
      onClick={() => props.onChange(!props.enabled)}
      className={classNames(
        'relative inline-flex shrink-0 items-center rounded-full transition-colors',
        small ? 'h-5 w-9' : 'h-6 w-11',
        props.enabled
          ? 'bg-[#cf8f3e]'
          : 'bg-[rgba(255,255,255,0.12)] hover:bg-[rgba(255,255,255,0.18)]'
      )}
    >
      <span
        className={classNames(
          'pointer-events-none inline-block rounded-full bg-white shadow-md transition-transform',
          small ? 'h-4 w-4' : 'h-5 w-5',
          props.enabled
            ? small
              ? 'translate-x-[18px]'
              : 'translate-x-[22px]'
            : 'translate-x-[2px]'
        )}
      />
    </button>
  );
}

export function MetricCard(props: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded border border-stone-200 bg-white px-5 py-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-400">
        {props.label}
      </p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-stone-950">
        {props.value}
      </p>
      <p className="mt-2 text-sm text-stone-500">{props.detail}</p>
    </div>
  );
}

export function QueueLane(props: {
  title: string;
  items: AuditRecord[];
  onSelect: (item: AuditRecord) => void;
}) {
  return (
    <section className="rounded border border-stone-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-stone-900">{props.title}</h4>
          <p className="mt-1 text-xs text-stone-500">
            {props.items.length} items in this lane.
          </p>
        </div>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
          {props.items.length}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {props.items.length ? (
          props.items.map((item) => (
            <button
              key={item.id}
              onClick={() => props.onSelect(item)}
              className="w-full rounded border border-stone-200 bg-stone-50 px-4 py-3 text-left transition hover:border-stone-300 hover:bg-white"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-stone-900">{item.agentName}</span>
                  <span
                    className={classNames(
                      'rounded-full px-2 py-1 text-[11px] font-medium',
                      actionTone(item.action)
                    )}
                  >
                    {item.action}
                  </span>
                </div>
                <span className="text-xs text-stone-400">
                  {formatEventAge(item.createdAt)}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-stone-600">{item.reason}</p>
              <p className="mt-2 text-[11px] font-medium text-stone-400">
                {item.actionApplied ? 'Applied live' : 'Review-only signal'}
              </p>
            </button>
          ))
        ) : (
          <div className="rounded border border-dashed border-stone-200 bg-stone-50 px-4 py-5 text-sm text-stone-500">
            No items here.
          </div>
        )}
      </div>
    </section>
  );
}

export function AgentCard(props: {
  agent: AgentFile | TemplateCard;
  selected?: boolean;
  ctaLabel: string;
  ctaTone?: 'primary' | 'ghost';
  onPrimary: () => void;
  onSecondary?: () => void;
  secondaryLabel?: string;
  onTertiary?: () => void;
  tertiaryLabel?: string;
}) {
  return (
    <article
      className={classNames(
        'rounded border p-5 transition',
        props.selected ? 'border-stone-900 bg-stone-950 text-white' : 'border-stone-200 bg-white'
      )}
    >
      <AgentAvatar
        agent={props.agent}
        sizeClassName="h-[72px] w-[72px]"
        className={props.selected ? 'bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' : ''}
      />
      <div className="mt-5 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[1.45rem] font-semibold tracking-tight">
            {props.agent.name}
          </h3>
          <p
            className={classNames(
              'mt-3 max-w-[28ch] text-sm leading-7',
              props.selected ? 'text-white/72' : 'text-stone-600'
            )}
          >
            {agentSummary(props.agent)}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span
          className={classNames(
            'rounded-full px-2.5 py-1 text-[11px] font-medium',
            props.selected ? 'bg-white/12 text-white' : toneClasses(props.agent.category)
          )}
        >
          {props.agent.category}
        </span>
        {'status' in props.agent ? (
          <span
            className={classNames(
              'rounded-full px-2.5 py-1 text-[11px] font-medium',
              props.selected ? 'bg-white/12 text-white' : statusTone(props.agent.status)
            )}
          >
            {props.agent.status === 'ACTIVE' ? 'Active' : 'Paused'}
          </span>
        ) : null}
        {'mode' in props.agent ? (
          <span
            className={classNames(
              'rounded-full px-2.5 py-1 text-[11px] font-medium',
              props.selected ? 'bg-white/12 text-white' : modeTone(props.agent.mode)
            )}
          >
            {props.agent.mode === 'ENFORCE' ? 'Live actions' : 'Review only'}
          </span>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          onClick={props.onPrimary}
          className={classNames(
            'rounded px-4 py-2 text-sm font-medium transition active:scale-95',
            props.ctaTone === 'ghost'
              ? props.selected
                ? 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                : 'border border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
              : props.selected
                ? 'bg-white text-stone-950 hover:bg-stone-100'
                : 'bg-stone-950 text-white hover:bg-stone-800'
          )}
        >
          {props.ctaLabel}
        </button>
        {props.onSecondary && props.secondaryLabel ? (
          <button
            onClick={props.onSecondary}
            className={classNames(
              'rounded border px-4 py-2 text-sm font-medium transition active:scale-95',
              props.selected
                ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            )}
          >
            {props.secondaryLabel}
          </button>
        ) : null}
        {props.onTertiary && props.tertiaryLabel ? (
          <button
            onClick={props.onTertiary}
            className={classNames(
              'rounded border px-4 py-2 text-sm font-medium transition active:scale-95',
              props.selected
                ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            )}
          >
            {props.tertiaryLabel}
          </button>
        ) : null}
      </div>
    </article>
  );
}
