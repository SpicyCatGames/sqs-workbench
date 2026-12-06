import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react';
import {
  codeDeployApi,
  type ComputePlatform,
  type DeploymentConfig,
} from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Select,
  SkeletonRows,
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PlatformBadge, formatIso } from './CodeDeployUi';

export function DeploymentConfigsPage() {
  const { toast } = useToast();
  const [configs, setConfigs] = useState<DeploymentConfig[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<ComputePlatform>('Server');
  const [minimumType, setMinimumType] = useState('FLEET_PERCENTAGE');
  const [minimumValue, setMinimumValue] = useState(100);
  const [trafficType, setTrafficType] = useState('AllAtOnce');
  const [canaryPercentage, setCanaryPercentage] = useState(10);
  const [canaryInterval, setCanaryInterval] = useState(5);
  const [linearPercentage, setLinearPercentage] = useState(10);
  const [linearInterval, setLinearInterval] = useState(5);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeploymentConfig | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await codeDeployApi.listDeploymentConfigs();
    setConfigs(res.configs);
  });

  const grouped = useMemo(() => {
    const order = ['Server', 'Lambda', 'ECS'];
    return order
      .map((p) => ({ platform: p, items: configs.filter((c) => c.computePlatform === p) }))
      .filter((g) => g.items.length > 0);
  }, [configs]);

  const openCreate = () => {
    setName('');
    setPlatform('Server');
    setMinimumType('FLEET_PERCENTAGE');
    setMinimumValue(100);
    setTrafficType('AllAtOnce');
    setFormError('');
    setCreateOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError('');
    try {
      await codeDeployApi.createDeploymentConfig({
        name,
        computePlatform: platform,
        minimumHealthyType: minimumType,
        minimumHealthyValue: minimumValue,
        trafficRoutingType: trafficType,
        canaryPercentage,
        canaryInterval,
        timeBasedLinearPercentage: linearPercentage,
        timeBasedLinearInterval: linearInterval,
      });
      toast('success', 'Deployment configuration created', name);
      setCreateOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await codeDeployApi.deleteDeploymentConfig(deleteTarget.name);
      toast('success', 'Deployment configuration deleted', deleteTarget.name);
      setDeleteTarget(null);
      await load();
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
        <span>Deployment configurations</span>
      </div>

      <div className="page-header">
        <div>
          <h1 className="page-title">Deployment configurations</h1>
          <p className="page-description">
            A deployment configuration defines the rules that determine how fast traffic moves during a
            deployment: healthy host thresholds for EC2, or canary and linear traffic shifting for Lambda and ECS.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} /> Create configuration
          </Button>
        </div>
      </div>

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

      {!loading && !error && configs.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Settings2 size={28} />}
            title="No deployment configurations"
            description="Create a configuration to control how traffic shifts during deployments."
          />
        </div>
      )}

      {!loading &&
        !error &&
        grouped.map((group) => (
          <div className="card card-pad" style={{ marginBottom: 16 }} key={group.platform}>
            <div className="card-title-row">
              <h2 className="card-title">
                {group.platform} configurations
              </h2>
              <PlatformBadge platform={group.platform} />
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Configuration name</th>
                    <th>Rule</th>
                    <th>Type</th>
                    <th>Created</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((config) => (
                    <tr key={config.name}>
                      <td>
                        <div className="qname mono" style={{ fontSize: 12.5 }}>{config.name}</div>
                      </td>
                      <td>
                        {config.minimumHealthyHosts
                          ? `${config.minimumHealthyHosts.value}% of the fleet must stay healthy (${
                              config.minimumHealthyHosts.type === 'FLEET_PERCENTAGE'
                                ? 'fleet percentage'
                                : 'host count'
                            })`
                          : config.trafficRoutingType
                            ? config.trafficRoutingType === 'AllAtOnce'
                              ? 'Shift all traffic at once'
                              : config.trafficRoutingType === 'TimeBasedCanary'
                                ? 'Canary: a small percentage first, then the rest'
                                : 'Linear: shift traffic in equal increments'
                            : 'AWS managed'}
                      </td>
                      <td>{config.custom ? 'Custom' : 'AWS managed'}</td>
                      <td>{config.custom ? formatIso(config.createTime) : '—'}</td>
                      <td>
                        <div className="row-actions">
                          <IconButton
                            className="danger"
                            title={config.custom ? 'Delete configuration' : 'AWS managed configurations cannot be deleted'}
                            disabled={!config.custom}
                            onClick={() => setDeleteTarget(config)}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      <Modal
        open={createOpen}
        title="Create deployment configuration"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving} disabled={!name.trim()}>
              Create configuration
            </Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <div className="form-grid">
          <Field
            label="Configuration name"
            className="span-2"
            hint="Names starting with CodeDeployDefault. are reserved for AWS managed configurations."
          >
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-deployment-config"
              spellCheck={false}
            />
          </Field>
          <Field label="Compute platform">
            <Select value={platform} onChange={(e) => setPlatform(e.target.value as ComputePlatform)}>
              <option value="Server">EC2 / on-premises</option>
              <option value="Lambda">AWS Lambda</option>
              <option value="ECS">Amazon ECS</option>
            </Select>
          </Field>
        </div>

        {platform === 'Server' ? (
          <div className="form-grid">
            <Field label="Minimum healthy hosts type">
              <Select value={minimumType} onChange={(e) => setMinimumType(e.target.value)}>
                <option value="FLEET_PERCENTAGE">Fleet percentage</option>
                <option value="HOST_COUNT">Host count</option>
              </Select>
            </Field>
            <Field label={minimumType === 'HOST_COUNT' ? 'Minimum healthy hosts' : 'Minimum healthy percentage'}>
              <TextInput
                type="number"
                min={1}
                max={minimumType === 'HOST_COUNT' ? 1000 : 100}
                value={minimumValue}
                onChange={(e) => setMinimumValue(Number(e.target.value))}
              />
            </Field>
          </div>
        ) : (
          <div className="form-grid">
            <Field label="Traffic routing">
              <Select value={trafficType} onChange={(e) => setTrafficType(e.target.value)}>
                <option value="AllAtOnce">All at once</option>
                <option value="TimeBasedCanary">Canary</option>
                <option value="TimeBasedLinear">Linear</option>
              </Select>
            </Field>
            {trafficType === 'TimeBasedCanary' && (
              <>
                <Field label="Canary percentage">
                  <TextInput
                    type="number"
                    min={1}
                    max={99}
                    value={canaryPercentage}
                    onChange={(e) => setCanaryPercentage(Number(e.target.value))}
                  />
                </Field>
                <Field label="Canary interval (minutes)">
                  <TextInput
                    type="number"
                    min={1}
                    value={canaryInterval}
                    onChange={(e) => setCanaryInterval(Number(e.target.value))}
                  />
                </Field>
              </>
            )}
            {trafficType === 'TimeBasedLinear' && (
              <>
                <Field label="Step percentage">
                  <TextInput
                    type="number"
                    min={1}
                    max={99}
                    value={linearPercentage}
                    onChange={(e) => setLinearPercentage(Number(e.target.value))}
                  />
                </Field>
                <Field label="Step interval (minutes)">
                  <TextInput
                    type="number"
                    min={1}
                    value={linearInterval}
                    onChange={(e) => setLinearInterval(Number(e.target.value))}
                  />
                </Field>
              </>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete deployment configuration?"
        message={
          <>
            Delete configuration <strong>{deleteTarget?.name}</strong>? Deployment groups that use it must be
            updated first.
          </>
        }
        confirmLabel="Delete configuration"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
