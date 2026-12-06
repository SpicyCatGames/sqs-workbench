import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { SettingsDialog } from './components/SettingsDialog';
import { QueuesPage } from './pages/QueuesPage';
import { QueueDetailPage } from './pages/QueueDetailPage';
import { RedrivePage } from './pages/RedrivePage';
import { TopicsPage } from './pages/sns/TopicsPage';
import { CreateTopicPage } from './pages/sns/CreateTopicPage';
import { TopicDetailPage } from './pages/sns/TopicDetailPage';
import { SubscriptionsPage } from './pages/sns/SubscriptionsPage';
import { SmsPage } from './pages/sns/SmsPage';
import { OriginationNumbersPage } from './pages/sns/OriginationNumbersPage';
import { BucketsPage } from './pages/s3/BucketsPage';
import { BucketDetailPage } from './pages/s3/BucketDetailPage';
import { TablesPage } from './pages/dynamo/TablesPage';
import { TableDetailPage } from './pages/dynamo/TableDetailPage';
import { SecretsPage } from './pages/secrets/SecretsPage';
import { CreateSecretPage } from './pages/secrets/CreateSecretPage';
import { SecretDetailPage } from './pages/secrets/SecretDetailPage';
import { FunctionsPage } from './pages/lambda/FunctionsPage';
import { CreateFunctionPage } from './pages/lambda/CreateFunctionPage';
import { FunctionDetailPage } from './pages/lambda/FunctionDetailPage';
import { InstancesPage } from './pages/ec2/InstancesPage';
import { InstanceDetailPage } from './pages/ec2/InstanceDetailPage';
import { LaunchInstancePage } from './pages/ec2/LaunchInstancePage';
import { SecurityGroupsPage } from './pages/ec2/SecurityGroupsPage';
import { SecurityGroupDetailPage } from './pages/ec2/SecurityGroupDetailPage';
import { KeyPairsPage } from './pages/ec2/KeyPairsPage';
import { ImagesPage } from './pages/ec2/ImagesPage';
import { VolumesPage } from './pages/ec2/VolumesPage';
import { ClustersPage } from './pages/ecs/ClustersPage';
import { ClusterDetailPage } from './pages/ecs/ClusterDetailPage';
import { ServiceDetailPage } from './pages/ecs/ServiceDetailPage';
import { TaskDefinitionsPage } from './pages/ecs/TaskDefinitionsPage';
import { RepositoriesPage } from './pages/ecr/RepositoriesPage';
import { RepositoryDetailPage } from './pages/ecr/RepositoryDetailPage';
import { PipelinesPage } from './pages/pipeline/PipelinesPage';
import { CreatePipelinePage } from './pages/pipeline/CreatePipelinePage';
import { PipelineDetailPage } from './pages/pipeline/PipelineDetailPage';
import { ProjectsPage } from './pages/codebuild/ProjectsPage';
import { CreateProjectPage } from './pages/codebuild/CreateProjectPage';
import { EditProjectPage } from './pages/codebuild/EditProjectPage';
import { ProjectDetailPage } from './pages/codebuild/ProjectDetailPage';
import { ApplicationsPage } from './pages/codedeploy/ApplicationsPage';
import { CreateApplicationPage } from './pages/codedeploy/CreateApplicationPage';
import { ApplicationDetailPage } from './pages/codedeploy/ApplicationDetailPage';
import { DeploymentConfigsPage } from './pages/codedeploy/DeploymentConfigsPage';
import { DashboardPage } from './pages/iam/DashboardPage';
import { UsersPage } from './pages/iam/UsersPage';
import { CreateUserPage } from './pages/iam/CreateUserPage';
import { UserDetailPage } from './pages/iam/UserDetailPage';
import { GroupsPage } from './pages/iam/GroupsPage';
import { GroupDetailPage } from './pages/iam/GroupDetailPage';
import { RolesPage } from './pages/iam/RolesPage';
import { CreateRolePage } from './pages/iam/CreateRolePage';
import { RoleDetailPage } from './pages/iam/RoleDetailPage';
import { PoliciesPage } from './pages/iam/PoliciesPage';
import { CreatePolicyPage } from './pages/iam/CreatePolicyPage';
import { PolicyDetailPage } from './pages/iam/PolicyDetailPage';
import { AccountSettingsPage } from './pages/iam/AccountSettingsPage';
import { useSettings, useToast } from './lib/context';

export default function App() {
  const { reloadSettings } = useSettings();
  const { toasts, dismissToast } = useToast();
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void reloadSettings().catch(() => {
      /* settings endpoint unavailable — the top bar shows "not configured" */
    });
  }, [reloadSettings]);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <TopBar onOpenSettings={() => setSettingsOpen(true)} />
        <main className="app-content">
          <Routes>
            <Route path="/" element={<QueuesPage />} />
            <Route path="/queues/:name" element={<QueueDetailPage />} />
            <Route path="/queues/:name/redrive" element={<RedrivePage />} />
            <Route path="/sns" element={<TopicsPage />} />
            <Route path="/sns/create" element={<CreateTopicPage />} />
            <Route path="/sns/topics/:arn" element={<TopicDetailPage />} />
            <Route path="/sns/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/sns/mobile/text-messaging" element={<SmsPage />} />
            <Route path="/sns/mobile/origination-numbers" element={<OriginationNumbersPage />} />
            <Route path="/s3" element={<BucketsPage />} />
            <Route path="/s3/buckets/:name" element={<BucketDetailPage />} />
            <Route path="/dynamo" element={<TablesPage />} />
            <Route path="/dynamo/tables/:name" element={<TableDetailPage />} />
            <Route path="/secrets" element={<SecretsPage />} />
            <Route path="/secrets/create" element={<CreateSecretPage />} />
            <Route path="/secrets/secret/:name" element={<SecretDetailPage />} />
            <Route path="/lambda" element={<FunctionsPage />} />
            <Route path="/lambda/create" element={<CreateFunctionPage />} />
            <Route path="/lambda/functions/:name" element={<FunctionDetailPage />} />
            <Route path="/ec2" element={<InstancesPage />} />
            <Route path="/ec2/instances/:id" element={<InstanceDetailPage />} />
            <Route path="/ec2/launch" element={<LaunchInstancePage />} />
            <Route path="/ec2/security-groups" element={<SecurityGroupsPage />} />
            <Route path="/ec2/security-groups/:groupId" element={<SecurityGroupDetailPage />} />
            <Route path="/ec2/key-pairs" element={<KeyPairsPage />} />
            <Route path="/ec2/images" element={<ImagesPage />} />
            <Route path="/ec2/volumes" element={<VolumesPage />} />
            <Route path="/ecs" element={<ClustersPage />} />
            <Route path="/ecs/clusters/:name" element={<ClusterDetailPage />} />
            <Route path="/ecs/clusters/:name/services/:serviceName" element={<ServiceDetailPage />} />
            <Route path="/ecs/task-definitions" element={<TaskDefinitionsPage />} />
            <Route path="/ecr" element={<RepositoriesPage />} />
            <Route path="/ecr/repositories/:name" element={<RepositoryDetailPage />} />
            <Route path="/pipeline" element={<PipelinesPage />} />
            <Route path="/pipeline/create" element={<CreatePipelinePage />} />
            <Route path="/pipeline/pipelines/:name" element={<PipelineDetailPage />} />
            <Route path="/codebuild" element={<ProjectsPage />} />
            <Route path="/codebuild/create" element={<CreateProjectPage />} />
            <Route path="/codebuild/projects/:name" element={<ProjectDetailPage />} />
            <Route path="/codebuild/projects/:name/edit" element={<EditProjectPage />} />
            <Route path="/codedeploy" element={<ApplicationsPage />} />
            <Route path="/codedeploy/create" element={<CreateApplicationPage />} />
            <Route path="/codedeploy/applications/:name" element={<ApplicationDetailPage />} />
            <Route path="/codedeploy/deployment-configs" element={<DeploymentConfigsPage />} />
            <Route path="/iam" element={<DashboardPage />} />
            <Route path="/iam/users" element={<UsersPage />} />
            <Route path="/iam/users/create" element={<CreateUserPage />} />
            <Route path="/iam/users/:name" element={<UserDetailPage />} />
            <Route path="/iam/groups" element={<GroupsPage />} />
            <Route path="/iam/groups/:name" element={<GroupDetailPage />} />
            <Route path="/iam/roles" element={<RolesPage />} />
            <Route path="/iam/roles/create" element={<CreateRolePage />} />
            <Route path="/iam/roles/:name" element={<RoleDetailPage />} />
            <Route path="/iam/policies" element={<PoliciesPage />} />
            <Route path="/iam/policies/create" element={<CreatePolicyPage />} />
            <Route path="/iam/policies/:arn" element={<PolicyDetailPage />} />
            <Route path="/iam/account" element={<AccountSettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} onClick={() => dismissToast(t.id)} role="status">
            <div className="toast-icon">
              {t.kind === 'success' ? <CheckCircle2 size={18} /> : t.kind === 'error' ? <AlertCircle size={18} /> : <Info size={18} />}
            </div>
            <div>
              <div className="toast-title">{t.title}</div>
              {t.detail && <div className="toast-detail">{t.detail}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
