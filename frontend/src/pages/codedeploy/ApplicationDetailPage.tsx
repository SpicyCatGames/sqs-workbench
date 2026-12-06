import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Layers, Rocket, Trash2 } from 'lucide-react';
import {
  codeDeployApi,
  type DeployApplication,
  type DeploymentGroup,
  type DeploymentInfo,
} from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, ErrorState, SkeletonRows, Tabs, type TabDef } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useReload } from '../../lib/useReload';
import { PlatformBadge, formatIso } from './CodeDeployUi';
import { DeploymentGroupsTab } from './DeploymentGroupsTab';
import { DeploymentsTab } from './DeploymentsTab';

const TABS: TabDef[] = [
  { id: 'deployments', label: 'Deployments', icon: <Rocket size={14} /> },
  { id: 'groups', label: 'Deployment groups', icon: <Layers size={14} /> },
];

export function ApplicationDetailPage() {
  const { name: routeName } = useParams<{ name: string }>();
  const appName = routeName ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [application, setApplication] = useState<DeployApplication | null>(null);
  const [groups, setGroups] = useState<DeploymentGroup[]>([]);
  const [deployments, setDeployments] = useState<DeploymentInfo[]>([]);
  const [tab, setTab] = useState('deployments');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [app, groupRes, deploymentRes] = await Promise.all([
      codeDeployApi.getApplication(appName),
      codeDeployApi.listDeploymentGroups(appName),
      codeDeployApi.listDeployments({ applicationName: appName }),
    ]);
    setApplication(app);
    setGroups(groupRes.groups);
    setDeployments(deploymentRes.deployments);
  }, [appName]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await codeDeployApi.deleteApplication(appName);
      toast('success', 'Application deleted', appName);
      navigate('/codedeploy');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/codedeploy">CodeDeploy</Link>
        <span className="sep">/</span>
        <Link to="/codedeploy">Applications</Link>
        <span className="sep">/</span>
        <span>{appName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{appName}</h1>
            {application && <PlatformBadge platform={application.computePlatform} />}
          </div>
          <div className="detail-meta">
            <span className="mono">{application?.id || '—'}</span>
            {application?.createTime && <span>Created {formatIso(application.createTime)}</span>}
            <span>
              {groups.length} deployment group{groups.length === 1 ? '' : 's'} · {deployments.length} deployment
              {deployments.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => setTab('deployments')} disabled={!application}>
            <Rocket size={14} /> Deployments
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={!application}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={6} />
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && application && tab === 'deployments' && (
        <DeploymentsTab
          application={application}
          groups={groups}
          deployments={deployments}
          loading={loading}
          error=""
          onReload={() => void load()}
        />
      )}

      {!loading && !error && application && tab === 'groups' && (
        <DeploymentGroupsTab
          application={application}
          groups={groups}
          loading={loading}
          error=""
          onReload={() => void load()}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete application?"
        message={
          <>
            Delete application <strong>{appName}</strong>? All of its deployment groups and deployment history are
            removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete application"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
