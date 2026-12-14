import React from 'react';
import { useT } from '../context/LanguageContext';
import { AlertTriangle } from 'lucide-react';
import { AppButton, ResponsiveModal } from './ui/DesignSystem';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  isDestructive?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  isDestructive = true,
}) => {
  const t = useT();
  const resolvedConfirmLabel = confirmLabel ?? t('common.confirm');
  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      icon={
        <AlertTriangle
          className={`w-5 h-5 ${
            isDestructive ? 'text-rose-500' : 'text-[var(--club-accent-text)]'
          }`}
        />
      }
      maxWidthClass="md:max-w-sm"
      mobileVariant="bottom-sheet"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <AppButton
            type="button"
            variant="outline"
            size="md"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            {t('common.cancel')}
          </AppButton>
          <AppButton
            type="button"
            variant={isDestructive ? 'danger' : 'primary'}
            size="md"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="w-full sm:w-auto"
          >
            {resolvedConfirmLabel}
          </AppButton>
        </div>
      }
    >
      <p className="text-sm text-[var(--app-text-muted)] leading-relaxed break-words">
        {message}
      </p>
    </ResponsiveModal>
  );
};

