import React from 'react';

function formatUsd(value) {
  if (value === null || value === undefined) return 'price n/a';
  if (value === 0) return '$0.000000';
  if (value < 0.000001) return '<$0.000001';
  return `$${Number(value).toFixed(6)}`;
}

export default function OpenAIUsageBadge({ usage, compact = false }) {
  if (!usage) return null;

  const total = usage.total_tokens ?? 0;
  const input = usage.prompt_tokens ?? 0;
  const output = usage.completion_tokens ?? 0;
  const cost = formatUsd(usage.estimated_cost_usd);
  const model = usage.model || 'OpenAI';

  return (
    <div
      title={`${input} input tokens, ${output} output tokens`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        flexWrap: 'wrap',
        marginTop: compact ? 4 : 8,
        padding: compact ? '3px 7px' : '5px 9px',
        border: '1px solid var(--border-1)',
        borderRadius: 4,
        background: 'var(--bg-3)',
        color: 'var(--text-3)',
        fontSize: compact ? 10 : 11,
        lineHeight: 1.3,
        width: 'fit-content',
        opacity: 0.85,
      }}
    >
      <span style={{ color: 'var(--text-2, #cbd5e1)', fontWeight: 700 }}>{model}</span>
      <span>{total.toLocaleString()} tokens</span>
      <span>{cost}</span>
    </div>
  );
}
