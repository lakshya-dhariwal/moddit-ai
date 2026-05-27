import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AgentFile, AuditRecord, DiagnosticsResponse } from '../shared/api';
import { AgentAvatar, Switch } from './studio/components';
import { examples, filters, navItems, } from './studio/config';
import {
  actionTone,
  classNames,
  decisionTone,
  formatEventAge,
  formatRelativeTime,
  modeTone,
  statusTone,
  toneClasses,
} from './studio/formatters';
import { fetchDiagnostics, fetchLlmSettings, fetchRuntimeHealth, saveLlmSettings } from './studio/api';
import { useStudioController } from './studio/useStudioController';

type StudioTabId = 'overview' | 'runtime' | 'examples' | 'sample';
type AgentStatusFilter = 'all' | 'on' | 'off' | 'review' | 'live';
type ActionFilter = 'all' | 'act-now' | 'review-next' | 'applied' | 'queued';

function renderMarkdownPreview(markdown: string): ReactNode[] {
  const lines = markdown.split('\n');
  const nodes: ReactNode[] = [];
  let listItems: string[] = [];
  let paragraph: string[] = [];

  function flushList() {
    if (!listItems.length) return;
    nodes.push(
      <ul key={`list-${nodes.length}`} className="space-y-2 pl-5 text-sm leading-6 text-[#d4cfc6] list-disc">
        {listItems.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>
    );
    listItems = [];
  }

  function flushParagraph() {
    if (!paragraph.length) return;
    nodes.push(
      <p key={`p-${nodes.length}`} className="text-sm leading-7 text-[#d4cfc6]">
        {paragraph.join(' ')}
      </p>
    );
    paragraph = [];
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    if (line.startsWith('# ')) {
      flushParagraph();
      flushList();
      nodes.push(
        <h4 key={`h1-${nodes.length}`} className="pt-2 text-base font-semibold tracking-tight text-[#f0ece4]">
          {line.slice(2)}
        </h4>
      );
      continue;
    }

    if (line.startsWith('## ')) {
      flushParagraph();
      flushList();
      nodes.push(
        <h5 key={`h2-${nodes.length}`} className="pt-2 text-sm font-semibold uppercase tracking-[0.18em] text-stone-400">
          {line.slice(3)}
        </h5>
      );
      continue;
    }

    if (line.startsWith('- ')) {
      flushParagraph();
      listItems.push(line.slice(2));
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return nodes;
}

function sectionCopy(view: ReturnType<typeof useStudioController>['view']) {
  switch (view) {
    case 'studio':
      return {
        title: 'Agent Studio',
        detail:
          'Prompt first, inspect the config, then publish only when the agent looks trustworthy.',
      };
    case 'templates':
      return {
        title: 'Template Library',
        detail:
          'Compact starter agents for moderation and community engagement, all editable in Studio.',
      };
    case 'my-agents':
      return {
        title: 'My Agents',
        detail: 'A concise list with configure, test, and on or off control.',
      };
    case 'actions':
      return {
        title: 'Agent Actions',
        detail: 'Live moderation trail with lane, source content, and agent reasoning.',
      };
    default:
      return {
        title: 'Settings',
        detail: 'Runtime visibility for the installed Devvit app.',
      };
  }
}

function EmptyState(props: {
  title: string;
  detail: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={classNames(
        'grid place-items-center border border-dashed border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-6 text-center',
        props.compact ? 'min-h-[132px] py-6' : 'h-full min-h-[240px] py-8'
      )}
    >
      <div className="max-w-[52ch]">
        <h3 className="text-base font-semibold tracking-tight text-stone-100">{props.title}</h3>
        <p className="mt-2 text-sm leading-6 text-stone-400">{props.detail}</p>
        {props.actionLabel && props.onAction ? (
          <button
            onClick={props.onAction}
            className="mt-5 border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.06)] px-4 py-2 text-sm font-medium text-stone-100 transition hover:bg-[rgba(255,255,255,0.1)]"
          >
            {props.actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function SectionLabel(props: { eyebrow: string; title: string; detail?: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-stone-500">
        {props.eyebrow}
      </p>
      <h3 className="mt-2 text-[1.12rem] font-semibold tracking-tight text-stone-100">
        {props.title}
      </h3>
      {props.detail ? <p className="mt-1 text-sm text-stone-400">{props.detail}</p> : null}
    </div>
  );
}

function FieldLabel(props: { label: string; detail?: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
        {props.label}
      </p>
      {props.detail ? (
        <p className="mt-1 text-xs leading-5 text-stone-500">{props.detail}</p>
      ) : null}
    </div>
  );
}

function SoftBadge(props: { tone?: string; children: ReactNode }) {
  return (
    <span
      className={classNames(
        'rounded-full px-2.5 py-1 text-[11px] font-medium',
        props.tone ?? 'bg-[rgba(255,255,255,0.08)] text-stone-300'
      )}
    >
      {props.children}
    </span>
  );
}

function SignalList(props: {
  label: string;
  tone: 'danger' | 'success';
  items: string[];
  compact?: boolean;
}) {
  const toneClass =
    props.tone === 'danger'
      ? 'border-[rgba(196,92,85,0.18)] bg-[rgba(196,92,85,0.06)] text-[#d8b1ac]'
      : 'border-[rgba(76,175,106,0.18)] bg-[rgba(76,175,106,0.06)] text-[#b8d5c0]';
  const dotClass =
    props.tone === 'danger' ? 'bg-[#c45c55]' : 'bg-[#4caf6a]';

  return (
    <div className={classNames('border px-3 py-3', toneClass)}>
      <FieldLabel label={props.label} />
      <div className={classNames('mt-2 grid gap-2 text-sm leading-6', props.compact ? 'gap-1.5' : '')}>
        {props.items.map((item) => (
          <div key={item} className="grid grid-cols-[8px_minmax(0,1fr)] items-start gap-3">
            <span className={classNames('mt-2 h-1.5 w-1.5 rounded-full', dotClass)} />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FactGrid(props: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <div className="grid gap-px border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.08)]">
      {props.items.map((item) => (
        <div
          key={String(item.label)}
          className="flex items-center justify-between gap-3 bg-[rgba(255,255,255,0.02)] px-3 py-2.5 text-sm"
        >
          <span className="text-[#9b9590]">{item.label}</span>
          <span className="text-[#f0ece4]">{item.value}</span>
        </div>
      ))}
    </div>
  );
}

function CompactStatStrip(props: {
  items: Array<{ label: string; value: ReactNode }>;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] px-4 py-3 lg:px-5">
      <div className="flex flex-wrap gap-2.5">
        {props.items.map((item) => (
          <div
            key={String(item.label)}
            className="rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1.5 text-xs"
          >
            <span className="text-stone-500">{item.label}</span>
            <span className="ml-2 font-medium text-[#f0ece4]">{item.value}</span>
          </div>
        ))}
      </div>
      {props.actions ? <div className="flex flex-wrap gap-2">{props.actions}</div> : null}
    </div>
  );
}


function TemplateCard(props: { template: AgentFile; onClick: () => void; selected?: boolean }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={props.onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          props.onClick();
        }
      }}
      className={classNames(
        'group flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition',
        props.selected
          ? 'border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.08)]'
          : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)]'
      )}
    >
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <AgentAvatar agent={props.template} sizeClassName="h-8 w-8 shrink-0" />
          <p className="truncate text-[15px] font-semibold text-stone-100">{props.template.name}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          <SoftBadge tone={toneClasses(props.template.category)}>
            {props.template.category}
          </SoftBadge>
        </div>
      </div>
      <div className="mt-1 w-full min-w-0">
        <p className="line-clamp-2 text-sm leading-relaxed text-stone-400">{props.template.description}</p>
      </div>
      <div className="mt-auto pt-2">
        <span className="text-[11px] font-medium text-stone-500">
          {props.template.examples.flag.length + props.template.examples.allow.length} examples
        </span>
      </div>
    </div>
  );
}

function AgentCard(props: {
  agent: AgentFile;
  onClick: () => void;
  selected?: boolean;
  onToggle: (event: React.MouseEvent | React.KeyboardEvent) => void;
}) {
  const isActive = props.agent.status === 'ACTIVE';
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={props.onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          props.onClick();
        }
      }}
      className={classNames(
        'group flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition',
        props.selected
          ? 'border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.08)]'
          : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)]'
      )}
    >
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <AgentAvatar agent={props.agent} sizeClassName="h-8 w-8 shrink-0" />
          <p className="truncate text-[15px] font-semibold text-stone-100">{props.agent.name}</p>
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            props.onToggle(e);
          }}
          onKeyDown={(e) => {
             if (e.key === ' ' || e.key === 'Enter') {
               e.preventDefault(); e.stopPropagation(); props.onToggle(e);
             }
          }}
          className="shrink-0"
        >
          <Switch enabled={isActive} onChange={() => {}} />
        </div>
      </div>
      <div className="mt-1 w-full min-w-0">
        <p className="line-clamp-2 text-sm leading-relaxed text-stone-400">{props.agent.description || 'No description'}</p>
      </div>
      <div className="mt-auto flex w-full flex-wrap gap-2 pt-2">
        <SoftBadge tone={toneClasses(props.agent.category)}>
          {props.agent.category}
        </SoftBadge>
        <SoftBadge tone={modeTone(props.agent.mode)}>
          {props.agent.mode === 'ENFORCE' ? 'Live' : 'Review'}
        </SoftBadge>
      </div>
    </div>
  );
}

function RightSheet(props: {
  open: boolean;
  title: string;
  subtitle: string | undefined;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  if (!props.open) return null;

  return (
    <div className="absolute inset-y-0 right-0 z-30 w-full border-l border-[rgba(255,255,255,0.08)] bg-[#171717] shadow-[-24px_0_80px_rgba(0,0,0,0.48)] xl:w-[min(52%,760px)]">
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[rgba(255,255,255,0.08)] px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="text-[1.15rem] font-semibold tracking-tight text-[#f0ece4]">
              {props.title}
            </h3>
            {props.subtitle ? (
              <p className="mt-1 text-sm leading-6 text-[#9b9590]">{props.subtitle}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {props.actions}
            <button
              onClick={props.onClose}
              className="grid h-8 w-8 place-items-center rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
              aria-label="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
        </div>
        <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-5">{props.children}</div>
      </div>
    </div>
  );
}

function ActionTrailList(props: {
  items: AuditRecord[];
  onSelect: (item: AuditRecord) => void;
  emptyTitle: string;
  emptyDetail: string;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!props.items.length) {
    return <EmptyState title={props.emptyTitle} detail={props.emptyDetail} />;
  }

  return (
    <div className="divide-y divide-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)]">
      {props.items.map((item) => {
        const expanded = expandedId === item.id;
        const contentTitle = item.title || (item.entityType === 'comment' ? 'Comment' : 'Post');
        const previewText = item.contentPreview || 'No source preview available.';
        return (
          <div key={item.id} className="px-4 py-4">
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SoftBadge tone={actionTone(item.action)}>{item.action}</SoftBadge>
                  <SoftBadge>
                    {item.lane === 'ACT_NOW'
                      ? 'Act now'
                      : item.lane === 'REVIEW_NEXT'
                        ? 'Review next'
                        : 'Clear or watch'}
                  </SoftBadge>
                  <SoftBadge tone={modeTone(item.mode)}>
                    {item.actionApplied ? 'Applied live' : 'Review only'}
                  </SoftBadge>
                  <span className="text-[11px] uppercase tracking-[0.14em] text-stone-500">
                    {item.entityType} · {formatEventAge(item.createdAt)} · {item.confidence}%
                  </span>
                </div>
                <div className="mt-3 grid gap-2.5">
                  <p className="text-[15px] font-semibold leading-6 text-stone-100">
                    {item.reason}
                  </p>
                  <div className="grid gap-1 border-l-2 border-[rgba(255,255,255,0.12)] pl-3">
                    <p className="truncate text-xs font-medium uppercase tracking-[0.14em] text-stone-500">
                      {contentTitle}
                    </p>
                    <p className="text-sm leading-6 text-stone-300">
                      {previewText}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] uppercase tracking-[0.14em] text-stone-500">By</span>
                    <SoftBadge tone={toneClasses(item.agentCategory ?? 'Custom')}>
                      {item.agentName}
                    </SoftBadge>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {item.targetUrl ? (
                  <a
                    href={item.targetUrl}
                    className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                  >
                    Open
                  </a>
                ) : null}
                <button
                  onClick={() => setExpandedId(expanded ? null : item.id)}
                  className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                >
                  {expanded ? 'Hide reason' : 'Show reason'}
                </button>
              </div>
            </div>
            {expanded ? (
              <div className="mt-3 grid gap-3 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                <div className="grid gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                    Source content
                  </p>
                  <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-3 py-3 text-sm leading-6 text-stone-300">
                    {previewText}
                  </div>
                </div>
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                      Agent reason
                    </p>
                    <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-3 py-3 text-sm leading-6 text-stone-300">
                      {item.reason}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="text-stone-500">
                      Confidence {item.confidence}%{item.entityId ? ` · ${item.entityId}` : ''}
                    </span>
                    <button
                      onClick={() => props.onSelect(item)}
                      className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                    >
                      Open in Studio
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function StudioPromptBar(props: {
  promptInput: string;
  onPromptChange: (value: string) => void;
  onSubmit: () => void;
  generating: boolean;
  templates: AgentFile[];
  onTemplateSelect: (templateId: string) => void;
}) {
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);

  return (
    <div className="flex h-full min-h-0 flex-col justify-end">
      <div className="relative grid min-h-[144px] grid-rows-[auto_1fr] border-t border-[rgba(255,255,255,0.08)] bg-[rgba(24,24,24,0.98)] shadow-[0_-18px_60px_rgba(0,0,0,0.24)]">
        <div className="border-b border-[rgba(255,255,255,0.08)] px-4 py-2.5 flex items-center justify-between min-h-[44px]">
          <span className="text-[11px] font-medium text-stone-400">Prompt a custom agent or pick a template</span>
          {props.generating && (
            <span className="text-[11px] font-medium text-[#4caf6a] animate-pulse flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4caf6a]"></span>
              Updating agent...
            </span>
          )}
        </div>
        <div className="grid min-h-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <div className="relative shrink-0">
            <button
              onClick={() => setTemplateMenuOpen((value) => !value)}
              className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.06)] px-3 py-2 text-sm font-medium text-stone-200 transition hover:bg-[rgba(255,255,255,0.1)]"
            >
              + Templates
            </button>
            {templateMenuOpen ? (
              <div className="absolute bottom-[calc(100%+10px)] left-0 z-30 w-[280px] border border-[rgba(255,255,255,0.08)] bg-[#1f1f1f] shadow-[0_14px_50px_rgba(0,0,0,0.28)]">
                <div className="max-h-[260px] overflow-y-auto p-2">
                  {props.templates.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => {
                        props.onTemplateSelect(template.id);
                        setTemplateMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-[rgba(255,255,255,0.06)]"
                    >
                      <AgentAvatar agent={template} sizeClassName="h-9 w-9" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-stone-100">
                          {template.name}
                        </p>
                        <p className="truncate text-xs text-stone-500">{template.category}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <textarea
            value={props.promptInput}
            onChange={(event) => props.onPromptChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                props.onSubmit();
              }
            }}
            placeholder="Prompt the agent. Example: no crypto shills, ignore neutral education, alert mods on Telegram funnels."
            className="min-h-[56px] max-h-[72px] flex-1 self-center resize-none border-0 bg-transparent px-1 py-2 text-sm leading-6 text-stone-100 outline-none placeholder:text-stone-500"
          />

          <button
            onClick={props.onSubmit}
            disabled={props.generating || !props.promptInput.trim()}
            className="shrink-0 rounded-xl bg-[#cf8f3e] px-4 py-2.5 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050] disabled:opacity-50"
          >
            {props.generating ? 'Updating...' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StudioApp() {
  const {
    activeAgentCount,
    aiConfigured,
    aiProvider,
    audit,
    capabilityMeta,
    categoryFilter,
    clearAllSavedAgents,
    clearAuditTrail,
    createBlankAgent,
    createFromTemplate,
    deleteCurrentAgent,
    draft,
    filteredAgents,
    filteredTemplates,
    focusAuditItem,
    generatingAgent,
    generateCustomAgent,
    liveActionAgentCount,
    loadingBootstrap,
    loadBootstrap,
    modelName,
    toastMessage,
    openStudioWithAgent,
    pauseAllLiveAgents,
    previewInstructions,
    promptInput,
    publishDraft,
    refineDraft,
    runTest,
    runningTest,
    saveAgent,
    saving,
    search,
    selectedAgentId,
    setSelectedAgentId,
    setCategoryFilter,
    setPreviewInstructions,
    setPromptInput,
    setSearch,
    setTestKind,
    setTestScope,
    setTestText,
    setView,
    studioPostUrl,
    subredditName,
    templates,
    testDecisions,
    testOutput,
    testText,
    toggleAgentStatus,
    totalQueueCount,
    updateDraft,
    updateExamples,
    updateFailsafeKeywords,
    username,
    view,
  } = useStudioController();

  const [studioTab, setStudioTab] = useState<StudioTabId>('overview');
  const [agentStatusFilter, setAgentStatusFilter] = useState<AgentStatusFilter>('all');
  const [instructionPreviewMode, setInstructionPreviewMode] = useState<'preview' | 'edit'>('preview');
  const [templatePreviewId, setTemplatePreviewId] = useState<string | null>(null);
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [agentSheetOpen, setAgentSheetOpen] = useState(false);
  const [llmProvider, setLlmProvider] = useState<'gemini' | 'openai'>('openai');
  const [llmBaseUrl, setLlmBaseUrl] = useState('');
  const [llmModelName, setLlmModelName] = useState('');
  const [llmApiKey, setLlmApiKey] = useState('');
  const [llmConfigured, setLlmConfigured] = useState(false);
  const [savingLlmSettings, setSavingLlmSettings] = useState(false);
  const [runtimeHealth, setRuntimeHealth] = useState<{
    ok: boolean;
    detail: string;
    checkedAt: number;
  } | null>(null);
  const [checkingRuntimeHealth, setCheckingRuntimeHealth] = useState(false);
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const section = sectionCopy(view);
  const flagExamplesText = draft?.examples.flag.join('\n') ?? '';
  const allowExamplesText = draft?.examples.allow.join('\n') ?? '';
  const failsafeKeywordsText = draft?.failsafeKeywords.join('\n') ?? '';

  const templatePreview =
    filteredTemplates.find((item) => item.id === templatePreviewId) ?? filteredTemplates[0] ?? null;
  const selectedAgent =
    filteredAgents.find((item) => item.id === selectedAgentId) ?? filteredAgents[0] ?? null;
  const visibleAgents = useMemo(() => {
    return filteredAgents.filter((agent) => {
      switch (agentStatusFilter) {
        case 'on':
          return agent.status === 'ACTIVE';
        case 'off':
          return agent.status !== 'ACTIVE';
        case 'review':
          return agent.mode === 'ASSIST';
        case 'live':
          return agent.mode === 'ENFORCE';
        default:
          return true;
      }
    });
  }, [agentStatusFilter, filteredAgents]);

  const visibleAudit = useMemo(() => {
    const query = search.trim().toLowerCase();
    return audit.filter((item) => {
      let matchesFilter = true;
      switch (actionFilter) {
        case 'act-now':
          matchesFilter = item.lane === 'ACT_NOW';
          break;
        case 'review-next':
          matchesFilter = item.lane === 'REVIEW_NEXT';
          break;
        case 'applied':
          matchesFilter = item.actionApplied;
          break;
        case 'queued':
          matchesFilter = !item.actionApplied;
          break;
      }
      
      const haystack = `${item.agentName} ${item.agentCategory ?? ''} ${item.action} ${item.reason} ${item.title ?? ''} ${item.contentPreview ?? ''}`.toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      
      return matchesFilter && matchesSearch;
    });
  }, [actionFilter, audit, search]);

  useEffect(() => {
    void fetchLlmSettings().then((data) => {
      setLlmProvider(data.provider);
      setLlmBaseUrl(data.baseUrl);
      setLlmModelName(data.modelName);
      setLlmConfigured(data.apiKeyConfigured);
    });
  }, []);

  async function checkRuntimeHealth() {
    setCheckingRuntimeHealth(true);
    const data = await fetchRuntimeHealth();
    setCheckingRuntimeHealth(false);
    setRuntimeHealth({
      ok: data.ok,
      detail: data.detail,
      checkedAt: data.checkedAt,
    });
  }

  const [diagnostics, setDiagnostics] = useState<DiagnosticsResponse | null>(null);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  async function loadDiagnostics() {
    setLoadingDiagnostics(true);
    try {
      const data = await fetchDiagnostics();
      setDiagnostics(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDiagnostics(false);
    }
  }

  useEffect(() => {
    if (view === 'settings' && !diagnostics && !loadingDiagnostics) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadDiagnostics();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);



  const enabledToolBadges = useMemo(() => {
    if (!draft) return [];
    return capabilityMeta
      .filter((item) => draft.capabilities[item.key])
      .map((item) => item.label);
  }, [capabilityMeta, draft]);

  function submitStudioPrompt() {
    if (!promptInput.trim()) return;
    if (draft) {
      void refineDraft(promptInput);
      return;
    }
    void generateCustomAgent(promptInput);
  }

  async function submitLlmSettings() {
    setSavingLlmSettings(true);
    const data = await saveLlmSettings({
      provider: llmProvider,
      baseUrl: llmBaseUrl,
      modelName: llmModelName,
      apiKey: llmApiKey,
    });
    setSavingLlmSettings(false);
    setLlmConfigured(data.apiKeyConfigured);
    setLlmApiKey('');
    void loadBootstrap(selectedAgentId);
  }

  return (
    <div className="h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(116,116,116,0.12),rgba(27,27,27,0.96)_30%,rgba(16,16,16,1)_100%)] text-stone-100 antialiased">
      <div className="flex h-full min-h-0">
        <aside className="hidden h-full w-[212px] shrink-0 border-r border-[rgba(255,255,255,0.08)] bg-[rgba(20,20,20,0.92)] lg:flex lg:flex-col">
          <div className="px-4 py-4">
            <div className="flex items-center gap-2.5">
              <div className="grid h-8 w-8 place-items-center overflow-hidden rounded-xl bg-transparent">
                <img src="/moddit_logo.png" alt="Moddit AI" className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-stone-100">Moddit AI</p>
                <p className="truncate text-[11px] text-stone-500">r/{subredditName}</p>
              </div>
            </div>
          </div>

          <nav className="px-2">
            <div className="space-y-0.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={classNames(
                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition',
                    view === item.id
                      ? 'bg-[rgba(207,143,62,0.14)] text-[#f0ece4]'
                      : 'text-stone-400 hover:bg-[rgba(255,255,255,0.04)] hover:text-stone-100'
                  )}
                >
                  <span className="text-sm font-medium">{item.label}</span>
                  {item.id === 'actions' && totalQueueCount > 0 ? (
                    <span className="rounded-full bg-[rgba(255,255,255,0.08)] px-2 py-0.5 text-[10px] font-semibold text-stone-300">
                      {totalQueueCount}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </nav>

          <div className="mt-auto px-3 py-3">
            <button
              onClick={() => void createBlankAgent()}
              className="w-full rounded-xl bg-[#cf8f3e] px-3 py-2 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050]"
            >
              + New draft
            </button>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] text-stone-500">
              <SoftBadge>{activeAgentCount} on</SoftBadge>
              <SoftBadge>{liveActionAgentCount} live</SoftBadge>
              <SoftBadge
                tone={
                  aiConfigured
                    ? 'bg-emerald-500/14 text-emerald-300'
                    : 'bg-amber-500/14 text-amber-300'
                }
              >
                {aiConfigured ? aiProvider : 'fallback'}
              </SoftBadge>
            </div>
            {studioPostUrl ? (
              <a
                href={studioPostUrl}
                className="mt-3 block truncate text-[11px] text-stone-500 underline-offset-2 hover:text-stone-300 hover:underline"
              >
                Open studio post →
              </a>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-[rgba(255,255,255,0.08)] bg-[rgba(18,18,18,0.9)] px-3 py-3 lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-100">Moddit AI · r/{subredditName}</p>
                <p className="truncate text-xs text-stone-500">{username}</p>
              </div>
              <SoftBadge>{activeAgentCount} active</SoftBadge>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={classNames(
                    'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition',
                    view === item.id
                      ? 'bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                      : 'border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-stone-400'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          {view !== 'studio' ? (
          <header className="border-b border-[rgba(255,255,255,0.08)] bg-[rgba(18,18,18,0.78)] px-4 py-4 backdrop-blur-sm lg:px-7">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <h2 className="text-[1.55rem] font-semibold tracking-tight text-stone-100">
                  {section.title}
                </h2>
                <p className="mt-1 max-w-[64ch] text-sm text-stone-400">{section.detail}</p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex items-center gap-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2">
                  <span className="text-stone-400">⌕</span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={view === 'templates' ? 'Search templates...' : 'Search agents...'}
                    className="w-full min-w-[180px] border-0 bg-transparent text-sm text-stone-200 outline-none placeholder:text-stone-500"
                  />
                </div>
                <button
                  onClick={() => void loadBootstrap(selectedAgentId)}
                  className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-4 py-2 text-sm font-medium text-stone-300 transition hover:border-[rgba(207,143,62,0.18)] hover:bg-[rgba(207,143,62,0.08)] hover:text-[#f0ece4]"
                >
                  Refresh
                </button>
              </div>
            </div>

            {(view === 'templates' || view === 'my-agents') && (
              <div className="mt-4 flex flex-wrap gap-2">
                {filters.map((item) => (
                  <button
                    key={item}
                    onClick={() => setCategoryFilter(item)}
                    className={classNames(
                      'rounded-full px-3 py-1.5 text-xs font-medium transition',
                      categoryFilter === item
                        ? 'bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                        : 'border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-stone-400 hover:bg-[rgba(255,255,255,0.06)] hover:text-stone-100'
                    )}
                  >
                    {item}
                  </button>
                ))}
                {view === 'my-agents' &&
                  (
                    [
                      ['all', 'All states'],
                      ['on', 'On'],
                      ['off', 'Off'],
                      ['review', 'Review only'],
                      ['live', 'Live actions'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setAgentStatusFilter(id)}
                      className={classNames(
                        'rounded-full px-3 py-1.5 text-xs font-medium transition',
                        agentStatusFilter === id
                          ? 'bg-[rgba(90,155,207,0.16)] text-[#d9e9ff]'
                          : 'border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-stone-400 hover:bg-[rgba(255,255,255,0.06)] hover:text-stone-100'
                      )}
                    >
                      {label}
                    </button>
                  ))}
              </div>
            )}
          </header>
          ) : null}

          <main
            className="relative min-h-0 flex-1 overflow-hidden px-0 py-0"
          >
            {view === 'studio' ? (
              <div className="grid h-full min-h-0 [grid-template-rows:minmax(0,1fr)_166px] md:[grid-template-rows:minmax(0,1fr)_144px]">
                {draft ? (
                  <div className="grid min-h-0">
                    <section className="relative flex min-h-0 flex-col bg-[rgba(20,20,20,0.98)]">
                      <div className="border-b border-[rgba(255,255,255,0.08)] px-5 py-3.5">
                        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                          <div className="flex min-w-0 items-start gap-3">
                            <AgentAvatar agent={draft} sizeClassName="h-11 w-11" />
                            <div className="min-w-0">
                              <h2 className="truncate text-[1.32rem] font-semibold tracking-tight text-[#f0ece4]">
                                {draft.name}
                              </h2>
                              <p className="mt-1 max-w-[78ch] text-sm leading-6 text-[#9b9590]">
                                {draft.description}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              onClick={() => setPreviewInstructions(true)}
                              className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                            >
                              ☰ Show file
                            </button>
                            <button
                              onClick={() => void saveAgent()}
                              disabled={saving}
                              className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)] disabled:opacity-60"
                            >
                              ↓ Save
                            </button>
                            <button
                              onClick={() => {
                                setStudioTab('sample');
                                void runTest();
                              }}
                              disabled={runningTest}
                              className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)] disabled:opacity-60"
                            >
                              △ Test
                            </button>
                            <button
                              onClick={async () => {
                                await publishDraft();
                                setAgentSheetOpen(true);
                              }}
                              disabled={saving}
                              className="rounded-xl bg-[#cf8f3e] px-3 py-2 text-xs font-medium text-[#141414] transition hover:bg-[#e0a050] disabled:opacity-60"
                            >
                              ↑ Publish
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <SoftBadge tone={statusTone(draft.status)}>
                            {draft.status === 'ACTIVE' ? 'On' : 'Paused'}
                          </SoftBadge>
                          <SoftBadge tone={modeTone(draft.mode)}>
                            {draft.mode === 'ENFORCE' ? 'Live actions' : 'Review only'}
                          </SoftBadge>
                          <SoftBadge>{draft.confidenceThreshold}% gate</SoftBadge>
                          {draft.triggers.onPostCreate ? <SoftBadge>Post trigger</SoftBadge> : null}
                          {draft.triggers.onCommentCreate ? <SoftBadge>Comment trigger</SoftBadge> : null}
                          {enabledToolBadges.map((label) => (
                            <SoftBadge key={label}>{label}</SoftBadge>
                          ))}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {([
                            ['overview', 'Overview'],
                            ['examples', 'Examples'],
                            ['sample', 'Sample run'],
                          ] as const).map(([id, label]) => (
                            <button
                              key={id}
                              onClick={() => setStudioTab(id)}
                              className={classNames(
                                'rounded-xl border px-3 py-2 text-sm font-medium transition',
                                studioTab === id
                                  ? 'border-[rgba(207,143,62,0.2)] bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                                  : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[#9b9590] hover:bg-[rgba(255,255,255,0.06)] hover:text-[#f0ece4]'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
                        {studioTab === 'overview' ? (
                          <div className="grid max-w-[1160px] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
                            <div className="grid content-start gap-6">
                              <div className="grid gap-4">
                                <div className="grid gap-2">
                                  <FieldLabel label="Agent name" />
                                  <input
                                    value={draft.name}
                                    onChange={(event) => updateDraft({ name: event.target.value })}
                                    className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2.5 text-sm text-[#f0ece4] outline-none"
                                  />
                                </div>
                                <div className="grid gap-2">
                                  <FieldLabel label="Overview" detail="Short, operational, moderator-facing." />
                                  <textarea
                                    value={draft.description ?? ''}
                                    onChange={(event) => updateDraft({ description: event.target.value })}
                                    className="min-h-[80px] rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-3 text-sm leading-6 text-[#d4cfc6] outline-none"
                                  />
                                </div>
                              </div>
                              <div className="grid gap-3">
                                <FieldLabel label="Quick Examples" detail="Sample cases this agent will catch or allow." />
                                <div className="grid grid-cols-2 gap-3">
                                  <div className="flex flex-col gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3">
                                    <div className="flex items-center gap-2 text-sm font-medium text-red-400">
                                      <span>×</span> Catch
                                    </div>
                                    <p className="text-sm leading-relaxed text-stone-200 line-clamp-3">{draft.examples.flag[0] || 'No flag examples yet.'}</p>
                                  </div>
                                  <div className="flex flex-col gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
                                    <div className="flex items-center gap-2 text-sm font-medium text-emerald-400">
                                      <span>✓</span> Allow
                                    </div>
                                    <p className="text-sm leading-relaxed text-stone-200 line-clamp-3">{draft.examples.allow[0] || 'No allow examples yet.'}</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="grid content-start gap-6">
                              <FieldLabel label="Draft status" detail="Compact facts and next actions." />
                              <FactGrid
                                items={[
                                  { label: 'Flag examples', value: draft.examples.flag.length },
                                  { label: 'Allow examples', value: draft.examples.allow.length },
                                  { label: 'Keywords', value: draft.failsafeKeywords.length },
                                  { label: 'Confidence gate', value: `${draft.confidenceThreshold}%` },
                                ]}
                              />
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  onClick={() => setPreviewInstructions(true)}
                                  className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                                >
                                  ☰ Show file
                                </button>
                                <button
                                  onClick={() => {
                                    setStudioTab('sample');
                                    void runTest();
                                  }}
                                  className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                                >
                                  △ Test draft
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : null}

                        {studioTab === 'examples' ? (
                          <div className="grid max-w-[1120px] gap-3">
                            <CompactStatStrip
                              items={[
                                { label: 'Flag examples', value: draft.examples.flag.length },
                                { label: 'Allow examples', value: draft.examples.allow.length },
                                { label: 'Keywords', value: draft.failsafeKeywords.length },
                                { label: 'Confidence gate', value: `${draft.confidenceThreshold}%` },
                              ]}
                            />
                            <div className="grid gap-3 xl:grid-cols-[minmax(0,1.04fr)_minmax(320px,0.96fr)]">
                              <div className="grid gap-3">
                                <div className="grid grid-cols-2 gap-3">
                                  <div className="grid gap-2 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-3 py-3">
                                    <FieldLabel label="Catch or fail examples" detail="One example per line." />
                                    <textarea
                                      value={flagExamplesText}
                                      onChange={(event) =>
                                        updateExamples('flag', event.target.value)
                                      }
                                      className="min-h-[160px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-3 text-sm leading-6 text-stone-200 outline-none"
                                    />
                                  </div>
                                  <div className="grid gap-2 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-3 py-3">
                                    <FieldLabel label="Allow or success examples" detail="One example per line." />
                                    <textarea
                                      value={allowExamplesText}
                                      onChange={(event) =>
                                        updateExamples('allow', event.target.value)
                                      }
                                      className="min-h-[160px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-3 text-sm leading-6 text-stone-200 outline-none"
                                    />
                                  </div>
                                </div>
                                <div className="grid gap-2 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-3 py-3">
                                  <FieldLabel label="Failsafe keywords" detail="One phrase per line." />
                                  <textarea
                                    value={failsafeKeywordsText}
                                    onChange={(event) =>
                                      updateFailsafeKeywords(event.target.value)
                                    }
                                    className="min-h-[80px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-3 text-sm leading-6 text-stone-200 outline-none"
                                  />
                                </div>
                              </div>

                              <div className="grid content-start gap-3">
                                <SignalList label="Catch" tone="danger" items={draft.examples.flag} compact />
                                <SignalList label="Allow" tone="success" items={draft.examples.allow} compact />
                                {draft.failsafeKeywords.length ? (
                                  <div className="border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-3">
                                    <FieldLabel label="Failsafe phrases" />
                                    <div className="mt-2 flex flex-wrap gap-2">
                                      {draft.failsafeKeywords.map((keyword) => (
                                        <SoftBadge key={keyword}>{keyword}</SoftBadge>
                                      ))}
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        ) : null}

                        {studioTab === 'sample' ? (
                          <div className="grid max-w-[980px] gap-6">
                            <div className="grid gap-3">
                              <div className="flex items-center justify-between">
                                <FieldLabel label="Test content" detail="Run sample content against this agent to see what it would do." />
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => setTestText(draft.samples?.pass || draft.examples.allow[0] || '')}
                                    className="rounded border border-[rgba(76,175,106,0.3)] bg-[rgba(76,175,106,0.1)] px-3 py-1.5 text-xs font-medium text-[#4caf6a] transition hover:bg-[rgba(76,175,106,0.15)]"
                                  >
                                    Load Pass Sample
                                  </button>
                                  <button
                                    onClick={() => setTestText(draft.samples?.fail || draft.examples.flag[0] || '')}
                                    className="rounded border border-[rgba(239,83,80,0.3)] bg-[rgba(239,83,80,0.1)] px-3 py-1.5 text-xs font-medium text-[#ef5350] transition hover:bg-[rgba(239,83,80,0.15)]"
                                  >
                                    Load Fail Sample
                                  </button>
                                </div>
                              </div>
                              <textarea
                                value={testText}
                                onChange={(event) => setTestText(event.target.value)}
                                placeholder="Paste a post or comment to simulate."
                                className="min-h-[160px] w-full rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-4 py-4 text-[15px] leading-relaxed text-stone-200 outline-none focus:border-[rgba(255,255,255,0.15)]"
                              />
                              <div className="flex justify-end">
                                <button
                                  onClick={() => {
                                    setTestKind('post');
                                    setTestScope('current');
                                    void runTest();
                                  }}
                                  disabled={runningTest || !testText.trim()}
                                  className="rounded-xl bg-[#cf8f3e] px-6 py-2.5 text-sm font-semibold text-[#141414] transition hover:bg-[#e0a050] disabled:opacity-60"
                                >
                                  {runningTest ? 'Running...' : 'Run Test'}
                                </button>
                              </div>
                            </div>

                            <div className="grid gap-3 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                              <div className="flex h-full flex-col gap-2">
                                <FieldLabel label="Final Decision" detail="What Moddit will do with this content." />
                                {testDecisions.length ? (
                                  <div
                                    className={classNames(
                                      'flex-1 border px-4 py-4 text-sm leading-6',
                                      decisionTone(testDecisions[0]!)
                                    )}
                                  >
                                    {testOutput}
                                  </div>
                                ) : (
                                  <EmptyState
                                    title="No sample result yet"
                                    detail="Pick an example or paste content, then run the current draft."
                                    compact
                                  />
                                )}
                              </div>
                              <div className="flex h-full flex-col gap-2">
                                <FieldLabel label="Agent Breakdown" detail="How each agent voted." />
                                <div className="flex-1 space-y-2">
                                  {testDecisions.length ? (
                                    testDecisions.map((decision) => (
                                      <div
                                        key={decision.agentId}
                                        className={classNames('border px-4 py-3', decisionTone(decision))}
                                      >
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-sm font-semibold text-stone-100">
                                            {decision.agentName}
                                          </span>
                                          <SoftBadge>
                                            {decision.source === 'keyword'
                                              ? 'Failsafe keyword'
                                              : decision.source === 'ai'
                                                ? 'AI evaluation'
                                                : 'No match'}
                                          </SoftBadge>
                                          <SoftBadge tone={actionTone(decision.action)}>
                                            {decision.action}
                                          </SoftBadge>
                                          <SoftBadge>
                                            {decision.confidence}% / {decision.threshold}%
                                          </SoftBadge>
                                        </div>
                                        <div className="mt-3 flex items-center gap-2">
                                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgba(255,255,255,0.06)]">
                                            <div
                                              className={classNames('h-full rounded-full transition-all', decision.confidence >= decision.threshold ? 'bg-[#4caf6a]' : 'bg-[rgba(255,255,255,0.2)]')}
                                              style={{ width: `${decision.confidence}%` }}
                                            />
                                          </div>
                                        </div>
                                        <p className="mt-2 text-sm leading-6 text-stone-300">
                                          {decision.reason}
                                        </p>
                                      </div>
                                    ))
                                  ) : (
                                    <EmptyState
                                      title="No sample result yet"
                                      detail="Pick an example or paste content, then run the current draft."
                                      compact
                                    />
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <RightSheet
                        open={previewInstructions}
                        title="Instruction file"
                        subtitle="Preview the policy as a readable playbook, or switch to raw markdown."
                        onClose={() => setPreviewInstructions(false)}
                        actions={
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setInstructionPreviewMode('preview')}
                              className={classNames(
                                'rounded-xl border px-3 py-2 text-xs font-medium transition',
                                instructionPreviewMode === 'preview'
                                  ? 'border-[rgba(207,143,62,0.2)] bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                                  : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[#d4cfc6] hover:bg-[rgba(255,255,255,0.08)]'
                              )}
                            >
                              Preview
                            </button>
                            <button
                              onClick={() => setInstructionPreviewMode('edit')}
                              className={classNames(
                                'rounded-xl border px-3 py-2 text-xs font-medium transition',
                                instructionPreviewMode === 'edit'
                                  ? 'border-[rgba(207,143,62,0.2)] bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                                  : 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[#d4cfc6] hover:bg-[rgba(255,255,255,0.08)]'
                              )}
                            >
                              Markdown
                            </button>
                          </div>
                        }
                      >
                        {instructionPreviewMode === 'preview' ? (
                          <div className="space-y-4 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#111111] px-5 py-5">
                            {renderMarkdownPreview(draft.body)}
                          </div>
                        ) : (
                          <textarea
                            value={draft.body}
                            onChange={(event) => updateDraft({ body: event.target.value })}
                            className="min-h-[720px] w-full rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#111111] px-4 py-4 font-mono text-[13px] leading-6 text-[#f0ece4] outline-none"
                          />
                        )}
                      </RightSheet>
                    </section>

                  </div>
                ) : (
                  <div className="grid h-full min-h-0 place-items-center px-6">
                    <div className="grid w-full max-w-[720px] gap-6 text-center">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-stone-500">
                          Agent Studio
                        </p>
                        <h1 className="mt-3 text-[2.1rem] font-semibold tracking-tight text-stone-100">
                          Prompt a working Devvit agent in seconds.
                        </h1>
                        <p className="mt-3 text-sm leading-7 text-stone-400">
                          Describe what should be caught and what should stay. Moddit builds the
                          triggers, tools, and policy. Inspect, refine in chat, and publish when
                          it looks right.
                        </p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {examples.slice(0, 4).map((example) => (
                          <button
                            key={example}
                            onClick={() => setPromptInput(example)}
                            className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-3 text-left text-sm leading-6 text-stone-300 transition hover:bg-[rgba(255,255,255,0.06)]"
                          >
                            {example}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-stone-500">
                        <button
                          onClick={() => setView('templates')}
                          className="rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-stone-200 transition hover:bg-[rgba(255,255,255,0.08)]"
                        >
                          Browse templates
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="min-h-0">
                  <StudioPromptBar
                    promptInput={promptInput}
                    onPromptChange={setPromptInput}
                    onSubmit={submitStudioPrompt}
                    generating={generatingAgent}
                    templates={templates}
                    onTemplateSelect={(templateId) => void createFromTemplate(templateId)}
                  />
                </div>
              </div>
            ) : null}

            {view === 'templates' ? (
              <div className="relative h-full min-h-0">
                <section className="flex h-full min-h-0 flex-col bg-[rgba(20,20,20,0.98)]">
                  <CompactStatStrip
                    items={[
                      { label: 'Visible', value: filteredTemplates.length },
                      { label: 'Engagement', value: templates.filter((item) => item.category === 'Engagement').length },
                      { label: 'Moderation', value: templates.filter((item) => item.category !== 'Engagement' && item.category !== 'Custom').length },
                    ]}
                    actions={
                      <button
                        onClick={() =>
                          void generateCustomAgent(
                            promptInput || 'Create a concise moderation agent for a Reddit mod team.'
                          )
                        }
                        className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                      >
                        Prompt a custom one
                      </button>
                    }
                  />
                  <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-5">
                    {filteredTemplates.length ? (
                      <div className="space-y-8">
                        {['Moderation', 'Content Safety', 'Spam Prevention', 'Community Health', 'Engagement', 'Other'].map(cat => {
                          const items = filteredTemplates.filter(t => t.category === cat || (cat === 'Other' && !['Moderation', 'Content Safety', 'Spam Prevention', 'Community Health', 'Engagement'].includes(t.category)));
                          if (!items.length) return null;
                          return (
                            <div key={cat} className="space-y-4">
                              <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-stone-400">{cat}</h3>
                              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {items.map((template) => (
                                  <TemplateCard
                                    key={template.id}
                                    template={template}
                                    selected={templatePreview?.id === template.id && templateSheetOpen}
                                    onClick={() => {
                                      setTemplatePreviewId(template.id);
                                      setTemplateSheetOpen(true);
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <EmptyState
                        title="No templates match that filter"
                        detail="Try a broader search or switch back to All."
                      />
                    )}
                  </div>
                </section>
                {templatePreview ? (
                  <RightSheet
                    open={templateSheetOpen}
                    title={templatePreview.name}
                    subtitle={templatePreview.description}
                    onClose={() => setTemplateSheetOpen(false)}
                    actions={
                      <>
                        <button
                          onClick={() => void createFromTemplate(templatePreview.id)}
                          className="rounded-xl bg-[#cf8f3e] px-3 py-2 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050]"
                        >
                          Use template
                        </button>
                        <button
                          onClick={() =>
                            void generateCustomAgent(
                              `Create a new agent like ${templatePreview.name} for r/${subredditName}, but adapt it to this need: ${promptInput || 'make it more concise and safer by default.'}`
                            )
                          }
                          className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                        >
                          Remix
                        </button>
                      </>
                    }
                  >
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2">
                        <SoftBadge tone={toneClasses(templatePreview.category)}>
                          {templatePreview.category}
                        </SoftBadge>
                        <SoftBadge tone={modeTone(templatePreview.mode)}>
                          {templatePreview.mode === 'ENFORCE' ? 'Live actions' : 'Review only'}
                        </SoftBadge>
                        <SoftBadge>{templatePreview.confidenceThreshold}% gate</SoftBadge>
                        {templatePreview.triggers.onPostCreate ? <SoftBadge>Post trigger</SoftBadge> : null}
                        {templatePreview.triggers.onCommentCreate ? <SoftBadge>Comment trigger</SoftBadge> : null}
                        {capabilityMeta
                          .filter((item) => templatePreview.capabilities[item.key])
                          .map((item) => (
                            <SoftBadge key={item.key}>{item.label}</SoftBadge>
                          ))}
                      </div>
                      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)]">
                        <div className="space-y-3">
                          <SignalList label="Catch" tone="danger" items={templatePreview.examples.flag} />
                          <SignalList label="Allow" tone="success" items={templatePreview.examples.allow} />
                          <FactGrid
                            items={[
                              { label: 'Flag examples', value: templatePreview.examples.flag.length },
                              { label: 'Allow examples', value: templatePreview.examples.allow.length },
                              { label: 'Keywords', value: templatePreview.failsafeKeywords.length },
                            ]}
                          />
                        </div>
                        <div className="space-y-4 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-4">
                          {renderMarkdownPreview(templatePreview.body)}
                        </div>
                      </div>
                    </div>
                  </RightSheet>
                ) : null}
              </div>
            ) : null}

            {view === 'my-agents' ? (
              <div className="relative h-full min-h-0">
                <section className="flex h-full min-h-0 flex-col bg-[rgba(20,20,20,0.98)]">
                  <CompactStatStrip
                    items={[
                      { label: 'Total', value: filteredAgents.length },
                      { label: 'Active', value: activeAgentCount },
                      { label: 'Enforce', value: liveActionAgentCount },
                      { label: 'Last trigger', value: audit.length && audit[0] ? formatEventAge(audit[0].createdAt) : 'Never' },
                    ]}
                    actions={
                      <>
                        <button
                          onClick={() => void pauseAllLiveAgents()}
                          className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-xs font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                        >
                          Pause all active
                        </button>
                        <button
                          onClick={() => void clearAllSavedAgents()}
                          className="rounded-xl border border-[rgba(196,92,85,0.24)] bg-[rgba(196,92,85,0.1)] px-3 py-2 text-xs font-medium text-[#e0b0ab] transition hover:bg-[rgba(196,92,85,0.16)]"
                        >
                          Clear all agents
                        </button>
                        <button
                          onClick={() => void createBlankAgent()}
                          className="rounded-xl bg-[#cf8f3e] px-3 py-2 text-xs font-medium text-[#141414] transition hover:bg-[#e0a050]"
                        >
                          New draft
                        </button>
                      </>
                    }
                  />
                  <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-5">
                    {visibleAgents.length ? (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {visibleAgents.map((agent) => (
                          <AgentCard
                            key={agent.id}
                            agent={agent}
                            selected={selectedAgent?.id === agent.id && agentSheetOpen}
                            onClick={() => {
                              setSelectedAgentId(agent.id);
                              setAgentSheetOpen(true);
                            }}
                            onToggle={(e) => {
                              e.stopPropagation();
                              void toggleAgentStatus(agent);
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        title="No saved agents yet"
                        detail="Publish a draft from Studio or create one from a template."
                        actionLabel="Open Studio"
                        onAction={() => setView('studio')}
                      />
                    )}
                  </div>
                </section>
                {selectedAgent ? (
                  <RightSheet
                    open={agentSheetOpen}
                    title={selectedAgent.name}
                    subtitle={selectedAgent.description}
                    onClose={() => setAgentSheetOpen(false)}
                    actions={
                      <>
                        <button
                          onClick={() => openStudioWithAgent(selectedAgent.id)}
                          className="rounded-xl bg-[#cf8f3e] px-3 py-2 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050]"
                        >
                          Agent Settings
                        </button>
                        <button
                          onClick={() => void toggleAgentStatus(selectedAgent)}
                          className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                        >
                          {selectedAgent.status === 'ACTIVE' ? 'Turn off' : 'Turn on'}
                        </button>
                        <button
                          onClick={() => void deleteCurrentAgent()}
                          className="rounded-xl border border-[rgba(255,100,100,0.2)] bg-[rgba(255,100,100,0.05)] px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-[rgba(255,100,100,0.1)]"
                        >
                          Delete
                        </button>
                      </>
                    }
                  >
                    <div className="space-y-5">
                      <div className="flex flex-wrap gap-2">
                        <SoftBadge tone={statusTone(selectedAgent.status)}>
                          {selectedAgent.status === 'ACTIVE' ? 'On' : 'Off'}
                        </SoftBadge>
                        <SoftBadge tone={modeTone(selectedAgent.mode)}>
                          {selectedAgent.mode === 'ENFORCE' ? 'Live actions' : 'Review only'}
                        </SoftBadge>
                        <SoftBadge>{selectedAgent.confidenceThreshold}% gate</SoftBadge>
                        <SoftBadge>{formatRelativeTime(selectedAgent.updatedAt)}</SoftBadge>
                        {selectedAgent.triggers.onPostCreate ? <SoftBadge>Post trigger</SoftBadge> : null}
                        {selectedAgent.triggers.onCommentCreate ? <SoftBadge>Comment trigger</SoftBadge> : null}
                        {capabilityMeta
                          .filter((item) => selectedAgent.capabilities[item.key])
                          .map((item) => (
                            <SoftBadge key={item.key}>{item.label}</SoftBadge>
                          ))}
                      </div>
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-sm leading-6 text-[#9b9590]">
                          <SignalList label="Catch" tone="danger" items={selectedAgent.examples.flag} />
                          <SignalList label="Allow" tone="success" items={selectedAgent.examples.allow} />
                        </div>
                        <div className="space-y-4 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-4">
                          <FieldLabel label="Instruction file" />
                          <div className="space-y-4 text-sm leading-7 text-[#d4cfc6]">
                            {renderMarkdownPreview(selectedAgent.body)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </RightSheet>
                ) : null}
              </div>
            ) : null}

            {view === 'actions' ? (
              <div className="grid h-full min-h-0 bg-[rgba(20,20,20,0.98)]">
                <section className="flex min-h-0 flex-col">
                  <div className="border-b border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] px-4 py-3 lg:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex flex-wrap gap-2.5">
                          <div className="flex items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1 text-xs">
                            <span className="text-stone-500">Audited</span>
                            <span className="ml-2 font-medium text-[#f0ece4]">{audit.length}</span>
                          </div>
                          <div className="flex items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1 text-xs">
                            <span className="text-stone-500">Live</span>
                            <span className="ml-2 font-medium text-[#4caf6a]">{audit.filter((a) => a.actionApplied).length}</span>
                          </div>
                          <div className="flex items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1 text-xs">
                            <span className="text-stone-500">Queued</span>
                            <span className="ml-2 font-medium text-[#5a9bcf]">{audit.filter((a) => !a.actionApplied).length}</span>
                          </div>
                        </div>
                        <div className="h-4 w-px bg-[rgba(255,255,255,0.1)]"></div>
                        <div className="flex flex-wrap gap-2">
                          {([
                            ['all', 'All'],
                            ['act-now', 'Act now'],
                            ['review-next', 'Review next'],
                            ['applied', 'Applied live'],
                            ['queued', 'Review only'],
                          ] as const).map(([id, label]) => (
                            <button
                              key={id}
                              onClick={() => setActionFilter(id)}
                              className={classNames(
                                'rounded-full px-3 py-1 text-[11px] font-medium transition',
                                actionFilter === id
                                  ? 'bg-[rgba(207,143,62,0.12)] text-[#f0ece4]'
                                  : 'border border-[rgba(255,255,255,0.08)] bg-transparent text-stone-400 hover:bg-[rgba(255,255,255,0.04)] hover:text-stone-100'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        onClick={() => void clearAuditTrail()}
                        className="rounded-full border border-[rgba(196,92,85,0.24)] bg-[rgba(196,92,85,0.06)] px-3 py-1 text-[11px] font-medium text-[#e0b0ab] transition hover:bg-[rgba(196,92,85,0.12)]"
                      >
                        Clear trail
                      </button>
                    </div>
                  </div>
                  <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-5">
                    <ActionTrailList
                      items={visibleAudit}
                      onSelect={focusAuditItem}
                      emptyTitle="No live actions yet"
                      emptyDetail="Turn on an agent, create subreddit activity, then refresh this trail."
                    />
                  </div>
                </section>
              </div>
            ) : null}

            {view === 'settings' ? (
              <div className="grid h-full min-h-0 gap-0 xl:grid-cols-[minmax(0,1fr)_420px]">
                <section className="bg-[rgba(20,20,20,0.98)]">
                  <div className="border-b border-[rgba(255,255,255,0.08)] px-5 py-3.5">
                    <SectionLabel
                      eyebrow="LLM"
                      title="Inference API and model"
                      detail="The live generation runtime for Studio, refine, and sample evaluation."
                    />
                  </div>
                  <div className="studio-scroll min-h-0 overflow-y-auto px-5 py-4">
                  <div className="grid max-w-[920px] gap-4">
                    <FactGrid
                      items={[
                        { label: 'Provider', value: llmProvider },
                        { label: 'Model', value: llmModelName || 'Not set' },
                        { label: 'API key', value: llmConfigured ? 'Configured' : 'Missing' },
                      ]}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="grid gap-2">
                        <FieldLabel label="Provider" />
                        <select
                          value={llmProvider}
                          onChange={(event) => {
                            const provider = event.target.value as 'gemini' | 'openai';
                            setLlmProvider(provider);
                            setLlmBaseUrl(
                              provider === 'gemini'
                                ? 'https://generativelanguage.googleapis.com/v1beta'
                                : 'https://api.openai.com/v1'
                            );
                          }}
                          className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2.5 text-sm text-[#f0ece4] outline-none"
                        >
                          <option value="openai">OpenAI compatible</option>
                          <option value="gemini">Gemini</option>
                        </select>
                      </div>
                      <div className="grid gap-2">
                        <FieldLabel label="Model" />
                        <input
                          value={llmModelName}
                          onChange={(event) => setLlmModelName(event.target.value)}
                          className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2.5 text-sm text-[#f0ece4] outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid gap-2">
                      <FieldLabel label="Inference API" detail="Base URL for the provider endpoint." />
                      <input
                        value={llmBaseUrl}
                        onChange={(event) => setLlmBaseUrl(event.target.value)}
                        className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2.5 text-sm text-[#f0ece4] outline-none"
                      />
                    </div>
                    <div className="grid gap-2">
                      <FieldLabel
                        label="API key"
                        detail={llmConfigured ? 'A key is already configured. Save again only to replace it.' : 'Required for live agent generation and evaluation.'}
                      />
                      <input
                        type="password"
                        value={llmApiKey}
                        onChange={(event) => setLlmApiKey(event.target.value)}
                        placeholder={llmConfigured ? 'Leave blank to keep current key' : 'Paste API key'}
                        className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2.5 text-sm text-[#f0ece4] outline-none placeholder:text-[#6b6560]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => void submitLlmSettings()}
                        disabled={savingLlmSettings}
                        className="rounded-xl bg-[#cf8f3e] px-4 py-2.5 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050] disabled:opacity-60"
                      >
                        {savingLlmSettings ? 'Saving...' : 'Save LLM config'}
                      </button>
                      <SoftBadge tone={llmConfigured ? 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]' : 'bg-[rgba(255,255,255,0.06)] text-[#d4cfc6]'}>
                        {llmConfigured ? 'API key configured' : 'No API key yet'}
                      </SoftBadge>
                      <button
                        onClick={() => void checkRuntimeHealth()}
                        disabled={checkingRuntimeHealth}
                        className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-4 py-2.5 text-sm font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)] disabled:opacity-60"
                      >
                        {checkingRuntimeHealth ? 'Checking runtime...' : 'Check runtime'}
                      </button>
                    </div>
                    {runtimeHealth ? (
                      <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <SoftBadge
                            tone={
                              runtimeHealth.ok
                                ? 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]'
                                : 'bg-[rgba(196,92,85,0.12)] text-[#c45c55]'
                            }
                          >
                            {runtimeHealth.ok ? 'Runtime healthy' : 'Runtime check failed'}
                          </SoftBadge>
                          <SoftBadge>{formatEventAge(runtimeHealth.checkedAt)}</SoftBadge>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[#9b9590]">{runtimeHealth.detail}</p>
                      </div>
                    ) : null}

                    <div className="my-6 border-t border-[rgba(255,255,255,0.08)]"></div>

                    <div className="grid gap-4">
                      <div>
                        <h3 className="text-base font-semibold tracking-tight text-stone-100">
                          Diagnostics & Telemetry
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-[#9b9590]">
                          Live trigger status and agent evaluation stats.
                        </p>
                      </div>

                      {loadingDiagnostics ? (
                        <div className="text-sm text-[#9b9590]">Loading diagnostics...</div>
                      ) : diagnostics ? (
                        <div className="grid gap-6">
                          <FactGrid
                            items={[
                              { label: 'Version', value: diagnostics.appVersion },
                              { label: 'Checked', value: formatEventAge(diagnostics.checkedAt) },
                            ]}
                          />
                          <div className="grid gap-2">
                            <FieldLabel label="Triggers" />
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-3">
                                <p className="text-sm font-medium text-[#f0ece4]">Post Create</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <SoftBadge tone={diagnostics.triggers.onPostCreate.registered ? 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]' : 'bg-[rgba(255,255,255,0.08)] text-stone-400'}>
                                    {diagnostics.triggers.onPostCreate.registered ? 'Registered' : 'Off'}
                                  </SoftBadge>
                                  <SoftBadge>{diagnostics.triggers.onPostCreate.totalFired} fired</SoftBadge>
                                </div>
                              </div>
                              <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-3">
                                <p className="text-sm font-medium text-[#f0ece4]">Comment Create</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <SoftBadge tone={diagnostics.triggers.onCommentCreate.registered ? 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]' : 'bg-[rgba(255,255,255,0.08)] text-stone-400'}>
                                    {diagnostics.triggers.onCommentCreate.registered ? 'Registered' : 'Off'}
                                  </SoftBadge>
                                  <SoftBadge>{diagnostics.triggers.onCommentCreate.totalFired} fired</SoftBadge>
                                </div>
                              </div>
                            </div>
                          </div>
                          
                          <div className="grid gap-2">
                            <FieldLabel label="Agent breakdown" />
                            <FactGrid
                              items={[
                                { label: 'Total agents', value: diagnostics.agents.total },
                                { label: 'Active', value: diagnostics.agents.active },
                                { label: 'Live (Enforce)', value: diagnostics.agents.enforce },
                                { label: 'Review (Assist)', value: diagnostics.agents.assist },
                              ]}
                            />
                          </div>

                          {diagnostics.recentEvents.length > 0 ? (
                            <div className="grid gap-2">
                              <FieldLabel label="Recent trigger events" />
                              <div className="divide-y divide-[rgba(255,255,255,0.08)] rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)]">
                                {diagnostics.recentEvents.map(event => (
                                  <div key={event.id} className="px-4 py-3 text-sm">
                                    <div className="flex justify-between text-[#f0ece4]">
                                      <span>{event.kind} trigger</span>
                                      <span className="text-[#9b9590]">{formatEventAge(event.at)}</span>
                                    </div>
                                    <div className="mt-1 text-[#9b9590]">
                                      Evaluated {event.evaluatedAgentCount} agents.
                                      {event.winnerAgentName ? ` Winner: ${event.winnerAgentName} (${event.winnerAction})` : ' No winner.'}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="text-sm text-[#9b9590]">Failed to load diagnostics.</div>
                      )}
                    </div>
                  </div>
                  </div>
                </section>

                <section className="border-l border-[rgba(255,255,255,0.08)] bg-[rgba(20,20,20,0.98)]">
                  <div className="border-b border-[rgba(255,255,255,0.08)] px-5 py-3.5">
                    <SectionLabel
                      eyebrow="Runtime"
                      title="Install and live links"
                      detail="Current subreddit runtime and direct entry points."
                    />
                  </div>
                  <div className="studio-scroll min-h-0 overflow-y-auto px-5 py-4">
                  <div className="divide-y divide-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)]">
                    <div className="px-4 py-4">
                      <p className="text-sm font-medium text-[#f0ece4]">Community</p>
                      <p className="mt-1 text-sm text-[#9b9590]">r/{subredditName}</p>
                    </div>
                    <div className="px-4 py-4">
                      <p className="text-sm font-medium text-[#f0ece4]">Resolved runtime</p>
                      <p className="mt-1 text-sm text-[#9b9590]">
                        {aiConfigured ? `${aiProvider} · ${modelName}` : 'Not configured'}
                      </p>
                    </div>
                    <div className="px-4 py-4">
                      <p className="text-sm font-medium text-[#f0ece4]">Playtest install</p>
                      <a
                        href={`https://www.reddit.com/r/${subredditName}/?playtest=modditai`}
                        className="mt-1 block text-sm text-[#cf8f3e] underline underline-offset-2"
                      >
                        Open live playtest
                      </a>
                    </div>
                    {studioPostUrl ? (
                      <div className="px-4 py-4">
                        <p className="text-sm font-medium text-[#f0ece4]">Studio post</p>
                        <a
                          href={studioPostUrl}
                          className="mt-1 block text-sm text-[#cf8f3e] underline underline-offset-2"
                        >
                          Open reusable studio post
                        </a>
                      </div>
                    ) : null}
                  </div>
                  <div className="mt-4">
                    <FactGrid
                      items={[
                        { label: 'Storage', value: 'Redis per subreddit' },
                        { label: 'Triggers read', value: 'Active agents only' },
                        { label: 'Config source', value: 'Same Studio draft schema' },
                        { label: 'Trail source', value: 'Stored audit history' },
                      ]}
                    />
                  </div>
                  <div className="mt-4 border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-4 py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
                          Ops
                        </p>
                        <h3 className="mt-2 text-sm font-semibold tracking-tight text-stone-100">
                          Clean test state
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-[#9b9590]">
                          Pause live agents or clear the audit trail before a new moderator test run.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        onClick={() => void pauseAllLiveAgents()}
                        className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-4 py-2.5 text-sm font-medium text-[#d4cfc6] transition hover:bg-[rgba(255,255,255,0.08)]"
                      >
                        Pause all active agents
                      </button>
                      <button
                        onClick={() => void clearAllSavedAgents()}
                        className="rounded-xl border border-[rgba(196,92,85,0.24)] bg-[rgba(196,92,85,0.1)] px-4 py-2.5 text-sm font-medium text-[#e0b0ab] transition hover:bg-[rgba(196,92,85,0.16)]"
                      >
                        Clear all agents
                      </button>
                      <button
                        onClick={() => void clearAuditTrail()}
                        className="rounded-xl border border-[rgba(196,92,85,0.24)] bg-[rgba(196,92,85,0.1)] px-4 py-2.5 text-sm font-medium text-[#e0b0ab] transition hover:bg-[rgba(196,92,85,0.16)]"
                      >
                        Clear agent actions
                      </button>
                    </div>
                  </div>
                  </div>
                </section>
              </div>
            ) : null}

            {loadingBootstrap ? (
              <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto mb-4 w-fit rounded-full bg-[#cf8f3e] px-4 py-2 text-sm font-medium text-[#141414] shadow-lg">
                Loading subreddit state...
              </div>
            ) : null}
          </main>
        </div>
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(30,30,30,0.95)] px-4 py-2.5 text-sm font-medium text-stone-100 shadow-2xl backdrop-blur-md transition-all">
            {toastMessage}
          </div>
        )}
      </div>
    </div>
  );
}

export default StudioApp;

