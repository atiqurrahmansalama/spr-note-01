import React from 'react';
import { PageContainer } from '@/components/layout';
import { ApprovalQueuePanel } from './components/ApprovalQueuePanel';

export const ApprovalsHubView: React.FC = () => {
  return (
    <PageContainer className="pb-12 sm:pb-16 text-start">
      <ApprovalQueuePanel domain="ALL" />
    </PageContainer>
  );
};

export default ApprovalsHubView;
