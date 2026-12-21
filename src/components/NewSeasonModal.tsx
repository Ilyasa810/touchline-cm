import React, { useState, useEffect } from 'react';
import { useT } from '../context/LanguageContext';
import { Season, Player, PromotionChange, PlayerStatus } from '../types';
import { detectEligiblePromotions, createNextSeason } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  getEffectiveAgeReferenceDate,
  advanceDateByOneYear,
  formatBirthDateDisplay,
  isValidIsoDate,
} from '../utils/age';
import { Calendar, ArrowRight, CheckSquare, Square, AlertCircle, Sparkles } from 'lucide-react';
import { APP_INPUT_CLS, AppButton, ResponsiveModal } from './ui/DesignSystem';

const TOKEN_A = '\u0000';
const TOKEN_B = '\u0001';

function renderTokens(text: string, nodes: Record<string, React.ReactNode>): React.ReactNode {
  const tokens = Object.keys(nodes);
  const parts = text.split(new RegExp(`(${tokens.join('|')})`));
  return parts.map((part, idx) =>
    part in nodes ? <React.Fragment key={idx}>{nodes[part]}</React.Fragment> : part
  );
}

interface NewSeasonModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSeason: Season;
  players: Player[];
  userId: string;
  saveId: string;
  onSuccess: (newSeason: Season) => void;
}

export const NewSeasonModal: React.FC<NewSeasonModalProps> = ({
  isOpen,
  onClose,
  currentSeason,
  players,
  userId,
  saveId,
  onSuccess,
}) => {
  const t = useT();
  const calculateNextSeasonYear = (curr: string) => {
    const parts = curr.split('/');
    if (parts.length === 2) {
      const y1 = parseInt(parts[0], 10);
      const y2 = parseInt(parts[1], 10);
      if (!isNaN(y1) && !isNaN(y2)) {
        const next1 = (y1 + 1).toString().padStart(2, '0');
        const next2 = (y2 + 1).toString().padStart(2, '0');
        return `${next1}/${next2}`;
      }
    }
    return '';
  };

  const [nextSeasonYear, setNextSeasonYear] = useState('');
  const [promotions, setPromotions] = useState<PromotionChange[]>([]);
  const [selectedPromotions, setSelectedPromotions] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const suggested = calculateNextSeasonYear(currentSeason.seasonYear);
      setNextSeasonYear(suggested);
      const detected = detectEligiblePromotions(players, suggested);
      setPromotions(detected);
      const initialMap: Record<string, boolean> = {};
      detected.forEach((p) => {
        initialMap[p.playerId] = true;
      });
      setSelectedPromotions(initialMap);
      setError(null);
    }
  }, [isOpen, currentSeason, players]);

  const handleYearChange = (val: string) => {
    setNextSeasonYear(val);
    const detected = detectEligiblePromotions(players, val);
    setPromotions(detected);
    const initialMap: Record<string, boolean> = {};
    detected.forEach((p) => {
      initialMap[p.playerId] = selectedPromotions[p.playerId] ?? true;
    });
    setSelectedPromotions(initialMap);
  };

  const togglePromotion = (playerId: string) => {
    setSelectedPromotions((prev) => ({
      ...prev,
      [playerId]: !prev[playerId],
    }));
  };

  const handleConfirm = async () => {
    if (!nextSeasonYear.trim()) {
      setError(t('newSeason.errNextSeasonRequired'));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const acceptedMap: Record<string, PlayerStatus> = {};
      promotions.forEach((p) => {
        if (selectedPromotions[p.playerId]) {
          acceptedMap[p.playerId] = p.newStatus;
        }
      });

      const newSeason = await createNextSeason(
        saveId,
        userId,
        currentSeason,
        nextSeasonYear,
        acceptedMap
      );

      onSuccess(newSeason);
      onClose();
    } catch (err: unknown) {
      setError(formatFirestoreError(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={loading}
      maxWidthClass="md:max-w-xl"
      title={t('newSeason.title')}
      subtitle={t('newSeason.subtitle', { season: currentSeason.seasonYear })}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <Calendar className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <AppButton
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {t('common.cancel')}
          </AppButton>
          <AppButton
            type="button"
            variant="primary"
            onClick={handleConfirm}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {loading ? t('newSeason.preparing') : t('newSeason.confirmBtn')}
          </AppButton>
        </div>
      }
    >
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      <div className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('newSeason.labelNextSeason')}
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <div className="px-3 py-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl text-sm text-[var(--app-text-muted)] whitespace-nowrap">
                {renderTokens(t('newSeason.currentSeasonLabel', { season: TOKEN_A }), {
                  [TOKEN_A]: (
                    <strong className="text-[var(--app-text)] tabular-nums">
                      {currentSeason.seasonYear}
                    </strong>
                  ),
                })}
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--app-text-muted)] hidden sm:block shrink-0" />
              <input
                type="text"
                value={nextSeasonYear}
                onChange={(e) => handleYearChange(e.target.value)}
                placeholder={t('newSeason.nextSeasonPlaceholder')}
                className={`${APP_INPUT_CLS} flex-1 font-semibold tabular-nums`}
                required
              />
            </div>
          </div>

          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--club-accent-text)]" />
                <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                  {t('newSeason.homegrownUpdatesTitle')}
                </h3>
              </div>
              {promotions.length > 0 && (
                <span className="text-xs font-bold text-[var(--club-accent-text)] tabular-nums">
                  {t('newSeason.detectedCount', { count: promotions.length })}
                </span>
              )}
            </div>

            {promotions.length === 0 ? (
              <p className="text-sm text-[var(--app-text-muted)]">
                {t('newSeason.noPromotions')}
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                <p className="text-xs text-[var(--app-text-secondary)] mb-2">
                  {t('newSeason.promotionsHint')}
                </p>
                {promotions.map((p) => {
                  const isChecked = selectedPromotions[p.playerId] ?? true;
                  return (
                    <div
                      key={p.playerId}
                      onClick={() => togglePromotion(p.playerId)}
                      className={`flex items-center justify-between p-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-[var(--app-surface)] border-[var(--club-primary-border)] text-[var(--app-text)]'
                          : 'bg-[var(--app-surface)]/50 border-[var(--app-border)] text-[var(--app-text-muted)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-[var(--club-accent-text)]">
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-[var(--app-text-muted)]" />
                          )}
                        </span>
                        <div>
                          <div className="font-semibold flex items-center gap-1.5">
                            <span>{p.playerName}</span>
                            <span className="text-xs text-[var(--app-text-muted)]">
                              · {p.position}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <span>{t('newSeason.statusLine', { status: p.oldStatus })}</span>
                            <ArrowRight className="w-3 h-3 text-[var(--club-accent-text)]" />
                            <span className="font-bold text-[var(--club-accent-text)]">
                              {p.newStatus}
                            </span>
                            <span>{t('newSeason.targetDate', { date: p.promotionDate })}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs sm:text-sm text-[var(--app-text-muted)] space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[var(--app-text)]">
              {t('newSeason.whatWillHappen')}
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                {renderTokens(t('newSeason.copySquad', { season: TOKEN_A }), {
                  [TOKEN_A]: (
                    <strong className="text-[var(--app-text)]">
                      {nextSeasonYear || t('newSeason.newSeasonWord')}
                    </strong>
                  ),
                })}
              </li>
              {(() => {
                const currRefDate = getEffectiveAgeReferenceDate(currentSeason);
                const nextRefDate = advanceDateByOneYear(currRefDate);
                const birthDateCount = players.filter(
                  (p) => Boolean(p.birthDate && isValidIsoDate(p.birthDate.trim()))
                ).length;
                const manualAgeCount = players.filter(
                  (p) =>
                    !(p.birthDate && isValidIsoDate(p.birthDate.trim())) &&
                    p.age !== null &&
                    p.age !== undefined
                ).length;
                const emptyCount = players.length - birthDateCount - manualAgeCount;

                return (
                  <>
                    <li>
                      {renderTokens(
                        t('newSeason.ageRefAdvance', {
                          from: TOKEN_A,
                          to: TOKEN_B,
                          count: birthDateCount,
                        }),
                        {
                          [TOKEN_A]: (
                            <strong className="text-[var(--app-text)]">
                              {formatBirthDateDisplay(currRefDate)}
                            </strong>
                          ),
                          [TOKEN_B]: (
                            <strong className="text-[var(--club-accent-text)]">
                              {formatBirthDateDisplay(nextRefDate)}
                            </strong>
                          ),
                        }
                      )}
                    </li>
                    <li>
                      {renderTokens(
                        t(
                          emptyCount > 0
                            ? 'newSeason.manualAgeWithEmpty'
                            : 'newSeason.manualAgeOnly',
                          {
                            bold: TOKEN_A,
                            manualCount: manualAgeCount,
                            emptyCount,
                          }
                        ),
                        {
                          [TOKEN_A]: (
                            <strong className="text-[var(--club-accent-text)]">
                              {t('newSeason.manualAgeBold')}
                            </strong>
                          ),
                        }
                      )}
                    </li>
                  </>
                );
              })()}
              <li>
                {renderTokens(t('newSeason.registrationResetNote', { bold: TOKEN_A }), {
                  [TOKEN_A]: (
                    <strong className="text-amber-700 dark:text-amber-300">
                      {t('newSeason.registrationResetBold')}
                    </strong>
                  ),
                })}
              </li>
              <li>
                {renderTokens(
                  t('newSeason.copyRules', { affiliate: TOKEN_A, season: TOKEN_B }),
                  {
                    [TOKEN_A]: (
                      <strong className="text-[var(--app-text)]">{t('nav.affiliate')}</strong>
                    ),
                    [TOKEN_B]: (
                      <strong className="text-[var(--app-text)]">
                        {currentSeason.seasonYear}
                      </strong>
                    ),
                  }
                )}
              </li>
              <li>
                {renderTokens(t('newSeason.oldSeasonKept', { season: TOKEN_A }), {
                  [TOKEN_A]: (
                    <strong className="text-[var(--app-text)]">
                      {currentSeason.seasonYear}
                    </strong>
                  ),
                })}
              </li>
            </ul>
          </div>

      </div>
    </ResponsiveModal>
  );
};
