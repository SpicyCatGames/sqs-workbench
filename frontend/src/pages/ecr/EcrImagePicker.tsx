import { useEffect, useMemo, useState } from 'react';
import { Package, RefreshCw, Search } from 'lucide-react';
import { ecrApi, type EcrImage, type EcrRepository } from '../../lib/ecrApi';
import { errorMessage } from '../../lib/context';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  Select,
  SkeletonRows,
  TextInput,
} from '../../components/ui';
import { shortDigest } from './EcrUi';

/**
 * Picks a fully qualified ECR image reference (URI:tag) for a container.
 * Used by the ECS task definition form so users don't have to type URIs.
 */
export function EcrImagePicker({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (image: string) => void;
}) {
  const [repositories, setRepositories] = useState<EcrRepository[]>([]);
  const [repositoryName, setRepositoryName] = useState('');
  const [images, setImages] = useState<EcrImage[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError('');
    setRepositoryName('');
    setImages([]);
    setFilter('');
    ecrApi
      .listRepositories()
      .then((res) => {
        if (!alive) return;
        setRepositories(res.repositories);
        if (res.repositories.length > 0) setRepositoryName(res.repositories[0].repositoryName);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !repositoryName) return;
    let alive = true;
    setImagesLoading(true);
    setImages([]);
    ecrApi
      .listImages(repositoryName, 'TAGGED')
      .then((res) => {
        if (alive) setImages(res.images);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setImagesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, repositoryName, refreshKey]);

  const repository = repositories.find((r) => r.repositoryName === repositoryName) ?? null;

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return images;
    return images.filter(
      (image) => image.tags.some((t) => t.toLowerCase().includes(q)) || image.digest.toLowerCase().includes(q),
    );
  }, [images, filter]);

  return (
    <Modal
      open={open}
      title="Select an ECR image"
      subtitle="Images come from the private repositories in this registry."
      onClose={onClose}
      wide
      footer={<Button variant="secondary" onClick={onClose}>Cancel</Button>}
    >
      {error && <div className="inline-error">{error}</div>}
      {loading && <SkeletonRows rows={4} />}
      {!loading && repositories.length === 0 && (
        <EmptyState
          icon={<Package size={28} />}
          title="No repositories"
          description="Create a repository and push an image before referencing it here."
        />
      )}
      {!loading && repositories.length > 0 && (
        <>
          <div className="form-grid">
            <Field label="Repository">
              <Select value={repositoryName} onChange={(e) => setRepositoryName(e.target.value)}>
                {repositories.map((repo) => (
                  <option key={repo.repositoryArn || repo.repositoryName} value={repo.repositoryName}>
                    {repo.repositoryName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Filter images">
              <div style={{ position: 'relative' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
                />
                <TextInput
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Tag or digest…"
                  style={{ paddingLeft: 32 }}
                />
              </div>
            </Field>
          </div>

          {repository && (
            <p className="field-hint" style={{ marginTop: 0 }}>
              URI: <span className="mono">{repository.repositoryUri}</span>
            </p>
          )}

          {imagesLoading && <SkeletonRows rows={4} />}
          {!imagesLoading && images.length === 0 && (
            <EmptyState
              title="No tagged images"
              description="Push an image to this repository first — untagged images cannot be referenced by tag."
            />
          )}
          {!imagesLoading && images.length > 0 && filtered.length === 0 && (
            <EmptyState title="No matching images" description={`Nothing matches "${filter}".`} />
          )}
          {!imagesLoading && filtered.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tags</th>
                    <th>Digest</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((image) => (
                    <tr key={image.digest}>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {image.tags.map((tag) => (
                            <Badge key={tag} tone="success">{tag}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className="mono" title={image.digest}>{shortDigest(image.digest)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          {image.tags.map((tag) => (
                            <Button
                              key={tag}
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (!repository) return;
                                onSelect(`${repository.repositoryUri}:${tag}`);
                                onClose();
                              }}
                            >
                              Use :{tag}
                            </Button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRefreshKey((k) => k + 1)}
              disabled={imagesLoading}
            >
              <RefreshCw size={13} className={imagesLoading ? 'spin' : ''} /> Refresh
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
