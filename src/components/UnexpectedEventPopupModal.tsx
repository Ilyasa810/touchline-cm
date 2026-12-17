import React from 'react';
import {
  UnexpectedEventCategory,
  UnexpectedEventInstance,
  UnexpectedEventSeverity,
  UnexpectedEventTask,
  UnexpectedInjuryCause,
} from '../types';
import {
  UNEXPECTED_CATEGORY_META,
  UNEXPECTED_SEVERITY_META,
} from '../utils/unexpectedEvents';
import { formatGameDateLabel } from '../utils/medicalCenter';
import { useT } from '../context/LanguageContext';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  Info,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Wrench,
} from 'lucide-react';
import { AppButton, PlayerAvatar } from './ui/DesignSystem';

interface UnexpectedEventPopupModalProps {
  event: UnexpectedEventInstance | null;
  tasks: UnexpectedEventTask[];
  queueIndex: number;
  queueTotal: number;
  busy?: boolean;
  error?: string | null;
  onAcknowledge: (eventId: string) => Promise<void>;
}

const UNEXPECTED_CATEGORY_I18N_KEYS: Record<UnexpectedEventCategory, string> = {
  FINANCE: 'unexpectedEvents.category.finance',
  SQUAD: 'unexpectedEvents.category.squad',
  MATCH: 'unexpectedEvents.category.match',
  MEDIA: 'unexpectedEvents.category.media',
  FACILITY: 'unexpectedEvents.category.facility',
  OPPORTUNITY: 'unexpectedEvents.category.opportunity',
  OFF_PITCH: 'unexpectedEvents.category.offPitch',
  STAFF_CLUB: 'unexpectedEvents.category.staffClub',
  FANS_SOCIAL: 'unexpectedEvents.category.fansSocial',
  TRAVEL_LOGISTICS: 'unexpectedEvents.category.travelLogistics',
  COMMUNITY_EVENTS: 'unexpectedEvents.category.communityEvents',
};

const UNEXPECTED_SEVERITY_I18N_KEYS: Record<UnexpectedEventSeverity, string> = {
  LIGHT: 'unexpectedEvents.severity.light',
  MEDIUM: 'unexpectedEvents.severity.medium',
  HEAVY: 'unexpectedEvents.severity.heavy',
  BRUTAL: 'unexpectedEvents.severity.brutal',
};

const UNEXPECTED_INJURY_CAUSE_I18N_KEYS: Record<UnexpectedInjuryCause, string> = {
  TRAINING: 'unexpectedEvents.injuryCause.training',
  MATCH: 'unexpectedEvents.injuryCause.match',
  OFF_PITCH: 'unexpectedEvents.injuryCause.offPitch',
};

export const UnexpectedEventPopupModal: React.FC<UnexpectedEventPopupModalProps> = ({
  event,
  tasks,
  queueIndex,
  queueTotal,
  busy = false,
  error = null,
  onAcknowledge,
}) => {
  const t = useT();
  if (!event) return null;

  const catMeta = UNEXPECTED_CATEGORY_META[event.category];
  const sevMeta = UNEXPECTED_SEVERITY_META[event.severity];
  const eventTasks = tasks.filter((t) => event.taskIds.includes(t.id));
  const injuryDetails =
    event.injuryDetails || eventTasks.find((task) => task.injuryDetails)?.injuryDetails || null;
  const injuryNameId = String(injuryDetails?.nameId || '').trim();
  const injuryDisplay = !injuryDetails
    ? ''
    : injuryNameId
    ? t('unexpectedEventPopup.injuryDisplayWithId', {
        name: String(injuryDetails.nameEn || '').trim(),
        nameId: injuryNameId,
        days: Math.max(1, Math.round(Number(injuryDetails.originalDurationDays) || 1)),
      })
    : t('unexpectedEventPopup.injuryDisplay', {
        name: String(injuryDetails.nameEn || '').trim(),
        days: Math.max(1, Math.round(Number(injuryDetails.originalDurationDays) || 1)),
      });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unexpected-event-popup-title"
      className="app-backdrop-in fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-6 overflow-hidden"
    >
      <div className="app-dramatic-popup relative w-full md:max-w-2xl bg-[var(--app-surface)] md:border border-[var(--app-border)] rounded-none md:rounded-[20px] shadow-[var(--app-shadow-lg)] overflow-hidden flex flex-col h-[100dvh] md:h-auto md:max-h-[92vh] text-[var(--app-text)]">
        {/* Top Accent Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              event.severity === 'HEAVY' || event.severity === 'BRUTAL'
                ? 'linear-gradient(90deg, #f43f5e, #8b5cf6 70%, transparent)'
                : event.severity === 'MEDIUM'
                ? 'linear-gradient(90deg, #f59e0b, #8b5cf6 70%, transparent)'
                : 'linear-gradient(90deg, #8b5cf6, var(--club-primary) 70%, transparent)',
          }}
        />
        {/* Top Header */}
        <div className="sticky top-0 z-10 px-4 sm:px-7 py-4 sm:py-5 pt-safe bg-[var(--app-surface-2)] border-b border-[var(--app-border)] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-extrabold uppercase tracking-wider">
                <ShieldAlert className="w-3.5 h-3.5" />
                {t('eventEngine.eventTypes.unexpectedEvent.label')}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${catMeta.badgeCls}`}
              >
                {t(UNEXPECTED_CATEGORY_I18N_KEYS[event.category])}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${sevMeta.badgeCls}`}
              >
                {t('unexpectedEventPopup.severityLabel', {
                  severity: t(UNEXPECTED_SEVERITY_I18N_KEYS[event.severity]),
                })}
              </span>
              {event.isFictional !== false && (
                <span className="text-xs font-semibold text-[var(--app-text-muted)]">
                  {t('unexpectedEventPopup.fictional')}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--app-text-muted)]">
                {event.source === 'AI' && <Bot className="w-3.5 h-3.5" />}
                <span>
                  ·{' '}
                  {event.source === 'AI'
                    ? t('eventInbox.events.sourceAiWritten')
                    : t('eventInbox.events.sourceTemplate')}
                </span>
              </span>
              {event.isFollowUp && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-cyan-500/40 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 text-xs font-bold">
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>{t('unexpectedEventPopup.followUp')}</span>
                </span>
              )}
            </div>

            {queueTotal > 1 && (
              <span className="px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-bold tabular-nums">
                {t('unexpectedEventPopup.queuePosition', {
                  current: queueIndex + 1,
                  total: queueTotal,
                })}
              </span>
            )}
          </div>

          <h2
            id="unexpected-event-popup-title"
            className="text-xl sm:text-2xl font-extrabold text-[var(--app-text)] tracking-tight leading-snug"
          >
            {event.title}
          </h2>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[var(--app-text-muted)]">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-4 h-4 shrink-0" />
              {t('eventInbox.events.occurredOnPrefix')}{' '}
              <strong className="text-[var(--app-text)]">
                {formatGameDateLabel(event.gameDate, t)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              {t('unexpectedEventPopup.deadlinePrefix')}{' '}
              <strong className="text-amber-700 dark:text-amber-300">
                {formatGameDateLabel(event.deadlineDate, t)}
              </strong>
            </span>
          </div>
        </div>

        {/* Scrollable Story & Tasks */}
        <div className="p-4 sm:p-7 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
            <p className="text-sm sm:text-base text-[var(--app-text)] leading-relaxed">
              {event.story}
            </p>
            {event.isFollowUp && event.parentEventTitle && (
              <p className="text-xs sm:text-sm text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t('unexpectedEventPopup.continuationFrom', {
                    title: event.parentEventTitle,
                  })}
                </span>
              </p>
            )}
            {event.plausibilityReason && (
              <p className="text-xs sm:text-sm text-[var(--app-text-muted)] flex items-start gap-2 pt-2 border-t border-[var(--app-border)]">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[var(--app-text-secondary)]">
                    {t('unexpectedEventPopup.whyPlausible')}
                  </strong>{' '}
                  {event.plausibilityReason}
                </span>
              </p>
            )}
          </div>

          {injuryDetails && (
            <div className="p-4 rounded-2xl bg-rose-500/8 border border-rose-500/35 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-rose-700 dark:text-rose-300">
                  <Stethoscope className="w-4 h-4" />
                  <span>{t('unexpectedEventPopup.injuryDetailsTitle')}</span>
                </div>
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-200">
                  {t(UNEXPECTED_INJURY_CAUSE_I18N_KEYS[injuryDetails.cause])}{' '}
                  ·{' '}
                  {injuryDetails.injuryTypeName}
                </span>
              </div>

              <div className="text-sm font-bold text-[var(--app-text)]">
                {injuryDisplay}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {t('unexpectedEventPopup.originalDuration')}
                  </div>
                  <div className="text-sm font-bold text-[var(--app-text)] tabular-nums mt-0.5">
                    {t('medicalCenter.daysCount', {
                      days: injuryDetails.originalDurationDays,
                    })}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {t('unexpectedEventPopup.daysSaved')}
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums mt-0.5 ${
                      injuryDetails.daysSaved > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--app-text)]'
                    }`}
                  >
                    {t('medicalCenter.daysCount', {
                      days:
                        injuryDetails.daysSaved > 0
                          ? `-${injuryDetails.daysSaved}`
                          : 0,
                    })}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--club-primary-border)]">
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {t('unexpectedEventPopup.finalDurationGame')}
                  </div>
                  <div className="text-sm font-extrabold text-[var(--club-accent-text)] tabular-nums mt-0.5">
                    {t('medicalCenter.daysCount', {
                      days: injuryDetails.newDurationDays,
                    })}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {t('unexpectedEventPopup.injuryDate')}
                  </div>
                  <div className="text-sm font-semibold text-[var(--app-text)] tabular-nums mt-0.5">
                    {formatGameDateLabel(injuryDetails.injuryDate, t)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] sm:col-span-2">
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {t('unexpectedEventPopup.returnDate')}
                  </div>
                  <div className="text-sm font-semibold text-[var(--club-accent-text)] tabular-nums flex flex-wrap items-center gap-2 mt-0.5">
                    <span>{formatGameDateLabel(injuryDetails.newReturnDate, t)}</span>
                    {injuryDetails.newReturnDate !== injuryDetails.originalReturnDate && (
                      <span className="text-xs text-[var(--app-text-muted)] line-through">
                        {formatGameDateLabel(injuryDetails.originalReturnDate, t)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
                {injuryDetails.appliedLevelId ? (
                  <>
                    {t('unexpectedEventPopup.calculatedFromPrefix')}{' '}
                    <strong className="text-[var(--app-text)]">
                      {injuryDetails.appliedLevelName}
                    </strong>{' '}
                    {t('unexpectedEventPopup.calculationDetail', {
                      levelPercent: injuryDetails.appliedLevelPercent,
                      effectivenessPercent: injuryDetails.effectivenessPercentSnapshot,
                    })}{' '}
                    <strong className="text-[var(--club-accent-text)]">
                      {injuryDetails.effectivePercent}%
                    </strong>
                    ).{' '}
                  </>
                ) : (
                  <>{t('unexpectedEventPopup.medicalCenterInactive')}{' '}</>
                )}
                {t('unexpectedEventPopup.autoEntryPrefix')}{' '}
                <strong className="text-[var(--app-text)]">
                  {t('unexpectedEventPopup.medicalCenterEntryLink')}
                </strong>
                .
              </p>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
              <ClipboardList className="w-4 h-4" />
              <span>{t('unexpectedEventPopup.concreteTaskListTitle')}</span>
            </div>

            <div className="space-y-2.5">
              {eventTasks.map((task, idx) => (
                <div
                  key={task.id}
                  style={{ '--stagger-index': idx } as React.CSSProperties}
                  className="app-stagger-item p-4 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--club-primary-border)] space-y-2"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--app-text)] leading-snug">
                        {task.instructionText}
                      </p>
                      {task.targetPlayerName && (
                        <div className="text-xs text-[var(--club-accent-text)] flex items-center gap-2">
                          <PlayerAvatar name={task.targetPlayerName} size="xs" />
                          <span>
                            {t('unexpectedEventPopup.targetPlayerPrefix')}{' '}
                            <strong>{task.targetPlayerName}</strong>
                          </span>
                        </div>
                      )}
                      {task.liveEditorHint && (
                        <p className="text-xs text-[var(--club-secondary-text)] flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                          <span>{task.liveEditorHint}</span>
                        </p>
                      )}
                      <p className="text-xs text-amber-700 dark:text-amber-300 tabular-nums">
                        {t('unexpectedEventPopup.taskDeadline', {
                          date: formatGameDateLabel(task.deadlineDate, t),
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(event.missConsequenceText || event.completeEffectText) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {event.missConsequenceText && (
                <div className="p-3.5 rounded-xl bg-rose-500/8 border border-rose-500/30 space-y-1">
                  <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>{t('unexpectedEventPopup.missDeadlineTitle')}</span>
                  </div>
                  <p className="text-sm text-[var(--app-text-secondary)] leading-relaxed">
                    {event.missConsequenceText}
                  </p>
                </div>
              )}
              {event.completeEffectText && (
                <div className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/30 space-y-1">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    <span>{t('unexpectedEventPopup.completeEffectTitle')}</span>
                  </div>
                  <p className="text-sm text-[var(--app-text-secondary)] leading-relaxed">
                    {event.completeEffectText}
                  </p>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-10 px-4 sm:px-7 py-3.5 sm:py-4 pb-safe bg-[var(--app-surface-2)] border-t border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <p className="text-xs sm:text-sm text-[var(--app-text-muted)]">
            {t('unexpectedEventPopup.footerApplyPrefix')}{' '}
            <strong className="text-[var(--app-text)]">{t('header.eventTasks')}</strong>.
          </p>
          <AppButton
            type="button"
            variant="primary"
            size="lg"
            disabled={busy}
            onClick={() => onAcknowledge(event.id)}
            className="group w-full sm:w-auto shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {busy ? t('common.saving') : t('unexpectedEventPopup.understandButton')}
            </span>
            {!busy && (
              <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            )}
          </AppButton>
        </div>
      </div>
    </div>
  );
};
