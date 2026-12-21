import React, { useState, useEffect, useMemo } from 'react';
import {
  AssistantMatchPlayerRow,
  AssistantMatchRecord,
  AssistantMetricItem,
  AssistantObjective,
  Player,
  Season,
} from '../types';
import {
  getNeededMetricsForActiveObjectives,
} from '../utils/assistantObjectives';
import { isValidIsoDate } from '../utils/age';
import { DatePicker } from './DatePicker';
import { useT } from '../context/LanguageContext';
import {
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';
import { Users, Calendar, AlertCircle, Plus, Filter } from 'lucide-react';

interface AssistantMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMatch: AssistantMatchRecord | null;
  currentGameDate: string;
  currentSeason: Season;
  objectives: AssistantObjective[];
  metricCatalog: AssistantMetricItem[];
  players: Player[];
  saving: boolean;
  onSave: (payload: {
    id?: string;
    matchDate: string;
    opponent: string;
    seasonYear: string;
    playerRows: AssistantMatchPlayerRow[];
  }) => Promise<void>;
}

export const AssistantMatchModal: React.FC<AssistantMatchModalProps> = ({
  isOpen,
  onClose,
  editingMatch,
  currentGameDate,
  currentSeason,
  objectives,
  metricCatalog,
  players,
  saving,
  onSave,
}) => {
  const t = useT();
  const [matchDate, setMatchDate] = useState(currentGameDate);
  const [opponent, setOpponent] = useState('');
  const [objectiveFilterId, setObjectiveFilterId] = useState<string>('ALL');
  const [rowsMap, setRowsMap] = useState<Record<string, AssistantMatchPlayerRow>>({});
  const [extraPlayerId, setExtraPlayerId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeObjectives = useMemo(
    () => objectives.filter((o) => o.status === 'ACTIVE'),
    [objectives]
  );

  const groupObjectives = useMemo(
    () => activeObjectives.filter((o) => o.targetType === 'GROUP'),
    [activeObjectives]
  );

  // Kolom = Menit + Rating + metrik yang dipakai objektif aktif (atau metrik yang tersimpan di match edit)
  const visibleMetrics = useMemo(() => {
    const needed = getNeededMetricsForActiveObjectives(objectives, metricCatalog);
    if (!editingMatch) return needed;
    const neededIds = new Set(needed.map((m) => m.id));
    for (const r of editingMatch.playerRows) {
      for (const k of Object.keys(r.metricValues || {})) {
        neededIds.add(k);
      }
    }
    return metricCatalog.filter((m) => neededIds.has(m.id));
  }, [objectives, metricCatalog, editingMatch]);

  // Daftar semua pemain target dari objektif aktif (dideduplikasi)
  const activeTargetPlayers = useMemo(() => {
    const map = new Map<
      string,
      { playerId: string; playerName: string; playerPosition: Player['position'] }
    >();
    for (const obj of activeObjectives) {
      if (obj.targetType === 'INDIVIDUAL' && obj.playerId) {
        map.set(obj.playerId, {
          playerId: obj.playerId,
          playerName: obj.playerName,
          playerPosition: obj.playerPosition || 'CM',
        });
      } else if (obj.targetType === 'GROUP') {
        for (const m of obj.groupMembers) {
          map.set(m.playerId, {
            playerId: m.playerId,
            playerName: m.playerName,
            playerPosition: m.playerPosition || 'CM',
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.playerName.localeCompare(b.playerName)
    );
  }, [activeObjectives]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setObjectiveFilterId('ALL');
    setExtraPlayerId('');

    const initialMap: Record<string, AssistantMatchPlayerRow> = {};
    for (const tp of activeTargetPlayers) {
      initialMap[tp.playerId] = {
        playerId: tp.playerId,
        playerName: tp.playerName,
        playerPosition: tp.playerPosition,
        metricValues: {},
      };
    }

    if (editingMatch) {
      setMatchDate(editingMatch.matchDate || currentGameDate);
      setOpponent(editingMatch.opponent || '');
      for (const row of editingMatch.playerRows) {
        initialMap[row.playerId] = {
          playerId: row.playerId,
          playerName: row.playerName,
          playerPosition: row.playerPosition,
          metricValues: { ...(row.metricValues || {}) },
        };
      }
    } else {
      setMatchDate(currentGameDate);
      setOpponent('');
    }
    setRowsMap(initialMap);
  }, [isOpen, editingMatch, currentGameDate, activeTargetPlayers]);

  const displayedPlayerIds = useMemo(() => {
    const allRowIds = Object.keys(rowsMap);
    if (objectiveFilterId === 'ALL') {
      return allRowIds.sort((a, b) =>
        (rowsMap[a]?.playerName || '').localeCompare(rowsMap[b]?.playerName || '')
      );
    }
    const targetObj = activeObjectives.find((o) => o.id === objectiveFilterId);
    if (!targetObj) return allRowIds;
    const allowedSet = new Set<string>();
    if (targetObj.targetType === 'INDIVIDUAL' && targetObj.playerId) {
      allowedSet.add(targetObj.playerId);
    } else if (targetObj.targetType === 'GROUP') {
      for (const m of targetObj.groupMembers) allowedSet.add(m.playerId);
    }
    return allRowIds
      .filter((id) => allowedSet.has(id))
      .sort((a, b) =>
        (rowsMap[a]?.playerName || '').localeCompare(rowsMap[b]?.playerName || '')
      );
  }, [rowsMap, objectiveFilterId, activeObjectives]);

  const addableSquadPlayers = useMemo(() => {
    return players
      .filter((p) => p.category !== 'ACADEMY' && !rowsMap[p.id])
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [players, rowsMap]);

  if (!isOpen) return null;

  const handleMetricChange = (
    playerId: string,
    metric: AssistantMetricItem,
    rawVal: string | boolean
  ) => {
    setRowsMap((prev) => {
      const existing = prev[playerId];
      if (!existing) return prev;
      const nextValues = { ...existing.metricValues };
      if (metric.valueType === 'BOOLEAN') {
        nextValues[metric.id] = Boolean(rawVal);
      } else {
        const str = String(rawVal).trim();
        if (str === '') {
          delete nextValues[metric.id];
        } else {
          const parsed = Number(str);
          if (Number.isFinite(parsed)) {
            nextValues[metric.id] = Math.max(0, parsed);
          }
        }
      }
      return {
        ...prev,
        [playerId]: {
          ...existing,
          metricValues: nextValues,
        },
      };
    });
  };

  const handleAddAllGroupMembers = () => {
    const selectedGroupObj =
      objectiveFilterId !== 'ALL'
        ? groupObjectives.find((o) => o.id === objectiveFilterId)
        : null;
    const sources = selectedGroupObj ? [selectedGroupObj] : groupObjectives;
    if (sources.length === 0) return;

    setRowsMap((prev) => {
      const next = { ...prev };
      for (const grp of sources) {
        for (const m of grp.groupMembers) {
          if (!next[m.playerId]) {
            next[m.playerId] = {
              playerId: m.playerId,
              playerName: m.playerName,
              playerPosition: m.playerPosition,
              metricValues: {},
            };
          }
        }
      }
      return next;
    });
  };

  const handleAddSinglePlayer = () => {
    if (!extraPlayerId) return;
    const p = players.find((x) => x.id === extraPlayerId);
    if (!p) return;
    setRowsMap((prev) => ({
      ...prev,
      [p.id]: {
        playerId: p.id,
        playerName: p.name,
        playerPosition: p.position,
        metricValues: {},
      },
    }));
    setExtraPlayerId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isValidIsoDate(matchDate)) {
      setFormError(t('assistantMatchModal.validationDate'));
      return;
    }

    // Simpan baris yang memiliki menit > 0 (baris menit kosong / 0 tidak dihitung)
    const activeRows = (Object.values(rowsMap) as AssistantMatchPlayerRow[]).filter(
      (r) => {
        const mins = Number(r.metricValues?.['metric_minutes'] ?? 0);
        return Number.isFinite(mins) && mins > 0;
      }
    );

    if (activeRows.length === 0) {
      setFormError(
        t('assistantMatchModal.validationMinPlayers')
      );
      return;
    }

    try {
      await onSave({
        id: editingMatch?.id,
        matchDate,
        opponent: opponent.trim(),
        seasonYear: editingMatch?.seasonYear || currentSeason.seasonYear,
        playerRows: activeRows,
      });
      onClose();
    } catch (err: any) {
      setFormError(err?.message || t('assistantMatchModal.saveFailed'));
    }
  };

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-5xl"
      title={editingMatch ? t('assistantMatchModal.titleEdit') : t('assistantMatchModal.titleNew')}
      subtitle={t('assistantMatchModal.subtitle')}
      icon={
        <div className="w-8 h-8 rounded-lg bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <Calendar className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <AppButton
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {t('assistantMatchModal.cancel')}
          </AppButton>
          <AppButton
            type="submit"
            form="assistant-match-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving
              ? t('assistantMatchModal.saving')
              : editingMatch
              ? t('assistantMatchModal.saveEdit')
              : t('assistantMatchModal.saveNew')}
          </AppButton>
        </div>
      }
    >
      <form id="assistant-match-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
            {formError}
          </AppAlert>
        )}

        {/* Match Info & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('assistantMatchModal.matchDate')}
            </label>
            <DatePicker
              value={matchDate}
              onChange={(iso) => setMatchDate(iso)}
              clearable={false}
              size="sm"
              label={t('assistantMatchModal.matchDate')}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('assistantMatchModal.opponent')}
            </label>
            <input
              type="text"
              value={opponent}
              onChange={(e) => setOpponent(e.target.value)}
              placeholder={t('assistantMatchModal.opponentPlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3 text-[var(--club-accent-text)]" />
              <span>{t('assistantMatchModal.onlyObjectiveMembers')}</span>
            </label>
            <select
              value={objectiveFilterId}
              onChange={(e) => setObjectiveFilterId(e.target.value)}
              className={`w-full ${APP_SELECT_CLS}`}
            >
              <option value="ALL">{t('assistantMatchModal.allActiveTargets')}</option>
              {activeObjectives.map((obj) => (
                <option key={obj.id} value={obj.id}>
                  {obj.title} (
                  {obj.targetType === 'GROUP'
                    ? t('assistantMatchModal.groupOption', { group: obj.groupLabel || obj.groupMembers.length })
                    : obj.playerName}
                  )
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Helpers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {groupObjectives.length > 0 && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddAllGroupMembers}
                className="w-full sm:w-auto"
              >
                <Users className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>{t('assistantMatchModal.addAllGroupMembers')}</span>
              </AppButton>
            )}
          </div>

          {addableSquadPlayers.length > 0 && (
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <select
                value={extraPlayerId}
                onChange={(e) => setExtraPlayerId(e.target.value)}
                className={`flex-1 sm:w-64 ${APP_SELECT_CLS}`}
              >
                <option value="">{t('assistantMatchModal.addOtherPlayer')}</option>
                {addableSquadPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.position} • {p.name}
                  </option>
                ))}
              </select>
              {extraPlayerId && (
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAddSinglePlayer}
                  aria-label={t('assistantMatchModal.addPlayerAria')}
                >
                  <Plus className="w-4 h-4" />
                </AppButton>
              )}
            </div>
          )}
        </div>

        {/* Stats List (Mobile Cards <768px + Desktop Matrix Table >=768px) */}
        {displayedPlayerIds.length === 0 ? (
          <div className="p-8 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-center text-xs text-[var(--app-text-muted)]">
            {t('assistantMatchModal.empty')}
          </div>
        ) : (
          <>
            {/* Mobile Player Cards */}
            <div className="md:hidden space-y-2.5">
              {displayedPlayerIds.map((pid) => {
                const row = rowsMap[pid];
                if (!row) return null;
                const mins = Number(row.metricValues?.['metric_minutes'] ?? 0);
                const isCounted = Number.isFinite(mins) && mins > 0;
                return (
                  <div
                    key={pid}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      isCounted
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)]'
                        : 'bg-[var(--app-surface-2)] border-[var(--app-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[10px] font-bold text-[var(--club-accent-text)] shrink-0">
                          {row.playerPosition}
                        </span>
                        <span
                          className="font-bold text-sm text-[var(--app-text)] truncate"
                          title={row.playerName}
                        >
                          {row.playerName}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                          isCounted
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                            : 'bg-[var(--app-surface)] text-[var(--app-text-muted)] border border-[var(--app-border)]'
                        }`}
                      >
                        {isCounted ? t('assistantMatchModal.counted') : t('assistantMatchModal.minutesZero')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {visibleMetrics.map((metric) => {
                        const val = row.metricValues?.[metric.id];
                        if (metric.valueType === 'BOOLEAN') {
                          return (
                            <label
                              key={metric.id}
                              className="col-span-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs text-[var(--app-text)] cursor-pointer min-h-[44px]"
                            >
                              <span className="font-medium truncate">{metric.name}</span>
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  handleMetricChange(pid, metric, e.target.checked)
                                }
                                className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                              />
                            </label>
                          );
                        }
                        return (
                          <div key={metric.id} className="space-y-1">
                            <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] truncate">
                              {metric.name}
                            </label>
                            <input
                              type="number"
                              min="0"
                              inputMode={metric.valueType === 'DECIMAL' ? 'decimal' : 'numeric'}
                              step={metric.valueType === 'DECIMAL' ? '0.1' : '1'}
                              value={
                                val !== undefined && val !== null && typeof val !== 'boolean'
                                  ? String(val)
                                  : ''
                              }
                              onChange={(e) =>
                                handleMetricChange(pid, metric, e.target.value)
                              }
                              placeholder={metric.id === 'metric_minutes' ? '0' : '-'}
                              className="w-full min-h-[40px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl px-2.5 py-1.5 text-center text-xs text-[var(--app-text)] tabular-nums focus:outline-none focus:border-[var(--club-primary)]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Matrix Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--app-surface)] text-[var(--app-text-secondary)] border-b border-[var(--app-border)] text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 sticky left-0 bg-[var(--app-surface)] z-10 min-w-[160px]">
                      {t('assistantMatchModal.player')}
                    </th>
                    {visibleMetrics.map((m) => (
                      <th key={m.id} className="py-2.5 px-2.5 text-center min-w-[85px]">
                        {m.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)]/70">
                  {displayedPlayerIds.map((pid) => {
                    const row = rowsMap[pid];
                    if (!row) return null;
                    const mins = Number(row.metricValues?.['metric_minutes'] ?? 0);
                    const isCounted = Number.isFinite(mins) && mins > 0;
                    return (
                      <tr
                        key={pid}
                        className={
                          isCounted
                            ? 'bg-[var(--club-primary-soft)]'
                            : 'hover:bg-[var(--app-surface-hover)] opacity-90'
                        }
                      >
                        <td className="py-2 px-3 sticky left-0 bg-[var(--app-surface)] z-10 border-r border-[var(--app-border)]">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-bold text-[var(--club-accent-text)]">
                              {row.playerPosition}
                            </span>
                            <span
                              className="font-semibold text-[var(--app-text)] truncate max-w-[140px]"
                              title={row.playerName}
                            >
                              {row.playerName}
                            </span>
                          </div>
                        </td>
                        {visibleMetrics.map((metric) => {
                          const val = row.metricValues?.[metric.id];
                          if (metric.valueType === 'BOOLEAN') {
                            return (
                              <td key={metric.id} className="py-2 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) =>
                                    handleMetricChange(pid, metric, e.target.checked)
                                  }
                                  className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                                />
                              </td>
                            );
                          }
                          return (
                            <td key={metric.id} className="py-1.5 px-2">
                              <input
                                type="number"
                                min="0"
                                inputMode={metric.valueType === 'DECIMAL' ? 'decimal' : 'numeric'}
                                step={metric.valueType === 'DECIMAL' ? '0.1' : '1'}
                                value={
                                  val !== undefined && val !== null && typeof val !== 'boolean'
                                    ? String(val)
                                    : ''
                                }
                                onChange={(e) =>
                                  handleMetricChange(pid, metric, e.target.value)
                                }
                                placeholder={metric.id === 'metric_minutes' ? '0' : '-'}
                                className="w-full bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1.5 text-center text-xs text-[var(--app-text)] tabular-nums focus:outline-none focus:border-[var(--club-primary)]"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </form>
    </ResponsiveModal>
  );
};
