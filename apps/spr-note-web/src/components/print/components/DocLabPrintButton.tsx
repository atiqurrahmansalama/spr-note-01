import React, { lazy, Suspense, useState } from 'react';
import CustomButton, { type CustomButtonProps } from '@/components/ui/CustomButton';
import { PrinterIcon } from '@/components/ui/Icons';
import { getRegisteredDocLabScope } from '../docLabRegistry';
import { getScopeById } from '../scopeTemplateStore';

const DocLabQuickDocumentModal = lazy(() => import('../DocLabQuickDocumentModal'));

export interface DocLabPrintButtonProps {
  scopeId: string;
  records: Array<Record<string, any>>;
  title?: string;
  scopeName?: string;
  returnUrl?: string;
  label?: React.ReactNode;
  variant?: CustomButtonProps['variant'];
  size?: CustomButtonProps['size'];
  icon?: CustomButtonProps['icon'];
  className?: string;
  disabled?: boolean;
  onBeforeOpen?: () => void;
}

/**
 * Reusable Drop-In DocLab Print Trigger
 * -------------------------------------
 * Replaces hardcoded `window.print()` calls across any module with a single
 * editable, template-driven DocLab document modal (lazy-loaded for zero bloat).
 */
export const DocLabPrintButton: React.FC<DocLabPrintButtonProps> = ({
  scopeId,
  records,
  title,
  scopeName,
  returnUrl,
  label = 'Print Document',
  variant = 'sub',
  size = 'md',
  icon = PrinterIcon,
  className = '',
  disabled = false,
  onBeforeOpen,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const scopeDef = getRegisteredDocLabScope(scopeId) || getScopeById(scopeId);
  const resolvedScopeName = scopeName || scopeDef?.name || 'Official Document';
  const resolvedTitle = title || resolvedScopeName;

  const handleClick = () => {
    if (disabled || !records || records.length === 0) return;
    onBeforeOpen?.();
    setIsOpen(true);
  };

  return (
    <>
      <CustomButton
        type="button"
        variant={variant}
        size={size}
        icon={icon}
        className={className}
        disabled={disabled || !records || records.length === 0}
        onClick={handleClick}
      >
        {label}
      </CustomButton>

      {isOpen && records.length > 0 && (
        <Suspense fallback={null}>
          <DocLabQuickDocumentModal
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            scopeId={scopeId}
            scopeName={resolvedScopeName}
            title={resolvedTitle}
            returnUrl={returnUrl || (typeof window !== 'undefined' ? window.location.pathname : undefined)}
            dataRecord={records[0]}
            dataRecords={records}
          />
        </Suspense>
      )}
    </>
  );
};

export default DocLabPrintButton;
