import { Badge } from '../../components/ui';
import type { Ec2InstanceSummary, RulePermission } from '../../lib/ec2Api';

export function InstanceStateBadge({ state }: { state: string }) {
  switch (state) {
    case 'running':
      return <Badge tone="success">running</Badge>;
    case 'pending':
    case 'stopping':
    case 'shutting-down':
      return <Badge tone="warn">{state}</Badge>;
    case 'terminated':
      return <Badge tone="dlq">terminated</Badge>;
    case 'stopped':
      return <Badge>{state}</Badge>;
    default:
      return <Badge>{state || 'unknown'}</Badge>;
  }
}

export function instanceLabel(instance: Pick<Ec2InstanceSummary, 'name' | 'instanceId'>): string {
  return instance.name || instance.instanceId;
}

const PROTOCOL_LABELS: Record<string, string> = {
  '-1': 'All traffic',
  all: 'All traffic',
  tcp: 'TCP',
  udp: 'UDP',
  icmp: 'ICMP',
  icmpv6: 'ICMPv6',
};

export function protocolLabel(protocol: string): string {
  return PROTOCOL_LABELS[protocol.toLowerCase()] ?? protocol;
}

export function portsLabel(rule: Pick<RulePermission, 'protocol' | 'fromPort' | 'toPort'>): string {
  if (rule.protocol === '-1' || rule.protocol === 'all') return 'All';
  if (rule.protocol === 'icmp' || rule.protocol === '-1') return `${rule.fromPort ?? '-'}${rule.toPort !== undefined && rule.toPort !== rule.fromPort ? `-${rule.toPort}` : ''}`;
  if (rule.fromPort === undefined) return 'All';
  return rule.toPort !== undefined && rule.toPort !== rule.fromPort
    ? `${rule.fromPort}-${rule.toPort}`
    : String(rule.fromPort);
}

/** All sources of a security group rule rendered as short strings. */
export function ruleSources(rule: RulePermission): string[] {
  const sources = rule.ipRanges.map((r) => r.cidr);
  sources.push(...rule.ipv6Ranges.map((r) => r.cidr));
  sources.push(...rule.groupRefs.map((g) => g.groupName || g.groupId));
  return sources.filter(Boolean);
}

export function ruleDescription(rule: RulePermission): string {
  return [...rule.ipRanges, ...rule.ipv6Ranges].map((r) => r.description).filter(Boolean).join(' ');
}

const COMMON_RULES: Array<{ label: string; protocol: string; from?: number; to?: number; cidr: string }> = [
  { label: 'SSH', protocol: 'tcp', from: 22, to: 22, cidr: '0.0.0.0/0' },
  { label: 'HTTP', protocol: 'tcp', from: 80, to: 80, cidr: '0.0.0.0/0' },
  { label: 'HTTPS', protocol: 'tcp', from: 443, to: 443, cidr: '0.0.0.0/0' },
  { label: 'MySQL/Aurora', protocol: 'tcp', from: 3306, to: 3306, cidr: '0.0.0.0/0' },
  { label: 'PostgreSQL', protocol: 'tcp', from: 5432, to: 5432, cidr: '0.0.0.0/0' },
  { label: 'RDP', protocol: 'tcp', from: 3389, to: 3389, cidr: '0.0.0.0/0' },
  { label: 'All ICMP - IPv4', protocol: 'icmp', from: -1, to: -1, cidr: '0.0.0.0/0' },
  { label: 'All traffic', protocol: '-1', cidr: '0.0.0.0/0' },
];

export { COMMON_RULES };
