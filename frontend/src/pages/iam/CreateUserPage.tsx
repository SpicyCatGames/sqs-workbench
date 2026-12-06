import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { iamApi, type IamGroupSummary, type IamPolicySummary } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Button, Field, TextInput } from '../../components/ui';
import { TagEditor, entriesToTags, type TagEntry } from './IamUi';

export function CreateUserPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [userName, setUserName] = useState('');
  const [path, setPath] = useState('/');
  const [groups, setGroups] = useState<IamGroupSummary[]>([]);
  const [policies, setPolicies] = useState<IamPolicySummary[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());
  const [selectedPolicies, setSelectedPolicies] = useState<Set<string>>(new Set());
  const [tags, setTags] = useState<TagEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useReload(async () => {
    const [g, p] = await Promise.all([iamApi.listGroups(), iamApi.listPolicies('Local', false)]);
    setGroups(g.groups);
    setPolicies(p.policies);
  });

  const toggle = (set: Set<string>, value: string, apply: (next: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    apply(next);
  };

  const handleCreate = async () => {
    setSaving(true);
    setError('');
    try {
      await iamApi.createUser({ userName: userName.trim(), path: path.trim() || '/', tags: entriesToTags(tags) });
      const failures: string[] = [];
      for (const groupName of selectedGroups) {
        try {
          await iamApi.addUserToGroup(userName.trim(), groupName);
        } catch {
          failures.push(`group ${groupName}`);
        }
      }
      for (const arn of selectedPolicies) {
        try {
          await iamApi.attachUserPolicy(userName.trim(), arn);
        } catch {
          failures.push(`policy ${arn}`);
        }
      }
      if (failures.length > 0) {
        toast('info', 'User created with warnings', `Could not attach: ${failures.join(', ')}`);
      } else {
        toast('success', 'User created', userName.trim());
      }
      navigate(`/iam/users/${encodeURIComponent(userName.trim())}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="breadcrumbs" style={{ marginBottom: 6 }}>
            <button type="button" className="link-btn" onClick={() => navigate('/iam/users')}>Users</button>
            <span className="sep">/</span>
            <span>Create user</span>
          </div>
          <h1 className="page-title">Create user</h1>
          <p className="page-description">
            Specify the user name and optionally add the user to groups, attach managed policies and add tags.
            Console passwords and access keys can be created from the user detail page.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/iam/users')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!userName.trim()}>
            <UserPlus size={15} /> Create user
          </Button>
        </div>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">User details</h2>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <Field label="User name" hint="Up to 64 characters: letters, numbers and +=,.@-_">
            <TextInput value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="alice" spellCheck={false} />
          </Field>
          <Field label="Path" hint="Organize users, e.g. /division/engineering/">
            <TextInput value={path} onChange={(e) => setPath(e.target.value)} placeholder="/" spellCheck={false} />
          </Field>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Add user to groups</h2>
        <p className="card-subtitle">Group memberships grant the group's permissions to the user.</p>
        {groups.length === 0 ? (
          <p className="muted" style={{ marginTop: 10 }}>No groups yet. You can create groups from the Groups page.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
            {groups.map((g) => (
              <label key={g.groupName} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
                <input
                  type="checkbox"
                  className="row-check"
                  checked={selectedGroups.has(g.groupName)}
                  onChange={() => toggle(selectedGroups, g.groupName, setSelectedGroups)}
                />
                <strong>{g.groupName}</strong>
                <span className="muted mono" style={{ fontSize: 12 }}>{g.arn}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Attach customer managed policies</h2>
        <p className="card-subtitle">AWS managed policies can be attached from the user detail page.</p>
        {policies.length === 0 ? (
          <p className="muted" style={{ marginTop: 10 }}>No customer managed policies yet. You can create policies from the Policies page.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, maxHeight: 260, overflowY: 'auto' }}>
            {policies.map((p) => (
              <label key={p.arn} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
                <input
                  type="checkbox"
                  className="row-check"
                  checked={selectedPolicies.has(p.arn)}
                  onChange={() => toggle(selectedPolicies, p.arn, setSelectedPolicies)}
                />
                <strong>{p.policyName}</strong>
                <span className="muted mono" style={{ fontSize: 12 }}>{p.arn}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="card card-pad">
        <h2 className="card-title">Tags</h2>
        <p className="card-subtitle">Key-value pairs to organize and identify the user.</p>
        <div style={{ marginTop: 10 }}>
          <TagEditor entries={tags} onChange={setTags} />
        </div>
      </div>
    </div>
  );
}
