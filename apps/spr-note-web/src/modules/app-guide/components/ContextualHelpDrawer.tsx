import React from 'react';
import { useNavigate } from 'react-router-dom';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { AppGuideIcon, ArrowRightIcon } from '@/components/ui/Icons';
import { resolveGuideForRoute } from '../registry';
import { useAppGuideTranslation } from '../locales';
import GuideArticleViewer from './GuideArticleViewer';

export interface ContextualHelpDrawerProps {
  routePath: string;
  onClose?: () => void;
}

export const ContextualHelpDrawer: React.FC<ContextualHelpDrawerProps> = ({
  routePath,
  onClose,
}) => {
  const navigate = useNavigate();
  const { t } = useAppGuideTranslation();
  const matchedArticle = resolveGuideForRoute(routePath);

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-4 pt-1 pb-8">
        {matchedArticle ? (
          <GuideArticleViewer article={matchedArticle} compact onNavigateDone={onClose} />
        ) : (
          <EmptyState
            variant="card"
            iconVariant="accent"
            icon={AppGuideIcon}
            title={t('quickGuideTitle', 'Quick Guide')}
            description={t('hubSubtitle', 'Interactive walkthroughs, setup checklist, and module guides for TaleemOS.')}
          />
        )}

        <CustomButton
          type="button"
          variant="sub"
          size="sm"
          iconRight={ArrowRightIcon}
          onClick={() => {
            onClose?.();
            navigate('/app-guide');
          }}
          className="w-full justify-center"
        >
          {t('viewFullGuide', 'Open Full Help Center')}
        </CustomButton>
      </div>
    </DrawerContainer>
  );
};

export default ContextualHelpDrawer;
