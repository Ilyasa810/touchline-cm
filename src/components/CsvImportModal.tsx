import React, { useState, useRef, useMemo } from 'react';
import { Player, PlayerPosition, PlayerCategory, PlayerStatus } from '../types';
import { batchImportPlayers } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  parseBirthDateInput,
  calculateAgeOnDate,
  formatBirthDateDisplay,
} from '../utils/age';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertOctagon,
} from 'lucide-react';
import {
  APP_TEXTAREA_CLS,
  AppButton,
  ColumnDef,
  ColumnVisibilityControl,
  ResponsiveModal,
  useColumnVisibility,
} from './ui/DesignSystem';
import { useT } from '../context/LanguageContext';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  saveId: string;
  seasonId: string;
  userId: string;
  existingPlayers: Player[];
  ageReferenceDate: string;
  onImportComplete: () => void;
}

interface ParsedRow {
  index: number;
  raw: Record<string, string>;
  data: {
    name: string;
    position: PlayerPosition;
    category: PlayerCategory;
    nationality: string;
    secondaryNationality: string;
    status: PlayerStatus;
    statusPromotionDate: string;
    targetStatusOnPromotion: 'HGN' | 'HGC';
    age: number | null;
    birthDate: string;
    joinedSeason: string;
    previousClub: string;
    notes: string;
  };
  calculatedAge: number | null;
  ageWarning: string | null;
  isValid: boolean;
  errors: string[];
  isDuplicate: boolean;
  existingPlayerId?: string;
}

const VALID_POSITIONS: PlayerPosition[] = [
  'GK',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'CDM',
  'CM',
  'CAM',
  'LM',
  'RM',
  'LW',
  'RW',
  'CF',
  'ST',
];

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  saveId,
  seasonId,
  userId,
  existingPlayers,
  ageReferenceDate,
  onImportComplete,
}) => {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvContent, setCsvContent] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [duplicateAction, setDuplicateAction] = useState<'SKIP' | 'OVERWRITE'>('SKIP');
  const [hasParsed, setHasParsed] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    success: number;
    skipped: number;
    failed: number;
    errorMsg?: string;
  } | null>(null);

  const csvPreviewCols = useMemo<ColumnDef[]>(
    () => [
      { id: 'pos', label: t('csvImport.colPosition') },
      { id: 'category', label: t('csvImport.colCategory') },
      { id: 'age', label: t('csvImport.colAge') },
      { id: 'joined', label: t('csvImport.colJoined'), defaultVisible: false },
      { id: 'prevClub', label: t('csvImport.colPrevClub'), defaultVisible: false },
      { id: 'status', label: t('squad.columns.status') },
      { id: 'promoDate', label: t('csvImport.colPromoDate'), defaultVisible: false },
      { id: 'validation', label: t('csvImport.colValidation'), locked: true },
    ],
    [t]
  );

  const {
    isVisible: isCsvColVisible,
    toggleColumn: toggleCsvCol,
    resetColumns: resetCsvCols,
    hiddenCount: csvHiddenColsCount,
  } = useColumnVisibility('csv_preview', csvPreviewCols);

  if (!isOpen) return null;

  const categoryLabel = (cat: PlayerCategory) =>
    cat === 'FIRST_TEAM'
      ? t('squad.categoryFirstTeam')
      : cat === 'U21'
      ? t('squad.categoryU21')
      : t('squad.categoryAcademy');

  // 1. Download CSV template
  const handleDownloadTemplate = () => {
    const headers = [
      'nama',
      'posisi',
      'kategori',
      'kebangsaan',
      'kebangsaan_2',
      'status',
      'tanggal_naik_status',
      'status_baru',
      'tanggal_lahir',
      'musim_bergabung',
      'klub_asal',
      'catatan',
    ];

    const samples = [
      'Bukayo Saka,RW,Skuad Utama,Inggris,Nigeria,HGC,,,2001-09-05,25/26,,Pemain kunci sayap kanan',
      'Ethan Nwaneri,CAM,U21,Inggris,,HGC,2027-01-01,HGC,21/03/2007,25/26,,Binaan akademi klub',
      'Myles Lewis-Skelly,CM,Akademi,Inggris,,HGC,2027-06-30,HGC,2006-09-26,26/27,,Potensi tinggi',
      'Gabriel Martinelli,LW,Skuad Utama,Brasil,Italia,EU,,,2001-06-18,25/26,Ituano,',
      'William Saliba,CB,Skuad Utama,Prancis,,EU,,,24/03/2001,25/26,Saint-Etienne,Bek tengah utama',
    ];

    const csvText = [headers.join(','), ...samples].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'template_skuad_ea_fc.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // 2. Parse CSV
  const parseCsvText = (text: string) => {
    if (!text.trim()) {
      setParsedRows([]);
      setHasParsed(false);
      return;
    }

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      setParsedRows([]);
      setHasParsed(true);
      return;
    }

    const headerLine = lines[0];
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semiCount = (headerLine.match(/;/g) || []).length;
    const delimiter = semiCount > commaCount ? ';' : ',';

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          inQuotes = !inQuotes;
        } else if (c === delimiter && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const rawHeaders = parseLine(headerLine).map((h) =>
      h.toLowerCase().replace(/[\s_-]+/g, '')
    );

    const rows: ParsedRow[] = [];
    const seenNamesInCsv = new Set<string>();

    for (let i = 1; i < lines.length; i++) {
      const cells = parseLine(lines[i]);
      if (cells.length === 0 || (cells.length === 1 && !cells[0])) continue;

      const rowObj: Record<string, string> = {};
      rawHeaders.forEach((h, idx) => {
        rowObj[h] = cells[idx] ?? '';
      });

      const errors: string[] = [];

      const name = (rowObj['nama'] || rowObj['name'] || '').trim();
      if (!name) {
        errors.push(t('csvImport.errorNameEmpty'));
      }

      const posRaw = (rowObj['posisi'] || rowObj['position'] || '').toUpperCase().trim();
      let position: PlayerPosition = 'CM';
      if (!posRaw) {
        errors.push(t('csvImport.errorPositionRequired'));
      } else if (!VALID_POSITIONS.includes(posRaw as PlayerPosition)) {
        errors.push(t('csvImport.errorPositionInvalid', { value: posRaw }));
      } else {
        position = posRaw as PlayerPosition;
      }

      const catRaw = (rowObj['kategori'] || rowObj['category'] || '').toLowerCase().trim();
      let category: PlayerCategory = 'FIRST_TEAM';
      if (!catRaw) {
        category = 'FIRST_TEAM';
      } else if (catRaw.includes('utama') || catRaw.includes('first') || catRaw.includes('senior')) {
        category = 'FIRST_TEAM';
      } else if (catRaw.includes('u21') || catRaw.includes('u-21')) {
        category = 'U21';
      } else if (catRaw.includes('akademi') || catRaw.includes('academy') || catRaw.includes('youth')) {
        category = 'ACADEMY';
      } else {
        errors.push(t('csvImport.errorCategoryInvalid', { value: catRaw }));
      }

      const nationality = (rowObj['kebangsaan'] || rowObj['nationality'] || 'Inggris').trim();
      const secondaryNationality = (
        rowObj['kebangsaan2'] ||
        rowObj['kebangsaanke2'] ||
        rowObj['secondarynationality'] ||
        ''
      ).trim();

      const statusRaw = (rowObj['status'] || '').toUpperCase().trim();
      let status: PlayerStatus = 'HGN';
      if (!statusRaw) {
        status = 'HGN';
      } else if (statusRaw === 'HGC') {
        status = 'HGC';
      } else if (statusRaw === 'HGN') {
        status = 'HGN';
      } else if (statusRaw === 'EU') {
        status = 'EU';
      } else if (
        statusRaw === 'NON-EU' ||
        statusRaw === 'NON_EU' ||
        statusRaw === 'NONEU' ||
        statusRaw === 'NON EU'
      ) {
        status = 'NON_EU';
      } else {
        errors.push(t('csvImport.errorStatusInvalid', { value: statusRaw }));
      }

      const promoDate = (
        rowObj['tanggalnaikstatus'] ||
        rowObj['tanggalnaik'] ||
        rowObj['promotiondate'] ||
        ''
      ).trim();
      if (promoDate) {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(promoDate) || isNaN(Date.parse(promoDate))) {
          errors.push(t('csvImport.errorPromoDateInvalid', { value: promoDate }));
        }
      }

      const targetStatusRaw = (
        rowObj['statusbaru'] ||
        rowObj['targetstatus'] ||
        ''
      ).toUpperCase().trim();
      const targetStatusOnPromotion: 'HGN' | 'HGC' =
        targetStatusRaw === 'HGN' ? 'HGN' : 'HGC';

      const birthDateRaw = (
        rowObj['tanggallahir'] ||
        rowObj['tgllahir'] ||
        rowObj['birthdate'] ||
        rowObj['dob'] ||
        ''
      ).trim();
      const ageRaw = (rowObj['usia'] || rowObj['age'] || '').trim();

      let birthDate = '';
      let age: number | null = null;
      let calculatedAge: number | null = null;
      let ageWarning: string | null = null;

      if (birthDateRaw) {
        const parsedBirth = parseBirthDateInput(birthDateRaw, t);
        if (parsedBirth.error || !parsedBirth.isoDate) {
          errors.push(
            parsedBirth.error ||
              t('csvImport.errorBirthDateInvalid', { value: birthDateRaw })
          );
        } else {
          birthDate = parsedBirth.isoDate;
          calculatedAge = calculateAgeOnDate(birthDate, ageReferenceDate);
          if (calculatedAge !== null && (calculatedAge < 14 || calculatedAge > 50)) {
            ageWarning = t('csvImport.ageWarning', { age: calculatedAge });
          }
        }
      } else if (ageRaw) {
        const n = parseInt(ageRaw, 10);
        if (!isNaN(n) && n > 0 && n < 99) {
          age = n;
          calculatedAge = n;
          if (n < 14 || n > 50) {
            ageWarning = t('csvImport.manualAgeWarning', { age: n });
          }
        } else {
          errors.push(t('csvImport.errorAgeInvalid', { value: ageRaw }));
        }
      }

      const joinedSeason = (
        rowObj['musimbergabung'] ||
        rowObj['musimgabung'] ||
        rowObj['joinedseason'] ||
        ''
      ).trim();

      const previousClub = (
        rowObj['klubasal'] ||
        rowObj['previousclub'] ||
        rowObj['formerclub'] ||
        ''
      ).trim();

      const notes = (rowObj['catatan'] || rowObj['notes'] || '').trim();

      const lowerName = name.toLowerCase();
      const existingMatch = existingPlayers.find(
        (ep) => ep.name.toLowerCase() === lowerName
      );
      const isDuplicate = Boolean(existingMatch) || seenNamesInCsv.has(lowerName);
      seenNamesInCsv.add(lowerName);

      rows.push({
        index: i,
        raw: rowObj,
        data: {
          name,
          position,
          category,
          nationality,
          secondaryNationality,
          status,
          statusPromotionDate: promoDate,
          targetStatusOnPromotion,
          age,
          birthDate,
          joinedSeason,
          previousClub,
          notes,
        },
        calculatedAge,
        ageWarning,
        isValid: errors.length === 0,
        errors,
        isDuplicate,
        existingPlayerId: existingMatch?.id,
      });
    }

    setParsedRows(rows);
    setHasParsed(true);
  };

  // Handle file select
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      setCsvContent(content);
      parseCsvText(content);
    };
    reader.readAsText(file);
  };

  // Handle execute import
  const handleExecuteImport = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) return;

    setImporting(true);
    setImportResult(null);

    try {
      const toCreate: Omit<
        Player,
        'id' | 'userId' | 'saveId' | 'seasonId' | 'createdAt' | 'updatedAt'
      >[] = [];
      const toUpdate: { id: string; data: Partial<Player> }[] = [];
      let skippedCount = 0;

      for (const row of validRows) {
        if (row.isDuplicate) {
          if (duplicateAction === 'SKIP') {
            skippedCount++;
            continue;
          } else if (duplicateAction === 'OVERWRITE' && row.existingPlayerId) {
            toUpdate.push({
              id: row.existingPlayerId,
              data: {
                ...row.data,
              },
            });
            continue;
          }
        }

        toCreate.push({
          ...row.data,
          isRegistered: false,
        });
      }

      await batchImportPlayers(saveId, seasonId, userId, toCreate, toUpdate);

      setImportResult({
        success: toCreate.length + toUpdate.length,
        skipped: skippedCount,
        failed: parsedRows.filter((r) => !r.isValid).length,
      });
      onImportComplete();
    } catch (err: unknown) {
      setImportResult({
        success: 0,
        skipped: 0,
        failed: validRows.length,
        errorMsg: formatFirestoreError(err),
      });
    } finally {
      setImporting(false);
    }
  };

  const validRowCount = parsedRows.filter((r) => r.isValid).length;

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={importing}
      maxWidthClass="md:max-w-3xl"
      title={t('csvImport.title')}
      subtitle={t('csvImport.subtitle')}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center shrink-0">
          <FileSpreadsheet className="w-4 h-4" />
        </div>
      }
      footer={
        importResult ? (
          <div className="flex justify-end">
            <AppButton
              type="button"
              variant="primary"
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              {t('csvImport.doneAndClose')}
            </AppButton>
          </div>
        ) : (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
            <AppButton
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={importing}
              className="w-full sm:w-auto"
            >
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              onClick={handleExecuteImport}
              disabled={importing || validRowCount === 0}
              className="w-full sm:w-auto"
            >
              {importing
                ? t('csvImport.savingToSeason')
                : t('csvImport.saveValidPlayers', { count: validRowCount })}
            </AppButton>
          </div>
        )
      }
    >
      {/* Completion Result Dialog */}
      {importResult && (
        <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
            <div className="flex items-center gap-2">
              {importResult.errorMsg ? (
                <AlertOctagon className="w-5 h-5 text-rose-500" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              )}
              <h3 className="text-sm font-bold text-[var(--app-text)]">
                {importResult.errorMsg
                  ? t('csvImport.saveFailedTitle')
                  : t('csvImport.resultTitle')}
              </h3>
            </div>

            {importResult.errorMsg ? (
              <div className="p-3 bg-rose-500/10 border border-rose-500/40 rounded-xl text-xs text-rose-700 dark:text-rose-200 font-mono break-words">
                {importResult.errorMsg}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                  <div className="text-emerald-600 dark:text-emerald-400 font-extrabold text-xl tabular-nums">
                    {importResult.success}
                  </div>
                  <div className="text-[var(--app-text-muted)] text-xs mt-0.5">{t('csvImport.resultSuccess')}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  <div className="text-amber-600 dark:text-amber-400 font-extrabold text-xl tabular-nums">
                    {importResult.skipped}
                  </div>
                  <div className="text-[var(--app-text-muted)] text-xs mt-0.5">{t('csvImport.resultSkipped')}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30">
                  <div className="text-rose-600 dark:text-rose-400 font-extrabold text-xl tabular-nums">
                    {importResult.failed}
                  </div>
                  <div className="text-[var(--app-text-muted)] text-xs mt-0.5">{t('csvImport.resultFailed')}</div>
                </div>
              </div>
            )}
        </div>
      )}

      {/* Input & Action Section (hidden if results displayed) */}
      {!importResult && (
        <div className="space-y-4">
            {/* Top Toolbar: Unduh Template & Upload file */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
              <AppButton
                type="button"
                variant="outline"
                onClick={handleDownloadTemplate}
              >
                <Download className="w-4 h-4 text-[var(--club-accent-text)]" />
                <span>{t('csvImport.downloadTemplate')}</span>
              </AppButton>

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <AppButton
                  type="button"
                  variant="primary"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t('csvImport.chooseFile')}</span>
                </AppButton>
              </div>
            </div>

            {/* Paste fallback */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('csvImport.pasteLabel')}
              </label>
              <textarea
                rows={3}
                value={csvContent}
                onChange={(e) => {
                  setCsvContent(e.target.value);
                  parseCsvText(e.target.value);
                }}
                placeholder={t('csvImport.pastePlaceholder')}
                className={`${APP_TEXTAREA_CLS} font-mono text-xs`}
              />
            </div>

            {/* Duplicate Strategy & Preview Stats */}
            {hasParsed && (
              <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-semibold text-[var(--app-text-secondary)]">
                    {t('csvImport.duplicatesTitle')}
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 min-h-[36px] cursor-pointer">
                      <input
                        type="radio"
                        name="duplicateAction"
                        checked={duplicateAction === 'SKIP'}
                        onChange={() => setDuplicateAction('SKIP')}
                        className="accent-[var(--club-primary)] cursor-pointer"
                      />
                      <span className="text-[var(--app-text)] font-medium">{t('csvImport.skip')}</span>
                    </label>
                    <label className="flex items-center gap-1.5 min-h-[36px] cursor-pointer">
                      <input
                        type="radio"
                        name="duplicateAction"
                        checked={duplicateAction === 'OVERWRITE'}
                        onChange={() => setDuplicateAction('OVERWRITE')}
                        className="accent-[var(--club-primary)] cursor-pointer"
                      />
                      <span className="text-[var(--app-text)] font-medium">{t('csvImport.overwrite')}</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="text-[var(--app-text-secondary)] font-medium">
                    {t('csvImport.totalCount', { count: parsedRows.length })}
                  </span>
                  <span aria-hidden="true" className="text-[var(--app-border-strong)]">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {t('csvImport.validCount', { count: parsedRows.filter((r) => r.isValid).length })}
                  </span>
                  {parsedRows.some((r) => !r.isValid) && (
                    <>
                      <span aria-hidden="true" className="text-[var(--app-border-strong)]">·</span>
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">
                        {t('csvImport.invalidCount', {
                          count: parsedRows.filter((r) => !r.isValid).length,
                        })}
                      </span>
                    </>
                  )}
                  {parsedRows.some((r) => r.isDuplicate) && (
                    <>
                      <span aria-hidden="true" className="text-[var(--app-border-strong)]">·</span>
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        {t('csvImport.duplicateCount', {
                          count: parsedRows.filter((r) => r.isDuplicate).length,
                        })}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Preview: Mobile Cards (<768px) + Desktop Table (>=768px) */}
            {hasParsed && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('csvImport.previewTitle', { count: parsedRows.length })}
                  </span>
                  <ColumnVisibilityControl
                    columns={csvPreviewCols}
                    isVisible={isCsvColVisible}
                    onToggle={toggleCsvCol}
                    onReset={resetCsvCols}
                    hiddenCount={csvHiddenColsCount}
                  />
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {parsedRows.map((row) => (
                    <div
                      key={row.index}
                      className={`p-3 rounded-xl border space-y-1.5 text-xs ${
                        !row.isValid
                          ? 'bg-rose-500/8 border-rose-500/35'
                          : row.isDuplicate
                          ? 'bg-amber-500/8 border-amber-500/35'
                          : 'bg-[var(--app-surface-2)] border-[var(--app-border)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--app-text)] truncate" title={row.data.name}>
                          #{row.index} {row.data.name || t('csvImport.emptyName')}
                        </span>
                        <span className="font-bold text-[var(--club-accent-text)] shrink-0">
                          {row.data.position} · {row.data.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--app-text-muted)] tabular-nums">
                        <span>
                          {categoryLabel(row.data.category)}
                        </span>
                        <span>
                          {row.calculatedAge !== null
                            ? t('squad.ageValue', { age: row.calculatedAge })
                            : '-'}
                        </span>
                        {row.isDuplicate && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                            {t('csvImport.duplicateBadge')}
                          </span>
                        )}
                      </div>
                      <div>
                        {!row.isValid ? (
                          <span className="text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1 break-words">
                            <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                            {row.errors.join(', ')}
                          </span>
                        ) : row.isDuplicate ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            {duplicateAction === 'SKIP'
                              ? t('csvImport.willSkip')
                              : t('csvImport.willOverwrite')}
                          </span>
                        ) : row.ageWarning ? (
                          <span className="text-amber-600 dark:text-amber-300">
                            {t('csvImport.readyWithWarning', { warning: row.ageWarning })}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {t('csvImport.ready')}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block max-h-64 overflow-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] sticky top-0 uppercase tracking-wider text-[11px] border-b border-[var(--app-border)]">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">{t('csvImport.colName')}</th>
                        {isCsvColVisible('pos') && <th className="py-2.5 px-2">{t('csvImport.colPosShort')}</th>}
                        {isCsvColVisible('category') && <th className="py-2.5 px-2">{t('csvImport.colCatShort')}</th>}
                        {isCsvColVisible('age') && <th className="py-2.5 px-2">{t('csvImport.colAge')}</th>}
                        {isCsvColVisible('joined') && <th className="py-2.5 px-2">{t('csvImport.colJoinedShort')}</th>}
                        {isCsvColVisible('prevClub') && <th className="py-2.5 px-2">{t('csvImport.colPrevClub')}</th>}
                        {isCsvColVisible('status') && <th className="py-2.5 px-3">{t('squad.columns.status')}</th>}
                        {isCsvColVisible('promoDate') && <th className="py-2.5 px-3">{t('csvImport.colPromoDate')}</th>}
                        <th className="py-2.5 px-3">{t('csvImport.colValidationLong')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {parsedRows.map((row) => (
                        <tr
                          key={row.index}
                          className={
                            !row.isValid
                              ? 'bg-rose-500/8 text-rose-800 dark:text-rose-200'
                              : row.isDuplicate
                              ? 'bg-amber-500/8 text-[var(--app-text)]'
                              : 'hover:bg-[var(--app-surface-2)] text-[var(--app-text-secondary)]'
                          }
                        >
                          <td className="py-2 px-3 font-mono text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            {row.index}
                          </td>
                          <td className="py-2 px-3 font-semibold text-[var(--app-text)]">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate max-w-[160px]" title={row.data.name}>
                                {row.data.name || t('csvImport.emptyName')}
                              </span>
                              {row.isDuplicate && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/30">
                                  {t('csvImport.duplicateBadge')}
                                </span>
                              )}
                            </div>
                          </td>
                          {isCsvColVisible('pos') && (
                            <td className="py-2 px-2 font-bold text-[var(--app-text)]">{row.data.position}</td>
                          )}
                          {isCsvColVisible('category') && (
                            <td className="py-2 px-2 text-[var(--app-text-muted)]">
                              {categoryLabel(row.data.category)}
                            </td>
                          )}
                          {isCsvColVisible('age') && (
                            <td className="py-2 px-2 text-[var(--app-text-secondary)] tabular-nums">
                              {row.data.birthDate ? (
                                <div
                                  title={t('squad.birthDateTitle', {
                                    date: formatBirthDateDisplay(row.data.birthDate),
                                    iso: row.data.birthDate,
                                  })}
                                  className="flex flex-col"
                                >
                                  <span className="font-semibold text-[var(--app-text)]">
                                    {row.calculatedAge !== null
                                      ? t('squad.ageValue', { age: row.calculatedAge })
                                      : '-'}
                                  </span>
                                  <span className="text-[10px] text-[var(--app-text-muted)] font-mono">
                                    {row.data.birthDate}
                                  </span>
                                </div>
                              ) : row.data.age !== null ? (
                                <div className="flex flex-col">
                                  <span>{t('squad.ageValue', { age: row.data.age })}</span>
                                  <span className="text-[10px] text-[var(--app-text-muted)]">
                                    {t('csvImport.manualAge')}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[var(--app-text-muted)]">-</span>
                              )}
                            </td>
                          )}
                          {isCsvColVisible('joined') && (
                            <td className="py-2 px-2 text-[var(--app-text-secondary)] tabular-nums">
                              {row.data.joinedSeason || '-'}
                            </td>
                          )}
                          {isCsvColVisible('prevClub') && (
                            <td className="py-2 px-2 text-[var(--app-text-secondary)]">
                              {row.data.previousClub || '-'}
                            </td>
                          )}
                          {isCsvColVisible('status') && (
                            <td className="py-2 px-3 font-medium">{row.data.status}</td>
                          )}
                          {isCsvColVisible('promoDate') && (
                            <td className="py-2 px-3 text-[var(--app-text-muted)] tabular-nums">
                              {row.data.statusPromotionDate || '-'}
                            </td>
                          )}
                          <td className="py-2 px-3">
                            {!row.isValid ? (
                              <span className="text-rose-600 dark:text-rose-400 font-medium text-xs flex items-center gap-1">
                                <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                                {row.errors.join(', ')}
                              </span>
                            ) : row.isDuplicate ? (
                              <span className="text-amber-600 dark:text-amber-400 text-xs">
                                {duplicateAction === 'SKIP'
                                  ? t('csvImport.willSkip')
                                  : t('csvImport.willOverwrite')}
                              </span>
                            ) : row.ageWarning ? (
                              <span className="text-amber-600 dark:text-amber-300 text-xs">
                                {t('csvImport.readyWithWarning', { warning: row.ageWarning })}
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-1 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                {t('csvImport.ready')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
        </div>
      )}
    </ResponsiveModal>
  );
};
