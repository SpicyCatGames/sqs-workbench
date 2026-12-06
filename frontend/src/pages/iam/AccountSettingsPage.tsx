import { useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { iamApi, type IamPasswordPolicy } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, Field, IconButton, Modal, NumberInput, Select, Spinner, TextInput, Toggle } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function AccountSettingsPage() {
  const { toast } = useToast();
  const [aliases, setAliases] = useState<string[]>([]);
  const [policy, setPolicy] = useState<IamPasswordPolicy | null>(null);
  const [aliasOpen, setAliasOpen] = useState(false);
  const [aliasValue, setAliasValue] = useState('');
  const [aliasSaving, setAliasSaving] = useState(false);
  const [aliasError, setAliasError] = useState('');
  const [aliasDeleteTarget, setAliasDeleteTarget] = useState<string | null>(null);
  const [aliasDeleting, setAliasDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [a, p] = await Promise.all([iamApi.listAccountAliases(), iamApi.getAccountPasswordPolicy()]);
    setAliases(a.aliases);
    setPolicy(p.policy);
  });

  const handleCreateAlias = async () => {
    setAliasSaving(true);
    setAliasError('');
    try {
      await iamApi.createAccountAlias(aliasValue);
      toast('success', 'Account alias created', aliasValue.trim().toLowerCase());
      setAliasValue('');
      setAliasOpen(false);
      await load();
    } catch (err) {
      setAliasError(errorMessage(err));
    } finally {
      setAliasSaving(false);
    }
  };

  const handleDeleteAlias = async () => {
    if (!aliasDeleteTarget) return;
    setAliasDeleting(true);
    try {
      await iamApi.deleteAccountAlias(aliasDeleteTarget);
      toast('success', 'Account alias deleted', aliasDeleteTarget);
      setAliasDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setAliasDeleting(false);
    }
  };

  const signInUrl = (alias: string) => `https://${alias}.signin.aws.amazon.com/console`;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Account settings</h1>
          <p className="page-description">
            The account alias customizes the console sign-in URL, and the password policy controls IAM user password requirements.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
        </div>
      </div>

      {loading && <Spinner label="Loading account settings…" />}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && (
        <>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <div className="card-title-row" style={{ marginBottom: 4 }}>
              <h2 className="card-title">Account alias</h2>
              <span style={{ flex: 1 }} />
              <Button variant="secondary" size="sm" onClick={() => { setAliasValue(''); setAliasError(''); setAliasOpen(true); }}>
                {aliases.length === 0 ? <><Plus size={13} /> Create alias</> : <><Pencil size={13} /> Change alias</>}
              </Button>
            </div>
            <p className="card-subtitle">Appears in the sign-in URL instead of the account ID.</p>
            {aliases.length === 0 ? (
              <div style={{ marginTop: 12 }}>
                <EmptyState title="No account alias" description="Create an alias to get a friendly sign-in URL like https://my-company.signin.aws.amazon.com/console." />
              </div>
            ) : (
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table className="data-table">
                  <thead><tr><th>Alias</th><th>Sign-in URL</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                  <tbody>
                    {aliases.map((a) => (
                      <tr key={a}>
                        <td style={{ fontWeight: 600 }}>{a}</td>
                        <td className="mono" style={{ fontSize: 12.5, wordBreak: 'break-all' }}>{signInUrl(a)}</td>
                        <td>
                          <div className="row-actions">
                            <IconButton className="danger" title="Delete alias" onClick={() => setAliasDeleteTarget(a)}>
                              <Trash2 size={15} />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <PasswordPolicyCard policy={policy} onChanged={() => void load()} />
        </>
      )}

      <Modal
        open={aliasOpen}
        title={aliases.length === 0 ? 'Create account alias' : 'Change account alias'}
        subtitle="3-63 characters, lowercase letters, numbers and hyphens. Creating a new alias replaces the existing one."
        onClose={() => setAliasOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAliasOpen(false)} disabled={aliasSaving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreateAlias()} disabled={!aliasValue.trim()} loading={aliasSaving}>
              Save alias
            </Button>
          </>
        }
      >
        {aliasError && <div className="inline-error">{aliasError}</div>}
        <Field label="Account alias" hint="Example sign-in URL: https://<alias>.signin.aws.amazon.com/console">
          <TextInput value={aliasValue} onChange={(e) => setAliasValue(e.target.value)} placeholder="my-company" spellCheck={false} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!aliasDeleteTarget}
        title="Delete account alias?"
        message={<>Delete account alias <strong>{aliasDeleteTarget}</strong>? The sign-in URL reverts to using the account ID.</>}
        confirmLabel="Delete alias"
        loading={aliasDeleting}
        onConfirm={() => void handleDeleteAlias()}
        onClose={() => setAliasDeleteTarget(null)}
      />
    </div>
  );
}

// ------------------------------------------------------- password policy

function PasswordPolicyCard({ policy, onChanged }: { policy: IamPasswordPolicy | null; onChanged: () => void }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<IamPasswordPolicy>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const openEditor = () => {
    setForm({
      minimumPasswordLength: policy?.minimumPasswordLength ?? 8,
      requireSymbols: policy?.requireSymbols ?? true,
      requireNumbers: policy?.requireNumbers ?? true,
      requireUppercaseCharacters: policy?.requireUppercaseCharacters ?? true,
      requireLowercaseCharacters: policy?.requireLowercaseCharacters ?? true,
      allowUsersToChangePassword: policy?.allowUsersToChangePassword ?? true,
      hardExpiry: policy?.hardExpiry ?? false,
      maxPasswordAge: policy?.maxPasswordAge,
      passwordReusePrevention: policy?.passwordReusePrevention,
    });
    setError('');
    setEditing(true);
  };

  const set = (patch: Partial<IamPasswordPolicy>) => setForm((f) => ({ ...f, ...patch }));

  const handleSave = async () => {
    if ((form.minimumPasswordLength ?? 8) < 6 || (form.minimumPasswordLength ?? 8) > 128) {
      setError('Minimum password length must be between 6 and 128.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await iamApi.updateAccountPasswordPolicy({
        ...form,
        maxPasswordAge: form.maxPasswordAge || undefined,
        passwordReusePrevention: form.passwordReusePrevention || undefined,
      });
      toast('success', 'Password policy saved');
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await iamApi.deleteAccountPasswordPolicy();
      toast('success', 'Password policy deleted');
      onChanged();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const rows: [string, string][] = policy
    ? [
        ['Minimum length', String(policy.minimumPasswordLength ?? '—')],
        ['Require symbols', yesNo(policy.requireSymbols)],
        ['Require numbers', yesNo(policy.requireNumbers)],
        ['Require uppercase', yesNo(policy.requireUppercaseCharacters)],
        ['Require lowercase', yesNo(policy.requireLowercaseCharacters)],
        ['Users can change password', yesNo(policy.allowUsersToChangePassword)],
        ['Prevent reuse', policy.passwordReusePrevention ? `Last ${policy.passwordReusePrevention} passwords` : 'Allowed'],
        ['Maximum age', policy.maxPasswordAge ? `${policy.maxPasswordAge} days` : 'Never expires'],
        ['Hard expiry', yesNo(policy.hardExpiry)],
      ]
    : [];

  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 4 }}>
        <h2 className="card-title">Password policy</h2>
        <span style={{ flex: 1 }} />
        {policy ? (
          <>
            <Button variant="ghost" size="sm" loading={deleting} onClick={() => void handleDelete()}>Delete policy</Button>
            <Button variant="secondary" size="sm" onClick={openEditor}><Pencil size={13} /> Edit policy</Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={openEditor}><Plus size={13} /> Set password policy</Button>
        )}
      </div>
      {!policy ? (
        <EmptyState title="No password policy" description="Without a policy, passwords default to a minimum of 8 characters with no complexity requirements." />
      ) : (
        <div className="kv-grid" style={{ marginTop: 12 }}>
          {rows.map(([label, value]) => (
            <div className="kv-row" key={label}>
              <dt className="kv-label">{label}</dt>
              <dd className="kv-value">{value}</dd>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={editing}
        title={policy ? 'Edit password policy' : 'Set password policy'}
        onClose={() => setEditing(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleSave()} loading={saving}>Save policy</Button>
          </>
        }
      >
        {error && <div className="inline-error">{error}</div>}
        <Field label="Minimum password length" hint="Between 6 and 128 characters.">
          <NumberInput
            value={form.minimumPasswordLength ?? 8}
            min={6}
            max={128}
            onChange={(e) => set({ minimumPasswordLength: Number(e.target.value) })}
            style={{ maxWidth: 200 }}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginBottom: 14 }}>
          <Toggle label="Require symbols (!@#$…)" checked={!!form.requireSymbols} onChange={(v) => set({ requireSymbols: v })} />
          <Toggle label="Require numbers (0-9)" checked={!!form.requireNumbers} onChange={(v) => set({ requireNumbers: v })} />
          <Toggle label="Require uppercase (A-Z)" checked={!!form.requireUppercaseCharacters} onChange={(v) => set({ requireUppercaseCharacters: v })} />
          <Toggle label="Require lowercase (a-z)" checked={!!form.requireLowercaseCharacters} onChange={(v) => set({ requireLowercaseCharacters: v })} />
          <Toggle label="Allow users to change password" checked={!!form.allowUsersToChangePassword} onChange={(v) => set({ allowUsersToChangePassword: v })} />
          <Toggle label="Prevent password reuse expiry (hard expiry)" checked={!!form.hardExpiry} onChange={(v) => set({ hardExpiry: v })} />
        </div>
        <div className="form-grid">
          <Field label="Maximum password age (days)" hint="Blank means passwords never expire.">
            <NumberInput
              value={form.maxPasswordAge ?? ''}
              min={1}
              max={1095}
              placeholder="Never"
              onChange={(e) => set({ maxPasswordAge: e.target.value ? Number(e.target.value) : undefined })}
            />
          </Field>
          <Field label="Password reuse prevention" hint="Blank means reuse is allowed.">
            <Select
              value={form.passwordReusePrevention ? String(form.passwordReusePrevention) : ''}
              onChange={(e) => set({ passwordReusePrevention: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">Allow reuse</option>
              {[1, 2, 3, 5, 10, 24].map((n) => (
                <option key={n} value={n}>Remember last {n} password{n === 1 ? '' : 's'}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function yesNo(v: boolean | undefined): string {
  if (v === undefined) return '—';
  return v ? 'Yes' : 'No';
}
