import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Disc, RefreshCw, Rocket, Search } from 'lucide-react';
import { ec2Api, type Ec2Ami } from '../../lib/ec2Api';
import { useReload } from '../../lib/useReload';
import { Badge, Button, EmptyState, ErrorState, SkeletonRows, TextInput } from '../../components/ui';
import { formatIsoDate } from '../../lib/useReload';

export function ImagesPage() {
  const navigate = useNavigate();
  const [images, setImages] = useState<Ec2Ami[]>([]);
  const [filter, setFilter] = useState('');

  const { loading, error, load } = useReload(async () => {
    const res = await ec2Api.listImages();
    setImages(res.images);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return images;
    return images.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.imageId.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.ownerAlias.toLowerCase().includes(q) ||
        i.ownerId.toLowerCase().includes(q) ||
        i.architecture.toLowerCase().includes(q),
    );
  }, [images, filter]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">AMIs</h1>
          <p className="page-description">
            Amazon Machine Images available on the configured endpoint. Launch an instance from any image, or inspect its architecture and root device.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/ec2/launch')}>
            <Rocket size={15} /> Launch instance
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by AMI name, ID, owner, platform or architecture…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {images.length} image{images.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && images.length === 0 && (
        <div className="card">
          <EmptyState icon={<Disc size={28} />} title="No AMIs" description="The endpoint did not return any machine images." />
        </div>
      )}

      {!loading && !error && images.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching AMIs" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>AMI name</th>
                <th>AMI ID</th>
                <th>Architecture</th>
                <th>Platform</th>
                <th>Owner</th>
                <th>Root device</th>
                <th>Visibility</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.imageId}>
                  <td className="queue-name-cell">
                    <div className="qname">{i.name || i.imageId}</div>
                    <div className="qurl" style={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.description || '—'}</div>
                  </td>
                  <td className="mono">{i.imageId}</td>
                  <td><Badge tone="fifo">{i.architecture || '—'}</Badge></td>
                  <td>{i.platform || '—'}</td>
                  <td>{i.ownerAlias || i.ownerId || '—'}</td>
                  <td className="mono">{i.rootDeviceType || '—'}</td>
                  <td>{i.public ? <Badge tone="success">Public</Badge> : <Badge>Private</Badge>}</td>
                  <td>{formatIsoDate(i.creationDate)}</td>
                  <td>
                    <div className="row-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/ec2/launch?imageId=${encodeURIComponent(i.imageId)}`)}
                        title="Launch instance from this AMI"
                      >
                        <Rocket size={13} /> Launch
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
