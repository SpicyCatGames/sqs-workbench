import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { CodeBuildProject } from '../../lib/codeBuildApi';
import { formatIso, isRepositorySource } from './CodeBuildUi';

export function ProjectOverviewTab({ project }: { project: CodeBuildProject }) {
  const tags = useMemo(() => Object.entries(project.tags), [project.tags]);

  return (
    <>
      <div className="kv-grid" style={{ marginBottom: 16 }}>
        <div className="kv-row">
          <div className="kv-label">Project name</div>
          <div className="kv-value">{project.name}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Project ARN</div>
          <div className="kv-value kv-mono">{project.arn || '—'}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Source type</div>
          <div className="kv-value">{project.source.type.replace(/_/g, ' ')}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Source location</div>
          <div className="kv-value kv-mono">
            {project.source.location ||
              (project.source.type === 'NO_SOURCE' ? 'No external source' : '—')}
          </div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Environment image</div>
          <div className="kv-value kv-mono">{project.environment.image || '—'}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Compute / type</div>
          <div className="kv-value">
            {project.environment.computeType.replace('BUILD_GENERAL1_', '')} ·{' '}
            {project.environment.type.replace(/_/g, ' ').toLowerCase()}
          </div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Service role</div>
          <div className="kv-value kv-mono">{project.serviceRole || '—'}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Artifacts</div>
          <div className="kv-value">
            {project.artifacts.type === 'S3' ? (
              <>
                S3 · <span className="mono">{project.artifacts.location || '—'}</span>
                {project.artifacts.name ? ` / ${project.artifacts.name}` : ''}
                {project.artifacts.path ? ` (${project.artifacts.path})` : ''}
              </>
            ) : (
              'No artifacts'
            )}
          </div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Build timeout</div>
          <div className="kv-value">
            {project.timeoutInMinutes} minutes · queued timeout {project.queuedTimeoutInMinutes} minutes
          </div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Privileged mode</div>
          <div className="kv-value">{project.environment.privilegedMode ? 'Enabled' : 'Disabled'}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Created</div>
          <div className="kv-value">{formatIso(project.created)}</div>
        </div>
        <div className="kv-row">
          <div className="kv-label">Last modified</div>
          <div className="kv-value">{formatIso(project.lastModified)}</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-title-row">
          <h2 className="card-title">Environment variables</h2>
          <Link className="link-btn" to={`/codebuild/projects/${encodeURIComponent(project.name)}/edit`}>
            Edit project
          </Link>
        </div>
        {project.environment.environmentVariables.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
            No environment variables are set on this project.
          </p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Value</th>
                <th>Type</th>
              </tr>
            </thead>
            <tbody>
              {project.environment.environmentVariables.map((v) => (
                <tr key={v.name}>
                  <td className="mono">{v.name}</td>
                  <td className="mono">{v.value || '—'}</td>
                  <td>{v.type.replace(/_/g, ' ').toLowerCase()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card card-pad">
        <h2 className="card-title">Tags</h2>
        {tags.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>No tags.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {tags.map(([key, value]) => (
              <span className="badge" key={key}>
                {key}
                {value ? ` = ${value}` : ''}
              </span>
            ))}
          </div>
        )}
        {isRepositorySource(project.source) && (
          <p className="muted" style={{ marginTop: 12, fontSize: 12 }}>
            This project clones from {project.source.location || 'a repository'} on each build.
          </p>
        )}
      </div>
    </>
  );
}
