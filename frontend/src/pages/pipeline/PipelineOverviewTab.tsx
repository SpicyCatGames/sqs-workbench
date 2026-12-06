import { useState } from 'react';
import { Ban, CheckCircle2, Play, RefreshCw, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import { codePipelineApi, type PipelineState } from '../../lib/codePipelineApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Field, Modal, Textarea } from '../../components/ui';
import {
  ActionStatusBadge,
  CategoryBadge,
  StageStatusBadge,
  formatIso,
} from './PipelineUi';

interface Props {
  name: string;
  state: PipelineState | null;
  stages: Array<{ name: string; actions: { name: string; category: string; provider: string }[] }>;
  onChanged: () => void;
}

interface ApprovalTarget {
  stageName: string;
  actionName: string;
  token: string;
}

export function PipelineOverviewTab({ name, state, stages, onChanged }: Props) {
  const { toast } = useToast();
  const [busyStage, setBusyStage] = useState('');
  const [approval, setApproval] = useState<ApprovalTarget | null>(null);
  const [summary, setSummary] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);

  const stateFor = (stageName: string) => state?.stages.find((s) => s.name === stageName);

  const toggleTransition = async (stageName: string, enabled: boolean) => {
    setBusyStage(stageName);
    try {
      await codePipelineApi.setStageTransition(name, stageName, enabled);
      toast('success', enabled ? 'Stage transition enabled' : 'Stage transition disabled', stageName);
      onChanged();
    } catch (err) {
      toast('error', 'Could not update transition', errorMessage(err));
    } finally {
      setBusyStage('');
    }
  };

  const retryStage = async (stageName: string, executionId: string) => {
    setBusyStage(stageName);
    try {
      await codePipelineApi.retryStage(name, stageName, executionId);
      toast('success', 'Stage retry started', stageName);
      onChanged();
    } catch (err) {
      toast('error', 'Retry failed', errorMessage(err));
    } finally {
      setBusyStage('');
    }
  };

  const submitApproval = async (status: 'Approved' | 'Rejected') => {
    if (!approval) return;
    setApprovalBusy(true);
    try {
      await codePipelineApi.putApproval(name, approval.stageName, approval.actionName, approval.token, status, summary);
      toast('success', `Approval ${status.toLowerCase()}`, `${approval.stageName} / ${approval.actionName}`);
      setApproval(null);
      setSummary('');
      onChanged();
    } catch (err) {
      toast('error', 'Approval failed', errorMessage(err));
    } finally {
      setApprovalBusy(false);
    }
  };

  if (stages.length === 0) {
    return (
      <div className="card card-pad">
        <p className="muted" style={{ margin: 0 }}>
          This pipeline has no stages.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="card card-pad">
        <div className="card-title-row">
          <div>
            <h2 className="card-title">Stage graph</h2>
            <p className="card-subtitle">
              Stages run left to right. Disable an inbound transition to hold a stage, or retry a failed stage
              without starting a new execution.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onChanged}>
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>

        <div className="pipeline-flow">
          {stages.map((stage) => {
            const stageState = stateFor(stage.name);
            const actions = stage.actions.map((action) => {
              const actionState = stageState?.actions.find((a) => a.name === action.name);
              return { ...action, state: actionState };
            });
            const canRetry = stageState?.status === 'Failed' && !!stageState.executionId;
            return (
              <div className="pipeline-stage" key={stage.name}>
                <div className="pipeline-stage-head">
                  <div className="pipeline-stage-name">{stage.name}</div>
                  <StageStatusBadge
                    status={stageState?.status ?? ''}
                    enabled={stageState?.transitionEnabled !== false}
                  />
                </div>

                <div className="pipeline-stage-actions">
                  {actions.map((action) => {
                    const isApproval = action.category === 'Approval';
                    const waiting = isApproval && action.state?.status === 'InProgress' && action.state.token;
                    return (
                      <div className="pipeline-action" key={action.name}>
                        <div className="pipeline-action-row">
                          <span className="pipeline-action-name">{action.name}</span>
                          <ActionStatusBadge status={action.state?.status ?? ''} />
                        </div>
                        <div className="pipeline-action-meta">
                          <CategoryBadge category={action.category} />
                          <span className="mono">{action.provider}</span>
                        </div>
                        {action.state?.summary && (
                          <div className="pipeline-action-summary">{action.state.summary}</div>
                        )}
                        {action.state?.lastStatusChange && (
                          <div className="pipeline-action-time">
                            {formatIso(action.state.lastStatusChange)}
                          </div>
                        )}
                        {waiting && (
                          <div className="pipeline-approval-actions">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() =>
                                setApproval({
                                  stageName: stage.name,
                                  actionName: action.name,
                                  token: action.state!.token!,
                                })
                              }
                            >
                              <ThumbsUp size={13} /> Review
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pipeline-stage-footer">
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busyStage === stage.name}
                    onClick={() =>
                      void toggleTransition(stage.name, stageState?.transitionEnabled === false)
                    }
                    title={
                      stageState?.transitionEnabled === false
                        ? 'Enable the inbound transition for this stage'
                        : 'Disable the inbound transition for this stage'
                    }
                  >
                    {stageState?.transitionEnabled === false ? (
                      <>
                        <Play size={13} /> Enable transition
                      </>
                    ) : (
                      <>
                        <Ban size={13} /> Disable transition
                      </>
                    )}
                  </Button>
                  {canRetry && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyStage === stage.name}
                      onClick={() => void retryStage(stage.name, stageState!.executionId)}
                    >
                      <RotateCcw size={13} /> Retry stage
                    </Button>
                  )}
                </div>
                {stageState?.transitionEnabled === false && stageState.transitionReason && (
                  <div className="pipeline-stage-note">{stageState.transitionReason}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        open={!!approval}
        title="Review manual approval"
        subtitle={approval ? `${approval.stageName} · ${approval.actionName}` : undefined}
        onClose={() => setApproval(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setApproval(null)} disabled={approvalBusy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void submitApproval('Rejected')}
              loading={approvalBusy}
            >
              <ThumbsDown size={14} /> Reject
            </Button>
            <Button
              variant="primary"
              onClick={() => void submitApproval('Approved')}
              loading={approvalBusy}
            >
              <CheckCircle2 size={14} /> Approve
            </Button>
          </>
        }
      >
        <Field label="Comments" hint="Sent back to the pipeline as the approval summary (up to 512 characters).">
          <Textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value.slice(0, 512))}
            placeholder="Looks good to ship"
            rows={4}
          />
        </Field>
      </Modal>
    </>
  );
}
