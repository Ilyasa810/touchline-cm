import React from 'react';
import { useT } from '../context/LanguageContext';
import { Plus, Shield, CheckCircle, Calendar, Sparkles } from 'lucide-react';
import { APP_CARD_INTERACTIVE_CLS, AppButton, StaggerItem } from './ui/DesignSystem';

interface EmptySavesViewProps {
  onOpenNewSaveModal: () => void;
}

export const EmptySavesView: React.FC<EmptySavesViewProps> = ({
  onOpenNewSaveModal,
}) => {
  const t = useT();
  return (
    <div className="app-page-enter max-w-2xl mx-auto py-12 px-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center mx-auto mb-6 shadow-[var(--app-shadow)]">
        <Shield className="w-8 h-8" />
      </div>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--app-text)] tracking-tight mb-3">
        {t('emptySaves.title')}
      </h1>
      <p className="text-sm text-[var(--app-text-muted)] max-w-lg mx-auto mb-8 leading-relaxed">
        {t('emptySaves.subtitle')}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8 text-left">
        <StaggerItem index={0} className={`${APP_CARD_INTERACTIVE_CLS} p-4`}>
          <div className="w-8 h-8 rounded-lg bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] flex items-center justify-center mb-2.5">
            <CheckCircle className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[var(--app-text)] mb-1">
            {t('emptySaves.feature1Title')}
          </h2>
          <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
            {t('emptySaves.feature1Desc')}
          </p>
        </StaggerItem>

        <StaggerItem index={1} className={`${APP_CARD_INTERACTIVE_CLS} p-4`}>
          <div className="w-8 h-8 rounded-lg bg-[var(--club-secondary-soft)] text-[var(--club-secondary-text)] flex items-center justify-center mb-2.5">
            <Calendar className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[var(--app-text)] mb-1">
            {t('emptySaves.feature2Title')}
          </h2>
          <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
            {t('emptySaves.feature2Desc')}
          </p>
        </StaggerItem>

        <StaggerItem index={2} className={`${APP_CARD_INTERACTIVE_CLS} p-4`}>
          <div className="w-8 h-8 rounded-lg bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] flex items-center justify-center mb-2.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[var(--app-text)] mb-1">
            {t('emptySaves.feature3Title')}
          </h2>
          <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
            {t('emptySaves.feature3Desc')}
          </p>
        </StaggerItem>
      </div>

      <AppButton
        type="button"
        variant="primary"
        size="lg"
        onClick={onOpenNewSaveModal}
      >
        <Plus className="w-5 h-5" />
        <span>{t('emptySaves.cta')}</span>
      </AppButton>
    </div>
  );
};

