import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, KeyRound, RefreshCw, ShieldCheck, Users, UserCog, FileText, Settings } from 'lucide-react';
import { iamApi } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload, formatIsoDate } from '../../lib/useReload';
import { Badge, Button, EmptyState, ErrorState } from '../../components/ui';
import { CardLink } from './IamUi';
import { Stat, Spinner } from '../../components/ui';

export function DashboardPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [aliases, setAliases] = useState<string[]>([]);
  const [hasPasswordPolicy, setHasPasswordPolicy] = useState<boolean | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [s, a, p] = await Promise.all([
      iamApi.getAccountSummary(),
      iamApi.listAccountAliases(),
      iamApi.getAccountPasswordPolicy(),
    ]);
    setSummary(s.counts);
    setAliases(a.aliases);
    setHasPasswordPolicy(p.policy !== null);
  });

  const signInAlias = aliases[0] ?? 'No alias set';
  const users = summary.Users ?? 0;
  const groups = summary.Groups ?? 0;
  const roles = summary.Roles ?? 0;
  const policies = summary.Policies ?? 0;

  const handleCredentialReport = async () => {
    setReportLoading(true);
    try {
      await iamApi.generateCredentialReport().catch(() => null);
      const report = await iamApi.getCredentialReportCsv();
      const blob = new Blob([report.csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'credential-report.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast('success', 'Credential report downloaded', report.generatedTime ? `Generated ${formatIsoDate(report.generatedTime)}` : undefined);
    } catch (err) {
      toast('error', 'Credential report failed', errorMessage(err));
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">IAM dashboard</h1>
          <p className="page-description">
            Identity and Access Management lets you manage users, groups, roles and permissions on the configured endpoint.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="secondary" onClick={() => void handleCredentialReport()} loading={reportLoading}>
            <Download size={15} /> Credential report
          </Button>
        </div>
      </div>

      {loading && <Spinner label="Loading IAM summary…" />}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && (
        <>
          <div className="stats-row">
            <Stat label="Users" value={users} icon={<Users size={18} />} />
            <Stat label="User groups" value={groups} icon={<UserCog size={18} />} />
            <Stat label="Roles" value={roles} icon={<KeyRound size={18} />} />
            <Stat label="Policies" value={policies} icon={<FileText size={18} />} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
            <div className="card card-pad">
              <h2 className="card-title">Sign-in</h2>
              <p className="card-subtitle">Console sign-in link for IAM users in this account</p>
              <div style={{ marginTop: 12 }}>
                <div className="kv-row" style={{ padding: 0 }}>
                  <dt className="kv-label">Account alias</dt>
                  <dd className="kv-value" style={{ fontWeight: 600 }}>{signInAlias}</dd>
                </div>
                {aliases[0] && (
                  <div className="mono" style={{ marginTop: 6, fontSize: 12.5, wordBreak: 'break-all' }}>
                    https://{aliases[0]}.signin.aws.amazon.com/console
                  </div>
                )}
                <div style={{ marginTop: 12 }}>
                  <Button variant="secondary" size="sm" onClick={() => navigate('/iam/account')}>
                    <Settings size={13} /> Manage account settings
                  </Button>
                </div>
              </div>
            </div>

            <div className="card card-pad">
              <h2 className="card-title">Security status</h2>
              <p className="card-subtitle">Best-practice checklist for this account</p>
              <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <li style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {hasPasswordPolicy ? <Badge tone="success">On</Badge> : <Badge tone="warn">Off</Badge>}
                  <span>Account password policy {hasPasswordPolicy ? 'is set' : 'is not set'}</span>
                </li>
                <li style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {(summary.AccountMFAEnabled ?? 0) > 0 ? <Badge tone="success">On</Badge> : <Badge tone="warn">Off</Badge>}
                  <span>Root account MFA {(summary.AccountMFAEnabled ?? 0) > 0 ? 'is enabled' : 'is not enabled'}</span>
                </li>
                <li style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {(summary.AccountAccessKeysPresent ?? 0) > 0 ? <Badge tone="warn">Present</Badge> : <Badge tone="success">None</Badge>}
                  <span>Root access keys {(summary.AccountAccessKeysPresent ?? 0) > 0 ? 'exist — consider removing them' : 'do not exist'}</span>
                </li>
              </ul>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginTop: 16 }}>
            <CardLink
              icon={<Users size={18} />}
              title="Users"
              description={`${users} user${users === 1 ? '' : 's'} — create users with console or programmatic access.`}
              onClick={() => navigate('/iam/users')}
            />
            <CardLink
              icon={<UserCog size={18} />}
              title="User groups"
              description={`${groups} group${groups === 1 ? '' : 's'} — attach policies once and add users to them.`}
              onClick={() => navigate('/iam/groups')}
            />
            <CardLink
              icon={<ShieldCheck size={18} />}
              title="Roles"
              description={`${roles} role${roles === 1 ? '' : 's'} — delegate access to services and accounts.`}
              onClick={() => navigate('/iam/roles')}
            />
            <CardLink
              icon={<FileText size={18} />}
              title="Policies"
              description={`${policies} customer polic${policies === 1 ? 'y' : 'ies'} — plus the full AWS managed catalog.`}
              onClick={() => navigate('/iam/policies')}
            />
          </div>

          {users + groups + roles === 0 && (
            <div className="card" style={{ marginTop: 16 }}>
              <EmptyState
                title="No IAM identities yet"
                description="Create a user, group or role to start managing access. Policies define what each identity can do."
                action={<Button variant="primary" onClick={() => navigate('/iam/users/create')}>Create a user</Button>}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
