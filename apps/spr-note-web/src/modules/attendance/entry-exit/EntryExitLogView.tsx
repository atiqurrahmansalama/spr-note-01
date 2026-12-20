import React from 'react';
import { PageContainer } from '@/components/layout';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { EntryExitLogPanel } from './components';

export default function EntryExitLogView(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <PageContainer>
        <EntryExitLogPanel entityScope="ALL" />
      </PageContainer>
    </ErrorBoundary>
  );
}
