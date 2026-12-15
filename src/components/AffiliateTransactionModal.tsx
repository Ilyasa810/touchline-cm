import React, { useState, useEffect, useMemo } from 'react';
import {
  AffiliateClubEntry,
  AffiliateClubsSettings,
  AffiliateTransaction,
  AffiliateTransactionType,
  ALL_PLAYER_POSITIONS_ORDER,
  Player,
  PlayerPosition,
  Season,
} from '../types';
import {
  calculateBuyTransactionTotals,
  formatAffiliateEuro,
  getEffectiveAffiliateBenefits,
} from '../utils/affiliateClubs';
import { useT } from '../context/LanguageContext';
import { DatePicker } from './DatePicker';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';
import { AlertCircle, ArrowLeftRight, Check } from 'lucide-react';

interface AffiliateTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: AffiliateTransaction, isEdit: boolean) => Promise<void>;
  club: AffiliateClubEntry | null;
  editingTx: AffiliateTransaction | null;
  settings: AffiliateClubsSettings;
  players: Player[];
  seasons: Season[];
  currentSeasonYear: string;
  currentGameDate: string;
}

export const AFFILIATE_TX_TYPE_LABEL_KEYS: Record<AffiliateTransactionType, string> = {
  LOAN_OUT: 'affiliate.txType.loanOut',
  LOAN_IN: 'affiliate.txType.loanIn',
  SELL_TO_AFFILIATE: 'affiliate.txType.sellToAffiliate',
  BUY_FROM_AFFILIATE: 'affiliate.txType.buyFromAffiliate',
};

export const AffiliateTransactionModal: React.FC<AffiliateTransactionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  club,
  editingTx,
  settings,
  players,
  seasons,
  currentSeasonYear,
  currentGameDate,
}) => {
  const t = useT();
  const [txType, setTxType] = useState<AffiliateTransactionType>('LOAN_OUT');
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [incomingPlayerName, setIncomingPlayerName] = useState('');
  const [incomingPlayerPosition, setIncomingPlayerPosition] =
    useState<PlayerPosition | ''>('');
  const [txDate, setTxDate] = useState(currentGameDate);
  const [seasonYear, setSeasonYear] = useState(currentSeasonYear);

  // Money & specific fields
  const [amountInput, setAmountInput] = useState('0'); // loan fee or sell price
  const [normalPriceInput, setNormalPriceInput] = useState('0'); // BUY_FROM_AFFILIATE
  const [discountPercentInput, setDiscountPercentInput] = useState('5'); // BUY_FROM_AFFILIATE
  const [salaryContribInput, setSalaryContribInput] = useState('50'); // LOAN
  const [minutesGuaranteeInput, setMinutesGuaranteeInput] = useState('60%'); // LOAN
  const [isLoanActiveInput, setIsLoanActiveInput] = useState(true); // LOAN
  const [sellOnPercentInput, setSellOnPercentInput] = useState('15'); // SELL
  const [buybackPriceInput, setBuybackPriceInput] = useState(''); // SELL
  const [projectedResaleInput, setProjectedResaleInput] = useState(''); // SELL
  const [executedInGame, setExecutedInGame] = useState(false);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const defaultClubDiscount = useMemo(() => {
    if (!club) return 0;
    return getEffectiveAffiliateBenefits(club, settings).discountPercent;
  }, [club, settings]);

  useEffect(() => {
    if (!isOpen || !club) return;
    setErrorMsg(null);
    setSaving(false);

    if (editingTx) {
      setTxType(editingTx.type);
      setSelectedPlayerId(editingTx.playerId || '');
      setIncomingPlayerName(editingTx.playerName || '');
      setIncomingPlayerPosition(editingTx.playerPosition || '');
      setTxDate(editingTx.date || currentGameDate);
      setSeasonYear(editingTx.seasonYear || currentSeasonYear);
      setAmountInput(String(editingTx.amount ?? 0));
      setNormalPriceInput(
        editingTx.normalPrice !== null ? String(editingTx.normalPrice) : '0'
      );
      setDiscountPercentInput(
        editingTx.discountPercentApplied !== null
          ? String(editingTx.discountPercentApplied)
          : String(defaultClubDiscount)
      );
      setSalaryContribInput(
        editingTx.salaryContributionPercent !== null
          ? String(editingTx.salaryContributionPercent)
          : '50'
      );
      setMinutesGuaranteeInput(editingTx.minutesGuarantee || '');
      setIsLoanActiveInput(editingTx.isLoanActive);
      setSellOnPercentInput(
        editingTx.sellOnPercent !== null ? String(editingTx.sellOnPercent) : '0'
      );
      setBuybackPriceInput(
        editingTx.buybackPrice !== null ? String(editingTx.buybackPrice) : ''
      );
      setProjectedResaleInput(
        editingTx.projectedResalePrice !== null
          ? String(editingTx.projectedResalePrice)
          : ''
      );
      setExecutedInGame(Boolean(editingTx.executedInGame));
      setNotes(editingTx.notes || '');
    } else {
      setTxType('LOAN_OUT');
      setSelectedPlayerId(players[0]?.id || '');
      setIncomingPlayerName('');
      setIncomingPlayerPosition('');
      setTxDate(currentGameDate);
      setSeasonYear(currentSeasonYear);
      setAmountInput('0');
      setNormalPriceInput('0');
      setDiscountPercentInput(String(defaultClubDiscount));
      setSalaryContribInput('50');
      setMinutesGuaranteeInput('60%');
      setIsLoanActiveInput(true);
      setSellOnPercentInput('15');
      setBuybackPriceInput('');
      setProjectedResaleInput('');
      setExecutedInGame(false);
      setNotes('');
    }
  }, [
    isOpen,
    club,
    editingTx,
    players,
    currentGameDate,
    currentSeasonYear,
    defaultClubDiscount,
  ]);

  const isOutgoing = txType === 'LOAN_OUT' || txType === 'SELL_TO_AFFILIATE';
  const isLoan = txType === 'LOAN_OUT' || txType === 'LOAN_IN';

  const buyTotals = useMemo(() => {
    const normal = Math.max(0, Number(normalPriceInput) || 0);
    const disc = Math.max(0, Math.min(100, Number(discountPercentInput) || 0));
    return calculateBuyTransactionTotals(normal, disc);
  }, [normalPriceInput, discountPercentInput]);

  const sellClausePreview = useMemo(() => {
    const salePrice = Math.max(0, Number(amountInput) || 0);
    const sellOnPct = Math.max(0, Math.min(100, Number(sellOnPercentInput) || 0));
    const buybackVal = buybackPriceInput.trim()
      ? Math.max(0, Number(buybackPriceInput) || 0)
      : null;
    const customResale = projectedResaleInput.trim()
      ? Math.max(0, Number(projectedResaleInput) || 0)
      : salePrice > 0
      ? Math.round(salePrice * 1.5)
      : 0;
    const profit = Math.max(0, customResale - salePrice);
    const sellOnNominal = Math.round(profit * (sellOnPct / 100));
    return {
      salePrice,
      sellOnPct,
      buybackVal,
      sampleResale: customResale,
      isCustomResale: Boolean(projectedResaleInput.trim()),
      profit,
      sellOnNominal,
    };
  }, [amountInput, sellOnPercentInput, buybackPriceInput, projectedResaleInput]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!club) return;
    setErrorMsg(null);

    let playerId: string | null = null;
    let playerName = '';
    let playerPosition: PlayerPosition | '' = '';

    if (isOutgoing) {
      const found = players.find((p) => p.id === selectedPlayerId);
      if (!found) {
        setErrorMsg(t('affiliate.txModal.errorSelectPlayer'));
        return;
      }
      playerId = found.id;
      playerName = found.name;
      playerPosition = found.position;
    } else {
      if (!incomingPlayerName.trim()) {
        setErrorMsg(t('affiliate.txModal.errorPlayerName'));
        return;
      }
      playerName = incomingPlayerName.trim();
      playerPosition = incomingPlayerPosition;
    }

    const now = new Date().toISOString();
    const parseOptNum = (v: string): number | null => {
      const c = v.trim();
      if (!c) return null;
      const n = Number(c);
      return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
    };

    const txAmount =
      txType === 'BUY_FROM_AFFILIATE'
        ? buyTotals.finalPrice
        : Math.max(0, Math.round(Number(amountInput) || 0));

    const tx: AffiliateTransaction = {
      id:
        editingTx?.id ||
        `afftx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      affiliateId: club.id,
      clubName: club.clubName,
      type: txType,
      playerId,
      playerName,
      playerPosition,
      date: txDate.trim() || currentGameDate,
      seasonYear: seasonYear.trim() || currentSeasonYear,
      amount: txAmount,
      normalPrice:
        txType === 'BUY_FROM_AFFILIATE'
          ? Math.max(0, Math.round(Number(normalPriceInput) || 0))
          : null,
      discountPercentApplied:
        txType === 'BUY_FROM_AFFILIATE'
          ? Math.max(0, Math.min(100, Number(discountPercentInput) || 0))
          : null,
      finalPrice: txType === 'BUY_FROM_AFFILIATE' ? buyTotals.finalPrice : null,
      discountSaved: txType === 'BUY_FROM_AFFILIATE' ? buyTotals.discountSaved : null,
      salaryContributionPercent: isLoan
        ? Math.max(0, Math.min(100, Math.round(Number(salaryContribInput) || 0)))
        : null,
      minutesGuarantee: isLoan ? minutesGuaranteeInput.trim() : '',
      isLoanActive: isLoan ? isLoanActiveInput : false,
      sellOnPercent:
        txType === 'SELL_TO_AFFILIATE'
          ? Math.max(0, Math.min(100, Number(sellOnPercentInput) || 0))
          : null,
      buybackPrice:
        txType === 'SELL_TO_AFFILIATE' ? parseOptNum(buybackPriceInput) : null,
      projectedResalePrice:
        txType === 'SELL_TO_AFFILIATE' ? parseOptNum(projectedResaleInput) : null,
      executedInGame,
      notes: notes.trim(),
      createdAt: editingTx?.createdAt || now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await onSave(tx, Boolean(editingTx));
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !club) return null;

  return (
    <ResponsiveModal
      isOpen={isOpen && Boolean(club)}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-lg"
      mobileVariant="fullscreen"
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <ArrowLeftRight className="w-4 h-4" />
        </div>
      }
      title={editingTx ? t('affiliate.txModal.editTitle') : t('affiliate.txModal.createTitle')}
      subtitle={t('affiliate.txModal.subtitle', { club: club.clubName, level: club.level })}
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
          <AppButton
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {t('common.cancel')}
          </AppButton>
          <AppButton
            type="submit"
            form="affiliate-tx-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            <Check className="w-4 h-4" />
            <span>
              {saving ? t('common.saving') : t('affiliate.txModal.save')}
            </span>
          </AppButton>
        </div>
      }
    >
      <form id="affiliate-tx-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
            <span className="font-mono text-xs break-words">{errorMsg}</span>
          </AppAlert>
        )}

        {/* Jenis Transaksi */}
        <div>
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
            {t('affiliate.txModal.type')}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              Object.keys(AFFILIATE_TX_TYPE_LABEL_KEYS) as AffiliateTransactionType[]
            ).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTxType(type)}
                className={`min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  txType === type
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                {t(AFFILIATE_TX_TYPE_LABEL_KEYS[type])}
              </button>
            ))}
          </div>
        </div>

        {/* Player */}
        {isOutgoing ? (
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('affiliate.txModal.playerFromSquad')}{' '}
              <span className="text-[var(--club-accent-text)]">*</span>
            </label>
            {players.length === 0 ? (
              <AppAlert tone="warning">
                {t('affiliate.txModal.squadEmpty')}
              </AppAlert>
            ) : (
              <select
                value={selectedPlayerId}
                onChange={(e) => setSelectedPlayerId(e.target.value)}
                className={`${APP_SELECT_CLS} w-full`}
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.position}) —{' '}
                    {p.category === 'FIRST_TEAM'
                      ? t('affiliate.txModal.categoryFirst')
                      : p.category === 'U21'
                      ? t('affiliate.txModal.categoryU21')
                      : t('affiliate.txModal.categoryAcademy')}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('affiliate.txModal.incomingName')}{' '}
                <span className="text-[var(--club-accent-text)]">*</span>
              </label>
              <input
                type="text"
                value={incomingPlayerName}
                onChange={(e) => setIncomingPlayerName(e.target.value)}
                placeholder={t('affiliate.txModal.playerNamePlaceholder')}
                className={APP_INPUT_CLS}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('affiliate.txModal.position')}{' '}
                <span className="text-[var(--app-text-muted)] font-normal">
                  {t('affiliate.txModal.optional')}
                </span>
              </label>
              <select
                value={incomingPlayerPosition}
                onChange={(e) =>
                  setIncomingPlayerPosition(e.target.value as PlayerPosition | '')
                }
                className={`${APP_SELECT_CLS} w-full`}
              >
                <option value="">-</option>
                {ALL_PLAYER_POSITIONS_ORDER.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Date & Season */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('affiliate.txModal.date')}
            </label>
            <DatePicker
              value={txDate}
              onChange={setTxDate}
              clearable={false}
              size="sm"
              label={t('affiliate.txModal.datePicker')}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('affiliate.txModal.season')}
            </label>
            <select
              value={seasonYear}
              onChange={(e) => setSeasonYear(e.target.value)}
              className={`${APP_SELECT_CLS} w-full tabular-nums`}
            >
              {Array.from(
                new Set([currentSeasonYear, ...seasons.map((s) => s.seasonYear)])
              )
                .filter(Boolean)
                .map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Detail Spesifik per Tipe */}
        {txType === 'BUY_FROM_AFFILIATE' && (
          <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/70 space-y-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.normalPrice')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={normalPriceInput}
                  onChange={(e) => setNormalPriceInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.discount', { value: defaultClubDiscount })}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  value={discountPercentInput}
                  onChange={(e) => setDiscountPercentInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-[var(--app-text-muted)] block text-[11px]">
                  {t('affiliate.txModal.finalPrice')}
                </span>
                <span className="font-bold text-[var(--app-text)] text-sm tabular-nums">
                  {formatAffiliateEuro(buyTotals.finalPrice)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[var(--app-text-muted)] block text-[11px]">
                  {t('affiliate.txModal.savings')}
                </span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300 text-sm tabular-nums">
                  {formatAffiliateEuro(buyTotals.discountSaved)}
                </span>
              </div>
            </div>
          </div>
        )}

        {isLoan && (
          <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/70 space-y-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.loanFee')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.salaryContribution')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={salaryContribInput}
                  onChange={(e) => setSalaryContribInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.minutesGuarantee')}
                </label>
                <input
                  type="text"
                  value={minutesGuaranteeInput}
                  onChange={(e) => setMinutesGuaranteeInput(e.target.value)}
                  placeholder={t('affiliate.txModal.minutesPlaceholder')}
                  className={APP_INPUT_CLS}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[var(--app-text)] cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={isLoanActiveInput}
                onChange={(e) => setIsLoanActiveInput(e.target.checked)}
                className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
              />
              <span>{t('affiliate.txModal.loanActiveCheckbox')}</span>
            </label>
          </div>
        )}

        {txType === 'SELL_TO_AFFILIATE' && (
          <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/70 space-y-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.saleValue')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.sellOn')}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  value={sellOnPercentInput}
                  onChange={(e) => setSellOnPercentInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.buyback')}{' '}
                  <span className="text-[var(--app-text-muted)]">
                    {t('affiliate.txModal.optional')}
                  </span>
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={buybackPriceInput}
                  onChange={(e) => setBuybackPriceInput(e.target.value)}
                  placeholder={t('affiliate.txModal.buybackPlaceholder')}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('affiliate.txModal.projectedResale')}{' '}
                  <span className="text-[var(--app-text-muted)]">
                    {t('affiliate.txModal.optional')}
                  </span>
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={projectedResaleInput}
                  onChange={(e) => setProjectedResaleInput(e.target.value)}
                  placeholder={
                    sellClausePreview.salePrice > 0
                      ? t('affiliate.txModal.resalePlaceholder', {
                          value: Math.round(sellClausePreview.salePrice * 1.5),
                        })
                      : '0'
                  }
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--club-secondary-soft)] border border-[var(--club-secondary-border)] text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--app-text-secondary)] break-words">
                  {t('affiliate.txModal.sellOnResult', {
                    percent: sellClausePreview.sellOnPct,
                    amount: formatAffiliateEuro(sellClausePreview.sampleResale),
                  })}
                </span>
                <span className="font-bold text-[var(--app-text)] tabular-nums">
                  {formatAffiliateEuro(sellClausePreview.sellOnNominal)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--app-text-secondary)]">
                  {t('affiliate.txModal.buybackNominal')}
                </span>
                <span className="font-bold text-[var(--app-text)] tabular-nums">
                  {sellClausePreview.buybackVal !== null
                    ? formatAffiliateEuro(sellClausePreview.buybackVal)
                    : t('affiliate.txModal.none')}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Checkbox Sudah dijalankan di game */}
        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] cursor-pointer select-none min-h-[44px]">
          <input
            type="checkbox"
            checked={executedInGame}
            onChange={(e) => setExecutedInGame(e.target.checked)}
            className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
          />
          <span className="text-xs font-semibold text-[var(--app-text)]">
            {t('affiliate.txModal.executed')}
          </span>
        </label>

        {/* Catatan */}
        <div>
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
            {t('affiliate.txModal.notes')}{' '}
            <span className="text-[var(--app-text-muted)] font-normal">
              {t('affiliate.txModal.optional')}
            </span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder={t('affiliate.txModal.notesPlaceholder')}
            className={`${APP_TEXTAREA_CLS} resize-none`}
          />
        </div>
      </form>
    </ResponsiveModal>
  );
};
