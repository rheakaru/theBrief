import { useState, useEffect } from 'react';
import { gmailApi } from './inboxApi.js';
import { RULE_TYPES, newId, defaultConfigFor, genericDefaultConfig } from './inboxConfigDefaults.js';

// ─── Rule editor (single rule row) ───────────────────────────────────────────

function RuleEditor({ rule, onChange, onRemove }) {
  const meta = RULE_TYPES.find(r => r.type === rule.type) || RULE_TYPES[0];

  function updateType(newType) {
    const newMeta = RULE_TYPES.find(r => r.type === newType);
    const base = { type: newType };
    if (newMeta?.valueKind === 'string') base.value = '';
    if (newMeta?.valueKind === 'string-list') base.value = [];
    onChange(base);
  }

  return (
    <div className="rule-row">
      <select
        className="rule-type"
        value={rule.type}
        onChange={(e) => updateType(e.target.value)}
      >
        {RULE_TYPES.map(rt => (
          <option key={rt.type} value={rt.type}>{rt.label}</option>
        ))}
      </select>

      {meta.valueKind === 'string' && (
        <input
          className="rule-value"
          type="text"
          value={rule.value || ''}
          placeholder={valuePlaceholder(rule.type)}
          onChange={(e) => onChange({ ...rule, value: e.target.value })}
        />
      )}

      {meta.valueKind === 'string-list' && (
        <input
          className="rule-value"
          type="text"
          value={(rule.value || []).join(', ')}
          placeholder="comma-separated values"
          onChange={(e) => onChange({
            ...rule,
            value: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
          })}
        />
      )}

      {meta.valueKind === 'none' && (
        <span className="rule-value-none">—</span>
      )}

      {rule.type === 'any-address-contains' && (
        <label className="rule-flag">
          <input
            type="checkbox"
            checked={!!rule.excludeSelf}
            onChange={(e) => onChange({ ...rule, excludeSelf: e.target.checked })}
          />
          exclude my own email
        </label>
      )}

      <button className="rule-remove" onClick={onRemove} title="Remove rule">×</button>
    </div>
  );
}

function valuePlaceholder(type) {
  switch (type) {
    case 'sender-email':         return 'name@example.com';
    case 'sender-domain':        return 'example.com';
    case 'sender-domain-ends':   return 'example.com';
    case 'sender-name-contains': return 'keyword in display name';
    case 'any-address-contains': return 'rosebazaar.in';
    case 'subject-contains':     return 'keyword';
    case 'subject-regex':        return 'regex pattern';
    case 'has-header':           return 'List-Unsubscribe';
    default: return '';
  }
}

// ─── Sub-bucket editor ──────────────────────────────────────────────────────

function SubBucketEditor({ sub, onChange, onRemove }) {
  return (
    <div className="sub-bucket-editor">
      <div className="sub-bucket-editor-head">
        <input
          className="sub-bucket-name"
          type="text"
          value={sub.name}
          placeholder="Sub-bucket name"
          onChange={(e) => onChange({ ...sub, name: e.target.value })}
        />
        <button className="sub-bucket-remove" onClick={onRemove}>remove</button>
      </div>

      <div className="rule-list">
        {(sub.rules || []).map((rule, i) => (
          <RuleEditor
            key={i}
            rule={rule}
            onChange={(r) => {
              const rules = [...(sub.rules || [])];
              rules[i] = r;
              onChange({ ...sub, rules });
            }}
            onRemove={() => {
              const rules = [...(sub.rules || [])];
              rules.splice(i, 1);
              onChange({ ...sub, rules });
            }}
          />
        ))}
      </div>

      <button
        className="add-rule"
        onClick={() => onChange({
          ...sub,
          rules: [...(sub.rules || []), { type: 'sender-domain', value: '' }],
        })}
      >
        + add rule
      </button>
    </div>
  );
}

// ─── Bucket editor ──────────────────────────────────────────────────────────

function BucketEditor({ bucket, index, total, onChange, onMove, onRemove }) {
  const [subOpen, setSubOpen] = useState(false);

  return (
    <div className="bucket-editor">
      <div className="bucket-editor-head">
        <div className="bucket-editor-order">
          <button
            className="bucket-move"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title="Move up"
          >↑</button>
          <button
            className="bucket-move"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            title="Move down"
          >↓</button>
        </div>

        <input
          className="bucket-name"
          type="text"
          value={bucket.name}
          placeholder="Bucket name"
          onChange={(e) => onChange({ ...bucket, name: e.target.value })}
        />

        <label className="bucket-flag">
          <input
            type="checkbox"
            checked={!!bucket.crossCutting}
            onChange={(e) => onChange({ ...bucket, crossCutting: e.target.checked })}
          />
          cross-cutting
        </label>

        <button className="bucket-remove" onClick={onRemove}>delete</button>
      </div>

      <div className="rule-list">
        {(bucket.rules || []).map((rule, i) => (
          <RuleEditor
            key={i}
            rule={rule}
            onChange={(r) => {
              const rules = [...(bucket.rules || [])];
              rules[i] = r;
              onChange({ ...bucket, rules });
            }}
            onRemove={() => {
              const rules = [...(bucket.rules || [])];
              rules.splice(i, 1);
              onChange({ ...bucket, rules });
            }}
          />
        ))}
      </div>

      <div className="bucket-editor-actions">
        <button
          className="add-rule"
          onClick={() => onChange({
            ...bucket,
            rules: [...(bucket.rules || []), { type: 'sender-domain', value: '' }],
          })}
        >
          + add rule
        </button>

        <button
          className="bucket-sub-toggle"
          onClick={() => setSubOpen(!subOpen)}
        >
          {subOpen ? '▾' : '▸'} sub-buckets ({(bucket.subBuckets || []).length})
        </button>
      </div>

      {subOpen && (
        <div className="sub-bucket-list">
          {(bucket.subBuckets || []).map((sub, i) => (
            <SubBucketEditor
              key={sub.id || i}
              sub={sub}
              onChange={(s) => {
                const subs = [...(bucket.subBuckets || [])];
                subs[i] = s;
                onChange({ ...bucket, subBuckets: subs });
              }}
              onRemove={() => {
                const subs = [...(bucket.subBuckets || [])];
                subs.splice(i, 1);
                onChange({ ...bucket, subBuckets: subs });
              }}
            />
          ))}
          <button
            className="add-sub-bucket"
            onClick={() => onChange({
              ...bucket,
              subBuckets: [
                ...(bucket.subBuckets || []),
                { id: newId(), name: 'New sub-bucket', rules: [] },
              ],
            })}
          >
            + add sub-bucket
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Root page ──────────────────────────────────────────────────────────────

export default function InboxSettings() {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState(null);
  const [userEmail, setUserEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const status = await gmailApi.getStatus();
        setUserEmail(status.email || '');
        const res = await gmailApi.getInboxConfig();
        setConfig(res.config || defaultConfigFor(status.email || ''));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function updateBucket(index, next) {
    setConfig(prev => {
      const buckets = [...prev.buckets];
      buckets[index] = next;
      return { ...prev, buckets };
    });
    setDirty(true);
  }

  function moveBucket(index, dir) {
    setConfig(prev => {
      const buckets = [...prev.buckets];
      const target = index + dir;
      if (target < 0 || target >= buckets.length) return prev;
      [buckets[index], buckets[target]] = [buckets[target], buckets[index]];
      return { ...prev, buckets };
    });
    setDirty(true);
  }

  function removeBucket(index) {
    if (!confirm('Delete this bucket?')) return;
    setConfig(prev => {
      const buckets = [...prev.buckets];
      buckets.splice(index, 1);
      return { ...prev, buckets };
    });
    setDirty(true);
  }

  function addBucket() {
    setConfig(prev => ({
      ...prev,
      buckets: [
        ...prev.buckets,
        { id: newId(), name: 'New bucket', rules: [{ type: 'sender-domain', value: '' }] },
      ],
    }));
    setDirty(true);
  }

  async function handleSave() {
    if (!config) return;
    setSaving(true);
    try {
      const res = await gmailApi.saveInboxConfig(config);
      setConfig(res.config);
      setSavedAt(Date.now());
      setDirty(false);
    } catch (err) {
      alert('Failed to save: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleResetGeneric() {
    if (!confirm('Replace your config with the generic starter template? Your current buckets will be lost.')) return;
    setConfig(genericDefaultConfig());
    setDirty(true);
  }

  if (loading) {
    return <div className="inbox-loading"><span>loading settings…</span></div>;
  }

  if (!config) {
    return <div className="inbox-loading"><span>no config yet</span></div>;
  }

  return (
    <div className="inbox-settings">
      <header className="inbox-settings-header">
        <div>
          <h1 className="inbox-settings-title">Inbox settings</h1>
          <p className="inbox-settings-subtitle">
            Define your own buckets and the rules that sort emails into them.
            Rules within a bucket are OR'd — any match places the email in that bucket.
            Buckets are evaluated top-to-bottom; first match wins (except cross-cutting).
          </p>
        </div>
        <div className="inbox-settings-header-actions">
          <a className="inbox-settings-back" href="/inbox">← back to inbox</a>
          <button
            className="inbox-settings-save"
            onClick={handleSave}
            disabled={!dirty || saving}
          >
            {saving ? 'saving…' : dirty ? 'save changes' : savedAt ? 'saved' : 'up to date'}
          </button>
        </div>
      </header>

      <div className="bucket-list">
        {config.buckets.map((bucket, i) => (
          <BucketEditor
            key={bucket.id}
            bucket={bucket}
            index={i}
            total={config.buckets.length}
            onChange={(b) => updateBucket(i, b)}
            onMove={(dir) => moveBucket(i, dir)}
            onRemove={() => removeBucket(i)}
          />
        ))}
      </div>

      <div className="inbox-settings-footer">
        <button className="add-bucket" onClick={addBucket}>+ add bucket</button>
        <button className="reset-link" onClick={handleResetGeneric}>
          reset to generic template
        </button>
      </div>
    </div>
  );
}
