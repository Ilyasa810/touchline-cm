import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
} from './localDb';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CareerSave,
  ClubIdentity,
  EnabledFeatures,
  Season,
  Player,
  CustomClub,
  LeagueRules,
  PlayerStatus,
  PromotionChange,
  AffiliateClubItem,
  AffiliateSeasonRow,
  ClubProfile,
  TrophyRecord,
  SeasonPositionRecord,
  WorldTourData,
  WorldTourSettings,
  WorldTourDay,
  WorldTourMatch,
  WorldTourOpponentItem,
  WorldTourStoreItem,
  WorldTourRedemption,
  AvailableGameConfig,
  AvailableClubItem,
  RewardCatalogItem,
  NutritionistBonus,
  NutritionistSlot,
  NutritionistUnlockRecord,
  NutritionistData,
  TrainingCampSettings,
  TrainingCampAttributeItem,
  TrainingCampLevel,
  TrainingCampUnlockRecord,
  TrainingCampAssignment,
  TrainingCampSlotHistoryRecord,
  TrainingFacilityData,
  TrainingCenterData,
  DEFAULT_WORLD_TOUR_SETTINGS,
  DEFAULT_WORLD_TOUR_STORE_ITEMS,
  DEFAULT_AVAILABLE_LEAGUES,
  DEFAULT_REWARD_CATALOG,
  DEFAULT_NUTRITIONIST_SLOTS,
  DEFAULT_TRAINING_CAMP_ATTRIBUTES,
  DEFAULT_TRAINING_CAMP_LEVELS,
  DEFAULT_GYM_ATTRIBUTES,
  DEFAULT_GYM_LEVELS,
  MedicalLevelId,
  MedicalLevelConfig,
  MedicalUnlockRecord,
  MedicalInjuryTypeConfig,
  MedicalKeywordEntry,
  MedicalInjuryCategorySource,
  MedicalCenterSettings,
  MedicalInjuryRecordSource,
  MedicalInjuryRecord,
  MedicalCenterData,
  DEFAULT_MEDICAL_LEVELS,
  DEFAULT_MEDICAL_INJURY_TYPES,
  DEFAULT_MEDICAL_KEYWORD_DICTIONARY,
  DEFAULT_MEDICAL_ADAPTATION_NOTE,
  migrateRewardCatalogItems,
  OwnerObjectiveDeadlineType,
  OwnerObjectiveStatus,
  OwnerObjectiveCatalogItem,
  OwnerObjectiveRewardItem,
  OwnerObjectivePenaltyItem,
  OwnerObjective,
  OwnerTrustHistoryEntry,
  OwnerObjectiveStatusHistoryEntry,
  OwnerAchievementCatalogItem,
  OwnerAchievementScopeRule,
  OwnerObjectivesSettings,
  OwnerObjectivesData,
  DEFAULT_OWNER_OBJECTIVE_CATALOG,
  DEFAULT_OWNER_ACHIEVEMENT_CATALOG,
  DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_SCOPES,
  DEFAULT_OWNER_OBJECTIVES_SETTINGS,
  PlayerPosition,
  AssistantMetricValueType,
  AssistantMetricItem,
  AssistantPositionGroupCode,
  AssistantRuleOperator,
  AssistantRuleCondition,
  AssistantRuleConditionGroup,
  AssistantObjectiveTier,
  AssistantRewardTierMode,
  AssistantApplyScope,
  AssistantAcademyGraduateFilter,
  AssistantGroupCriteria,
  AssistantGroupMember,
  AssistantRewardClaimItem,
  AssistantPenaltyApplicationItem,
  AssistantTargetType,
  AssistantGroupMemberMode,
  AssistantRuleMode,
  AssistantObjectiveSource,
  AssistantObjective,
  AssistantMatchPlayerRow,
  AssistantMatchRecord,
  AssistantRandomTemplate,
  AssistantObjectiveStatusHistoryEntry,
  AssistantRandomSponsorSource,
  AssistantSponsorSector,
  AssistantSponsorWordBank,
  AssistantObjectivesSettings,
  AssistantObjectivesData,
  DEFAULT_ASSISTANT_METRICS,
  DEFAULT_ASSISTANT_SPONSORS,
  DEFAULT_ASSISTANT_SPONSOR_WORD_BANK,
  DEFAULT_ASSISTANT_TEMPLATES,
  DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS,
  AffiliateApprovalConditionEffectType,
  AffiliateApprovalConditionItem,
  AffiliateApprovalDecisionMode,
  AffiliateApprovalFactorBreakdown,
  AffiliateApprovalOutcome,
  AffiliateApprovalProbabilityTables,
  AffiliateApprovalReasonBank,
  AffiliateApprovalRecord,
  AffiliateApprovalWeights,
  AffiliateOwnerApproval,
  AffiliateProbabilityBandRow,
  AffiliateSource,
  AffiliateStatus,
  AffiliatePeriodMode,
  AffiliateTransactionType,
  AffiliateUncertaintyLevel,
  AffiliateUncertaintyProbabilityTable,
  AffiliateLegacyImpression,
  AffiliatePartnershipTypeItem,
  AffiliateLevelConfig,
  AffiliateCatalogClauseItem,
  AffiliateRelationshipEventItem,
  AffiliateRandomOfferBounds,
  AffiliateLegacyFormulaSettings,
  AffiliateClubsSettings,
  AffiliateClauseAttachment,
  AffiliateClubEntry,
  AffiliateRelationshipHistoryEntry,
  AffiliateTransaction,
  AffiliatePendingOffer,
  AffiliateClubsData,
  DEFAULT_AFFILIATE_PARTNERSHIP_TYPES,
  DEFAULT_AFFILIATE_LEVEL_CONFIGS,
  DEFAULT_AFFILIATE_RIGHTS_CATALOG,
  DEFAULT_AFFILIATE_OBLIGATIONS_CATALOG,
  DEFAULT_AFFILIATE_RELATIONSHIP_EVENTS,
  DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS,
  DEFAULT_AFFILIATE_LEGACY_FORMULA,
  DEFAULT_AFFILIATE_APPROVAL_CONDITIONS,
  DEFAULT_AFFILIATE_APPROVAL_WEIGHTS,
  DEFAULT_AFFILIATE_PROBABILITY_TABLES,
  DEFAULT_AFFILIATE_REASON_BANK,
  DEFAULT_AFFILIATE_CLUBS_SETTINGS,
  EventEngineUncertaintyLevel,
  EventEngineFrequency,
  EventEngineSentiment,
  EventEngineEventType,
  EventInboxRelatedTab,
  EventInboxStatus,
  EventTypeConfig,
  OwnerObjectiveAutoTemplate,
  TrustEventTemplate,
  AffiliateRelEventTemplate,
  EventInboxSettings,
  EventInboxItem,
  EventInboxData,
  DEFAULT_OWNER_OBJECTIVE_AUTO_TEMPLATES,
  DEFAULT_TRUST_EVENT_TEMPLATES,
  DEFAULT_AFFILIATE_REL_EVENT_TEMPLATES,
  DEFAULT_EVENT_TYPE_CONFIGS,
  DEFAULT_EVENT_INBOX_SETTINGS,
  EuropeanRegistrationSeasonData,
  createDefaultEuropeanRegistrationData,
  UnexpectedEventIntensity,
  UnexpectedEventSeverity,
  UnexpectedAiCreativity,
  UnexpectedEventSource,
  UnexpectedEventCategory,
  UnexpectedActionType,
  UnexpectedActionDirection,
  UnexpectedActionCatalogItem,
  UnexpectedTemplateTaskSpec,
  UnexpectedConsequenceTarget,
  UnexpectedEventConsequenceSpec,
  UnexpectedEventTemplate,
  UnexpectedRandomElementBanks,
  UnexpectedEventsSettings,
  UnexpectedTaskStatus,
  UnexpectedEventTask,
  UnexpectedEventDrawDetails,
  UnexpectedEventInstance,
  UnexpectedEventsData,
  UnexpectedInjuryCause,
  UnexpectedInjuryCatalogSource,
  UnexpectedInjuryCatalogMode,
  UnexpectedInjuryCatalogItem,
  UnexpectedEventInjuryDetails,
  ALL_UNEXPECTED_CATEGORIES,
  DEFAULT_UNEXPECTED_ENABLED_CATEGORIES,
  DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS,
  DEFAULT_UNEXPECTED_INJURY_CATALOG,
  DEFAULT_UNEXPECTED_ACTION_CATALOG,
  DEFAULT_UNEXPECTED_EVENT_TEMPLATES,
  DEFAULT_UNEXPECTED_EVENTS_SETTINGS,
  ClubFinanceEntryKind,
  ClubFinanceEntry,
  ClubFinanceData,
  DEFAULT_CLUB_FINANCE_CHANGE_TYPES,
} from '../types';
import {
  getDefaultAgeReferenceDate,
  getEffectiveAgeReferenceDate,
  advanceDateByOneYear,
} from '../utils/age';
import { LEAGUES } from '../data/leagues';
import {
  clampRelationship,
  getEffectiveMinRelationship,
  resolveAffiliateStatus,
} from '../utils/affiliateClubs';
import { normalizeEuropeanRegistrationData } from '../utils/europeanRegistration';
import {
  normalizeChangeTypes,
  recalculateFinanceLedger,
} from '../utils/clubFinance';
import {
  findMatchingCatalogInjuryItem,
  formatInjuryDisplayTitle,
} from '../utils/injuryCatalog';
import { matchInjuryByKeyword } from '../utils/medicalCenter';

export const EMPTY_RULES: LeagueRules = {
  minSquad: null,
  maxSquad: null,
  minHgn: null,
  minHgc: null,
  maxNonEu: null,
  notes: '',
};

export const DEFAULT_MANUAL_LEAGUE_RULES: LeagueRules = {
  minSquad: null,
  maxSquad: 25,
  minHgn: null,
  minHgc: null,
  maxNonEu: null,
  notes: '',
};

export async function createCareerSave(
  userId: string,
  payload: {
    name: string;
    gameEdition: 'FC27' | 'FC26' | 'FC25';
    league: CareerSave['league'];
    club: string;
    initialSeason: string;
    enabledFeatures?: EnabledFeatures;
  }
): Promise<{ save: CareerSave; season: Season }> {
  const saveRef = doc(collection(db, 'saves'));
  const seasonRef = doc(collection(db, `saves/${saveRef.id}/seasons`));
  const now = new Date().toISOString();

  const initialSeasonYear = payload.initialSeason.trim() || '26/27';
  const isManualLeague = !LEAGUES.includes(payload.league);
  const seasonData: Season = {
    id: seasonRef.id,
    userId,
    saveId: saveRef.id,
    seasonYear: initialSeasonYear,
    order: 1,
    ageReferenceDate: getDefaultAgeReferenceDate(initialSeasonYear),
    rules: isManualLeague ? { ...DEFAULT_MANUAL_LEAGUE_RULES } : { ...EMPTY_RULES },
    europeanRegistration: createDefaultEuropeanRegistrationData(),
    affiliateClubs: [],
    createdAt: now,
    updatedAt: now,
  };

  const saveData: CareerSave = {
    id: saveRef.id,
    userId,
    name: payload.name.trim(),
    gameEdition: payload.gameEdition,
    league: payload.league,
    club: payload.club.trim(),
    clubPrimaryColor: '#10b981',
    clubSecondaryColor: '#0ea5e9',
    currentSeasonId: seasonRef.id,
    u21AgeLimit: 21,
    academyMinPromotionAge: 15,
    ...(payload.enabledFeatures ? { enabledFeatures: payload.enabledFeatures } : {}),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(saveRef, saveData);
    batch.set(seasonRef, seasonData);
    await batch.commit();
    return { save: saveData, season: seasonData };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveRef.id}`);
  }
}

export async function getUserSaves(userId: string): Promise<CareerSave[]> {
  const path = 'saves';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      orderBy('updatedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        clubPrimaryColor:
          typeof data.clubPrimaryColor === 'string' && data.clubPrimaryColor.trim()
            ? data.clubPrimaryColor.trim()
            : '#10b981',
        clubSecondaryColor:
          typeof data.clubSecondaryColor === 'string' && data.clubSecondaryColor.trim()
            ? data.clubSecondaryColor.trim()
            : '#0ea5e9',
        u21AgeLimit: typeof data.u21AgeLimit === 'number' && !isNaN(data.u21AgeLimit) ? data.u21AgeLimit : 21,
        academyMinPromotionAge:
          typeof data.academyMinPromotionAge === 'number' && !isNaN(data.academyMinPromotionAge)
            ? data.academyMinPromotionAge
            : 15,
      } as CareerSave;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getUserActiveSaveId(userId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (!snap.exists()) return null;
    const data = snap.data() as { activeSaveId?: unknown };
    return typeof data.activeSaveId === 'string' && data.activeSaveId.trim()
      ? data.activeSaveId.trim()
      : null;
  } catch {
    return null;
  }
}

export async function setUserActiveSaveId(
  userId: string,
  saveId: string | null
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', userId),
      {
        activeSaveId: saveId || '',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not persist activeSaveId:', err);
  }
}

export async function renameCareerSave(saveId: string, newName: string): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, 'saves', saveId), {
      name: newName.trim(),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSaveEnabledFeatures(
  saveId: string,
  enabledFeatures: EnabledFeatures
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, 'saves', saveId), {
      enabledFeatures,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSaveIdentity(
  saveId: string,
  identity: ClubIdentity
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, 'saves', saveId), {
      identity,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getSaveById(saveId: string): Promise<CareerSave | null> {
  const path = `saves/${saveId}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...data,
      id: snap.id,
      clubPrimaryColor:
        typeof data.clubPrimaryColor === 'string' && data.clubPrimaryColor.trim()
          ? data.clubPrimaryColor.trim()
          : '#10b981',
      clubSecondaryColor:
        typeof data.clubSecondaryColor === 'string' && data.clubSecondaryColor.trim()
          ? data.clubSecondaryColor.trim()
          : '#0ea5e9',
      u21AgeLimit: typeof data.u21AgeLimit === 'number' && !isNaN(data.u21AgeLimit) ? data.u21AgeLimit : 21,
      academyMinPromotionAge:
        typeof data.academyMinPromotionAge === 'number' && !isNaN(data.academyMinPromotionAge)
          ? data.academyMinPromotionAge
          : 15,
    } as CareerSave;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateSaveCurrentSeason(
  saveId: string,
  seasonId: string
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, path), {
      currentSeasonId: seasonId,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSaveU21AgeLimit(
  saveId: string,
  u21AgeLimit: number
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, path), {
      u21AgeLimit,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSaveAcademyMinPromotionAge(
  saveId: string,
  academyMinPromotionAge: number
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, path), {
      academyMinPromotionAge,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSaveClubColors(
  saveId: string,
  clubPrimaryColor: string,
  clubSecondaryColor: string
): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await updateDoc(doc(db, path), {
      clubPrimaryColor,
      clubSecondaryColor,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCareerSave(saveId: string): Promise<void> {
  const path = `saves/${saveId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Normalizes affiliate clubs for a season.
 * Migrates legacy single affiliateClub data (e.g. "Mumbai city" and 26/27 row)
 * to be the first club in the affiliateClubs list so it is preserved.
 */
export function normalizeAffiliateClubs(season: Season): AffiliateClubItem[] {
  if (season.affiliateClubs && Array.isArray(season.affiliateClubs) && season.affiliateClubs.length > 0) {
    return season.affiliateClubs.map((club) => ({
      id: club.id || `aff_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      clubName: (club.clubName ?? '').trim(),
      league: (club.league ?? '').trim(),
      notes: (club.notes ?? '').trim(),
      seasons: (club.seasons || []).map((s) => ({
        id: s.id || `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        seasonName: (s.seasonName ?? '').trim(),
        startDate: (s.startDate ?? '').trim(),
        endDate: (s.endDate ?? '').trim(),
      })),
    }));
  }

  // Migrasi: jika ada data klub afiliasi lama (misal "Mumbai city" dan baris season 26/27)
  if (
    season.affiliateClub &&
    (season.affiliateClub.clubName?.trim() ||
      (Array.isArray(season.affiliateClub.seasons) && season.affiliateClub.seasons.length > 0))
  ) {
    return [
      {
        id: 'aff_legacy_mumbai',
        clubName: season.affiliateClub.clubName?.trim() || 'Mumbai city',
        league: '',
        notes: '',
        seasons: (season.affiliateClub.seasons || []).map((s) => ({
          id: s.id || `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          seasonName: (s.seasonName ?? '').trim(),
          startDate: (s.startDate ?? '').trim(),
          endDate: (s.endDate ?? '').trim(),
        })),
      },
    ];
  }

  return [];
}

export async function getSaveSeasons(
  saveId: string,
  userId: string
): Promise<Season[]> {
  const path = `saves/${saveId}/seasons`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      orderBy('order', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      const seasonObj = { ...data, id: d.id } as Season;
      // Auto-populate normalized affiliateClubs so components always receive the migrated list
      if (!seasonObj.affiliateClubs || seasonObj.affiliateClubs.length === 0) {
        if (seasonObj.affiliateClub) {
          seasonObj.affiliateClubs = normalizeAffiliateClubs(seasonObj);
        }
      }
      if (!seasonObj.ageReferenceDate || !seasonObj.ageReferenceDate.trim()) {
        seasonObj.ageReferenceDate = getDefaultAgeReferenceDate(seasonObj.seasonYear);
      }
      seasonObj.europeanRegistration = normalizeEuropeanRegistrationData(
        seasonObj.europeanRegistration
      );
      return seasonObj;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}



export async function updateSeasonAgeReferenceDate(
  saveId: string,
  seasonId: string,
  ageReferenceDate: string
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}`;
  try {
    await updateDoc(doc(db, path), {
      ageReferenceDate: (ageReferenceDate ?? '').trim(),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSeasonRules(
  saveId: string,
  seasonId: string,
  rules: LeagueRules
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}`;
  try {
    await updateDoc(doc(db, path), {
      rules,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSeasonEuropeanRegistration(
  saveId: string,
  seasonId: string,
  europeanRegistration: EuropeanRegistrationSeasonData
): Promise<EuropeanRegistrationSeasonData> {
  const path = `saves/${saveId}/seasons/${seasonId}`;
  const sanitized = ensureNoUndefined(
    normalizeEuropeanRegistrationData(europeanRegistration)
  );
  try {
    await updateDoc(doc(db, path), {
      europeanRegistration: sanitized,
      updatedAt: new Date().toISOString(),
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSeasonAffiliateClubs(
  saveId: string,
  seasonId: string,
  affiliateClubs: AffiliateClubItem[]
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}`;
  try {
    // Pastikan tidak ada field undefined saat menyimpan ke Firestore
    const sanitizedClubs = affiliateClubs.map((club) => ({
      id: club.id || `aff_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      clubName: (club.clubName ?? '').trim(),
      league: (club.league ?? '').trim(),
      notes: (club.notes ?? '').trim(),
      seasons: (club.seasons || []).map((s) => ({
        id: s.id || `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        seasonName: (s.seasonName ?? '').trim(),
        startDate: (s.startDate ?? '').trim(),
        endDate: (s.endDate ?? '').trim(),
      })),
    }));

    await updateDoc(doc(db, path), {
      affiliateClubs: sanitizedClubs,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSeasonAffiliateClub(
  saveId: string,
  seasonId: string,
  affiliateClub: { clubName: string; seasons: { id: string; seasonName: string; startDate: string; endDate: string }[] }
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}`;
  try {
    await updateDoc(doc(db, path), {
      affiliateClub,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getSeasonPlayers(
  saveId: string,
  seasonId: string,
  userId: string
): Promise<Player[]> {
  const path = `saves/${saveId}/seasons/${seasonId}/players`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    const list = snap.docs.map(d => {
      const data = d.data();
      const p = {
        ...data,
        id: d.id,
        isRegistered: Boolean(data.isRegistered),
        isRegisteredEuropean: Boolean(data.isRegisteredEuropean),
      } as Player;
      // Migrasi: jika pemain sebelumnya berkategori AFFILIATE, pindahkan ke FIRST_TEAM
      if ((p.category as any) === 'AFFILIATE') {
        p.category = 'FIRST_TEAM';
        // Persist update ke Firestore
        updateDoc(d.ref, { category: 'FIRST_TEAM', updatedAt: new Date().toISOString() }).catch(() => {});
      }
      return p;
    });

    // Urutan kategori skuad: Skuad Utama, U21, Akademi
    const categoryOrder: Record<string, number> = {
      FIRST_TEAM: 1,
      U21: 2,
      ACADEMY: 3,
    };
    return list.sort((a, b) => {
      const catDiff = (categoryOrder[a.category] || 9) - (categoryOrder[b.category] || 9);
      if (catDiff !== 0) return catDiff;
      return a.name.localeCompare(b.name);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}



export async function addPlayer(
  saveId: string,
  seasonId: string,
  userId: string,
  data: Omit<Player, 'id' | 'userId' | 'saveId' | 'seasonId' | 'createdAt' | 'updatedAt'>
): Promise<Player> {
  if (!saveId || !seasonId || !userId) {
    throw new Error(`Parameter tidak lengkap: saveId=${saveId}, seasonId=${seasonId}, userId=${userId}`);
  }

  const path = `saves/${saveId}/seasons/${seasonId}/players`;
  const playerRef = doc(collection(db, path));
  const now = new Date().toISOString();

  // Pastikan tidak ada field bernilai undefined saat menulis ke Firestore
  const newPlayer: Player = {
    id: playerRef.id,
    userId: userId ?? '',
    saveId: saveId ?? '',
    seasonId: seasonId ?? '',
    name: (data.name ?? '').trim(),
    position: data.position,
    category: data.category,
    nationality: (data.nationality ?? '').trim(),
    secondaryNationality: (data.secondaryNationality ?? '').trim(),
    status: data.status,
    statusPromotionDate: (data.statusPromotionDate ?? '').trim(),
    targetStatusOnPromotion: data.targetStatusOnPromotion ?? 'HGC',
    age: data.age !== undefined && data.age !== null ? (isNaN(Number(data.age)) ? null : Number(data.age)) : null,
    birthDate: (data.birthDate ?? '').trim(),
    joinedSeason: (data.joinedSeason ?? '').trim(),
    previousClub: (data.previousClub ?? '').trim(),
    isAcademyGraduate: Boolean(data.isAcademyGraduate),
    academyPromotedSeason: (data.academyPromotedSeason ?? '').trim(),
    isRegistered: Boolean(data.isRegistered),
    isRegisteredEuropean: Boolean(data.isRegisteredEuropean),
    notes: (data.notes ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(playerRef, newPlayer);
    return newPlayer;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePlayer(
  saveId: string,
  seasonId: string,
  playerId: string,
  data: Partial<Omit<Player, 'id' | 'userId' | 'saveId' | 'seasonId' | 'createdAt'>>
): Promise<void> {
  if (!saveId || !seasonId || !playerId) {
    throw new Error(`Parameter tidak lengkap: saveId=${saveId}, seasonId=${seasonId}, playerId=${playerId}`);
  }

  const path = `saves/${saveId}/seasons/${seasonId}/players/${playerId}`;
  
  // Pastikan tidak ada field bernilai undefined saat menulis update
  const sanitizedUpdate: Record<string, any> = {
    updatedAt: new Date().toISOString(),
  };

  if ('name' in data) sanitizedUpdate.name = (data.name ?? '').trim();
  if ('position' in data && data.position !== undefined) sanitizedUpdate.position = data.position;
  if ('category' in data && data.category !== undefined) sanitizedUpdate.category = data.category;
  if ('nationality' in data) sanitizedUpdate.nationality = (data.nationality ?? '').trim();
  if ('secondaryNationality' in data) {
    sanitizedUpdate.secondaryNationality = (data.secondaryNationality ?? '').trim();
  }
  if ('status' in data && data.status !== undefined) sanitizedUpdate.status = data.status;
  if ('statusPromotionDate' in data) {
    sanitizedUpdate.statusPromotionDate = (data.statusPromotionDate ?? '').trim();
  }
  if ('targetStatusOnPromotion' in data && data.targetStatusOnPromotion !== undefined) {
    sanitizedUpdate.targetStatusOnPromotion = data.targetStatusOnPromotion;
  }
  if ('age' in data) {
    sanitizedUpdate.age = data.age !== undefined && data.age !== null ? (isNaN(Number(data.age)) ? null : Number(data.age)) : null;
  }
  if ('birthDate' in data) {
    sanitizedUpdate.birthDate = (data.birthDate ?? '').trim();
  }
  if ('joinedSeason' in data) {
    sanitizedUpdate.joinedSeason = (data.joinedSeason ?? '').trim();
  }
  if ('previousClub' in data) {
    sanitizedUpdate.previousClub = (data.previousClub ?? '').trim();
  }
  if ('isAcademyGraduate' in data && data.isAcademyGraduate !== undefined) {
    sanitizedUpdate.isAcademyGraduate = Boolean(data.isAcademyGraduate);
  }
  if ('academyPromotedSeason' in data) {
    sanitizedUpdate.academyPromotedSeason = (data.academyPromotedSeason ?? '').trim();
  }
  if ('isRegistered' in data && data.isRegistered !== undefined) {
    sanitizedUpdate.isRegistered = Boolean(data.isRegistered);
  }
  if ('isRegisteredEuropean' in data && data.isRegisteredEuropean !== undefined) {
    sanitizedUpdate.isRegisteredEuropean = Boolean(data.isRegisteredEuropean);
  }
  if ('notes' in data) {
    sanitizedUpdate.notes = (data.notes ?? '').trim();
  }

  try {
    await updateDoc(doc(db, path), sanitizedUpdate);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchImportPlayers(
  saveId: string,
  seasonId: string,
  userId: string,
  toCreate: Omit<Player, 'id' | 'userId' | 'saveId' | 'seasonId' | 'createdAt' | 'updatedAt'>[],
  toUpdate: { id: string; data: Partial<Omit<Player, 'id' | 'userId' | 'saveId' | 'seasonId' | 'createdAt'>> }[]
): Promise<{ createdCount: number; updatedCount: number }> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();

  // 1. Create new players
  for (const item of toCreate) {
    const ref = doc(collection(db, `saves/${saveId}/seasons/${seasonId}/players`));
    const newDoc: Player = {
      id: ref.id,
      userId,
      saveId,
      seasonId,
      name: (item.name ?? '').trim(),
      position: item.position,
      category: item.category,
      nationality: (item.nationality ?? '').trim(),
      secondaryNationality: (item.secondaryNationality ?? '').trim(),
      status: item.status,
      statusPromotionDate: (item.statusPromotionDate ?? '').trim(),
      targetStatusOnPromotion: item.targetStatusOnPromotion ?? 'HGC',
      age: item.age !== undefined && item.age !== null ? (isNaN(Number(item.age)) ? null : Number(item.age)) : null,
      birthDate: (item.birthDate ?? '').trim(),
      joinedSeason: (item.joinedSeason ?? '').trim(),
      previousClub: (item.previousClub ?? '').trim(),
      isAcademyGraduate: Boolean(item.isAcademyGraduate),
      academyPromotedSeason: (item.academyPromotedSeason ?? '').trim(),
      isRegistered: Boolean(item.isRegistered),
      isRegisteredEuropean: Boolean(item.isRegisteredEuropean),
      notes: (item.notes ?? '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    batch.set(ref, newDoc);
  }

  // 2. Overwrite / Update existing players
  for (const item of toUpdate) {
    const ref = doc(db, `saves/${saveId}/seasons/${seasonId}/players/${item.id}`);
    const updatePayload: Record<string, any> = {
      updatedAt: now,
    };
    if ('name' in item.data) updatePayload.name = (item.data.name ?? '').trim();
    if ('position' in item.data && item.data.position !== undefined) updatePayload.position = item.data.position;
    if ('category' in item.data && item.data.category !== undefined) updatePayload.category = item.data.category;
    if ('nationality' in item.data) updatePayload.nationality = (item.data.nationality ?? '').trim();
    if ('secondaryNationality' in item.data) updatePayload.secondaryNationality = (item.data.secondaryNationality ?? '').trim();
    if ('status' in item.data && item.data.status !== undefined) updatePayload.status = item.data.status;
    if ('statusPromotionDate' in item.data) updatePayload.statusPromotionDate = (item.data.statusPromotionDate ?? '').trim();
    if ('targetStatusOnPromotion' in item.data && item.data.targetStatusOnPromotion !== undefined) updatePayload.targetStatusOnPromotion = item.data.targetStatusOnPromotion;
    if ('age' in item.data) updatePayload.age = item.data.age !== undefined && item.data.age !== null ? (isNaN(Number(item.data.age)) ? null : Number(item.data.age)) : null;
    if ('birthDate' in item.data) updatePayload.birthDate = (item.data.birthDate ?? '').trim();
    if ('joinedSeason' in item.data) updatePayload.joinedSeason = (item.data.joinedSeason ?? '').trim();
    if ('previousClub' in item.data) updatePayload.previousClub = (item.data.previousClub ?? '').trim();
    if ('isAcademyGraduate' in item.data && item.data.isAcademyGraduate !== undefined) {
      updatePayload.isAcademyGraduate = Boolean(item.data.isAcademyGraduate);
    }
    if ('academyPromotedSeason' in item.data) {
      updatePayload.academyPromotedSeason = (item.data.academyPromotedSeason ?? '').trim();
    }
    if ('notes' in item.data) updatePayload.notes = (item.data.notes ?? '').trim();

    batch.update(ref, updatePayload);
  }

  try {
    await batch.commit();
    return { createdCount: toCreate.length, updatedCount: toUpdate.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveId}/seasons/${seasonId}/players`);
  }
}

export async function deletePlayer(
  saveId: string,
  seasonId: string,
  playerId: string
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}/players/${playerId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function togglePlayerRegistration(
  saveId: string,
  seasonId: string,
  playerId: string,
  isRegistered: boolean
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}/players/${playerId}`;
  try {
    await updateDoc(doc(db, path), {
      isRegistered,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchSetRegistration(
  saveId: string,
  seasonId: string,
  playerIds: string[],
  isRegistered: boolean
): Promise<void> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  for (const pid of playerIds) {
    const ref = doc(db, `saves/${saveId}/seasons/${seasonId}/players/${pid}`);
    batch.update(ref, { isRegistered, updatedAt: now });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveId}/seasons/${seasonId}/players`);
  }
}

export async function togglePlayerEuropeanRegistration(
  saveId: string,
  seasonId: string,
  playerId: string,
  isRegisteredEuropean: boolean
): Promise<void> {
  const path = `saves/${saveId}/seasons/${seasonId}/players/${playerId}`;
  try {
    await updateDoc(doc(db, path), {
      isRegisteredEuropean,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchSetEuropeanRegistration(
  saveId: string,
  seasonId: string,
  playerIds: string[],
  isRegisteredEuropean: boolean
): Promise<void> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  for (const pid of playerIds) {
    const ref = doc(db, `saves/${saveId}/seasons/${seasonId}/players/${pid}`);
    batch.update(ref, { isRegisteredEuropean, updatedAt: now });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveId}/seasons/${seasonId}/players`);
  }
}

export async function batchUpdateEuropeanRegistrationMap(
  saveId: string,
  seasonId: string,
  updates: { playerId: string; isRegisteredEuropean: boolean }[]
): Promise<void> {
  if (updates.length === 0) return;
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  for (const item of updates) {
    const ref = doc(db, `saves/${saveId}/seasons/${seasonId}/players/${item.playerId}`);
    batch.update(ref, {
      isRegisteredEuropean: Boolean(item.isRegisteredEuropean),
      updatedAt: now,
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${saveId}/seasons/${seasonId}/players`);
  }
}

/**
 * Detect eligible HGN or HGC status promotions based on statusPromotionDate
 */
export function detectEligiblePromotions(
  players: Player[],
  referenceYearOrDate: string
): PromotionChange[] {
  const promotions: PromotionChange[] = [];
  const todayStr = new Date().toISOString().split('T')[0];

  for (const player of players) {
    if (player.statusPromotionDate && player.statusPromotionDate.trim()) {
      const promoDate = player.statusPromotionDate.trim();
      // If target status is provided, or infer logical promotion:
      let targetStatus: PlayerStatus = player.targetStatusOnPromotion || 'HGC';
      if (!player.targetStatusOnPromotion) {
        if (player.category === 'ACADEMY' || player.category === 'U21') {
          targetStatus = 'HGC';
        } else if (player.status === 'EU' || player.status === 'NON_EU') {
          targetStatus = 'HGN';
        }
      }

      // Check if promotion date has arrived
      // Also if reference year e.g. "27/28" implies season start around 2027-07-01
      let shouldPromote = false;
      if (promoDate <= todayStr) {
        shouldPromote = true;
      } else {
        // Parse season start year if referenceYear is "27/28" -> 2027
        const parts = referenceYearOrDate.split('/');
        if (parts.length === 2) {
          const yearNum = parseInt(`20${parts[0]}`, 10);
          if (!isNaN(yearNum)) {
            const seasonStartDate = `${yearNum}-08-01`;
            if (promoDate <= seasonStartDate) {
              shouldPromote = true;
            }
          }
        }
      }

      // Only suggest if status isn't already that target
      if (shouldPromote && player.status !== targetStatus) {
        promotions.push({
          playerId: player.id,
          playerName: player.name,
          oldStatus: player.status,
          newStatus: targetStatus,
          promotionDate: promoDate,
          position: player.position,
          applied: true,
        });
      }
    }
  }

  return promotions;
}

/**
 * Creates the next season:
 * - Copies previous season rules
 * - Copies all players (First team, U21, Academy, Affiliate)
 * - Resets registration checkboxes to false
 * - Updates accepted HGN/HGC status promotions
 */
export async function createNextSeason(
  saveId: string,
  userId: string,
  prevSeason: Season,
  nextSeasonYear: string,
  acceptedPromotions: Record<string, PlayerStatus>
): Promise<Season> {
  const path = `saves/${saveId}/seasons`;
  const nextSeasonRef = doc(collection(db, path));
  const now = new Date().toISOString();

  // 1. Fetch all previous players
  const prevPlayers = await getSeasonPlayers(saveId, prevSeason.id, userId);

  // 2. Prepare new season data (rules, european rules copy with reset state, affiliate clubs, and ageReferenceDate + 1 year)
  const copiedAffiliateClubs = normalizeAffiliateClubs(prevSeason);
  const nextAgeReferenceDate = advanceDateByOneYear(getEffectiveAgeReferenceDate(prevSeason));
  const prevEuro = normalizeEuropeanRegistrationData(prevSeason.europeanRegistration);
  const nextEuro: EuropeanRegistrationSeasonData = ensureNoUndefined({
    enabled: false, // Sakelar kompetisi Eropa direset ke mati setiap musim baru
    competition: 'UCL',
    rulesByCompetition: JSON.parse(JSON.stringify(prevEuro.rulesByCompetition)),
    isInitialListLocked: false,
    initialListAPlayerIds: [],
  });

  const nextSeason: Season = {
    id: nextSeasonRef.id,
    userId,
    saveId,
    seasonYear: nextSeasonYear.trim(),
    order: (prevSeason.order || 1) + 1,
    ageReferenceDate: nextAgeReferenceDate,
    rules: { ...prevSeason.rules },
    europeanRegistration: nextEuro,
    affiliateClubs: JSON.parse(JSON.stringify(copiedAffiliateClubs)),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(nextSeasonRef, nextSeason);

    // Update parent save currentSeasonId
    const saveRef = doc(db, `saves/${saveId}`);
    batch.update(saveRef, {
      currentSeasonId: nextSeason.id,
      updatedAt: now,
    });

    // 3. Copy players with reset registration & applied promotions
    for (const player of prevPlayers) {
      const newPlayerRef = doc(
        collection(db, `saves/${saveId}/seasons/${nextSeason.id}/players`)
      );

      const updatedStatus = acceptedPromotions[player.id] || player.status;
      const isPromoted = Boolean(acceptedPromotions[player.id]);
      const cleanBirthDate = (player.birthDate ?? '').trim();
      const hasBirthDate = Boolean(cleanBirthDate);

      const newPlayerDoc: Player = {
        id: newPlayerRef.id,
        userId,
        saveId,
        seasonId: nextSeason.id,
        name: player.name,
        position: player.position,
        nationality: player.nationality,
        secondaryNationality: player.secondaryNationality || '',
        status: updatedStatus,
        // If promoted, status is now settled; can clear promotion date or keep it
        statusPromotionDate: isPromoted ? '' : (player.statusPromotionDate || ''),
        targetStatusOnPromotion: player.targetStatusOnPromotion || 'HGC',
        category: (player.category as any) === 'AFFILIATE' ? 'FIRST_TEAM' : player.category,
        // Penambahan usia otomatis +1 hanya untuk pemain dengan usia manual (tanpa tanggal lahir)
        age: hasBirthDate
          ? null
          : player.age !== undefined && player.age !== null && !isNaN(Number(player.age))
            ? Number(player.age) + 1
            : null,
        birthDate: cleanBirthDate,
        joinedSeason: (player.joinedSeason ?? '').trim(),
        previousClub: (player.previousClub ?? '').trim(),
        isAcademyGraduate: Boolean(player.isAcademyGraduate),
        academyPromotedSeason: (player.academyPromotedSeason ?? '').trim(),
        isRegistered: false, // Centang registrasi liga direset!
        isRegisteredEuropean: false, // Centang registrasi Eropa direset!
        notes: player.notes || '',
        createdAt: now,
        updatedAt: now,
      };

      batch.set(newPlayerRef, newPlayerDoc);
    }

    await batch.commit();

    // 4. Carry over ending Transfer Budget balance into new season's "Saldo awal" if finance tracking is active
    try {
      const existingFinance = await getClubFinance(saveId);
      if (
        existingFinance &&
        (existingFinance.hasInitialBalance || existingFinance.entries.length > 0)
      ) {
        const allSeasons = await getSaveSeasons(saveId, userId);
        const recalculated = recalculateFinanceLedger(
          existingFinance.entries,
          allSeasons
        );
        const alreadyHasNextSeasonInitial = recalculated.some(
          (e) => e.seasonId === nextSeason.id && e.kind === 'INITIAL'
        );
        if (!alreadyHasNextSeasonInitial) {
          const prevEndingBalance =
            recalculated.length > 0
              ? recalculated[recalculated.length - 1].balanceAfter
              : 0;
          const carryoverEntry: ClubFinanceEntry = {
            id: `cfin_init_${nextSeason.id}_${Date.now()}`,
            seasonId: nextSeason.id,
            seasonYear: nextSeason.seasonYear,
            gameDate: nextAgeReferenceDate || now.split('T')[0],
            kind: 'INITIAL',
            changeType: 'Saldo awal',
            amount: prevEndingBalance,
            delta: 0,
            balanceAfter: prevEndingBalance,
            note: `Saldo akhir dari musim ${prevSeason.seasonYear}`,
            isCarryoverInitial: true,
            targetBalanceInput: null,
            createdAt: now,
            updatedAt: now,
          };
          const mergedEntries = recalculateFinanceLedger(
            [...recalculated, carryoverEntry],
            allSeasons
          );
          await saveClubFinance(
            saveId,
            userId,
            {
              ...existingFinance,
              hasInitialBalance: true,
              entries: mergedEntries,
            },
            allSeasons
          );
        }
      }
    } catch (carryErr) {
      console.warn('Carryover saldo keuangan musim baru dilewati:', carryErr);
    }

    return nextSeason;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Custom clubs management
 */
export async function getCustomClubs(
  userId: string,
  league: CareerSave['league']
): Promise<CustomClub[]> {
  const path = `users/${userId}/customClubs`;
  try {
    const q = query(collection(db, path), where('league', '==', league));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ ...d.data(), id: d.id } as CustomClub));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}



export async function addCustomClub(
  userId: string,
  league: CareerSave['league'],
  clubName: string
): Promise<CustomClub> {
  const path = `users/${userId}/customClubs`;
  const clubRef = doc(collection(db, path));
  const newClub: CustomClub = {
    id: clubRef.id,
    userId,
    league,
    clubName: clubName.trim(),
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(clubRef, newClub);
    return newClub;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Sejarah & Prestasi Klub (koleksi "klub" di Firestore, satu dokumen per klub)
 */
export function getClubDocId(clubName: string): string {
  return clubName.trim().toLowerCase().replace(/[^a-z0-9]/gi, '_');
}

export function sanitizeClubProfile(data: Partial<ClubProfile>, clubName: string, league?: string): ClubProfile {
  const id = data.id || getClubDocId(data.nama || clubName);
  return {
    id,
    nama: (data.nama || clubName || '').trim(),
    liga: (data.liga || league || '').trim(),
    tahunBerdiri: data.tahunBerdiri !== undefined && data.tahunBerdiri !== null ? data.tahunBerdiri : null,
    kota: (data.kota ?? '').trim(),
    stadion: (data.stadion ?? '').trim(),
    julukan: (data.julukan ?? '').trim(),
    ringkasanSejarah: (data.ringkasanSejarah ?? '').trim(),
    daftarGelar: Array.isArray(data.daftarGelar)
      ? data.daftarGelar.map((g, idx) => ({
          id: g.id || `gelar_${idx}_${Date.now()}`,
          namaKompetisi: (g.namaKompetisi ?? '').trim(),
          jumlah: typeof g.jumlah === 'number' ? g.jumlah : parseInt(String(g.jumlah), 10) || 0,
          daftarTahun: (g.daftarTahun ?? '').trim(),
        }))
      : [],
    posisiLigaMusimTerakhir: Array.isArray(data.posisiLigaMusimTerakhir)
      ? data.posisiLigaMusimTerakhir.map((p, idx) => ({
          id: p.id || `posisi_${idx}_${Date.now()}`,
          musim: (p.musim ?? '').trim(),
          posisi: p.posisi !== undefined && p.posisi !== null ? p.posisi : '',
        }))
      : [],
    statusVerifikasi: data.statusVerifikasi === 'terverifikasi' ? 'terverifikasi' : 'belum diverifikasi',
    tanggalTerakhirDiperiksa: (data.tanggalTerakhirDiperiksa ?? '') || null,
    sumber: (data.sumber ?? '').trim(),
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function getClubProfile(clubName: string): Promise<ClubProfile | null> {
  if (!clubName || !clubName.trim()) return null;
  const targetName = clubName.trim();
  const directId = getClubDocId(targetName);
  const path = `klub/${directId}`;

  try {
    const docSnap = await getDoc(doc(db, 'klub', directId));
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id } as ClubProfile;
    }

    // Fallback: cari berdasarkan field 'nama' pada koleksi 'klub'
    const q = query(collection(db, 'klub'), where('nama', '==', targetName), limit(1));
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const firstDoc = querySnap.docs[0];
      return { ...firstDoc.data(), id: firstDoc.id } as ClubProfile;
    }

    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveClubProfile(profile: ClubProfile): Promise<ClubProfile> {
  const sanitized = sanitizeClubProfile(profile, profile.nama, profile.liga);
  const path = `klub/${sanitized.id}`;

  try {
    await setDoc(doc(db, 'klub', sanitized.id), sanitized, { merge: true });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function verifyClubProfile(clubId: string, verifiedDate: string): Promise<void> {
  const path = `klub/${clubId}`;
  try {
    await updateDoc(doc(db, path), {
      statusVerifikasi: 'terverifikasi',
      tanggalTerakhirDiperiksa: verifiedDate,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==========================================
// WORLD TOUR (Tur Dunia Pra-Musim Save)
// ==========================================

export function sanitizeWorldTourData(
  saveId: string,
  userId: string,
  raw: Partial<WorldTourData>
): WorldTourData {
  const now = new Date().toISOString();
  const rawSettings: Partial<WorldTourSettings> = raw.settings || {};

  const getNum = (val: any, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = Number(val);
    return !isNaN(n) ? n : fallback;
  };

  const settings: WorldTourSettings = {
    pointsWin: getNum(rawSettings.pointsWin, DEFAULT_WORLD_TOUR_SETTINGS.pointsWin),
    pointsDraw: getNum(rawSettings.pointsDraw, DEFAULT_WORLD_TOUR_SETTINGS.pointsDraw),
    pointsLoss: getNum(rawSettings.pointsLoss, DEFAULT_WORLD_TOUR_SETTINGS.pointsLoss),
    pointsMinutesHigh: getNum(rawSettings.pointsMinutesHigh, DEFAULT_WORLD_TOUR_SETTINGS.pointsMinutesHigh),
    minMinutesHigh: getNum(rawSettings.minMinutesHigh, DEFAULT_WORLD_TOUR_SETTINGS.minMinutesHigh),
    pointsMinutesLow: getNum(rawSettings.pointsMinutesLow, DEFAULT_WORLD_TOUR_SETTINGS.pointsMinutesLow),
    minMinutesLow: getNum(rawSettings.minMinutesLow, DEFAULT_WORLD_TOUR_SETTINGS.minMinutesLow),
    pointsGoalForward: getNum(rawSettings.pointsGoalForward, DEFAULT_WORLD_TOUR_SETTINGS.pointsGoalForward),
    pointsAssistMidfield: getNum(rawSettings.pointsAssistMidfield, DEFAULT_WORLD_TOUR_SETTINGS.pointsAssistMidfield),
    pointsCleanSheetDefGk: getNum(rawSettings.pointsCleanSheetDefGk, DEFAULT_WORLD_TOUR_SETTINGS.pointsCleanSheetDefGk),
    pointsMotm: getNum(rawSettings.pointsMotm, DEFAULT_WORLD_TOUR_SETTINGS.pointsMotm),
    pointsPerPotential: getNum(rawSettings.pointsPerPotential, DEFAULT_WORLD_TOUR_SETTINGS.pointsPerPotential),
  };

  const days: WorldTourDay[] = Array.isArray(raw.days)
    ? raw.days.map((d, index) => ({
        id: String(d.id || `day_${Date.now()}_${index}`),
        dayNumber: Number(d.dayNumber) || index + 1,
        title: String(d.title || `Hari ${index + 1}`).trim(),
        opponents: Array.isArray(d.opponents)
          ? d.opponents.map((op, opIdx) => ({
              id: String(op.id || `opp_${Date.now()}_${opIdx}`),
              opponentClub: String(op.opponentClub || '').trim(),
              teamType: op.teamType ? String(op.teamType).trim() : null,
              notes: op.notes ? String(op.notes).trim() : null,
            }))
          : [],
      }))
    : [];

  const matches: WorldTourMatch[] = Array.isArray(raw.matches)
    ? raw.matches.map((m, mIdx) => ({
        id: String(m.id || `match_${Date.now()}_${mIdx}`),
        dayId: String(m.dayId || ''),
        opponentClub: String(m.opponentClub || '').trim(),
        opponentType: m.opponentType ? String(m.opponentType).trim() : null,
        result: (m.result === 'MENANG' || m.result === 'SERI' || m.result === 'KALAH') ? m.result : 'SERI',
        score: m.score ? String(m.score).trim() : null,
        notes: m.notes ? String(m.notes).trim() : null,
        teamPointsEarned: Number(m.teamPointsEarned) || 0,
        createdAt: m.createdAt || now,
        updatedAt: now,
        playerStats: Array.isArray(m.playerStats)
          ? m.playerStats.map((p) => ({
              playerId: String(p.playerId || ''),
              playerName: String(p.playerName || '').trim(),
              position: p.position || 'ST',
              category: p.category ? String(p.category) : 'FIRST_TEAM',
              isDeletedFromSquad: Boolean(p.isDeletedFromSquad),
              minutes: Number(p.minutes) || 0,
              goals: Number(p.goals) || 0,
              assists: Number(p.assists) || 0,
              cleanSheet: Boolean(p.cleanSheet),
              motm: Boolean(p.motm),
              performancePoints: Number(p.performancePoints) || 0,
            }))
          : [],
      }))
    : [];

  const storeItems: WorldTourStoreItem[] = Array.isArray(raw.storeItems)
    ? raw.storeItems.map((item, idx) => ({
        id: String(item.id || `item_${Date.now()}_${idx}`),
        name: String(item.name || '').trim(),
        pointCost: Math.max(1, Number(item.pointCost) || 1),
        notes: item.notes ? String(item.notes).trim() : null,
        isRepeatable: Boolean(item.isRepeatable),
        createdAt: item.createdAt || now,
        updatedAt: now,
      }))
    : DEFAULT_WORLD_TOUR_STORE_ITEMS;

  const redemptions: WorldTourRedemption[] = Array.isArray(raw.redemptions)
    ? raw.redemptions.map((r, rIdx) => ({
        id: String(r.id || `red_${Date.now()}_${rIdx}`),
        itemId: String(r.itemId || ''),
        itemName: String(r.itemName || '').trim(),
        pointCost: Number(r.pointCost) || 0,
        redeemedAt: String(r.redeemedAt || now),
      }))
    : [];

  let sanitizedLeagues: string[];
  if (raw.availableGameConfig?.hasInitialized) {
    sanitizedLeagues = Array.isArray(raw.availableGameConfig?.leagues)
      ? raw.availableGameConfig.leagues.map((l: any) => String(l || '').trim()).filter(Boolean)
      : [];
  } else {
    sanitizedLeagues = Array.isArray(raw.availableGameConfig?.leagues) && raw.availableGameConfig.leagues.length > 0
      ? raw.availableGameConfig.leagues.map((l: any) => String(l || '').trim()).filter(Boolean)
      : [...DEFAULT_AVAILABLE_LEAGUES];
  }

  const availableGameConfig: AvailableGameConfig = {
    leagues: sanitizedLeagues,
    clubs: Array.isArray(raw.availableGameConfig?.clubs)
      ? raw.availableGameConfig.clubs
          .map((c: any) => ({
            club: String(c.club || c.name || '').trim(),
            league: c.league ? String(c.league).trim() : null,
            country: c.country ? String(c.country).trim() : null,
          }))
          .filter((c: any) => c.club)
      : [],
    hasInitialized: true,
  };

  const rawRewardCatalog: RewardCatalogItem[] = Array.isArray(raw.rewardCatalog)
    ? raw.rewardCatalog
        .map((cat: any, cIdx: number) => ({
          id: String(cat.id || `cat_${Date.now()}_${cIdx}`),
          name: String(cat.name || '').trim(),
          description: String(cat.description || '').trim(),
          unitNote: String(cat.unitNote || '').trim(),
        }))
        .filter((cat) => cat.name)
    : [...DEFAULT_REWARD_CATALOG];

  const { catalog: rewardCatalog } = migrateRewardCatalogItems(rawRewardCatalog);

  return {
    id: 'data',
    saveId,
    userId,
    isCompleted: Boolean(raw.isCompleted),
    completedAt: raw.completedAt ? String(raw.completedAt) : null,
    settings,
    days,
    matches,
    storeItems,
    redemptions,
    availableGameConfig,
    rewardCatalog,
    createdAt: raw.createdAt || now,
    updatedAt: now,
  };
}

export async function getWorldTour(saveId: string): Promise<WorldTourData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/worldTour/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'worldTour', 'data'));
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id } as WorldTourData;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWorldTour(
  saveId: string,
  userId: string,
  data: Partial<WorldTourData>
): Promise<WorldTourData> {
  const sanitized = sanitizeWorldTourData(saveId, userId, data);
  const path = `saves/${saveId}/worldTour/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'worldTour', 'data'), sanitized, { merge: true });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Mengambil musim awal sebuah save (urutan order pertama / musim 1) beserta skuad pemainnya.
 * Digunakan khusus untuk World Tour agar selalu bersumber dari musim awal save.
 */
export async function getInitialSeasonAndPlayers(
  saveId: string,
  userId: string
): Promise<{ initialSeason: Season | null; players: Player[] }> {
  try {
    const seasons = await getSaveSeasons(saveId, userId);
    if (!seasons || seasons.length === 0) {
      return { initialSeason: null, players: [] };
    }
    // Musim dengan urutan terawal (order: 1)
    const initialSeason = seasons[0];
    const players = await getSeasonPlayers(saveId, initialSeason.id, userId);
    return { initialSeason, players: players || [] };
  } catch (err) {
    console.error('Gagal mengambil musim awal dan pemain untuk World Tour:', err);
    return { initialSeason: null, players: [] };
  }
}

/**
 * NUTRITIONIST (Per Save)
 * Disimpan di: saves/{saveId}/nutritionist/data
 */
export function sanitizeNutritionistData(
  saveId: string,
  userId: string,
  raw: Partial<NutritionistData>
): NutritionistData {
  const now = new Date().toISOString();

  const slots: NutritionistSlot[] = Array.isArray(raw.slots)
    ? raw.slots.map((s, idx) => {
        const minAge =
          s.minAge !== undefined && s.minAge !== null && String(s.minAge).trim() !== '' && !isNaN(Number(s.minAge))
            ? Number(s.minAge)
            : null;
        const maxAge =
          s.maxAge !== undefined && s.maxAge !== null && String(s.maxAge).trim() !== '' && !isNaN(Number(s.maxAge))
            ? Number(s.maxAge)
            : null;
        const recurringCost =
          s.recurringCost !== undefined &&
          s.recurringCost !== null &&
          String(s.recurringCost).trim() !== '' &&
          !isNaN(Number(s.recurringCost))
            ? Math.max(0, Number(s.recurringCost))
            : null;
        const recurringPeriod =
          recurringCost !== null && (s.recurringPeriod === 'MONTHLY' || s.recurringPeriod === 'YEARLY')
            ? s.recurringPeriod
            : null;

        const bonuses: NutritionistBonus[] = Array.isArray(s.bonuses)
          ? s.bonuses
              .map((b, bIdx) => ({
                id: String(b.id || `bonus_${idx}_${bIdx}_${Date.now()}`),
                attribute: String(b.attribute || '').trim(),
                value: Number(b.value) || 0,
              }))
              .filter((b) => b.attribute !== '')
          : [];

        return {
          id: String(s.id || `nutri_slot_${Date.now()}_${idx}`),
          slotNumber: idx + 1,
          name: String(s.name || `Slot ${idx + 1}`).trim(),
          minAge,
          maxAge,
          unlockCost: Math.max(0, Number(s.unlockCost) || 0),
          recurringCost,
          recurringPeriod,
          bonuses,
          defaultPresetId: s.defaultPresetId ? String(s.defaultPresetId) : null,
        };
      })
    : JSON.parse(JSON.stringify(DEFAULT_NUTRITIONIST_SLOTS));

  const unlockHistory: NutritionistUnlockRecord[] = Array.isArray(raw.unlockHistory)
    ? raw.unlockHistory.map((rec, rIdx) => ({
        id: String(rec.id || `unlock_${Date.now()}_${rIdx}`),
        slotId: String(rec.slotId || ''),
        slotNumber: Number(rec.slotNumber) || 1,
        slotName: String(rec.slotName || '').trim(),
        costPaid: Math.max(0, Number(rec.costPaid) || 0),
        bonusesSnapshot: Array.isArray(rec.bonusesSnapshot)
          ? rec.bonusesSnapshot.map((b, bIdx) => ({
              id: String(b.id || `snap_${rIdx}_${bIdx}`),
              attribute: String(b.attribute || '').trim(),
              value: Number(b.value) || 0,
            }))
          : [],
        method: rec.method === 'WORLD_TOUR_TOKEN' ? 'WORLD_TOUR_TOKEN' : 'PAID',
        seasonId: String(rec.seasonId || ''),
        seasonYear: String(rec.seasonYear || ''),
        unlockedAt: String(rec.unlockedAt || now),
      }))
    : [];

  const appliedBySeason: Record<string, string[]> = {};
  if (raw.appliedBySeason && typeof raw.appliedBySeason === 'object') {
    for (const [sId, list] of Object.entries(raw.appliedBySeason)) {
      if (sId && Array.isArray(list)) {
        appliedBySeason[sId] = Array.from(
          new Set(list.map((pid) => String(pid || '').trim()).filter(Boolean))
        );
      }
    }
  }

  return {
    id: 'data',
    saveId,
    userId,
    slots,
    unlockHistory,
    appliedBySeason,
    createdAt: raw.createdAt || now,
    updatedAt: now,
  };
}

export async function getNutritionist(saveId: string): Promise<NutritionistData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/nutritionist/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'nutritionist', 'data'));
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id } as NutritionistData;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveNutritionist(
  saveId: string,
  userId: string,
  data: Partial<NutritionistData>
): Promise<NutritionistData> {
  const sanitized = sanitizeNutritionistData(saveId, userId, data);
  const path = `saves/${saveId}/nutritionist/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'nutritionist', 'data'), sanitized, { merge: true });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * TRAINING CENTER (Per Save)
 * Disimpan di: saves/{saveId}/trainingCenter/data
 */
function sanitizeTrainingFacilityData(
  raw: Partial<TrainingFacilityData> | undefined,
  defaultAttributes: TrainingCampAttributeItem[],
  defaultLevels: TrainingCampLevel[],
  currentGameDate: string,
  now: string,
  idPrefix: string,
  allowPositionAndOther: boolean
): TrainingFacilityData {
  const source = raw || {};

  const attributeCatalog: TrainingCampAttributeItem[] = Array.isArray(source.attributeCatalog)
    ? source.attributeCatalog
        .map((a, idx) => ({
          id: String(a.id || `${idPrefix}_attr_${Date.now()}_${idx}`),
          name: String(a.name || '').trim(),
          monthsPerPoint: Math.max(1, Math.floor(Number(a.monthsPerPoint) || 1)),
          isGoalkeeper: Boolean(a.isGoalkeeper),
        }))
        .filter((a) => a.name !== '')
    : JSON.parse(JSON.stringify(defaultAttributes));

  const levels: TrainingCampLevel[] = Array.isArray(source.levels)
    ? source.levels.map((l, idx) => {
        const recurringCost =
          l.recurringCost !== undefined &&
          l.recurringCost !== null &&
          String(l.recurringCost).trim() !== '' &&
          !isNaN(Number(l.recurringCost))
            ? Math.max(0, Number(l.recurringCost))
            : null;
        const recurringPeriod =
          recurringCost !== null &&
          (l.recurringPeriod === 'MONTHLY' || l.recurringPeriod === 'YEARLY')
            ? l.recurringPeriod
            : null;

        return {
          id: String(l.id || `${idPrefix}_level_${Date.now()}_${idx}`),
          levelNumber: idx + 1,
          name: String(l.name || `Level ${idx + 1}`).trim(),
          slotCount: Math.max(1, Math.floor(Number(l.slotCount) || 2)),
          unlockCost: Math.max(0, Number(l.unlockCost) || 0),
          recurringCost,
          recurringPeriod,
        };
      })
    : JSON.parse(JSON.stringify(defaultLevels));

  const levelUnlockHistory: TrainingCampUnlockRecord[] = Array.isArray(
    source.levelUnlockHistory
  )
    ? source.levelUnlockHistory.map((rec, idx) => ({
        id: String(rec.id || `${idPrefix}_unlock_${Date.now()}_${idx}`),
        levelId: String(rec.levelId || ''),
        levelNumber: Math.max(1, Number(rec.levelNumber) || 1),
        levelName: String(rec.levelName || '').trim(),
        slotCount:
          rec.slotCount !== undefined &&
          rec.slotCount !== null &&
          !isNaN(Number(rec.slotCount))
            ? Math.max(1, Math.floor(Number(rec.slotCount)))
            : null,
        costPaid: Math.max(0, Number(rec.costPaid) || 0),
        gameDate: String(rec.gameDate || currentGameDate),
        seasonYear: String(rec.seasonYear || ''),
        unlockedAt: String(rec.unlockedAt || now),
      }))
    : [];

  const assignments: TrainingCampAssignment[] = Array.isArray(source.assignments)
    ? source.assignments.map((a, idx) => {
        const trainingType =
          allowPositionAndOther &&
          (a.trainingType === 'POSITION' || a.trainingType === 'OTHER')
            ? a.trainingType
            : 'ATTRIBUTE';
        const durationMonths =
          trainingType === 'POSITION' || trainingType === 'OTHER'
            ? Math.max(1, Math.floor(Number(a.durationMonths) || 6))
            : null;
        return {
          id: String(a.id || `${idPrefix}_assign_${Date.now()}_${idx}`),
          levelId: String(a.levelId || ''),
          levelNumber: Math.max(1, Number(a.levelNumber) || 1),
          slotIndex: Math.max(1, Math.floor(Number(a.slotIndex) || 1)),
          playerId: String(a.playerId || ''),
          playerName: String(a.playerName || '').trim(),
          playerPosition: a.playerPosition || 'CM',
          trainingType,
          attributeName: String(a.attributeName || '').trim(),
          monthsPerPoint: Math.max(1, Math.floor(Number(a.monthsPerPoint) || 1)),
          durationMonths,
          initialValue:
            trainingType === 'ATTRIBUTE'
              ? Math.max(0, Math.floor(Number(a.initialValue) || 0))
              : 0,
          startDate: String(a.startDate || currentGameDate),
          appliedPoints: Math.max(0, Math.floor(Number(a.appliedPoints) || 0)),
          isApplied: Boolean(a.isApplied),
          notes: String(a.notes || '').trim(),
          assignedAt: String(a.assignedAt || now),
        };
      })
    : [];

  const slotHistory: TrainingCampSlotHistoryRecord[] = Array.isArray(source.slotHistory)
    ? source.slotHistory.map((h, idx) => {
        const trainingType =
          allowPositionAndOther &&
          (h.trainingType === 'POSITION' || h.trainingType === 'OTHER')
            ? h.trainingType
            : 'ATTRIBUTE';
        const durationMonths =
          trainingType === 'POSITION' || trainingType === 'OTHER'
            ? Math.max(1, Math.floor(Number(h.durationMonths) || 6))
            : null;
        return {
          id: String(h.id || `${idPrefix}_hist_${Date.now()}_${idx}`),
          levelId: String(h.levelId || ''),
          levelNumber: Math.max(1, Number(h.levelNumber) || 1),
          levelName: String(h.levelName || '').trim(),
          slotIndex: Math.max(1, Math.floor(Number(h.slotIndex) || 1)),
          playerId: String(h.playerId || ''),
          playerName: String(h.playerName || '').trim(),
          playerPosition: h.playerPosition || 'CM',
          trainingType,
          attributeName: String(h.attributeName || '').trim(),
          monthsPerPoint: Math.max(1, Math.floor(Number(h.monthsPerPoint) || 1)),
          durationMonths,
          initialValue: Math.max(0, Math.floor(Number(h.initialValue) || 0)),
          finalValue: Math.max(0, Math.floor(Number(h.finalValue) || 0)),
          totalGainDue: Math.max(0, Math.floor(Number(h.totalGainDue) || 0)),
          appliedPoints: Math.max(0, Math.floor(Number(h.appliedPoints) || 0)),
          isApplied: Boolean(h.isApplied),
          monthsElapsed: Math.max(0, Math.floor(Number(h.monthsElapsed) || 0)),
          resultLabel: String(h.resultLabel || '').trim(),
          notes: String(h.notes || '').trim(),
          startDate: String(h.startDate || ''),
          endDate: String(h.endDate || ''),
          seasonYear: String(h.seasonYear || ''),
          removedAt: String(h.removedAt || now),
        };
      })
    : [];

  return {
    attributeCatalog,
    levels,
    levelUnlockHistory,
    assignments,
    slotHistory,
  };
}

export function sanitizeTrainingCenterData(
  saveId: string,
  userId: string,
  raw: Partial<TrainingCenterData>,
  fallbackGameDate: string = '2026-07-01'
): TrainingCenterData {
  const now = new Date().toISOString();

  const rawSettings: Partial<TrainingCampSettings> = raw.settings || {};
  const rawCap = rawSettings.attributeCap;
  const attributeCap =
    rawCap !== undefined &&
    rawCap !== null &&
    String(rawCap).trim() !== '' &&
    !isNaN(Number(rawCap))
      ? Math.max(1, Math.floor(Number(rawCap)))
      : null;

  const settings: TrainingCampSettings = {
    currentGameDate:
      (rawSettings.currentGameDate || '').trim() || fallbackGameDate,
    currency: (rawSettings.currency ?? '€').trim() || '€',
    onePlayerPerSlot:
      rawSettings.onePlayerPerSlot !== undefined
        ? Boolean(rawSettings.onePlayerPerSlot)
        : true,
    attributeCap,
  };

  const camp = sanitizeTrainingFacilityData(
    {
      attributeCatalog: raw.attributeCatalog,
      levels: raw.levels,
      levelUnlockHistory: raw.levelUnlockHistory,
      assignments: raw.assignments,
      slotHistory: raw.slotHistory,
    },
    DEFAULT_TRAINING_CAMP_ATTRIBUTES,
    DEFAULT_TRAINING_CAMP_LEVELS,
    settings.currentGameDate,
    now,
    'tc',
    true
  );

  const gym = sanitizeTrainingFacilityData(
    raw.gym,
    DEFAULT_GYM_ATTRIBUTES,
    DEFAULT_GYM_LEVELS,
    settings.currentGameDate,
    now,
    'gym',
    false
  );

  return {
    id: 'data',
    saveId,
    userId,
    settings,
    attributeCatalog: camp.attributeCatalog,
    levels: camp.levels,
    levelUnlockHistory: camp.levelUnlockHistory,
    assignments: camp.assignments,
    slotHistory: camp.slotHistory,
    gym,
    createdAt: raw.createdAt || now,
    updatedAt: now,
  };
}

export async function getTrainingCenter(saveId: string): Promise<TrainingCenterData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/trainingCenter/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'trainingCenter', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<TrainingCenterData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeTrainingCenterData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveTrainingCenter(
  saveId: string,
  userId: string,
  data: Partial<TrainingCenterData>,
  fallbackGameDate?: string
): Promise<TrainingCenterData> {
  const sanitized = sanitizeTrainingCenterData(saveId, userId, data, fallbackGameDate);
  const path = `saves/${saveId}/trainingCenter/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'trainingCenter', 'data'), sanitized, { merge: true });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * MEDICAL CENTER (Per Save)
 * Disimpan di: saves/{saveId}/medicalCenter/data
 */
export function sanitizeMedicalCenterData(
  saveId: string,
  userId: string,
  raw: Partial<MedicalCenterData>
): MedicalCenterData {
  const now = new Date().toISOString();

  // Tepat 4 level tetap: Basic, Intermediate, Advanced, Elite
  const rawLevels = Array.isArray(raw.levels) ? raw.levels : [];
  const levels: MedicalLevelConfig[] = DEFAULT_MEDICAL_LEVELS.map((defLvl) => {
    const matched = rawLevels.find(
      (l) => l && (l.id === defLvl.id || l.levelNumber === defLvl.levelNumber)
    );
    if (!matched) {
      return { ...defLvl };
    }

    const rawMaint = matched.annualMaintenanceCost;
    const annualMaintenanceCost =
      rawMaint !== undefined &&
      rawMaint !== null &&
      String(rawMaint).trim() !== '' &&
      !isNaN(Number(rawMaint))
        ? Math.max(0, Number(rawMaint))
        : null;

    const parsedBuildCost =
      matched.buildCost !== undefined &&
      matched.buildCost !== null &&
      !isNaN(Number(matched.buildCost))
        ? Math.max(0, Number(matched.buildCost))
        : defLvl.buildCost;

    const parsedReduction =
      matched.reductionPercent !== undefined &&
      matched.reductionPercent !== null &&
      !isNaN(Number(matched.reductionPercent))
        ? Math.max(0, Math.min(100, Number(matched.reductionPercent)))
        : defLvl.reductionPercent;

    return {
      id: defLvl.id,
      levelNumber: defLvl.levelNumber,
      name: defLvl.name,
      buildCost: parsedBuildCost,
      reductionPercent: parsedReduction,
      annualMaintenanceCost,
    };
  });

  const validLevelIds = new Set<MedicalLevelId>(['basic', 'intermediate', 'advanced', 'elite']);

  const unlockHistory: MedicalUnlockRecord[] = Array.isArray(raw.unlockHistory)
    ? raw.unlockHistory
        .filter((r) => r && validLevelIds.has(r.levelId))
        .map((r, idx) => {
          const matchedLevel = levels.find((l) => l.id === r.levelId) || levels[0];
          const method = r.method === 'REWARD' ? 'REWARD' : 'BUILD';
          const rewardSourceType =
            method === 'REWARD' &&
            (r.rewardSourceType === 'WORLD_TOUR_TOKEN' ||
              r.rewardSourceType === 'OWNER_OBJECTIVE' ||
              r.rewardSourceType === 'OTHER')
              ? r.rewardSourceType
              : method === 'REWARD'
              ? 'OTHER'
              : null;

          return {
            id: String(r.id || `med_unlock_${Date.now()}_${idx}`),
            levelId: matchedLevel.id,
            levelNumber: matchedLevel.levelNumber,
            levelName: matchedLevel.name,
            method,
            costPaid: method === 'REWARD' ? 0 : Math.max(0, Number(r.costPaid) || 0),
            rewardSourceType,
            rewardSourceLabel:
              method === 'REWARD' ? String(r.rewardSourceLabel ?? '').trim() : '',
            seasonId: String(r.seasonId ?? '').trim(),
            seasonYear: String(r.seasonYear ?? '').trim(),
            gameDate: String(r.gameDate ?? '').trim(),
            unlockedAt: String(r.unlockedAt || now),
          };
        })
    : [];

  const rawSettings: Partial<MedicalCenterSettings> = raw.settings || {};
  const injuryTypes: MedicalInjuryTypeConfig[] =
    Array.isArray(rawSettings.injuryTypes) && rawSettings.injuryTypes.length > 0
      ? rawSettings.injuryTypes
          .map((t, idx) => ({
            id: String(t.id || `inj_type_${Date.now()}_${idx}`),
            name: String(t.name ?? '').trim(),
            effectivenessPercent: Math.max(
              0,
              Math.min(200, Number(t.effectivenessPercent ?? 100) || 0)
            ),
          }))
          .filter((t) => t.name !== '')
      : JSON.parse(JSON.stringify(DEFAULT_MEDICAL_INJURY_TYPES));

  const rawMaxSaved = rawSettings.maxDaysSavedPerInjury;
  const maxDaysSavedPerInjury =
    rawMaxSaved !== undefined &&
    rawMaxSaved !== null &&
    String(rawMaxSaved).trim() !== '' &&
    !isNaN(Number(rawMaxSaved))
      ? Math.max(0, Math.floor(Number(rawMaxSaved)))
      : null;

  const sanitizedInjuryTypes =
    injuryTypes.length > 0
      ? injuryTypes
      : (JSON.parse(JSON.stringify(DEFAULT_MEDICAL_INJURY_TYPES)) as MedicalInjuryTypeConfig[]);

  const validCategoryIds = new Set(sanitizedInjuryTypes.map((t) => t.id));
  const fallbackCategoryId =
    sanitizedInjuryTypes.find((t) => t.id === 'inj_other')?.id || sanitizedInjuryTypes[0].id;

  const keywordDictionary: MedicalKeywordEntry[] =
    rawSettings.keywordDictionary === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_MEDICAL_KEYWORD_DICTIONARY))
      : Array.isArray(rawSettings.keywordDictionary)
      ? rawSettings.keywordDictionary
          .map((entry, idx) => {
            const kw = String(entry?.keyword ?? '').trim();
            const catId = String(entry?.categoryId ?? '').trim();
            return {
              id: String(entry?.id || `kw_${Date.now()}_${idx}`),
              keyword: kw,
              categoryId: validCategoryIds.has(catId) ? catId : fallbackCategoryId,
            };
          })
          .filter((entry) => entry.keyword !== '')
      : [];

  const settings: MedicalCenterSettings = {
    injuryTypes: sanitizedInjuryTypes,
    keywordDictionary,
    minDurationDays:
      rawSettings.minDurationDays !== undefined &&
      rawSettings.minDurationDays !== null &&
      !isNaN(Number(rawSettings.minDurationDays))
        ? Math.max(1, Math.floor(Number(rawSettings.minDurationDays)))
        : 7,
    maxDaysSavedPerInjury,
    adaptationMinNewDurationDays:
      rawSettings.adaptationMinNewDurationDays !== undefined &&
      rawSettings.adaptationMinNewDurationDays !== null &&
      !isNaN(Number(rawSettings.adaptationMinNewDurationDays))
        ? Math.max(1, Math.floor(Number(rawSettings.adaptationMinNewDurationDays)))
        : 42,
    adaptationNote:
      rawSettings.adaptationNote !== undefined && rawSettings.adaptationNote !== null
        ? String(rawSettings.adaptationNote).trim()
        : DEFAULT_MEDICAL_ADAPTATION_NOTE,
  };

  const injuryRecords: MedicalInjuryRecord[] = Array.isArray(raw.injuryRecords)
    ? raw.injuryRecords.map((rec, idx) => {
        const unit =
          rec.originalDurationUnit === 'WEEKS' || rec.originalDurationUnit === 'MONTHS'
            ? rec.originalDurationUnit
            : 'DAYS';
        const appliedLevelId =
          rec.appliedLevelId && validLevelIds.has(rec.appliedLevelId)
            ? rec.appliedLevelId
            : null;
        const injuryTypeName = String(rec.injuryTypeName ?? '').trim();
        // Migrasi catatan lama yang hanya punya golongan: isi nama cedera dengan nama golongan lama
        const injuryName = String(rec.injuryName ?? '').trim() || injuryTypeName;
        const categorySource: MedicalInjuryCategorySource | null =
          rec.categorySource === 'DICTIONARY' ||
          rec.categorySource === 'AI' ||
          rec.categorySource === 'MANUAL'
            ? rec.categorySource
            : null;

        const recordSource: MedicalInjuryRecordSource =
          rec.source === 'UNEXPECTED_EVENT' ? 'UNEXPECTED_EVENT' : 'MANUAL';

        return {
          id: String(rec.id || `med_rec_${Date.now()}_${idx}`),
          playerId: String(rec.playerId ?? '').trim(),
          playerName: String(rec.playerName ?? '').trim(),
          playerPosition: rec.playerPosition || 'CM',
          injuryName,
          injuryNameId: String(rec.injuryNameId ?? '').trim(),
          injuryTypeId: String(rec.injuryTypeId ?? '').trim(),
          injuryTypeName,
          categorySource,
          matchedKeyword: String(rec.matchedKeyword ?? '').trim(),
          effectivenessPercentSnapshot: Math.max(
            0,
            Number(rec.effectivenessPercentSnapshot) || 0
          ),
          injuryDate: String(rec.injuryDate ?? '').trim(),
          originalDurationValue: Math.max(1, Math.floor(Number(rec.originalDurationValue) || 1)),
          originalDurationUnit: unit,
          originalDurationDays: Math.max(1, Math.floor(Number(rec.originalDurationDays) || 1)),
          appliedLevelId,
          appliedLevelName: String(rec.appliedLevelName ?? 'Belum ada level').trim(),
          appliedLevelPercent: Math.max(0, Number(rec.appliedLevelPercent) || 0),
          effectivePercent: Math.max(0, Number(rec.effectivePercent) || 0),
          daysSaved: Math.max(0, Math.floor(Number(rec.daysSaved) || 0)),
          newDurationDays: Math.max(0, Math.floor(Number(rec.newDurationDays) || 0)),
          originalReturnDate: String(rec.originalReturnDate ?? '').trim(),
          newReturnDate: String(rec.newReturnDate ?? '').trim(),
          isAppliedInGame: Boolean(rec.isAppliedInGame),
          source: recordSource,
          sourceEventId: rec.sourceEventId ? String(rec.sourceEventId).trim() : null,
          sourceTaskId: rec.sourceTaskId ? String(rec.sourceTaskId).trim() : null,
          seasonId: String(rec.seasonId ?? '').trim(),
          seasonYear: String(rec.seasonYear ?? '').trim(),
          createdAt: String(rec.createdAt || now),
          updatedAt: String(rec.updatedAt || now),
        };
      })
    : [];

  return {
    id: 'data',
    saveId,
    userId,
    levels,
    unlockHistory,
    settings,
    injuryRecords,
    createdAt: raw.createdAt || now,
    updatedAt: now,
  };
}

export async function getMedicalCenter(saveId: string): Promise<MedicalCenterData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/medicalCenter/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'medicalCenter', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<MedicalCenterData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeMedicalCenterData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveMedicalCenter(
  saveId: string,
  userId: string,
  data: Partial<MedicalCenterData>
): Promise<MedicalCenterData> {
  const sanitized = sanitizeMedicalCenterData(saveId, userId, data);
  const path = `saves/${saveId}/medicalCenter/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'medicalCenter', 'data'), sanitized, { merge: true });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * OBJEKTIF OWNER (Per Save, Lintas Musim)
 * Disimpan di: saves/{saveId}/ownerObjectives/data
 */
function ensureNoUndefined<T>(value: T): T {
  if (value === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => ensureNoUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = v === undefined ? null : ensureNoUndefined(v);
    }
    return out as T;
  }
  return value;
}

export function sanitizeOwnerObjectivesData(
  saveId: string,
  userId: string,
  raw: Partial<OwnerObjectivesData>
): OwnerObjectivesData {
  const now = new Date().toISOString();

  const rawSettings: Partial<OwnerObjectivesSettings> = raw.settings || {};
  const parsedMin =
    rawSettings.trustMin !== undefined &&
    rawSettings.trustMin !== null &&
    String(rawSettings.trustMin).trim() !== '' &&
    Number.isFinite(Number(rawSettings.trustMin))
      ? Math.round(Number(rawSettings.trustMin))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMin;

  const parsedMaxRaw =
    rawSettings.trustMax !== undefined &&
    rawSettings.trustMax !== null &&
    String(rawSettings.trustMax).trim() !== '' &&
    Number.isFinite(Number(rawSettings.trustMax))
      ? Math.round(Number(rawSettings.trustMax))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMax;

  const trustMin = parsedMin;
  const trustMax = parsedMaxRaw > trustMin ? parsedMaxRaw : trustMin + 100;

  const clampTrust = (val: number): number =>
    Math.max(trustMin, Math.min(trustMax, val));

  const parsedDefaultRaw =
    rawSettings.defaultTrustValue !== undefined &&
    rawSettings.defaultTrustValue !== null &&
    String(rawSettings.defaultTrustValue).trim() !== '' &&
    Number.isFinite(Number(rawSettings.defaultTrustValue))
      ? Math.round(Number(rawSettings.defaultTrustValue))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustValue;

  const defaultTrustValue = clampTrust(parsedDefaultRaw);

  const defaultTrustOnSuccess =
    rawSettings.defaultTrustOnSuccess !== undefined &&
    rawSettings.defaultTrustOnSuccess !== null &&
    String(rawSettings.defaultTrustOnSuccess).trim() !== '' &&
    Number.isFinite(Number(rawSettings.defaultTrustOnSuccess))
      ? Math.max(0, Math.round(Number(rawSettings.defaultTrustOnSuccess)))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustOnSuccess;

  const defaultTrustOnFailure =
    rawSettings.defaultTrustOnFailure !== undefined &&
    rawSettings.defaultTrustOnFailure !== null &&
    String(rawSettings.defaultTrustOnFailure).trim() !== '' &&
    Number.isFinite(Number(rawSettings.defaultTrustOnFailure))
      ? Math.min(0, Math.round(Number(rawSettings.defaultTrustOnFailure)))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustOnFailure;

  const maxActiveObjectives =
    rawSettings.maxActiveObjectives !== undefined &&
    rawSettings.maxActiveObjectives !== null &&
    Number.isFinite(Number(rawSettings.maxActiveObjectives))
      ? Math.max(1, Math.floor(Number(rawSettings.maxActiveObjectives)))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.maxActiveObjectives;

  const itemCatalog: OwnerObjectiveCatalogItem[] =
    rawSettings.itemCatalog === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_OWNER_OBJECTIVE_CATALOG))
      : Array.isArray(rawSettings.itemCatalog)
      ? rawSettings.itemCatalog
          .map((cat, idx) => ({
            id: String(cat?.id ?? `obj_cat_${Date.now()}_${idx}`),
            name: String(cat?.name ?? '').trim(),
          }))
          .filter((cat) => cat.name !== '')
      : [];

  const sanitizedCatalog =
    itemCatalog.length > 0
      ? itemCatalog
      : (JSON.parse(JSON.stringify(DEFAULT_OWNER_OBJECTIVE_CATALOG)) as OwnerObjectiveCatalogItem[]);

  const achievementCatalog: OwnerAchievementCatalogItem[] =
    rawSettings.achievementCatalog === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_CATALOG))
      : Array.isArray(rawSettings.achievementCatalog)
      ? rawSettings.achievementCatalog
          .map((ach, idx) => ({
            id: String(ach?.id ?? `ach_${Date.now()}_${idx}`),
            keyword: String(ach?.keyword ?? '').trim(),
            tierName: String(ach?.tierName ?? '').trim(),
            points: Number.isFinite(Number(ach?.points))
              ? Math.round(Number(ach?.points))
              : 0,
          }))
          .filter((ach) => ach.keyword !== '' && ach.tierName !== '')
      : [];

  const sanitizeDirList = (
    rawList: unknown,
    fallbackList: string[]
  ): string[] => {
    if (rawList === undefined) {
      return [...fallbackList];
    }
    if (!Array.isArray(rawList)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const kw of rawList) {
      const clean = String(kw ?? '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(clean);
    }
    return out;
  };

  const achievementPositiveDirections = sanitizeDirList(
    rawSettings.achievementPositiveDirections,
    DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS
  );
  const achievementNegativeDirections = sanitizeDirList(
    rawSettings.achievementNegativeDirections,
    DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS
  );

  const achievementScopes: OwnerAchievementScopeRule[] =
    rawSettings.achievementScopes === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_SCOPES))
      : Array.isArray(rawSettings.achievementScopes)
      ? rawSettings.achievementScopes
          .filter((sc) => sc && typeof sc === 'object')
          .map((sc, idx) => ({
            id: String(sc?.id ?? `scope_${Date.now()}_${idx}`),
            name: String(sc?.name ?? '').trim(),
            keywords: String(sc?.keywords ?? '').trim(),
            positivePoints: Number.isFinite(Number(sc?.positivePoints))
              ? Math.round(Number(sc?.positivePoints))
              : 0,
            negativePoints: Number.isFinite(Number(sc?.negativePoints))
              ? Math.round(Number(sc?.negativePoints))
              : 0,
            isGeneral: Boolean(sc?.isGeneral),
          }))
          .filter((sc) => sc.name !== '')
      : JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_SCOPES));

  const achievementAutoAiOnLowConfidence = Boolean(
    rawSettings.achievementAutoAiOnLowConfidence
  );

  const parsedAiMin =
    rawSettings.achievementAiMinPoints !== undefined &&
    rawSettings.achievementAiMinPoints !== null &&
    String(rawSettings.achievementAiMinPoints).trim() !== '' &&
    Number.isFinite(Number(rawSettings.achievementAiMinPoints))
      ? Math.round(Number(rawSettings.achievementAiMinPoints))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.achievementAiMinPoints;

  const parsedAiMaxRaw =
    rawSettings.achievementAiMaxPoints !== undefined &&
    rawSettings.achievementAiMaxPoints !== null &&
    String(rawSettings.achievementAiMaxPoints).trim() !== '' &&
    Number.isFinite(Number(rawSettings.achievementAiMaxPoints))
      ? Math.round(Number(rawSettings.achievementAiMaxPoints))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.achievementAiMaxPoints;

  const achievementAiMinPoints = parsedAiMin;
  const achievementAiMaxPoints =
    parsedAiMaxRaw >= parsedAiMin ? parsedAiMaxRaw : parsedAiMin + 60;

  const achievementRepeatPercent =
    rawSettings.achievementRepeatPercent !== undefined &&
    rawSettings.achievementRepeatPercent !== null &&
    String(rawSettings.achievementRepeatPercent).trim() !== '' &&
    Number.isFinite(Number(rawSettings.achievementRepeatPercent))
      ? Math.max(0, Math.min(100, Math.round(Number(rawSettings.achievementRepeatPercent))))
      : DEFAULT_OWNER_OBJECTIVES_SETTINGS.achievementRepeatPercent;

  const achievementSeasonMaxPositive =
    rawSettings.achievementSeasonMaxPositive !== undefined &&
    rawSettings.achievementSeasonMaxPositive !== null &&
    String(rawSettings.achievementSeasonMaxPositive).trim() !== '' &&
    Number.isFinite(Number(rawSettings.achievementSeasonMaxPositive))
      ? Math.max(0, Math.round(Number(rawSettings.achievementSeasonMaxPositive)))
      : null;

  const achievementSeasonMaxNegative =
    rawSettings.achievementSeasonMaxNegative !== undefined &&
    rawSettings.achievementSeasonMaxNegative !== null &&
    String(rawSettings.achievementSeasonMaxNegative).trim() !== '' &&
    Number.isFinite(Number(rawSettings.achievementSeasonMaxNegative))
      ? Math.min(0, Math.round(Number(rawSettings.achievementSeasonMaxNegative)))
      : null;

  const settings: OwnerObjectivesSettings = {
    maxActiveObjectives,
    trustMin,
    trustMax,
    defaultTrustValue,
    defaultTrustOnSuccess,
    defaultTrustOnFailure,
    itemCatalog: sanitizedCatalog,
    achievementCatalog,
    achievementPositiveDirections,
    achievementNegativeDirections,
    achievementScopes,
    achievementAutoAiOnLowConfidence,
    achievementAiMinPoints,
    achievementAiMaxPoints,
    achievementRepeatPercent,
    achievementSeasonMaxPositive,
    achievementSeasonMaxNegative,
  };

  const parsedTrustValue =
    raw.trustValue !== undefined &&
    raw.trustValue !== null &&
    Number.isFinite(Number(raw.trustValue))
      ? clampTrust(Math.round(Number(raw.trustValue)))
      : defaultTrustValue;

  const validDeadlines = new Set<OwnerObjectiveDeadlineType>([
    'NONE',
    'END_OF_SEASON',
    'SEASON_RANGE',
    'SPECIFIC_DATE',
  ]);
  const validStatuses = new Set<OwnerObjectiveStatus>([
    'ACTIVE',
    'SUCCEEDED',
    'FAILED',
    'CANCELLED',
  ]);

  const objectives: OwnerObjective[] = Array.isArray(raw.objectives)
    ? raw.objectives
        .filter((o) => o && typeof o === 'object')
        .map((o, idx) => {
          const deadlineType: OwnerObjectiveDeadlineType = validDeadlines.has(
            o.deadlineType as OwnerObjectiveDeadlineType
          )
            ? (o.deadlineType as OwnerObjectiveDeadlineType)
            : 'NONE';
          const status: OwnerObjectiveStatus = validStatuses.has(
            o.status as OwnerObjectiveStatus
          )
            ? (o.status as OwnerObjectiveStatus)
            : 'ACTIVE';

          const hasProgress = Boolean(o.hasProgress);
          const rawTarget = o.progressTarget;
          const progressTarget =
            hasProgress &&
            rawTarget !== undefined &&
            rawTarget !== null &&
            String(rawTarget).trim() !== '' &&
            Number.isFinite(Number(rawTarget))
              ? Math.max(1, Number(rawTarget))
              : null;

          const progressCurrent =
            hasProgress &&
            o.progressCurrent !== undefined &&
            o.progressCurrent !== null &&
            Number.isFinite(Number(o.progressCurrent))
              ? Math.max(0, Number(o.progressCurrent))
              : 0;

          const rawTrustSuccess = o.trustOnSuccess;
          const trustOnSuccess =
            rawTrustSuccess !== undefined &&
            rawTrustSuccess !== null &&
            String(rawTrustSuccess).trim() !== '' &&
            Number.isFinite(Number(rawTrustSuccess))
              ? Math.max(0, Math.round(Number(rawTrustSuccess)))
              : null;

          const rawTrustFailure = o.trustOnFailure;
          const trustOnFailure =
            rawTrustFailure !== undefined &&
            rawTrustFailure !== null &&
            String(rawTrustFailure).trim() !== '' &&
            Number.isFinite(Number(rawTrustFailure))
              ? Math.min(0, Math.round(Number(rawTrustFailure)))
              : null;

          const rewards: OwnerObjectiveRewardItem[] = Array.isArray(o.rewards)
            ? o.rewards
                .filter((r) => r && typeof r === 'object')
                .map((r, rIdx) => ({
                  id: String(r.id || `obj_rew_${Date.now()}_${idx}_${rIdx}`),
                  categoryId: String(r.categoryId ?? '').trim(),
                  categoryName: String(r.categoryName ?? '').trim(),
                  description: String(r.description ?? '').trim(),
                  value: String(r.value ?? '').trim(),
                  isClaimed: Boolean(r.isClaimed),
                  claimedAt: r.isClaimed && r.claimedAt ? String(r.claimedAt) : null,
                }))
                .filter((r) => r.description !== '' || r.categoryName !== '')
            : [];

          const penalties: OwnerObjectivePenaltyItem[] = Array.isArray(o.penalties)
            ? o.penalties
                .filter((p) => p && typeof p === 'object')
                .map((p, pIdx) => ({
                  id: String(p.id || `obj_pen_${Date.now()}_${idx}_${pIdx}`),
                  categoryId: String(p.categoryId ?? '').trim(),
                  categoryName: String(p.categoryName ?? '').trim(),
                  description: String(p.description ?? '').trim(),
                  value: String(p.value ?? '').trim(),
                  isApplied: Boolean(p.isApplied),
                  appliedAt: p.isApplied && p.appliedAt ? String(p.appliedAt) : null,
                }))
                .filter((p) => p.description !== '' || p.categoryName !== '')
            : [];

          return {
            id: String(o.id || `obj_${Date.now()}_${idx}`),
            title: String(o.title ?? '').trim(),
            description: String(o.description ?? '').trim(),
            triggerReason: String(o.triggerReason ?? '').trim(),
            givenDate: String(o.givenDate ?? '').trim(),
            deadlineType,
            deadlineSeasonYear:
              deadlineType === 'END_OF_SEASON'
                ? String(o.deadlineSeasonYear ?? '').trim()
                : '',
            deadlineSeasonStart:
              deadlineType === 'SEASON_RANGE'
                ? String(o.deadlineSeasonStart ?? '').trim()
                : '',
            deadlineSeasonEnd:
              deadlineType === 'SEASON_RANGE'
                ? String(o.deadlineSeasonEnd ?? '').trim()
                : '',
            deadlineDate:
              deadlineType === 'SPECIFIC_DATE'
                ? String(o.deadlineDate ?? '').trim()
                : '',
            hasProgress: hasProgress && progressTarget !== null,
            progressTarget,
            progressCurrent,
            progressUnit:
              hasProgress && progressTarget !== null
                ? String(o.progressUnit ?? '').trim()
                : '',
            trustOnSuccess,
            trustOnFailure,
            rewards,
            penalties,
            status,
            completedAt:
              status !== 'ACTIVE' && o.completedAt ? String(o.completedAt) : null,
            completedGameDate:
              status !== 'ACTIVE' ? String(o.completedGameDate ?? '').trim() : '',
            completedSeasonYear:
              status !== 'ACTIVE' ? String(o.completedSeasonYear ?? '').trim() : '',
            isAutoGenerated: Boolean(o.isAutoGenerated),
            autoEventId: o.autoEventId ? String(o.autoEventId) : null,
            createdAt: String(o.createdAt || now),
            updatedAt: String(o.updatedAt || now),
          };
        })
        .filter((o) => o.title !== '')
    : [];

  const trustHistory: OwnerTrustHistoryEntry[] = Array.isArray(raw.trustHistory)
    ? raw.trustHistory
        .filter((t) => t && typeof t === 'object')
        .map((t, idx) => ({
          id: String(t.id || `th_${Date.now()}_${idx}`),
          gameDate: String(t.gameDate ?? '').trim(),
          seasonYear: String(t.seasonYear ?? '').trim(),
          reason: String(t.reason ?? '').trim(),
          objectiveId: t.objectiveId ? String(t.objectiveId) : null,
          objectiveTitle: String(t.objectiveTitle ?? '').trim(),
          sourceType:
            t.sourceType === 'OBJECTIVE_STATUS'
              ? 'OBJECTIVE_STATUS'
              : t.sourceType === 'ACHIEVEMENT'
              ? 'ACHIEVEMENT'
              : t.sourceType === 'AUTO_EVENT'
              ? 'AUTO_EVENT'
              : 'MANUAL',
          linkedStatusHistoryId: t.linkedStatusHistoryId
            ? String(t.linkedStatusHistoryId)
            : null,
          delta: Number.isFinite(Number(t.delta)) ? Math.round(Number(t.delta)) : 0,
          previousValue: Number.isFinite(Number(t.previousValue))
            ? Math.round(Number(t.previousValue))
            : parsedTrustValue,
          newValue: Number.isFinite(Number(t.newValue))
            ? Math.round(Number(t.newValue))
            : parsedTrustValue,
          achievementName: String(t.achievementName ?? '').trim(),
          achievementTier: String(t.achievementTier ?? '').trim(),
          achievementCatalogId: t.achievementCatalogId
            ? String(t.achievementCatalogId)
            : null,
          achievementPoints:
            t.achievementPoints !== undefined &&
            t.achievementPoints !== null &&
            Number.isFinite(Number(t.achievementPoints))
              ? Math.round(Number(t.achievementPoints))
              : null,
          achievementNotes: String(t.achievementNotes ?? '').trim(),
          achievementBreakdown: String(t.achievementBreakdown ?? '').trim(),
          createdAt: String(t.createdAt || now),
        }))
    : [];

  const statusHistory: OwnerObjectiveStatusHistoryEntry[] = Array.isArray(
    raw.statusHistory
  )
    ? raw.statusHistory
        .filter((sh) => sh && typeof sh === 'object')
        .map((sh, idx) => ({
          id: String(sh.id || `sh_${Date.now()}_${idx}`),
          objectiveId: String(sh.objectiveId ?? '').trim(),
          objectiveTitle: String(sh.objectiveTitle ?? '').trim(),
          previousStatus: validStatuses.has(sh.previousStatus as OwnerObjectiveStatus)
            ? (sh.previousStatus as OwnerObjectiveStatus)
            : 'ACTIVE',
          newStatus: validStatuses.has(sh.newStatus as OwnerObjectiveStatus)
            ? (sh.newStatus as OwnerObjectiveStatus)
            : 'ACTIVE',
          gameDate: String(sh.gameDate ?? '').trim(),
          seasonYear: String(sh.seasonYear ?? '').trim(),
          linkedTrustHistoryId: sh.linkedTrustHistoryId
            ? String(sh.linkedTrustHistoryId)
            : null,
          previousTrustValue: Number.isFinite(Number(sh.previousTrustValue))
            ? Math.round(Number(sh.previousTrustValue))
            : parsedTrustValue,
          newTrustValue: Number.isFinite(Number(sh.newTrustValue))
            ? Math.round(Number(sh.newTrustValue))
            : parsedTrustValue,
          createdAt: String(sh.createdAt || now),
        }))
    : [];

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    trustValue: parsedTrustValue,
    settings,
    objectives,
    trustHistory,
    statusHistory,
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getOwnerObjectives(
  saveId: string
): Promise<OwnerObjectivesData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/ownerObjectives/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'ownerObjectives', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<OwnerObjectivesData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeOwnerObjectivesData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveOwnerObjectives(
  saveId: string,
  userId: string,
  data: Partial<OwnerObjectivesData>
): Promise<OwnerObjectivesData> {
  const sanitized = sanitizeOwnerObjectivesData(saveId, userId, data);
  const path = `saves/${saveId}/ownerObjectives/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'ownerObjectives', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// OBJEKTIF ASISTEN MANAGER (Per Save, Lintas Musim)
// Disimpan di: saves/{saveId}/assistantObjectives/data
// ==========================================

export function sanitizeAssistantObjectivesData(
  saveId: string,
  userId: string,
  raw: Partial<AssistantObjectivesData>
): AssistantObjectivesData {
  const now = new Date().toISOString();
  const rawSettings: Partial<AssistantObjectivesSettings> = raw.settings || {};

  const maxActiveObjectives =
    rawSettings.maxActiveObjectives !== undefined &&
    rawSettings.maxActiveObjectives !== null &&
    Number.isFinite(Number(rawSettings.maxActiveObjectives))
      ? Math.max(1, Math.floor(Number(rawSettings.maxActiveObjectives)))
      : DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS.maxActiveObjectives;

  const onePlayerOneActiveObjective =
    rawSettings.onePlayerOneActiveObjective !== undefined
      ? Boolean(rawSettings.onePlayerOneActiveObjective)
      : DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS.onePlayerOneActiveObjective;

  const tierRewardMode: AssistantRewardTierMode =
    rawSettings.tierRewardMode === 'STACKING' ? 'STACKING' : 'HIGHEST_ONLY';

  const validMetricTypes = new Set<AssistantMetricValueType>([
    'INTEGER',
    'DECIMAL',
    'BOOLEAN',
  ]);

  const rawMetricCatalog =
    rawSettings.metricCatalog === undefined
      ? (JSON.parse(JSON.stringify(DEFAULT_ASSISTANT_METRICS)) as AssistantMetricItem[])
      : Array.isArray(rawSettings.metricCatalog)
      ? rawSettings.metricCatalog
          .filter((m) => m && typeof m === 'object')
          .map((m, idx) => ({
            id: String(m.id || `metric_custom_${Date.now()}_${idx}`),
            name: String(m.name ?? '').trim(),
            valueType: validMetricTypes.has(m.valueType) ? m.valueType : 'INTEGER',
            isCore: m.id === 'metric_minutes' || m.id === 'metric_rating' || Boolean(m.isCore),
          }))
          .filter((m) => m.name !== '')
      : [];

  // Pastikan Menit dan Rating selalu ada di katalog metrik
  const metricMap = new Map<string, AssistantMetricItem>();
  for (const coreMetric of DEFAULT_ASSISTANT_METRICS.filter((m) => m.isCore)) {
    metricMap.set(coreMetric.id, { ...coreMetric });
  }
  for (const m of rawMetricCatalog) {
    metricMap.set(m.id, m);
  }
  const metricCatalog = Array.from(metricMap.values());

  const sponsors: string[] =
    rawSettings.sponsors === undefined
      ? [...DEFAULT_ASSISTANT_SPONSORS]
      : Array.isArray(rawSettings.sponsors)
      ? Array.from(
          new Set(
            rawSettings.sponsors
              .map((s) => String(s ?? '').trim())
              .filter(Boolean)
          )
        )
      : [];

  const randomSponsorSource: AssistantRandomSponsorSource =
    rawSettings.randomSponsorSource === 'MY_LIST' ||
    rawSettings.randomSponsorSource === 'MIXED' ||
    rawSettings.randomSponsorSource === 'GENERATOR'
      ? rawSettings.randomSponsorSource
      : DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS.randomSponsorSource;

  const rawBank = rawSettings.sponsorWordBank;
  const bankPrefixes: string[] =
    !rawBank || rawBank.prefixes === undefined
      ? [...DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.prefixes]
      : Array.isArray(rawBank.prefixes)
      ? Array.from(
          new Set(rawBank.prefixes.map((p) => String(p ?? '').trim()).filter(Boolean))
        )
      : [...DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.prefixes];

  const bankSectors: AssistantSponsorSector[] =
    !rawBank || rawBank.sectors === undefined
      ? (JSON.parse(
          JSON.stringify(DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.sectors)
        ) as AssistantSponsorSector[])
      : Array.isArray(rawBank.sectors)
      ? rawBank.sectors
          .filter((sec) => sec && typeof sec === 'object')
          .map((sec: any, idx: number) => ({
            id: String(sec.id || `sec_${Date.now()}_${idx}`),
            name: String(sec.name ?? '').trim(),
            coreWords: Array.isArray(sec.coreWords)
              ? Array.from(
                  new Set<string>(
                    sec.coreWords
                      .map((w: unknown) => String(w ?? '').trim())
                      .filter((w: string) => w !== '')
                  )
                )
              : [],
          }))
          .filter((sec) => sec.name !== '')
      : [];

  const bankPatterns: string[] =
    !rawBank || rawBank.patterns === undefined
      ? [...DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.patterns]
      : Array.isArray(rawBank.patterns)
      ? Array.from(
          new Set(rawBank.patterns.map((p) => String(p ?? '').trim()).filter(Boolean))
        )
      : [...DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.patterns];

  const sponsorWordBank: AssistantSponsorWordBank = {
    prefixes: bankPrefixes,
    sectors: bankSectors,
    patterns: bankPatterns,
  };

  const validOperators = new Set<AssistantRuleOperator>([
    'GTE',
    'GT',
    'EQ',
    'LT',
    'LTE',
  ]);

  const sanitizeConditionGroups = (
    rawGroups: unknown
  ): AssistantRuleConditionGroup[] => {
    if (!Array.isArray(rawGroups)) return [];
    return rawGroups
      .filter((g) => g && typeof g === 'object')
      .map((g: any, gIdx: number) => {
        const logic: 'AND' | 'OR' = g.logic === 'OR' ? 'OR' : 'AND';
        const conditions: AssistantRuleCondition[] = Array.isArray(g.conditions)
          ? g.conditions
              .filter((c: any) => c && typeof c === 'object')
              .map((c: any, cIdx: number) => {
                const metricId = String(c.metricId ?? '').trim();
                const metricDef = metricCatalog.find((m) => m.id === metricId);
                const isBool =
                  metricDef?.valueType === 'BOOLEAN' || typeof c.value === 'boolean';
                const val = isBool
                  ? typeof c.value === 'boolean'
                    ? c.value
                    : Number(c.value) >= 1
                  : Number.isFinite(Number(c.value))
                  ? Number(c.value)
                  : 0;
                return {
                  id: String(c.id || `cond_${Date.now()}_${gIdx}_${cIdx}`),
                  metricId,
                  metricName: String(metricDef?.name || c.metricName || '').trim(),
                  operator: validOperators.has(c.operator) ? c.operator : 'GTE',
                  value: val,
                };
              })
              .filter((c: AssistantRuleCondition) => c.metricId !== '')
          : [];
        return {
          id: String(g.id || `cg_${Date.now()}_${gIdx}`),
          logic,
          conditions,
        };
      })
      .filter((g) => g.conditions.length > 0);
  };

  const sanitizeTiers = (rawTiers: unknown): AssistantObjectiveTier[] => {
    if (!Array.isArray(rawTiers)) return [];
    return rawTiers
      .filter((t) => t && typeof t === 'object')
      .map((t: any, idx: number) => ({
        id: String(t.id || `tier_${Date.now()}_${idx}`),
        targetValue:
          t.targetValue !== undefined &&
          t.targetValue !== null &&
          Number.isFinite(Number(t.targetValue))
            ? Math.max(0.1, Number(t.targetValue))
            : 1,
        rewardText: String(t.rewardText ?? '').trim(),
      }))
      .sort((a, b) => a.targetValue - b.targetValue);
  };

  const randomTemplates: AssistantRandomTemplate[] =
    rawSettings.randomTemplates === undefined
      ? (JSON.parse(JSON.stringify(DEFAULT_ASSISTANT_TEMPLATES)) as AssistantRandomTemplate[])
      : Array.isArray(rawSettings.randomTemplates)
      ? rawSettings.randomTemplates
          .filter((t) => t && typeof t === 'object')
          .map((t: any, idx: number) => {
            const targetType: AssistantTargetType =
              t.targetType === 'GROUP' ? 'GROUP' : 'INDIVIDUAL';
            const groupTemplateKind:
              | 'NONE'
              | 'SAME_NATIONALITY'
              | 'SAME_PREVIOUS_CLUB' =
              t.groupTemplateKind === 'SAME_NATIONALITY' ||
              t.groupTemplateKind === 'SAME_PREVIOUS_CLUB'
                ? t.groupTemplateKind
                : 'NONE';
            const ruleMode: AssistantRuleMode =
              t.ruleMode === 'QUALIFYING_MATCH' ? 'QUALIFYING_MATCH' : 'ACCUMULATION';
            const accId = String(t.accumulationMetricId ?? '').trim();
            const accDef = metricCatalog.find((m) => m.id === accId);
            const tiers = sanitizeTiers(t.tiers);
            return {
              id: String(t.id || `tpl_${Date.now()}_${idx}`),
              name: String(t.name ?? '').trim(),
              targetType,
              groupTemplateKind: targetType === 'GROUP' ? groupTemplateKind : 'NONE',
              minGroupMembers:
                targetType === 'GROUP' &&
                t.minGroupMembers !== null &&
                t.minGroupMembers !== undefined &&
                Number.isFinite(Number(t.minGroupMembers))
                  ? Math.max(2, Math.floor(Number(t.minGroupMembers)))
                  : null,
              ruleMode,
              accumulationMetricId:
                ruleMode === 'ACCUMULATION'
                  ? accId || metricCatalog[0]?.id || 'metric_goals'
                  : '',
              accumulationMetricName:
                ruleMode === 'ACCUMULATION'
                  ? String(accDef?.name || t.accumulationMetricName || '').trim()
                  : '',
              conditionGroups:
                ruleMode === 'QUALIFYING_MATCH'
                  ? sanitizeConditionGroups(t.conditionGroups)
                  : [],
              minQualifyingMembersPerMatch:
                targetType === 'GROUP' &&
                ruleMode === 'QUALIFYING_MATCH' &&
                t.minQualifyingMembersPerMatch !== null &&
                t.minQualifyingMembersPerMatch !== undefined &&
                Number.isFinite(Number(t.minQualifyingMembersPerMatch))
                  ? Math.max(1, Math.floor(Number(t.minQualifyingMembersPerMatch)))
                  : null,
              tiers:
                tiers.length > 0
                  ? tiers
                  : [{ id: `tier_${Date.now()}_0`, targetValue: 1, rewardText: '' }],
              penaltyText: String(t.penaltyText ?? '').trim(),
              notes: String(t.notes ?? '').trim(),
            };
          })
          .filter((t) => t.name !== '')
      : [];

  const settings: AssistantObjectivesSettings = {
    maxActiveObjectives,
    onePlayerOneActiveObjective,
    tierRewardMode,
    metricCatalog,
    sponsors,
    randomSponsorSource,
    sponsorWordBank,
    randomTemplates,
  };

  const validDeadlines = new Set<OwnerObjectiveDeadlineType>([
    'NONE',
    'END_OF_SEASON',
    'SEASON_RANGE',
    'SPECIFIC_DATE',
  ]);
  const validStatuses = new Set<OwnerObjectiveStatus>([
    'ACTIVE',
    'SUCCEEDED',
    'FAILED',
    'CANCELLED',
  ]);
  const validPosGroups = new Set<AssistantPositionGroupCode>([
    'GK',
    'DF',
    'MF',
    'FW',
  ]);
  const validGraduateFilters = new Set<AssistantAcademyGraduateFilter>([
    'ANY',
    'ONLY_GRADUATE',
    'NON_GRADUATE',
  ]);

  const objectives: AssistantObjective[] = Array.isArray(raw.objectives)
    ? raw.objectives
        .filter((o) => o && typeof o === 'object')
        .map((o: any, idx: number) => {
          const deadlineType: OwnerObjectiveDeadlineType = validDeadlines.has(
            o.deadlineType
          )
            ? o.deadlineType
            : 'NONE';
          const status: OwnerObjectiveStatus = validStatuses.has(o.status)
            ? o.status
            : 'ACTIVE';
          const targetType: AssistantTargetType =
            o.targetType === 'GROUP' ? 'GROUP' : 'INDIVIDUAL';
          const ruleMode: AssistantRuleMode =
            o.ruleMode === 'QUALIFYING_MATCH' ? 'QUALIFYING_MATCH' : 'ACCUMULATION';
          const accId = String(o.accumulationMetricId ?? '').trim();
          const accDef = metricCatalog.find((m) => m.id === accId);

          const groupCriteria: AssistantGroupCriteria | null =
            targetType === 'GROUP' && o.groupCriteria && typeof o.groupCriteria === 'object'
              ? {
                  nationality: String(o.groupCriteria.nationality ?? '').trim(),
                  previousClub: String(o.groupCriteria.previousClub ?? '').trim(),
                  categories: Array.isArray(o.groupCriteria.categories)
                    ? o.groupCriteria.categories.filter(
                        (c: any) => c === 'FIRST_TEAM' || c === 'U21'
                      )
                    : [],
                  positionGroups: Array.isArray(o.groupCriteria.positionGroups)
                    ? o.groupCriteria.positionGroups.filter((pg: any) =>
                        validPosGroups.has(pg)
                      )
                    : [],
                  specificPositions: Array.isArray(o.groupCriteria.specificPositions)
                    ? (o.groupCriteria.specificPositions
                        .map((sp: any) => String(sp || '').trim())
                        .filter(Boolean) as PlayerPosition[])
                    : [],
                  statuses: Array.isArray(o.groupCriteria.statuses)
                    ? o.groupCriteria.statuses.filter(
                        (st: any) =>
                          st === 'HGC' ||
                          st === 'HGN' ||
                          st === 'EU' ||
                          st === 'NON_EU'
                      )
                    : [],
                  academyGraduateFilter: validGraduateFilters.has(
                    o.groupCriteria.academyGraduateFilter
                  )
                    ? o.groupCriteria.academyGraduateFilter
                    : 'ANY',
                  minAge:
                    o.groupCriteria.minAge !== null &&
                    o.groupCriteria.minAge !== undefined &&
                    String(o.groupCriteria.minAge).trim() !== '' &&
                    Number.isFinite(Number(o.groupCriteria.minAge))
                      ? Math.max(10, Math.floor(Number(o.groupCriteria.minAge)))
                      : null,
                  maxAge:
                    o.groupCriteria.maxAge !== null &&
                    o.groupCriteria.maxAge !== undefined &&
                    String(o.groupCriteria.maxAge).trim() !== '' &&
                    Number.isFinite(Number(o.groupCriteria.maxAge))
                      ? Math.max(10, Math.floor(Number(o.groupCriteria.maxAge)))
                      : null,
                  ageSeasonId: String(o.groupCriteria.ageSeasonId ?? '').trim(),
                }
              : null;

          const groupMembers: AssistantGroupMember[] =
            targetType === 'GROUP' && Array.isArray(o.groupMembers)
              ? o.groupMembers
                  .filter((m: any) => m && typeof m === 'object' && m.playerId)
                  .map((m: any) => ({
                    playerId: String(m.playerId),
                    playerName: String(m.playerName ?? '').trim(),
                    playerPosition: (m.playerPosition || 'CM') as PlayerPosition,
                    addedManually: Boolean(m.addedManually),
                  }))
              : [];

          const tiers = sanitizeTiers(o.tiers);
          const objTierMode: AssistantRewardTierMode =
            o.tierRewardMode === 'STACKING' ? 'STACKING' : 'HIGHEST_ONLY';
          const applyScope: AssistantApplyScope =
            targetType === 'GROUP' && o.applyScope === 'GROUP_WHOLE'
              ? 'GROUP_WHOLE'
              : 'PER_MEMBER';

          const minMemberContributionForReward =
            targetType === 'GROUP' &&
            o.minMemberContributionForReward !== null &&
            o.minMemberContributionForReward !== undefined &&
            String(o.minMemberContributionForReward).trim() !== '' &&
            Number.isFinite(Number(o.minMemberContributionForReward))
              ? Math.max(0, Number(o.minMemberContributionForReward))
              : null;

          const rewardClaims: AssistantRewardClaimItem[] = Array.isArray(
            o.rewardClaims
          )
            ? o.rewardClaims
                .filter((rc: any) => rc && typeof rc === 'object')
                .map((rc: any, rIdx: number) => ({
                  id: String(rc.id || `claim_${Date.now()}_${idx}_${rIdx}`),
                  tierId: String(rc.tierId ?? ''),
                  tierTargetValue: Number.isFinite(Number(rc.tierTargetValue))
                    ? Number(rc.tierTargetValue)
                    : 0,
                  playerId: rc.playerId ? String(rc.playerId) : null,
                  playerName: String(rc.playerName ?? '').trim(),
                  text: String(rc.text ?? '').trim(),
                  isClaimed: Boolean(rc.isClaimed),
                  claimedAt:
                    rc.isClaimed && rc.claimedAt ? String(rc.claimedAt) : null,
                }))
                .filter((rc: AssistantRewardClaimItem) => rc.text !== '')
            : [];

          const penaltyApplications: AssistantPenaltyApplicationItem[] =
            Array.isArray(o.penaltyApplications)
              ? o.penaltyApplications
                  .filter((pa: any) => pa && typeof pa === 'object')
                  .map((pa: any, pIdx: number) => ({
                    id: String(pa.id || `pen_${Date.now()}_${idx}_${pIdx}`),
                    playerId: pa.playerId ? String(pa.playerId) : null,
                    playerName: String(pa.playerName ?? '').trim(),
                    text: String(pa.text ?? '').trim(),
                    isApplied: Boolean(pa.isApplied),
                    appliedAt:
                      pa.isApplied && pa.appliedAt ? String(pa.appliedAt) : null,
                  }))
                  .filter((pa: AssistantPenaltyApplicationItem) => pa.text !== '')
              : [];

          return {
            id: String(o.id || `aobj_${Date.now()}_${idx}`),
            title: String(o.title ?? '').trim(),
            sponsorName: String(o.sponsorName ?? '').trim(),
            source: (o.source === 'RANDOM' ? 'RANDOM' : 'MANUAL') as AssistantObjectiveSource,
            templateId: o.templateId ? String(o.templateId) : null,
            startDate: String(o.startDate ?? '').trim(),
            deadlineType,
            deadlineSeasonYear:
              deadlineType === 'END_OF_SEASON'
                ? String(o.deadlineSeasonYear ?? '').trim()
                : '',
            deadlineSeasonStart:
              deadlineType === 'SEASON_RANGE'
                ? String(o.deadlineSeasonStart ?? '').trim()
                : '',
            deadlineSeasonEnd:
              deadlineType === 'SEASON_RANGE'
                ? String(o.deadlineSeasonEnd ?? '').trim()
                : '',
            deadlineDate:
              deadlineType === 'SPECIFIC_DATE'
                ? String(o.deadlineDate ?? '').trim()
                : '',
            notes: String(o.notes ?? '').trim(),
            targetType,
            playerId:
              targetType === 'INDIVIDUAL' && o.playerId
                ? String(o.playerId)
                : null,
            playerName:
              targetType === 'INDIVIDUAL' ? String(o.playerName ?? '').trim() : '',
            playerPosition:
              targetType === 'INDIVIDUAL'
                ? ((o.playerPosition || '') as PlayerPosition | '')
                : '',
            groupLabel:
              targetType === 'GROUP' ? String(o.groupLabel ?? '').trim() : '',
            groupMemberMode: (
              targetType === 'GROUP' && o.groupMemberMode === 'CRITERIA'
                ? 'CRITERIA'
                : 'MANUAL'
            ) as AssistantGroupMemberMode,
            groupCriteria,
            groupMembers,
            ruleMode,
            accumulationMetricId:
              ruleMode === 'ACCUMULATION'
                ? accId || metricCatalog[0]?.id || 'metric_goals'
                : '',
            accumulationMetricName:
              ruleMode === 'ACCUMULATION'
                ? String(accDef?.name || o.accumulationMetricName || '').trim()
                : '',
            conditionGroups:
              ruleMode === 'QUALIFYING_MATCH'
                ? sanitizeConditionGroups(o.conditionGroups)
                : [],
            minQualifyingMembersPerMatch:
              targetType === 'GROUP' &&
              ruleMode === 'QUALIFYING_MATCH' &&
              o.minQualifyingMembersPerMatch !== null &&
              o.minQualifyingMembersPerMatch !== undefined &&
              Number.isFinite(Number(o.minQualifyingMembersPerMatch))
                ? Math.max(1, Math.floor(Number(o.minQualifyingMembersPerMatch)))
                : null,
            tiers:
              tiers.length > 0
                ? tiers
                : [{ id: `tier_${Date.now()}_0`, targetValue: 1, rewardText: '' }],
            tierRewardMode: objTierMode,
            penaltyText: String(o.penaltyText ?? '').trim(),
            applyScope,
            minMemberContributionForReward,
            status,
            completedAt:
              status !== 'ACTIVE' && o.completedAt ? String(o.completedAt) : null,
            completedGameDate:
              status !== 'ACTIVE' ? String(o.completedGameDate ?? '').trim() : '',
            completedSeasonYear:
              status !== 'ACTIVE' ? String(o.completedSeasonYear ?? '').trim() : '',
            rewardClaims,
            penaltyApplications,
            isAutoGenerated: Boolean(o.isAutoGenerated),
            autoEventId: o.autoEventId ? String(o.autoEventId) : null,
            createdAt: String(o.createdAt || now),
            updatedAt: String(o.updatedAt || now),
          };
        })
        .filter((o) => o.title !== '')
    : [];

  const matches: AssistantMatchRecord[] = Array.isArray(raw.matches)
    ? raw.matches
        .filter((m) => m && typeof m === 'object')
        .map((m: any, mIdx: number) => {
          const playerRows: AssistantMatchPlayerRow[] = Array.isArray(
            m.playerRows
          )
            ? m.playerRows
                .filter((r: any) => r && typeof r === 'object' && r.playerId)
                .map((r: any) => {
                  const cleanMetrics: Record<string, number | boolean> = {};
                  if (r.metricValues && typeof r.metricValues === 'object') {
                    for (const [k, v] of Object.entries(r.metricValues)) {
                      if (typeof v === 'boolean') {
                        cleanMetrics[k] = v;
                      } else if (
                        v !== undefined &&
                        v !== null &&
                        String(v).trim() !== '' &&
                        Number.isFinite(Number(v))
                      ) {
                        cleanMetrics[k] = Math.max(0, Number(v));
                      }
                    }
                  }
                  return {
                    playerId: String(r.playerId),
                    playerName: String(r.playerName ?? '').trim(),
                    playerPosition: (r.playerPosition || 'CM') as PlayerPosition,
                    metricValues: cleanMetrics,
                  };
                })
            : [];

          return {
            id: String(m.id || `amatch_${Date.now()}_${mIdx}`),
            matchDate: String(m.matchDate ?? '').trim(),
            opponent: String(m.opponent ?? '').trim(),
            seasonYear: String(m.seasonYear ?? '').trim(),
            playerRows,
            createdAt: String(m.createdAt || now),
            updatedAt: String(m.updatedAt || now),
          };
        })
        .filter((m) => m.matchDate !== '')
    : [];

  const statusHistory: AssistantObjectiveStatusHistoryEntry[] = Array.isArray(
    raw.statusHistory
  )
    ? raw.statusHistory
        .filter((sh) => sh && typeof sh === 'object')
        .map((sh: any, idx: number) => ({
          id: String(sh.id || `ash_${Date.now()}_${idx}`),
          objectiveId: String(sh.objectiveId ?? '').trim(),
          objectiveTitle: String(sh.objectiveTitle ?? '').trim(),
          previousStatus: validStatuses.has(sh.previousStatus)
            ? sh.previousStatus
            : 'ACTIVE',
          newStatus: validStatuses.has(sh.newStatus) ? sh.newStatus : 'ACTIVE',
          gameDate: String(sh.gameDate ?? '').trim(),
          seasonYear: String(sh.seasonYear ?? '').trim(),
          createdAt: String(sh.createdAt || now),
        }))
    : [];

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    settings,
    objectives,
    matches,
    statusHistory,
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getAssistantObjectives(
  saveId: string
): Promise<AssistantObjectivesData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/assistantObjectives/data`;
  try {
    const docSnap = await getDoc(
      doc(db, 'saves', saveId, 'assistantObjectives', 'data')
    );
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<AssistantObjectivesData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeAssistantObjectivesData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAssistantObjectives(
  saveId: string,
  userId: string,
  data: Partial<AssistantObjectivesData>
): Promise<AssistantObjectivesData> {
  const sanitized = sanitizeAssistantObjectivesData(saveId, userId, data);
  const path = `saves/${saveId}/assistantObjectives/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'assistantObjectives', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// KLUB AFILIASI (Per Save, Lintas Musim)
// Disimpan di: saves/{saveId}/affiliateClubs/data
// ==========================================

export function sanitizeAffiliateClubsData(
  saveId: string,
  userId: string,
  raw: Partial<AffiliateClubsData>
): AffiliateClubsData {
  const now = new Date().toISOString();
  const rawSettings: Partial<AffiliateClubsSettings> = raw.settings || {};

  const parseNum = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || String(val).trim() === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const maxSlots = Math.max(
    1,
    Math.floor(parseNum(rawSettings.maxSlots, DEFAULT_AFFILIATE_CLUBS_SETTINGS.maxSlots))
  );
  const minOwnerTrustToPropose = Math.max(
    0,
    Math.round(
      parseNum(
        rawSettings.minOwnerTrustToPropose,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.minOwnerTrustToPropose
      )
    )
  );
  const relationshipMin = Math.round(
    parseNum(rawSettings.relationshipMin, DEFAULT_AFFILIATE_CLUBS_SETTINGS.relationshipMin)
  );
  const rawRelMax = Math.round(
    parseNum(rawSettings.relationshipMax, DEFAULT_AFFILIATE_CLUBS_SETTINGS.relationshipMax)
  );
  const relationshipMax = rawRelMax > relationshipMin ? rawRelMax : relationshipMin + 100;
  const defaultRelationship = clampRelationship(
    parseNum(rawSettings.defaultRelationship, DEFAULT_AFFILIATE_CLUBS_SETTINGS.defaultRelationship),
    relationshipMin,
    relationshipMax
  );
  const minRelationshipForActive = clampRelationship(
    parseNum(
      rawSettings.minRelationshipForActive,
      DEFAULT_AFFILIATE_CLUBS_SETTINGS.minRelationshipForActive
    ),
    relationshipMin,
    relationshipMax
  );
  const upgradeSuggestionThreshold = clampRelationship(
    parseNum(
      rawSettings.upgradeSuggestionThreshold,
      DEFAULT_AFFILIATE_CLUBS_SETTINGS.upgradeSuggestionThreshold
    ),
    relationshipMin,
    relationshipMax
  );
  const downgradeSuggestionThreshold = clampRelationship(
    parseNum(
      rawSettings.downgradeSuggestionThreshold,
      DEFAULT_AFFILIATE_CLUBS_SETTINGS.downgradeSuggestionThreshold
    ),
    relationshipMin,
    relationshipMax
  );

  const partnershipTypes: AffiliatePartnershipTypeItem[] =
    rawSettings.partnershipTypes === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_PARTNERSHIP_TYPES))
      : Array.isArray(rawSettings.partnershipTypes)
      ? rawSettings.partnershipTypes
          .filter((p) => p && typeof p === 'object')
          .map((p, idx) => ({
            id: String(p.id || `ptype_${Date.now()}_${idx}`),
            name: String(p.name ?? '').trim(),
          }))
          .filter((p) => p.name !== '')
      : [];

  const levelMap = new Map<number, AffiliateLevelConfig>();
  for (const defLvl of DEFAULT_AFFILIATE_LEVEL_CONFIGS) {
    levelMap.set(defLvl.level, { ...defLvl });
  }
  if (Array.isArray(rawSettings.levelConfigs)) {
    for (const lc of rawSettings.levelConfigs) {
      if (!lc || typeof lc !== 'object') continue;
      const lvl = Math.max(1, Math.min(5, Math.round(Number(lc.level) || 0)));
      if (lvl >= 1 && lvl <= 5) {
        const prev = levelMap.get(lvl)!;
        levelMap.set(lvl, {
          level: lvl,
          discountPercent: Math.max(
            0,
            Math.min(100, parseNum(lc.discountPercent, prev.discountPercent))
          ),
          loanQuotaPerSeason: Math.max(
            0,
            Math.floor(parseNum(lc.loanQuotaPerSeason, prev.loanQuotaPerSeason))
          ),
          scoutingAllowance: Math.max(
            0,
            Math.floor(parseNum(lc.scoutingAllowance, prev.scoutingAllowance))
          ),
        });
      }
    }
  }
  const levelConfigs = [1, 2, 3, 4, 5].map((l) => levelMap.get(l)!);

  const sanitizeClauseCatalog = (
    rawList: unknown,
    fallback: AffiliateCatalogClauseItem[],
    prefix: string
  ): AffiliateCatalogClauseItem[] => {
    if (rawList === undefined) {
      return JSON.parse(JSON.stringify(fallback));
    }
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((c) => c && typeof c === 'object')
      .map((c: any, idx: number) => ({
        id: String(c.id || `${prefix}_${Date.now()}_${idx}`),
        name: String(c.name ?? '').trim(),
      }))
      .filter((c) => c.name !== '');
  };

  const rightsCatalog = sanitizeClauseCatalog(
    rawSettings.rightsCatalog,
    DEFAULT_AFFILIATE_RIGHTS_CATALOG,
    'right'
  );
  const obligationsCatalog = sanitizeClauseCatalog(
    rawSettings.obligationsCatalog,
    DEFAULT_AFFILIATE_OBLIGATIONS_CATALOG,
    'obl'
  );

  const relationshipEvents: AffiliateRelationshipEventItem[] =
    rawSettings.relationshipEvents === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_RELATIONSHIP_EVENTS))
      : Array.isArray(rawSettings.relationshipEvents)
      ? rawSettings.relationshipEvents
          .filter((ev) => ev && typeof ev === 'object')
          .map((ev: any, idx: number) => ({
            id: String(ev.id || `rel_ev_${Date.now()}_${idx}`),
            name: String(ev.name ?? '').trim(),
            points: Math.round(parseNum(ev.points, 0)),
          }))
          .filter((ev) => ev.name !== '')
      : [];

  const rawBounds = rawSettings.randomOfferBounds || ({} as Partial<AffiliateRandomOfferBounds>);
  const minDur = Math.max(
    1,
    Math.floor(
      parseNum(
        rawBounds.minDurationSeasons,
        DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.minDurationSeasons
      )
    )
  );
  const maxDur = Math.max(
    minDur,
    Math.floor(
      parseNum(
        rawBounds.maxDurationSeasons,
        DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.maxDurationSeasons
      )
    )
  );
  const minFee = Math.max(
    0,
    Math.round(
      parseNum(rawBounds.minAnnualFee, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.minAnnualFee)
    )
  );
  const maxFee = Math.max(
    minFee,
    Math.round(
      parseNum(rawBounds.maxAnnualFee, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.maxAnnualFee)
    )
  );
  const minLvl = Math.max(
    1,
    Math.min(5, Math.round(parseNum(rawBounds.minLevel, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.minLevel)))
  );
  const maxLvl = Math.max(
    minLvl,
    Math.min(5, Math.round(parseNum(rawBounds.maxLevel, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.maxLevel)))
  );
  const minRightsCount = Math.max(
    0,
    Math.floor(
      parseNum(rawBounds.minRightsCount, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.minRightsCount)
    )
  );
  const maxRightsCount = Math.max(
    minRightsCount,
    Math.floor(
      parseNum(rawBounds.maxRightsCount, DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.maxRightsCount)
    )
  );
  const minObligationsCount = Math.max(
    0,
    Math.floor(
      parseNum(
        rawBounds.minObligationsCount,
        DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.minObligationsCount
      )
    )
  );
  const maxObligationsCount = Math.max(
    minObligationsCount,
    Math.floor(
      parseNum(
        rawBounds.maxObligationsCount,
        DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS.maxObligationsCount
      )
    )
  );

  const randomOfferBounds: AffiliateRandomOfferBounds = {
    minDurationSeasons: minDur,
    maxDurationSeasons: maxDur,
    minAnnualFee: minFee,
    maxAnnualFee: maxFee,
    minLevel: minLvl,
    maxLevel: maxLvl,
    minRightsCount,
    maxRightsCount,
    minObligationsCount,
    maxObligationsCount,
  };

  const rawFormula = rawSettings.legacyFormula || ({} as Partial<AffiliateLegacyFormulaSettings>);
  const legacyFormula: AffiliateLegacyFormulaSettings = {
    baseRelationship: Math.round(
      parseNum(rawFormula.baseRelationship, DEFAULT_AFFILIATE_LEGACY_FORMULA.baseRelationship)
    ),
    pointsPerSeason: Math.round(
      parseNum(rawFormula.pointsPerSeason, DEFAULT_AFFILIATE_LEGACY_FORMULA.pointsPerSeason)
    ),
    pointsPerTrophy: Math.round(
      parseNum(rawFormula.pointsPerTrophy, DEFAULT_AFFILIATE_LEGACY_FORMULA.pointsPerTrophy)
    ),
    impressionGoodBonus: Math.round(
      parseNum(
        rawFormula.impressionGoodBonus,
        DEFAULT_AFFILIATE_LEGACY_FORMULA.impressionGoodBonus
      )
    ),
    impressionNeutralBonus: Math.round(
      parseNum(
        rawFormula.impressionNeutralBonus,
        DEFAULT_AFFILIATE_LEGACY_FORMULA.impressionNeutralBonus
      )
    ),
    impressionBadPenalty: Math.round(
      parseNum(
        rawFormula.impressionBadPenalty,
        DEFAULT_AFFILIATE_LEGACY_FORMULA.impressionBadPenalty
      )
    ),
  };

  const allowManualApproval =
    rawSettings.allowManualApproval !== undefined
      ? Boolean(rawSettings.allowManualApproval)
      : DEFAULT_AFFILIATE_CLUBS_SETTINGS.allowManualApproval;

  const rawWeights = (rawSettings.approvalWeights || {}) as Partial<AffiliateApprovalWeights>;
  const approvalWeights: AffiliateApprovalWeights = {
    ownerTrust: Math.max(
      0,
      Math.min(100, Math.round(parseNum(rawWeights.ownerTrust, DEFAULT_AFFILIATE_APPROVAL_WEIGHTS.ownerTrust)))
    ),
    ownerTrackRecord: Math.max(
      0,
      Math.min(100, Math.round(parseNum(rawWeights.ownerTrackRecord, DEFAULT_AFFILIATE_APPROVAL_WEIGHTS.ownerTrackRecord)))
    ),
    clubRelationship: Math.max(
      0,
      Math.min(100, Math.round(parseNum(rawWeights.clubRelationship, DEFAULT_AFFILIATE_APPROVAL_WEIGHTS.clubRelationship)))
    ),
    annualFee: Math.max(
      0,
      Math.min(100, Math.round(parseNum(rawWeights.annualFee, DEFAULT_AFFILIATE_APPROVAL_WEIGHTS.annualFee)))
    ),
    activeAffiliates: Math.max(
      0,
      Math.min(100, Math.round(parseNum(rawWeights.activeAffiliates, DEFAULT_AFFILIATE_APPROVAL_WEIGHTS.activeAffiliates)))
    ),
  };

  const approvalFeeLightThreshold = Math.max(
    0,
    Math.round(
      parseNum(
        rawSettings.approvalFeeLightThreshold,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.approvalFeeLightThreshold
      )
    )
  );
  const approvalFeeHeavyThreshold = Math.max(
    approvalFeeLightThreshold,
    Math.round(
      parseNum(
        rawSettings.approvalFeeHeavyThreshold,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.approvalFeeHeavyThreshold
      )
    )
  );
  const approvalDirectMinScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        parseNum(
          rawSettings.approvalDirectMinScore,
          DEFAULT_AFFILIATE_CLUBS_SETTINGS.approvalDirectMinScore
        )
      )
    )
  );
  const approvalLotteryMinScore = Math.max(
    0,
    Math.min(
      approvalDirectMinScore,
      Math.round(
        parseNum(
          rawSettings.approvalLotteryMinScore,
          DEFAULT_AFFILIATE_CLUBS_SETTINGS.approvalLotteryMinScore
        )
      )
    )
  );

  const validUncertaintyLevels = new Set<AffiliateUncertaintyLevel>([
    'LOW',
    'MEDIUM',
    'HIGH',
  ]);
  const uncertaintyLevel: AffiliateUncertaintyLevel = validUncertaintyLevels.has(
    rawSettings.uncertaintyLevel as AffiliateUncertaintyLevel
  )
    ? (rawSettings.uncertaintyLevel as AffiliateUncertaintyLevel)
    : DEFAULT_AFFILIATE_CLUBS_SETTINGS.uncertaintyLevel;

  const sanitizeBandRow = (
    rawRow: unknown,
    fallback: AffiliateProbabilityBandRow
  ): AffiliateProbabilityBandRow => {
    const r = (rawRow && typeof rawRow === 'object' ? rawRow : {}) as Partial<AffiliateProbabilityBandRow>;
    return {
      approved: Math.max(0, Math.min(100, Math.round(parseNum(r.approved, fallback.approved)))),
      approvedWithConditions: Math.max(
        0,
        Math.min(100, Math.round(parseNum(r.approvedWithConditions, fallback.approvedWithConditions)))
      ),
      deferred: Math.max(0, Math.min(100, Math.round(parseNum(r.deferred, fallback.deferred)))),
      rejected: Math.max(0, Math.min(100, Math.round(parseNum(r.rejected, fallback.rejected)))),
    };
  };

  const sanitizeProbTable = (
    rawTable: unknown,
    fallback: AffiliateUncertaintyProbabilityTable
  ): AffiliateUncertaintyProbabilityTable => {
    const t = (rawTable && typeof rawTable === 'object' ? rawTable : {}) as Partial<AffiliateUncertaintyProbabilityTable>;
    return {
      high: sanitizeBandRow(t.high, fallback.high),
      mid: sanitizeBandRow(t.mid, fallback.mid),
      low: sanitizeBandRow(t.low, fallback.low),
    };
  };

  const rawProbTables = (
    rawSettings.approvalProbabilityTables &&
    typeof rawSettings.approvalProbabilityTables === 'object'
      ? rawSettings.approvalProbabilityTables
      : {}
  ) as Partial<AffiliateApprovalProbabilityTables>;

  const approvalProbabilityTables: AffiliateApprovalProbabilityTables = {
    LOW: sanitizeProbTable(rawProbTables.LOW, DEFAULT_AFFILIATE_PROBABILITY_TABLES.LOW),
    MEDIUM: sanitizeProbTable(rawProbTables.MEDIUM, DEFAULT_AFFILIATE_PROBABILITY_TABLES.MEDIUM),
    HIGH: sanitizeProbTable(rawProbTables.HIGH, DEFAULT_AFFILIATE_PROBABILITY_TABLES.HIGH),
  };

  const validEffectTypes = new Set<AffiliateApprovalConditionEffectType>([
    'PROBATION_ONE_SEASON',
    'LOAN_QUOTA_MINUS_1',
    'ANNUAL_FEE_PLUS_20_PCT',
    'MIN_RELATIONSHIP_PLUS_10',
    'SEASON_REPORT_REQUIRED',
    'MAX_ONE_YOUTH_LOAN',
    'CUSTOM',
  ]);
  let approvalConditionsCatalog: AffiliateApprovalConditionItem[] =
    rawSettings.approvalConditionsCatalog === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_APPROVAL_CONDITIONS))
      : Array.isArray(rawSettings.approvalConditionsCatalog)
      ? rawSettings.approvalConditionsCatalog
          .filter((c) => c && typeof c === 'object')
          .map((c: any, idx: number) => ({
            id: String(c.id || `cond_${Date.now()}_${idx}`),
            name: String(c.name ?? '').trim(),
            effectType: validEffectTypes.has(c.effectType) ? c.effectType : 'CUSTOM',
          }))
          .filter((c) => c.name !== '')
      : [];

  // Upgrade saves from earlier version (before uncertaintyLevel existed) with the 2 new default conditions
  if (
    rawSettings.uncertaintyLevel === undefined &&
    Array.isArray(rawSettings.approvalConditionsCatalog)
  ) {
    const existingIds = new Set(approvalConditionsCatalog.map((c) => c.id));
    for (const defCond of DEFAULT_AFFILIATE_APPROVAL_CONDITIONS) {
      if (
        (defCond.id === 'cond_season_report' || defCond.id === 'cond_max_youth_loan') &&
        !existingIds.has(defCond.id)
      ) {
        approvalConditionsCatalog = [...approvalConditionsCatalog, { ...defCond }];
      }
    }
  }

  const rawReasonBank = (
    rawSettings.approvalReasonBank && typeof rawSettings.approvalReasonBank === 'object'
      ? rawSettings.approvalReasonBank
      : {}
  ) as Partial<AffiliateApprovalReasonBank>;

  const sanitizeReasonList = (rawList: unknown, fallback: string[]): string[] => {
    if (rawList === undefined) return [...fallback];
    if (!Array.isArray(rawList)) return [...fallback];
    return rawList.map((s) => String(s ?? '').trim()).filter(Boolean);
  };

  const approvalReasonBank: AffiliateApprovalReasonBank = {
    positive: sanitizeReasonList(rawReasonBank.positive, DEFAULT_AFFILIATE_REASON_BANK.positive),
    neutral: sanitizeReasonList(rawReasonBank.neutral, DEFAULT_AFFILIATE_REASON_BANK.neutral),
    negative: sanitizeReasonList(rawReasonBank.negative, DEFAULT_AFFILIATE_REASON_BANK.negative),
  };

  const legacyCooldown = Math.max(
    0,
    Math.floor(
      parseNum(
        rawSettings.reapplyCooldownMonths,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.reapplyCooldownMinMonths
      )
    )
  );
  const reapplyCooldownMinMonths = Math.max(
    0,
    Math.floor(
      parseNum(
        rawSettings.reapplyCooldownMinMonths,
        rawSettings.reapplyCooldownMonths !== undefined
          ? legacyCooldown
          : DEFAULT_AFFILIATE_CLUBS_SETTINGS.reapplyCooldownMinMonths
      )
    )
  );
  const reapplyCooldownMaxMonths = Math.max(
    reapplyCooldownMinMonths,
    Math.floor(
      parseNum(
        rawSettings.reapplyCooldownMaxMonths,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.reapplyCooldownMaxMonths
      )
    )
  );
  const reapplyCooldownMonths = reapplyCooldownMinMonths;

  const reapplyTrustGainRequired = Math.max(
    0,
    Math.round(
      parseNum(
        rawSettings.reapplyTrustGainRequired,
        DEFAULT_AFFILIATE_CLUBS_SETTINGS.reapplyTrustGainRequired
      )
    )
  );

  const settings: AffiliateClubsSettings = {
    maxSlots,
    minOwnerTrustToPropose,
    minRelationshipForActive,
    relationshipMin,
    relationshipMax,
    defaultRelationship,
    upgradeSuggestionThreshold,
    downgradeSuggestionThreshold,
    partnershipTypes:
      partnershipTypes.length > 0
        ? partnershipTypes
        : JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_PARTNERSHIP_TYPES)),
    levelConfigs,
    rightsCatalog,
    obligationsCatalog,
    relationshipEvents,
    randomOfferBounds,
    legacyFormula,
    allowManualApproval,
    uncertaintyLevel,
    approvalWeights,
    approvalFeeLightThreshold,
    approvalFeeHeavyThreshold,
    approvalDirectMinScore,
    approvalLotteryMinScore,
    approvalProbabilityTables,
    approvalConditionsCatalog,
    approvalReasonBank,
    reapplyCooldownMonths,
    reapplyCooldownMinMonths,
    reapplyCooldownMaxMonths,
    reapplyTrustGainRequired,
  };

  const validApprovals = new Set<AffiliateOwnerApproval>(['PENDING', 'APPROVED', 'REJECTED']);
  const validSources = new Set<AffiliateSource>(['MANUAL', 'RANDOM_OFFER', 'OTHER_SAVE']);
  const validTxTypes = new Set<AffiliateTransactionType>([
    'LOAN_OUT',
    'LOAN_IN',
    'SELL_TO_AFFILIATE',
    'BUY_FROM_AFFILIATE',
  ]);
  const validImpressions = new Set<AffiliateLegacyImpression>(['GOOD', 'NEUTRAL', 'BAD']);

  const sanitizeClauses = (rawList: unknown, prefix: string): AffiliateClauseAttachment[] => {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((c) => c && typeof c === 'object')
      .map((c: any, idx: number) => ({
        id: String(c.id || `${prefix}_${Date.now()}_${idx}`),
        catalogId: String(c.catalogId ?? '').trim(),
        name: String(c.name ?? '').trim(),
        value: String(c.value ?? '').trim(),
        notes: String(c.notes ?? '').trim(),
      }))
      .filter((c) => c.name !== '');
  };

  const affiliates: AffiliateClubEntry[] = Array.isArray(raw.affiliates)
    ? raw.affiliates
        .filter((a) => a && typeof a === 'object')
        .map((a: any, idx: number) => {
          const source: AffiliateSource = validSources.has(a.source) ? a.source : 'MANUAL';
          const ownerApproval: AffiliateOwnerApproval = validApprovals.has(a.ownerApproval)
            ? a.ownerApproval
            : 'PENDING';
          const relationship = clampRelationship(
            parseNum(a.relationship, defaultRelationship),
            relationshipMin,
            relationshipMax
          );
          const appliedConditions: AffiliateApprovalConditionItem[] = Array.isArray(
            a.appliedConditions
          )
            ? a.appliedConditions
                .filter((c: any) => c && typeof c === 'object')
                .map((c: any, cIdx: number) => ({
                  id: String(c.id || `ac_${Date.now()}_${idx}_${cIdx}`),
                  name: String(c.name ?? '').trim(),
                  effectType: validEffectTypes.has(c.effectType)
                    ? c.effectType
                    : 'CUSTOM',
                }))
                .filter((c: AffiliateApprovalConditionItem) => c.name !== '')
            : [];

          const isEnded = a.status === 'ENDED';
          const effectiveMinRel = getEffectiveMinRelationship(
            { appliedConditions },
            settings
          );
          const status = resolveAffiliateStatus({
            ownerApproval,
            relationship,
            minRelationshipForActive: effectiveMinRel,
            isEnded,
            source,
          });
          const periodMode: AffiliatePeriodMode = a.periodMode === 'SEASONS' ? 'SEASONS' : 'DATES';
          const level = Math.max(1, Math.min(5, Math.round(parseNum(a.level, 1))));
          const pTypeId = String(a.partnershipTypeId ?? '').trim();
          const pTypeMatch = settings.partnershipTypes.find((pt) => pt.id === pTypeId);

          return {
            id: String(a.id || `aff_${Date.now()}_${idx}`),
            clubName: String(a.clubName ?? '').trim(),
            league: String(a.league ?? '').trim(),
            country: String(a.country ?? '').trim(),
            source,
            sourceSaveId: a.sourceSaveId ? String(a.sourceSaveId) : null,
            sourceSaveName: String(a.sourceSaveName ?? '').trim(),
            legacySeasonsManaged:
              source === 'OTHER_SAVE' &&
              a.legacySeasonsManaged !== null &&
              a.legacySeasonsManaged !== undefined &&
              String(a.legacySeasonsManaged).trim() !== ''
                ? Math.max(0, Math.floor(Number(a.legacySeasonsManaged) || 0))
                : null,
            legacyTrophies:
              source === 'OTHER_SAVE' &&
              a.legacyTrophies !== null &&
              a.legacyTrophies !== undefined &&
              String(a.legacyTrophies).trim() !== ''
                ? Math.max(0, Math.floor(Number(a.legacyTrophies) || 0))
                : null,
            legacyImpression:
              source === 'OTHER_SAVE' && validImpressions.has(a.legacyImpression)
                ? a.legacyImpression
                : null,
            partnershipTypeId: pTypeMatch?.id || pTypeId || settings.partnershipTypes[0].id,
            partnershipTypeName:
              pTypeMatch?.name ||
              String(a.partnershipTypeName ?? '').trim() ||
              settings.partnershipTypes[0].name,
            ownerApproval,
            status,
            periodMode,
            startDate: String(a.startDate ?? '').trim(),
            endDate: String(a.endDate ?? '').trim(),
            durationSeasons:
              a.durationSeasons !== null &&
              a.durationSeasons !== undefined &&
              String(a.durationSeasons).trim() !== '' &&
              Number.isFinite(Number(a.durationSeasons))
                ? Math.max(1, Math.floor(Number(a.durationSeasons)))
                : null,
            startSeasonYear: String(a.startSeasonYear ?? '').trim(),
            legacySeasons: Array.isArray(a.legacySeasons)
              ? a.legacySeasons
                  .filter((r: any) => r && typeof r === 'object')
                  .map((r: any, rIdx: number) => ({
                    id: String(r.id || `lrow_${Date.now()}_${idx}_${rIdx}`),
                    seasonName: String(r.seasonName ?? '').trim(),
                    startDate: String(r.startDate ?? '').trim(),
                    endDate: String(r.endDate ?? '').trim(),
                  }))
              : [],
            annualFee: Math.max(0, Math.round(parseNum(a.annualFee, 0))),
            level,
            overrideDiscountPercent:
              a.overrideDiscountPercent !== null &&
              a.overrideDiscountPercent !== undefined &&
              String(a.overrideDiscountPercent).trim() !== '' &&
              Number.isFinite(Number(a.overrideDiscountPercent))
                ? Math.max(0, Math.min(100, Number(a.overrideDiscountPercent)))
                : null,
            overrideLoanQuota:
              a.overrideLoanQuota !== null &&
              a.overrideLoanQuota !== undefined &&
              String(a.overrideLoanQuota).trim() !== '' &&
              Number.isFinite(Number(a.overrideLoanQuota))
                ? Math.max(0, Math.floor(Number(a.overrideLoanQuota)))
                : null,
            overrideScoutingAllowance:
              a.overrideScoutingAllowance !== null &&
              a.overrideScoutingAllowance !== undefined &&
              String(a.overrideScoutingAllowance).trim() !== '' &&
              Number.isFinite(Number(a.overrideScoutingAllowance))
                ? Math.max(0, Math.floor(Number(a.overrideScoutingAllowance)))
                : null,
            relationship,
            rights: sanitizeClauses(a.rights, 'r'),
            obligations: sanitizeClauses(a.obligations, 'o'),
            notes: String(a.notes ?? '').trim(),
            dismissedSuggestionForLevel:
              a.dismissedSuggestionForLevel !== null &&
              a.dismissedSuggestionForLevel !== undefined &&
              Number.isFinite(Number(a.dismissedSuggestionForLevel))
                ? Math.round(Number(a.dismissedSuggestionForLevel))
                : null,
            endedAt: status === 'ENDED' && a.endedAt ? String(a.endedAt) : null,
            endedGameDate: status === 'ENDED' ? String(a.endedGameDate ?? '').trim() : '',
            submissionNumber: Math.max(1, Math.floor(parseNum(a.submissionNumber, 1))),
            currentSubmissionEvaluated:
              a.currentSubmissionEvaluated !== undefined
                ? Boolean(a.currentSubmissionEvaluated)
                : ownerApproval !== 'PENDING',
            isDeferred: Boolean(a.isDeferred) && ownerApproval === 'PENDING',
            deferredStartedDate:
              Boolean(a.isDeferred) && ownerApproval === 'PENDING'
                ? String(a.deferredStartedDate ?? '').trim()
                : '',
            deferredResolveDate:
              Boolean(a.isDeferred) && ownerApproval === 'PENDING'
                ? String(a.deferredResolveDate ?? '').trim()
                : '',
            appliedConditions,
            rejectedGameDate: String(a.rejectedGameDate ?? '').trim(),
            rejectedCooldownEndDate: String(a.rejectedCooldownEndDate ?? '').trim(),
            rejectedOwnerTrust:
              a.rejectedOwnerTrust !== null &&
              a.rejectedOwnerTrust !== undefined &&
              String(a.rejectedOwnerTrust).trim() !== '' &&
              Number.isFinite(Number(a.rejectedOwnerTrust))
                ? Math.round(Number(a.rejectedOwnerTrust))
                : null,
            lastApprovalRecordId: a.lastApprovalRecordId
              ? String(a.lastApprovalRecordId)
              : null,
            lastApprovalOutcome:
              a.lastApprovalOutcome === 'APPROVED' ||
              a.lastApprovalOutcome === 'APPROVED_WITH_CONDITIONS' ||
              a.lastApprovalOutcome === 'DEFERRED' ||
              a.lastApprovalOutcome === 'REJECTED'
                ? a.lastApprovalOutcome
                : null,
            lastApprovalReason: String(a.lastApprovalReason ?? '').trim(),
            createdAt: String(a.createdAt || now),
            updatedAt: String(a.updatedAt || now),
          };
        })
        .filter((a) => a.clubName !== '')
    : [];

  const validStatuses = new Set<AffiliateStatus>([
    'ACTIVE',
    'PENDING_APPROVAL',
    'UNAVAILABLE',
    'SUSPENDED',
    'ENDED',
  ]);

  const relationshipHistory: AffiliateRelationshipHistoryEntry[] = Array.isArray(
    raw.relationshipHistory
  )
    ? raw.relationshipHistory
        .filter((h) => h && typeof h === 'object')
        .map((h: any, idx: number) => ({
          id: String(h.id || `relh_${Date.now()}_${idx}`),
          affiliateId: String(h.affiliateId ?? '').trim(),
          clubName: String(h.clubName ?? '').trim(),
          eventId: h.eventId ? String(h.eventId) : null,
          eventName: String(h.eventName ?? '').trim(),
          reason: String(h.reason ?? '').trim(),
          delta: Math.round(parseNum(h.delta, 0)),
          previousValue: Math.round(parseNum(h.previousValue, defaultRelationship)),
          newValue: Math.round(parseNum(h.newValue, defaultRelationship)),
          previousStatus: validStatuses.has(h.previousStatus) ? h.previousStatus : 'ACTIVE',
          newStatus: validStatuses.has(h.newStatus) ? h.newStatus : 'ACTIVE',
          gameDate: String(h.gameDate ?? '').trim(),
          seasonYear: String(h.seasonYear ?? '').trim(),
          createdAt: String(h.createdAt || now),
        }))
        .filter((h) => h.affiliateId !== '')
    : [];

  const transactions: AffiliateTransaction[] = Array.isArray(raw.transactions)
    ? raw.transactions
        .filter((t) => t && typeof t === 'object')
        .map((t: any, idx: number) => {
          const type: AffiliateTransactionType = validTxTypes.has(t.type)
            ? t.type
            : 'LOAN_OUT';
          const parseOptNum = (v: unknown): number | null =>
            v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v))
              ? Number(v)
              : null;
          return {
            id: String(t.id || `afftx_${Date.now()}_${idx}`),
            affiliateId: String(t.affiliateId ?? '').trim(),
            clubName: String(t.clubName ?? '').trim(),
            type,
            playerId: t.playerId ? String(t.playerId) : null,
            playerName: String(t.playerName ?? '').trim(),
            playerPosition: (t.playerPosition || '') as PlayerPosition | '',
            date: String(t.date ?? '').trim(),
            seasonYear: String(t.seasonYear ?? '').trim(),
            amount: Math.max(0, Math.round(parseNum(t.amount, 0))),
            normalPrice: type === 'BUY_FROM_AFFILIATE' ? parseOptNum(t.normalPrice) : null,
            discountPercentApplied:
              type === 'BUY_FROM_AFFILIATE' ? parseOptNum(t.discountPercentApplied) : null,
            finalPrice: type === 'BUY_FROM_AFFILIATE' ? parseOptNum(t.finalPrice) : null,
            discountSaved: type === 'BUY_FROM_AFFILIATE' ? parseOptNum(t.discountSaved) : null,
            salaryContributionPercent:
              type === 'LOAN_OUT' || type === 'LOAN_IN'
                ? parseOptNum(t.salaryContributionPercent)
                : null,
            minutesGuarantee:
              type === 'LOAN_OUT' || type === 'LOAN_IN'
                ? String(t.minutesGuarantee ?? '').trim()
                : '',
            isLoanActive:
              type === 'LOAN_OUT' || type === 'LOAN_IN'
                ? t.isLoanActive !== undefined
                  ? Boolean(t.isLoanActive)
                  : true
                : false,
            sellOnPercent: type === 'SELL_TO_AFFILIATE' ? parseOptNum(t.sellOnPercent) : null,
            buybackPrice: type === 'SELL_TO_AFFILIATE' ? parseOptNum(t.buybackPrice) : null,
            projectedResalePrice:
              type === 'SELL_TO_AFFILIATE' ? parseOptNum(t.projectedResalePrice) : null,
            executedInGame: Boolean(t.executedInGame),
            notes: String(t.notes ?? '').trim(),
            createdAt: String(t.createdAt || now),
            updatedAt: String(t.updatedAt || now),
          };
        })
        .filter((t) => t.affiliateId !== '' && t.playerName !== '')
    : [];

  const validDecisionModes = new Set<AffiliateApprovalDecisionMode>([
    'AUTO_WEIGHTED_LOTTERY',
    'AUTO_DEFERRED_RESOLUTION',
    'AUTO_DIRECT',
    'AUTO_LOTTERY',
    'AUTO_REJECTED',
    'MANUAL',
  ]);
  const validOutcomes = new Set<AffiliateApprovalOutcome>([
    'APPROVED',
    'APPROVED_WITH_CONDITIONS',
    'DEFERRED',
    'REJECTED',
  ]);
  const validFactorKeys = new Set<AffiliateApprovalFactorBreakdown['key']>([
    'ownerTrust',
    'ownerTrackRecord',
    'clubRelationship',
    'annualFee',
    'activeAffiliates',
  ]);

  const approvalHistory: AffiliateApprovalRecord[] = Array.isArray(raw.approvalHistory)
    ? raw.approvalHistory
        .filter((rec) => rec && typeof rec === 'object')
        .map((rec: any, idx: number) => ({
          id: String(rec.id || `apv_${Date.now()}_${idx}`),
          affiliateId: String(rec.affiliateId ?? '').trim(),
          clubName: String(rec.clubName ?? '').trim(),
          submissionNumber: Math.max(1, Math.floor(parseNum(rec.submissionNumber, 1))),
          mode: validDecisionModes.has(rec.mode) ? rec.mode : 'AUTO_WEIGHTED_LOTTERY',
          outcome: validOutcomes.has(rec.outcome) ? rec.outcome : 'APPROVED',
          outcomeLabel: String(rec.outcomeLabel ?? '').trim() || 'Disetujui',
          gameDate: String(rec.gameDate ?? '').trim(),
          seasonYear: String(rec.seasonYear ?? '').trim(),
          ownerTrustAtDecision: Math.round(parseNum(rec.ownerTrustAtDecision, 50)),
          ownerTrustScaleMax: Math.max(1, Math.round(parseNum(rec.ownerTrustScaleMax, 100))),
          factors: Array.isArray(rec.factors)
            ? rec.factors
                .filter((f: any) => f && typeof f === 'object' && validFactorKeys.has(f.key))
                .map((f: any) => ({
                  key: f.key,
                  label: String(f.label ?? '').trim(),
                  rawDetail: String(f.rawDetail ?? '').trim(),
                  normalizedScore: Number(f.normalizedScore) || 0,
                  weightPercent: Number(f.weightPercent) || 0,
                  contribution: Number(f.contribution) || 0,
                }))
            : [],
          baseScore:
            rec.baseScore !== null &&
            rec.baseScore !== undefined &&
            Number.isFinite(Number(rec.baseScore))
              ? Math.max(0, Math.min(100, Math.round(Number(rec.baseScore))))
              : null,
          ownerMoodDelta:
            rec.ownerMoodDelta !== null &&
            rec.ownerMoodDelta !== undefined &&
            Number.isFinite(Number(rec.ownerMoodDelta))
              ? Math.round(Number(rec.ownerMoodDelta))
              : null,
          finalScore:
            rec.finalScore !== null &&
            rec.finalScore !== undefined &&
            Number.isFinite(Number(rec.finalScore))
              ? Math.max(0, Math.min(100, Math.round(Number(rec.finalScore))))
              : null,
          uncertaintyLevel: validUncertaintyLevels.has(rec.uncertaintyLevel)
            ? rec.uncertaintyLevel
            : null,
          scoreBandLabel: String(rec.scoreBandLabel ?? '').trim(),
          usedProbabilities:
            rec.usedProbabilities && typeof rec.usedProbabilities === 'object'
              ? sanitizeBandRow(rec.usedProbabilities, {
                  approved: 0,
                  approvedWithConditions: 0,
                  deferred: 0,
                  rejected: 0,
                })
              : null,
          lotteryChancePercent:
            rec.lotteryChancePercent !== null &&
            rec.lotteryChancePercent !== undefined &&
            Number.isFinite(Number(rec.lotteryChancePercent))
              ? Math.max(0, Math.min(100, Math.round(Number(rec.lotteryChancePercent))))
              : null,
          lotteryRoll:
            rec.lotteryRoll !== null &&
            rec.lotteryRoll !== undefined &&
            Number.isFinite(Number(rec.lotteryRoll))
              ? Math.round(Number(rec.lotteryRoll))
              : null,
          lotteryPassed:
            typeof rec.lotteryPassed === 'boolean' ? rec.lotteryPassed : null,
          reasonGroup:
            rec.reasonGroup === 'positive' ||
            rec.reasonGroup === 'neutral' ||
            rec.reasonGroup === 'negative'
              ? rec.reasonGroup
              : null,
          reasonText: String(rec.reasonText ?? '').trim(),
          conditions: Array.isArray(rec.conditions)
            ? rec.conditions
                .filter((c: any) => c && typeof c === 'object')
                .map((c: any, cIdx: number) => ({
                  id: String(c.id || `cond_${Date.now()}_${idx}_${cIdx}`),
                  name: String(c.name ?? '').trim(),
                  effectType: validEffectTypes.has(c.effectType)
                    ? c.effectType
                    : 'CUSTOM',
                }))
                .filter((c: AffiliateApprovalConditionItem) => c.name !== '')
            : [],
          notes: String(rec.notes ?? '').trim(),
          createdAt: String(rec.createdAt || now),
        }))
        .filter((rec) => rec.affiliateId !== '')
    : [];

  const pendingOffers: AffiliatePendingOffer[] = Array.isArray(raw.pendingOffers)
    ? raw.pendingOffers
        .filter((po) => po && typeof po === 'object')
        .map((po: any, idx: number) => ({
          id: String(po.id || `offer_${Date.now()}_${idx}`),
          clubName: String(po.clubName ?? '').trim(),
          league: String(po.league ?? '').trim(),
          country: String(po.country ?? '').trim(),
          needsManualRealClub: Boolean(po.needsManualRealClub),
          sourceSaveId: po.sourceSaveId ? String(po.sourceSaveId) : null,
          sourceSaveName: String(po.sourceSaveName ?? '').trim(),
          partnershipTypeId: String(
            po.partnershipTypeId || settings.partnershipTypes[0]?.id || 'ptype_dev'
          ),
          partnershipTypeName: String(
            po.partnershipTypeName ||
              settings.partnershipTypes[0]?.name ||
              'Klub pengembangan'
          ),
          durationSeasons: Math.max(1, Math.floor(parseNum(po.durationSeasons, 1))),
          startSeasonYear: String(po.startSeasonYear ?? '').trim(),
          annualFee: Math.max(0, Math.round(parseNum(po.annualFee, 0))),
          level: Math.max(1, Math.min(5, Math.round(parseNum(po.level, 1)))),
          rights: sanitizeClauses(po.rights, 'r'),
          obligations: sanitizeClauses(po.obligations, 'o'),
          createdAt: po.createdAt ? String(po.createdAt) : now,
        }))
    : [];

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    migratedFromLegacy: Boolean(raw.migratedFromLegacy),
    settings,
    affiliates,
    relationshipHistory,
    transactions,
    approvalHistory,
    pendingOffers,
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getAffiliateClubs(
  saveId: string
): Promise<AffiliateClubsData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/affiliateClubs/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'affiliateClubs', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<AffiliateClubsData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeAffiliateClubsData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAffiliateClubs(
  saveId: string,
  userId: string,
  data: Partial<AffiliateClubsData>
): Promise<AffiliateClubsData> {
  const sanitized = sanitizeAffiliateClubsData(saveId, userId, data);
  const path = `saves/${saveId}/affiliateClubs/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'affiliateClubs', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// MESIN KEJADIAN & KOTAK MASUK (Per Save, Lintas Musim)
// Disimpan di: saves/{saveId}/eventInbox/data
// ==========================================

export function sanitizeEventInboxData(
  saveId: string,
  userId: string,
  raw: Partial<EventInboxData>
): EventInboxData {
  const now = new Date().toISOString();
  const rawSettings: Partial<EventInboxSettings> = raw.settings || {};

  const parseNum = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || String(val).trim() === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const parseOptNum = (val: unknown): number | null => {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const uncertaintyLevel: EventEngineUncertaintyLevel =
    rawSettings.uncertaintyLevel === 'LOW' ||
    rawSettings.uncertaintyLevel === 'MEDIUM' ||
    rawSettings.uncertaintyLevel === 'HIGH'
      ? rawSettings.uncertaintyLevel
      : DEFAULT_EVENT_INBOX_SETTINGS.uncertaintyLevel;

  const frequency: EventEngineFrequency =
    rawSettings.frequency === 'RARE' ||
    rawSettings.frequency === 'MEDIUM' ||
    rawSettings.frequency === 'FREQUENT'
      ? rawSettings.frequency
      : DEFAULT_EVENT_INBOX_SETTINGS.frequency;

  const allowCancelAutoObjectives =
    rawSettings.allowCancelAutoObjectives !== undefined
      ? Boolean(rawSettings.allowCancelAutoObjectives)
      : DEFAULT_EVENT_INBOX_SETTINGS.allowCancelAutoObjectives;

  const allowManualObjectiveDetermination =
    rawSettings.allowManualObjectiveDetermination !== undefined
      ? Boolean(rawSettings.allowManualObjectiveDetermination)
      : DEFAULT_EVENT_INBOX_SETTINGS.allowManualObjectiveDetermination;

  const minTaskDeadlineDays = Math.max(
    1,
    Math.min(
      365,
      Math.round(
        parseNum(
          rawSettings.minTaskDeadlineDays,
          DEFAULT_EVENT_INBOX_SETTINGS.minTaskDeadlineDays
        )
      )
    )
  );

  const maxEventsPerJump = Math.max(
    1,
    Math.min(
      50,
      Math.round(
        parseNum(
          rawSettings.maxEventsPerJump,
          DEFAULT_EVENT_INBOX_SETTINGS.maxEventsPerJump
        )
      )
    )
  );

  const eventKeys: EventEngineEventType[] = [
    'NEW_OWNER_OBJECTIVE',
    'NEW_ASSISTANT_OBJECTIVE',
    'OWNER_TRUST_EVENT',
    'AFFILIATE_RELATIONSHIP_EVENT',
    'AFFILIATE_OFFER',
    'OBJECTIVE_AUTO_CLOSED',
    'UNEXPECTED_EVENT',
  ];
  const rawConfigs = (rawSettings.eventConfigs || {}) as Partial<
    Record<EventEngineEventType, EventTypeConfig>
  >;
  const eventConfigs = {} as Record<EventEngineEventType, EventTypeConfig>;
  for (const key of eventKeys) {
    const defCfg = DEFAULT_EVENT_TYPE_CONFIGS[key];
    const rc = rawConfigs[key];
    eventConfigs[key] = {
      enabled: rc && rc.enabled !== undefined ? Boolean(rc.enabled) : defCfg.enabled,
      baseChancePercent: Math.max(
        0,
        Math.min(
          100,
          Math.round(parseNum(rc?.baseChancePercent, defCfg.baseChancePercent))
        )
      ),
    };
  }

  const ownerObjectiveTrustSuccessMin = Math.max(
    0,
    Math.round(
      parseNum(
        rawSettings.ownerObjectiveTrustSuccessMin,
        DEFAULT_EVENT_INBOX_SETTINGS.ownerObjectiveTrustSuccessMin
      )
    )
  );
  const ownerObjectiveTrustSuccessMax = Math.max(
    ownerObjectiveTrustSuccessMin,
    Math.round(
      parseNum(
        rawSettings.ownerObjectiveTrustSuccessMax,
        DEFAULT_EVENT_INBOX_SETTINGS.ownerObjectiveTrustSuccessMax
      )
    )
  );

  const ownerObjectiveTrustFailureMin = Math.min(
    0,
    Math.round(
      parseNum(
        rawSettings.ownerObjectiveTrustFailureMin,
        DEFAULT_EVENT_INBOX_SETTINGS.ownerObjectiveTrustFailureMin
      )
    )
  );
  const ownerObjectiveTrustFailureMax = Math.min(
    0,
    Math.max(
      ownerObjectiveTrustFailureMin,
      Math.round(
        parseNum(
          rawSettings.ownerObjectiveTrustFailureMax,
          DEFAULT_EVENT_INBOX_SETTINGS.ownerObjectiveTrustFailureMax
        )
      )
    )
  );

  const assistantNumericVarianceMin = Math.round(
    parseNum(
      rawSettings.assistantNumericVarianceMin,
      DEFAULT_EVENT_INBOX_SETTINGS.assistantNumericVarianceMin
    )
  );
  const assistantNumericVarianceMax = Math.max(
    assistantNumericVarianceMin,
    Math.round(
      parseNum(
        rawSettings.assistantNumericVarianceMax,
        DEFAULT_EVENT_INBOX_SETTINGS.assistantNumericVarianceMax
      )
    )
  );

  const ownerObjectiveTemplates: OwnerObjectiveAutoTemplate[] =
    rawSettings.ownerObjectiveTemplates === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_OWNER_OBJECTIVE_AUTO_TEMPLATES))
      : Array.isArray(rawSettings.ownerObjectiveTemplates)
      ? rawSettings.ownerObjectiveTemplates
          .filter((t) => t && typeof t === 'object')
          .map((t: any, idx: number) => {
            const hasProgress = Boolean(t.hasProgress);
            const target =
              hasProgress &&
              t.progressTarget !== null &&
              t.progressTarget !== undefined &&
              Number.isFinite(Number(t.progressTarget))
                ? Math.max(1, Math.round(Number(t.progressTarget)))
                : null;
            const deadlinePreference: OwnerObjectiveAutoTemplate['deadlinePreference'] =
              t.deadlinePreference === 'NONE' ||
              t.deadlinePreference === 'MID_SEASON' ||
              t.deadlinePreference === 'END_OF_SEASON'
                ? t.deadlinePreference
                : 'END_OF_SEASON';

            const rewMinRaw = parseOptNum(t.rewardValueMin);
            const rewMaxRaw = parseOptNum(t.rewardValueMax);
            const rewardValueMin = rewMinRaw !== null ? Math.max(0, rewMinRaw) : null;
            const rewardValueMax =
              rewardValueMin !== null
                ? Math.max(rewardValueMin, rewMaxRaw ?? rewardValueMin)
                : rewMaxRaw !== null
                ? Math.max(0, rewMaxRaw)
                : null;

            const penMinRaw = parseOptNum(t.penaltyValueMin);
            const penMaxRaw = parseOptNum(t.penaltyValueMax);
            const penaltyValueMin = penMinRaw !== null ? Math.max(0, penMinRaw) : null;
            const penaltyValueMax =
              penaltyValueMin !== null
                ? Math.max(penaltyValueMin, penMaxRaw ?? penaltyValueMin)
                : penMaxRaw !== null
                ? Math.max(0, penMaxRaw)
                : null;

            return {
              id: String(t.id || `auto_own_tpl_${Date.now()}_${idx}`),
              title: String(t.title ?? '').trim(),
              description: String(t.description ?? '').trim(),
              hasProgress: hasProgress && target !== null,
              progressTarget: target,
              progressUnit:
                hasProgress && target !== null
                  ? String(t.progressUnit ?? '').trim()
                  : '',
              deadlinePreference,
              rewardDescription: String(t.rewardDescription ?? '').trim(),
              rewardValueMin,
              rewardValueMax,
              rewardValuePrefix: String(t.rewardValuePrefix ?? '').trim(),
              penaltyDescription: String(t.penaltyDescription ?? '').trim(),
              penaltyValueMin,
              penaltyValueMax,
              penaltyValuePrefix: String(t.penaltyValuePrefix ?? '').trim(),
            };
          })
          .filter((t) => t.title !== '')
      : [];

  const validSentiments = new Set<EventEngineSentiment>([
    'positive',
    'neutral',
    'negative',
  ]);

  const sanitizeBankList = <
    T extends {
      id: string;
      title: string;
      description: string;
      sentiment: EventEngineSentiment;
      minDelta: number;
      maxDelta: number;
    }
  >(
    rawList: unknown,
    fallback: T[],
    prefix: string
  ): T[] => {
    if (rawList === undefined) {
      return JSON.parse(JSON.stringify(fallback));
    }
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((item) => item && typeof item === 'object')
      .map((item: any, idx: number) => {
        const minD = Math.round(parseNum(item.minDelta, 0));
        const maxD = Math.max(minD, Math.round(parseNum(item.maxDelta, minD)));
        return {
          id: String(item.id || `${prefix}_${Date.now()}_${idx}`),
          title: String(item.title ?? '').trim(),
          description: String(item.description ?? '').trim(),
          sentiment: validSentiments.has(item.sentiment) ? item.sentiment : 'neutral',
          minDelta: minD,
          maxDelta: maxD,
        } as T;
      })
      .filter((item) => item.title !== '');
  };

  const trustEventTemplates = sanitizeBankList<TrustEventTemplate>(
    rawSettings.trustEventTemplates,
    DEFAULT_TRUST_EVENT_TEMPLATES,
    'trust_ev'
  );

  const affiliateRelEventTemplates = sanitizeBankList<AffiliateRelEventTemplate>(
    rawSettings.affiliateRelEventTemplates,
    DEFAULT_AFFILIATE_REL_EVENT_TEMPLATES,
    'aff_ev'
  );

  const settings: EventInboxSettings = {
    uncertaintyLevel,
    frequency,
    allowCancelAutoObjectives,
    allowManualObjectiveDetermination,
    minTaskDeadlineDays,
    maxEventsPerJump,
    eventConfigs,
    ownerObjectiveTrustSuccessMin,
    ownerObjectiveTrustSuccessMax,
    ownerObjectiveTrustFailureMin,
    ownerObjectiveTrustFailureMax,
    assistantNumericVarianceMin,
    assistantNumericVarianceMax,
    ownerObjectiveTemplates,
    trustEventTemplates,
    affiliateRelEventTemplates,
  };

  const validEventTypes = new Set<EventEngineEventType>(eventKeys);
  const validRelatedTabs = new Set<EventInboxRelatedTab>([
    'OWNER_OBJECTIVES',
    'ASSISTANT_OBJECTIVES',
    'AFFILIATE_CLUB',
    'UNEXPECTED_EVENTS',
  ]);

  const events: EventInboxItem[] = Array.isArray(raw.events)
    ? raw.events
        .filter((ev) => ev && typeof ev === 'object')
        .map((ev: any, idx: number) => {
          const eventType: EventEngineEventType = validEventTypes.has(ev.eventType)
            ? ev.eventType
            : 'OWNER_TRUST_EVENT';
          const status: EventInboxStatus = ev.status === 'READ' ? 'READ' : 'UNREAD';
          const defaultTab: EventInboxRelatedTab =
            eventType === 'NEW_ASSISTANT_OBJECTIVE'
              ? 'ASSISTANT_OBJECTIVES'
              : eventType === 'AFFILIATE_RELATIONSHIP_EVENT' ||
                eventType === 'AFFILIATE_OFFER'
              ? 'AFFILIATE_CLUB'
              : eventType === 'UNEXPECTED_EVENT'
              ? 'UNEXPECTED_EVENTS'
              : 'OWNER_OBJECTIVES';
          const relatedTab: EventInboxRelatedTab = validRelatedTabs.has(ev.relatedTab)
            ? ev.relatedTab
            : defaultTab;

          const rawDraw = (ev.drawDetails && typeof ev.drawDetails === 'object'
            ? ev.drawDetails
            : {}) as any;
          const cleanParams: Record<string, string> = {};
          if (rawDraw.randomParams && typeof rawDraw.randomParams === 'object') {
            for (const [k, v] of Object.entries(rawDraw.randomParams)) {
              const keyStr = String(k ?? '').trim();
              const valStr = String(v ?? '').trim();
              if (keyStr && valStr) cleanParams[keyStr] = valStr;
            }
          }

          return {
            id: String(ev.id || `evt_${Date.now()}_${idx}`),
            eventType,
            gameDate: String(ev.gameDate ?? '').trim(),
            seasonYear: String(ev.seasonYear ?? '').trim(),
            title: String(ev.title ?? '').trim(),
            summary: String(ev.summary ?? '').trim(),
            status,
            relatedTab,
            relatedEntityId: ev.relatedEntityId ? String(ev.relatedEntityId) : null,
            drawDetails: {
              monthKey: String(rawDraw.monthKey ?? '').trim(),
              baseChancePercent: Number(rawDraw.baseChancePercent) || 0,
              frequencyModifier: Number(rawDraw.frequencyModifier) || 1,
              uncertaintyModifier: Number(rawDraw.uncertaintyModifier) || 1,
              effectiveChancePercent: Number(rawDraw.effectiveChancePercent) || 0,
              lotteryRoll: Number(rawDraw.lotteryRoll) || 0,
              ...(rawDraw.sliceIndex !== undefined &&
              Number.isFinite(Number(rawDraw.sliceIndex))
                ? { sliceIndex: Math.max(1, Math.round(Number(rawDraw.sliceIndex))) }
                : {}),
              ...(rawDraw.sliceStartDate
                ? { sliceStartDate: String(rawDraw.sliceStartDate).trim() }
                : {}),
              ...(rawDraw.sliceEndDate
                ? { sliceEndDate: String(rawDraw.sliceEndDate).trim() }
                : {}),
              ...(rawDraw.weeklyChancePercent !== undefined &&
              Number.isFinite(Number(rawDraw.weeklyChancePercent))
                ? { weeklyChancePercent: Math.max(0, Number(rawDraw.weeklyChancePercent)) }
                : {}),
              randomParams: cleanParams,
            },
            createdAt: String(ev.createdAt || now),
          };
        })
        .filter((ev) => ev.title !== '')
    : [];

  const remainderDays = Math.max(
    0,
    Math.min(6, Math.round(parseNum(raw.remainderDays, 0)))
  );

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    lastProcessedGameDate: String(raw.lastProcessedGameDate ?? '').trim(),
    remainderDays,
    settings,
    events,
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getEventInbox(saveId: string): Promise<EventInboxData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/eventInbox/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'eventInbox', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<EventInboxData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeEventInboxData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveEventInbox(
  saveId: string,
  userId: string,
  data: Partial<EventInboxData>
): Promise<EventInboxData> {
  const sanitized = sanitizeEventInboxData(saveId, userId, data);
  const path = `saves/${saveId}/eventInbox/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'eventInbox', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// KEJADIAN TAK TERDUGA & PELACAK TUGAS (Per Save)
// Disimpan di: saves/{saveId}/unexpectedEvents/data
// ==========================================

export function sanitizeUnexpectedEventsData(
  saveId: string,
  userId: string,
  raw: Partial<UnexpectedEventsData>
): UnexpectedEventsData {
  const now = new Date().toISOString();
  const rawSettings: Partial<UnexpectedEventsSettings> = raw.settings || {};

  const parseNum = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || String(val).trim() === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const parseOptNum = (val: unknown): number | null => {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const validIntensities = new Set<UnexpectedEventIntensity>([
    'LIGHT',
    'MEDIUM',
    'HEAVY',
    'BRUTAL',
  ]);
  const validSeverities = new Set<UnexpectedEventSeverity>([
    'LIGHT',
    'MEDIUM',
    'HEAVY',
    'BRUTAL',
  ]);
  const validCategories = new Set<UnexpectedEventCategory>(ALL_UNEXPECTED_CATEGORIES);
  const validActionTypes = new Set<UnexpectedActionType>([
    'ADJUST_TRANSFER_BUDGET',
    'ADJUST_WAGE_BUDGET',
    'SELL_PLAYER',
    'LOAN_OUT_PLAYER',
    'ADJUST_PLAYER_CONTRACT',
    'MUST_PLAY_PLAYER',
    'BENCH_PLAYER',
    'BAN_FORMATION_OR_STYLE',
    'ADJUST_INJURY_DURATION',
    'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL',
    'ADJUST_FACILITY_LEVEL',
    'PLAYER_UNAVAILABLE_DAYS',
    'CLUB_FINE',
    'SPONSOR_AD_BONUS',
  ]);
  const validDirections = new Set<UnexpectedActionDirection>([
    'UP',
    'DOWN',
    'BOTH',
    'NONE',
  ]);
  const validConsequenceTargets = new Set<UnexpectedConsequenceTarget>([
    'NONE',
    'OWNER_TRUST',
    'AFFILIATE_RELATIONSHIP',
  ]);
  const validTaskStatuses = new Set<UnexpectedTaskStatus>([
    'PENDING',
    'COMPLETED',
    'MISSED',
  ]);
  const validCreativities = new Set<UnexpectedAiCreativity>(['LOW', 'MEDIUM', 'HIGH']);

  const enabled =
    rawSettings.enabled !== undefined
      ? Boolean(rawSettings.enabled)
      : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.enabled;

  const baseChancePercent = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        parseNum(
          rawSettings.baseChancePercent,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.baseChancePercent
        )
      )
    )
  );

  const intensity: UnexpectedEventIntensity = validIntensities.has(
    rawSettings.intensity as UnexpectedEventIntensity
  )
    ? (rawSettings.intensity as UnexpectedEventIntensity)
    : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.intensity;

  const maxSeverity: UnexpectedEventSeverity = validSeverities.has(
    rawSettings.maxSeverity as UnexpectedEventSeverity
  )
    ? (rawSettings.maxSeverity as UnexpectedEventSeverity)
    : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.maxSeverity;

  const maxPendingTasks = Math.max(
    1,
    Math.min(
      50,
      Math.round(
        parseNum(
          rawSettings.maxPendingTasks,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.maxPendingTasks
        )
      )
    )
  );

  const minTaskDeadlineDays = Math.max(
    1,
    Math.min(
      365,
      Math.round(
        parseNum(
          rawSettings.minTaskDeadlineDays,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.minTaskDeadlineDays
        )
      )
    )
  );

  const offPitchMaxInjuryDays = Math.max(
    1,
    Math.min(
      365,
      Math.round(
        parseNum(
          rawSettings.offPitchMaxInjuryDays,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.offPitchMaxInjuryDays
        )
      )
    )
  );

  const autoLearnInjuriesFromMedical =
    rawSettings.autoLearnInjuriesFromMedical !== undefined
      ? Boolean(rawSettings.autoLearnInjuriesFromMedical)
      : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.autoLearnInjuriesFromMedical;

  const validCatalogModes = new Set<UnexpectedInjuryCatalogMode>([
    'DEFAULT_ONLY',
    'MIXED',
    'OBSERVED_ONLY',
  ]);
  const injuryCatalogMode: UnexpectedInjuryCatalogMode = validCatalogModes.has(
    rawSettings.injuryCatalogMode as UnexpectedInjuryCatalogMode
  )
    ? (rawSettings.injuryCatalogMode as UnexpectedInjuryCatalogMode)
    : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.injuryCatalogMode;

  const minObservationsBeforeUse = Math.max(
    1,
    Math.min(
      100,
      Math.round(
        parseNum(
          rawSettings.minObservationsBeforeUse,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.minObservationsBeforeUse
        )
      )
    )
  );

  const useAiForEvents =
    rawSettings.useAiForEvents !== undefined
      ? Boolean(rawSettings.useAiForEvents)
      : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.useAiForEvents;

  const aiCreativity: UnexpectedAiCreativity = validCreativities.has(
    rawSettings.aiCreativity as UnexpectedAiCreativity
  )
    ? (rawSettings.aiCreativity as UnexpectedAiCreativity)
    : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.aiCreativity;

  const usePlayerNames =
    rawSettings.usePlayerNames !== undefined
      ? Boolean(rawSettings.usePlayerNames)
      : DEFAULT_UNEXPECTED_EVENTS_SETTINGS.usePlayerNames;

  const followUpChancePercent = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        parseNum(
          rawSettings.followUpChancePercent,
          DEFAULT_UNEXPECTED_EVENTS_SETTINGS.followUpChancePercent
        )
      )
    )
  );

  const rawEnabledCategories =
    rawSettings.enabledCategories && typeof rawSettings.enabledCategories === 'object'
      ? rawSettings.enabledCategories
      : {};
  const enabledCategories: Record<UnexpectedEventCategory, boolean> = {
    ...DEFAULT_UNEXPECTED_ENABLED_CATEGORIES,
  };
  for (const cat of ALL_UNEXPECTED_CATEGORIES) {
    if ((rawEnabledCategories as any)[cat] !== undefined) {
      enabledCategories[cat] = Boolean((rawEnabledCategories as any)[cat]);
    }
  }

  const sanitizeBankArray = (val: unknown, fallback: string[]): string[] => {
    if (val === undefined) return [...fallback];
    if (!Array.isArray(val)) return [...fallback];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of val) {
      const s = String(item ?? '').trim();
      if (!s) continue;
      const lower = s.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(s.slice(0, 80));
    }
    return out;
  };

  const rawBanks =
    rawSettings.randomBanks && typeof rawSettings.randomBanks === 'object'
      ? rawSettings.randomBanks
      : undefined;
  const randomBanks: UnexpectedRandomElementBanks = {
    locations: sanitizeBankArray(
      rawBanks?.locations,
      DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.locations
    ),
    incidents: sanitizeBankArray(
      rawBanks?.incidents,
      DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.incidents
    ),
    impactTypes: sanitizeBankArray(
      rawBanks?.impactTypes,
      DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.impactTypes
    ),
    tones: sanitizeBankArray(
      rawBanks?.tones,
      DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.tones
    ),
  };

  const validCauses = new Set<UnexpectedInjuryCause>(['TRAINING', 'MATCH', 'OFF_PITCH']);
  const validCatalogSources = new Set<UnexpectedInjuryCatalogSource>(['INITIAL', 'LEARNED']);
  const injuryCatalog: UnexpectedInjuryCatalogItem[] =
    rawSettings.injuryCatalog === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_INJURY_CATALOG))
      : Array.isArray(rawSettings.injuryCatalog)
      ? rawSettings.injuryCatalog
          .filter((item) => item && typeof item === 'object')
          .map((item: any, idx: number) => {
            const nameEn = String(item.nameEn ?? '').trim();
            const nameId = String(item.nameId ?? '').trim();
            const minDays = Math.max(1, Math.round(parseNum(item.minDays, 3)));
            const maxDays = Math.max(minDays, Math.round(parseNum(item.maxDays, minDays)));
            const injuryTypeId = String(item.injuryTypeId ?? 'inj_muscle').trim() || 'inj_muscle';
            const injuryTypeName =
              String(item.injuryTypeName ?? 'Otot / jaringan lunak').trim() ||
              'Otot / jaringan lunak';
            const rawCauses = Array.isArray(item.causes)
              ? item.causes
                  .map((c: unknown) => String(c ?? '').trim() as UnexpectedInjuryCause)
                  .filter((c: UnexpectedInjuryCause) => validCauses.has(c))
              : [];
            const causes: UnexpectedInjuryCause[] =
              rawCauses.length > 0 ? Array.from(new Set(rawCauses)) : ['TRAINING', 'MATCH'];

            const source: UnexpectedInjuryCatalogSource = validCatalogSources.has(
              item.source as UnexpectedInjuryCatalogSource
            )
              ? (item.source as UnexpectedInjuryCatalogSource)
              : 'INITIAL';
            const rawWeight = Number(item.baseWeight);
            const baseWeight = Number.isFinite(rawWeight) ? Math.max(0, rawWeight) : 1;
            const observedDurations: number[] = Array.isArray(item.observedDurations)
              ? item.observedDurations
                  .map((d: unknown) => Math.round(Number(d)))
                  .filter((d: number) => Number.isFinite(d) && d >= 1)
                  .slice(-500)
              : [];
            const observedCount = Math.max(
              observedDurations.length,
              Math.max(0, Math.round(parseNum(item.observedCount, 0)))
            );
            const rawAliases = Array.isArray(item.mergedAliases)
              ? item.mergedAliases
                  .map((a: unknown) => String(a ?? '').trim())
                  .filter(Boolean)
              : [];
            const aliasSeen = new Set<string>();
            const mergedAliases: string[] = [];
            for (const alias of rawAliases) {
              const lower = alias.toLowerCase();
              if (aliasSeen.has(lower)) continue;
              aliasSeen.add(lower);
              mergedAliases.push(alias);
              if (mergedAliases.length >= 40) break;
            }

            return {
              id: String(item.id || `uinj_${Date.now()}_${idx}`),
              nameEn,
              nameId,
              minDays,
              maxDays,
              injuryTypeId,
              injuryTypeName,
              causes,
              isEstimated: item.isEstimated !== undefined ? Boolean(item.isEstimated) : true,
              source,
              baseWeight,
              observedCount,
              observedDurations,
              mergedAliases,
            };
          })
          .filter((item) => item.nameEn !== '')
      : JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_INJURY_CATALOG));

  const needsOneTimeCatalogAndTemplateUpgrade = rawSettings.randomBanks === undefined;
  const needsInjuryTemplateUpgrade = rawSettings.injuryCatalog === undefined;

  let actionCatalog: UnexpectedActionCatalogItem[] =
    rawSettings.actionCatalog === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_ACTION_CATALOG))
      : Array.isArray(rawSettings.actionCatalog)
      ? rawSettings.actionCatalog
          .filter((a) => a && typeof a === 'object')
          .map((a: any, idx: number) => {
            const actionType: UnexpectedActionType = validActionTypes.has(a.actionType)
              ? a.actionType
              : 'ADJUST_TRANSFER_BUDGET';
            const direction: UnexpectedActionDirection = validDirections.has(a.direction)
              ? a.direction
              : 'NONE';
            const minVal = Math.max(0, Math.round(parseNum(a.minValue, 1)));
            const maxVal = Math.max(minVal, Math.round(parseNum(a.maxValue, minVal)));
            const secMin = parseOptNum(a.secondaryMinValue);
            const secMaxRaw = parseOptNum(a.secondaryMaxValue);
            const secondaryMinValue = secMin !== null ? Math.max(0, secMin) : null;
            const secondaryMaxValue =
              secondaryMinValue !== null
                ? Math.max(secondaryMinValue, secMaxRaw ?? secondaryMinValue)
                : secMaxRaw !== null
                ? Math.max(0, secMaxRaw)
                : null;
            const deadlineMinDays = Math.max(
              1,
              Math.round(parseNum(a.deadlineMinDays, 14))
            );
            const deadlineMaxDays = Math.max(
              deadlineMinDays,
              Math.round(parseNum(a.deadlineMaxDays, 30))
            );
            const options = Array.isArray(a.options)
              ? a.options.map((o: unknown) => String(o ?? '').trim()).filter(Boolean)
              : [];

            return {
              id: String(a.id || `uact_${Date.now()}_${idx}`),
              actionType,
              name: String(a.name ?? '').trim(),
              description: String(a.description ?? '').trim(),
              enabled: a.enabled !== undefined ? Boolean(a.enabled) : true,
              direction,
              minValue: minVal,
              maxValue: maxVal,
              secondaryMinValue,
              secondaryMaxValue,
              deadlineMinDays,
              deadlineMaxDays,
              options,
              liveEditorHint: String(a.liveEditorHint ?? '').trim(),
            };
          })
          .filter((a) => a.name !== '')
      : JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_ACTION_CATALOG));

  if (needsOneTimeCatalogAndTemplateUpgrade) {
    const existingActionIds = new Set(actionCatalog.map((a) => a.id));
    for (const defAct of DEFAULT_UNEXPECTED_ACTION_CATALOG) {
      if (!existingActionIds.has(defAct.id)) {
        actionCatalog.push(JSON.parse(JSON.stringify(defAct)));
      }
    }
  }

  const sanitizeConsequence = (
    rawC: any,
    fallbackTarget: UnexpectedConsequenceTarget = 'NONE'
  ): UnexpectedEventConsequenceSpec => {
    const c = rawC && typeof rawC === 'object' ? rawC : {};
    const target: UnexpectedConsequenceTarget = validConsequenceTargets.has(c.target)
      ? c.target
      : fallbackTarget;
    const minD = Math.round(parseNum(c.minDelta, 0));
    const maxD = Math.max(minD, Math.round(parseNum(c.maxDelta, minD)));
    return {
      target,
      minDelta: minD,
      maxDelta: maxD,
      description: String(c.description ?? '').trim(),
    };
  };

  let templates: UnexpectedEventTemplate[] =
    rawSettings.templates === undefined
      ? JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_EVENT_TEMPLATES))
      : Array.isArray(rawSettings.templates)
      ? rawSettings.templates
          .filter((t) => t && typeof t === 'object')
          .map((t: any, idx: number) => {
            const category: UnexpectedEventCategory = validCategories.has(t.category)
              ? t.category
              : 'SQUAD';
            const severity: UnexpectedEventSeverity = validSeverities.has(t.severity)
              ? t.severity
              : 'MEDIUM';
            const minDeadlineDays = Math.max(
              1,
              Math.round(parseNum(t.minDeadlineDays, 14))
            );
            const maxDeadlineDays = Math.max(
              minDeadlineDays,
              Math.round(parseNum(t.maxDeadlineDays, 30))
            );
            const tasks: UnexpectedTemplateTaskSpec[] = Array.isArray(t.tasks)
              ? t.tasks
                  .filter((ts: any) => ts && typeof ts === 'object')
                  .slice(0, 3)
                  .map((ts: any, tIdx: number) => {
                    const dirOv = validDirections.has(ts.directionOverride)
                      ? (ts.directionOverride as UnexpectedActionDirection)
                      : null;
                    const minOv = parseOptNum(ts.minValueOverride);
                    const maxOvRaw = parseOptNum(ts.maxValueOverride);
                    const maxOv =
                      minOv !== null && maxOvRaw !== null
                        ? Math.max(minOv, maxOvRaw)
                        : maxOvRaw;
                    const sMinOv = parseOptNum(ts.secondaryMinOverride);
                    const sMaxOvRaw = parseOptNum(ts.secondaryMaxOverride);
                    const sMaxOv =
                      sMinOv !== null && sMaxOvRaw !== null
                        ? Math.max(sMinOv, sMaxOvRaw)
                        : sMaxOvRaw;
                    return {
                      id: String(ts.id || `uet_${Date.now()}_${idx}_${tIdx}`),
                      actionId: String(ts.actionId ?? '').trim(),
                      directionOverride: dirOv,
                      minValueOverride: minOv,
                      maxValueOverride: maxOv,
                      secondaryMinOverride: sMinOv,
                      secondaryMaxOverride: sMaxOv,
                      labelOverride: String(ts.labelOverride ?? '').trim(),
                    };
                  })
                  .filter((ts: UnexpectedTemplateTaskSpec) => ts.actionId !== '')
              : [];

            return {
              id: String(t.id || `ue_tpl_${Date.now()}_${idx}`),
              title: String(t.title ?? '').trim(),
              storyTemplate: String(t.storyTemplate ?? '').trim(),
              category,
              severity,
              isPressure: t.isPressure !== undefined ? Boolean(t.isPressure) : true,
              requiresAffiliate: Boolean(t.requiresAffiliate),
              isInjuryRelated: Boolean(t.isInjuryRelated),
              enabled: t.enabled !== undefined ? Boolean(t.enabled) : true,
              tasks,
              minDeadlineDays,
              maxDeadlineDays,
              missConsequence: sanitizeConsequence(t.missConsequence, 'OWNER_TRUST'),
              completeEffect: sanitizeConsequence(t.completeEffect, 'NONE'),
            };
          })
          .filter((t) => t.title !== '')
      : JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_EVENT_TEMPLATES));

  if (needsOneTimeCatalogAndTemplateUpgrade || needsInjuryTemplateUpgrade) {
    const existingTplIds = new Set(templates.map((t) => t.id));
    for (const defTpl of DEFAULT_UNEXPECTED_EVENT_TEMPLATES) {
      if (!existingTplIds.has(defTpl.id)) {
        templates.push(JSON.parse(JSON.stringify(defTpl)));
      }
    }
  }

  const validLevelIds = new Set<MedicalLevelId>(['basic', 'intermediate', 'advanced', 'elite']);
  const sanitizeInjuryDetails = (rawInj: any): UnexpectedEventInjuryDetails | null => {
    if (!rawInj || typeof rawInj !== 'object') return null;
    const nameEn = String(rawInj.nameEn ?? '').trim();
    if (!nameEn) return null;
    const cause: UnexpectedInjuryCause = validCauses.has(rawInj.cause)
      ? rawInj.cause
      : 'TRAINING';
    const appliedLevelId =
      rawInj.appliedLevelId && validLevelIds.has(rawInj.appliedLevelId)
        ? (rawInj.appliedLevelId as MedicalLevelId)
        : null;
    const originalDurationDays = Math.max(1, Math.round(parseNum(rawInj.originalDurationDays, 7)));
    const newDurationDays = Math.max(0, Math.round(parseNum(rawInj.newDurationDays, originalDurationDays)));
    return {
      catalogItemId: String(rawInj.catalogItemId ?? '').trim(),
      nameEn,
      nameId: String(rawInj.nameId ?? '').trim(),
      cause,
      injuryTypeId: String(rawInj.injuryTypeId ?? 'inj_muscle').trim() || 'inj_muscle',
      injuryTypeName:
        String(rawInj.injuryTypeName ?? 'Otot / jaringan lunak').trim() ||
        'Otot / jaringan lunak',
      effectivenessPercentSnapshot: Math.max(
        0,
        Number(rawInj.effectivenessPercentSnapshot) || 0
      ),
      injuryDate: String(rawInj.injuryDate ?? '').trim(),
      originalDurationDays,
      daysSaved: Math.max(0, Math.round(parseNum(rawInj.daysSaved, 0))),
      newDurationDays,
      originalReturnDate: String(rawInj.originalReturnDate ?? '').trim(),
      newReturnDate: String(rawInj.newReturnDate ?? '').trim(),
      appliedLevelId,
      appliedLevelName: String(rawInj.appliedLevelName ?? 'Belum ada level').trim(),
      appliedLevelPercent: Math.max(0, Number(rawInj.appliedLevelPercent) || 0),
      effectivePercent: Math.max(0, Number(rawInj.effectivePercent) || 0),
      belowMinThreshold: Boolean(rawInj.belowMinThreshold),
      cappedByMaxSaved: Boolean(rawInj.cappedByMaxSaved),
      syncedMedicalRecordId: rawInj.syncedMedicalRecordId
        ? String(rawInj.syncedMedicalRecordId).trim()
        : null,
    };
  };

  const settings: UnexpectedEventsSettings = {
    enabled,
    baseChancePercent,
    intensity,
    maxSeverity,
    maxPendingTasks,
    minTaskDeadlineDays,
    offPitchMaxInjuryDays,
    autoLearnInjuriesFromMedical,
    injuryCatalogMode,
    minObservationsBeforeUse,
    useAiForEvents,
    aiCreativity,
    usePlayerNames,
    followUpChancePercent,
    enabledCategories,
    randomBanks,
    injuryCatalog,
    actionCatalog,
    templates,
  };

  const events: UnexpectedEventInstance[] = Array.isArray(raw.events)
    ? raw.events
        .filter((ev) => ev && typeof ev === 'object')
        .map((ev: any, idx: number) => {
          const category: UnexpectedEventCategory = validCategories.has(ev.category)
            ? ev.category
            : 'SQUAD';
          const severity: UnexpectedEventSeverity = validSeverities.has(ev.severity)
            ? ev.severity
            : 'MEDIUM';
          const source: UnexpectedEventSource = ev.source === 'AI' ? 'AI' : 'TEMPLATE';
          const rawDraw =
            ev.drawDetails && typeof ev.drawDetails === 'object' ? ev.drawDetails : {};
          const rolledParams: Record<string, string> = {};
          if (rawDraw.rolledParams && typeof rawDraw.rolledParams === 'object') {
            for (const [k, v] of Object.entries(rawDraw.rolledParams)) {
              const ks = String(k ?? '').trim();
              const vs = String(v ?? '').trim();
              if (ks && vs) rolledParams[ks] = vs;
            }
          }
          const conditionNotes = Array.isArray(rawDraw.conditionNotes)
            ? rawDraw.conditionNotes
                .map((n: unknown) => String(n ?? '').trim())
                .filter(Boolean)
            : [];

          return {
            id: String(ev.id || `uevt_${Date.now()}_${idx}`),
            templateId: String(ev.templateId ?? '').trim(),
            source,
            isFictional: ev.isFictional !== undefined ? Boolean(ev.isFictional) : true,
            plausibilityReason: String(ev.plausibilityReason ?? '').trim(),
            title: String(ev.title ?? '').trim(),
            story: String(ev.story ?? '').trim(),
            category,
            severity,
            gameDate: String(ev.gameDate ?? '').trim(),
            deadlineDate: String(ev.deadlineDate ?? '').trim(),
            seasonYear: String(ev.seasonYear ?? '').trim(),
            taskIds: Array.isArray(ev.taskIds)
              ? ev.taskIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean)
              : [],
            acknowledgedInPopup: Boolean(ev.acknowledgedInPopup),
            targetPlayerId: ev.targetPlayerId ? String(ev.targetPlayerId) : null,
            targetPlayerName: String(ev.targetPlayerName ?? '').trim(),
            secondaryPlayerId: ev.secondaryPlayerId ? String(ev.secondaryPlayerId) : null,
            secondaryPlayerName: String(ev.secondaryPlayerName ?? '').trim(),
            isFollowUp: Boolean(ev.isFollowUp),
            parentEventId: ev.parentEventId ? String(ev.parentEventId) : null,
            parentEventTitle: String(ev.parentEventTitle ?? '').trim(),
            targetAffiliateId: ev.targetAffiliateId ? String(ev.targetAffiliateId) : null,
            targetAffiliateName: String(ev.targetAffiliateName ?? '').trim(),
            targetFacility: String(ev.targetFacility ?? '').trim(),
            injuryDetails: sanitizeInjuryDetails(ev.injuryDetails),
            missConsequenceTarget: validConsequenceTargets.has(ev.missConsequenceTarget)
              ? ev.missConsequenceTarget
              : 'NONE',
            missConsequenceDelta: Math.round(parseNum(ev.missConsequenceDelta, 0)),
            missConsequenceText: String(ev.missConsequenceText ?? '').trim(),
            missConsequenceApplied: Boolean(ev.missConsequenceApplied),
            completeEffectTarget: validConsequenceTargets.has(ev.completeEffectTarget)
              ? ev.completeEffectTarget
              : 'NONE',
            completeEffectDelta: Math.round(parseNum(ev.completeEffectDelta, 0)),
            completeEffectText: String(ev.completeEffectText ?? '').trim(),
            completeEffectApplied: Boolean(ev.completeEffectApplied),
            drawDetails: {
              monthKey: String(rawDraw.monthKey ?? '').trim(),
              baseChancePercent: Number(rawDraw.baseChancePercent) || 0,
              frequencyModifier: Number(rawDraw.frequencyModifier) || 1,
              uncertaintyModifier: Number(rawDraw.uncertaintyModifier) || 1,
              intensityModifier: Number(rawDraw.intensityModifier) || 1,
              randomMultiplier: Number(rawDraw.randomMultiplier) || 1,
              effectiveChancePercent: Number(rawDraw.effectiveChancePercent) || 0,
              lotteryRoll: Number(rawDraw.lotteryRoll) || 0,
              isStreakEvent: Boolean(rawDraw.isStreakEvent),
              cooldownTriggeredMonths: Math.max(
                0,
                Math.round(Number(rawDraw.cooldownTriggeredMonths) || 0)
              ),
              ...(rawDraw.cooldownTriggeredSlices !== undefined &&
              Number.isFinite(Number(rawDraw.cooldownTriggeredSlices))
                ? {
                    cooldownTriggeredSlices: Math.max(
                      0,
                      Math.round(Number(rawDraw.cooldownTriggeredSlices))
                    ),
                  }
                : {}),
              ...(rawDraw.sliceIndex !== undefined &&
              Number.isFinite(Number(rawDraw.sliceIndex))
                ? { sliceIndex: Math.max(1, Math.round(Number(rawDraw.sliceIndex))) }
                : {}),
              ...(rawDraw.sliceStartDate
                ? { sliceStartDate: String(rawDraw.sliceStartDate).trim() }
                : {}),
              ...(rawDraw.sliceEndDate
                ? { sliceEndDate: String(rawDraw.sliceEndDate).trim() }
                : {}),
              ...(rawDraw.weeklyBaseChancePercent !== undefined &&
              Number.isFinite(Number(rawDraw.weeklyBaseChancePercent))
                ? {
                    weeklyBaseChancePercent: Math.max(
                      0,
                      Number(rawDraw.weeklyBaseChancePercent)
                    ),
                  }
                : {}),
              ...(rawDraw.rolledLocation
                ? { rolledLocation: String(rawDraw.rolledLocation).trim() }
                : {}),
              ...(rawDraw.rolledIncident
                ? { rolledIncident: String(rawDraw.rolledIncident).trim() }
                : {}),
              ...(rawDraw.rolledImpactType
                ? { rolledImpactType: String(rawDraw.rolledImpactType).trim() }
                : {}),
              ...(rawDraw.rolledTone
                ? { rolledTone: String(rawDraw.rolledTone).trim() }
                : {}),
              ...(rawDraw.aiModelUsed
                ? { aiModelUsed: String(rawDraw.aiModelUsed).trim() }
                : {}),
              ...(rawDraw.aiSource === 'AI' || rawDraw.aiSource === 'TEMPLATE'
                ? { aiSource: rawDraw.aiSource as UnexpectedEventSource }
                : {}),
              ...(rawDraw.aiFallbackReason
                ? { aiFallbackReason: String(rawDraw.aiFallbackReason).trim() }
                : {}),
              ...(rawDraw.aiContextSummary
                ? { aiContextSummary: String(rawDraw.aiContextSummary).trim() }
                : {}),
              templateWeight: Number(rawDraw.templateWeight) || 1,
              conditionNotes,
              rolledParams,
            },
            createdAt: String(ev.createdAt || now),
          };
        })
        .filter((ev) => ev.title !== '')
    : [];

  const tasks: UnexpectedEventTask[] = Array.isArray(raw.tasks)
    ? raw.tasks
        .filter((t) => t && typeof t === 'object')
        .map((t: any, idx: number) => {
          const category: UnexpectedEventCategory = validCategories.has(t.category)
            ? t.category
            : 'SQUAD';
          const severity: UnexpectedEventSeverity = validSeverities.has(t.severity)
            ? t.severity
            : 'MEDIUM';
          const actionType: UnexpectedActionType = validActionTypes.has(t.actionType)
            ? t.actionType
            : 'ADJUST_TRANSFER_BUDGET';
          const direction: UnexpectedActionDirection = validDirections.has(t.direction)
            ? t.direction
            : 'NONE';
          const status: UnexpectedTaskStatus = validTaskStatuses.has(t.status)
            ? t.status
            : 'PENDING';

          return {
            id: String(t.id || `utask_${Date.now()}_${idx}`),
            eventId: String(t.eventId ?? '').trim(),
            eventTitle: String(t.eventTitle ?? '').trim(),
            category,
            severity,
            actionId: String(t.actionId ?? '').trim(),
            actionType,
            actionName: String(t.actionName ?? '').trim(),
            instructionText: String(t.instructionText ?? '').trim(),
            liveEditorHint: String(t.liveEditorHint ?? '').trim(),
            targetPlayerId: t.targetPlayerId ? String(t.targetPlayerId) : null,
            targetPlayerName: String(t.targetPlayerName ?? '').trim(),
            targetFacility: String(t.targetFacility ?? '').trim(),
            targetAffiliateId: t.targetAffiliateId ? String(t.targetAffiliateId) : null,
            targetAffiliateName: String(t.targetAffiliateName ?? '').trim(),
            direction,
            rolledValue: parseOptNum(t.rolledValue),
            rolledSecondaryValue: parseOptNum(t.rolledSecondaryValue),
            rolledOption: String(t.rolledOption ?? '').trim(),
            injuryDetails: sanitizeInjuryDetails(t.injuryDetails),
            createdGameDate: String(t.createdGameDate ?? '').trim(),
            deadlineDate: String(t.deadlineDate ?? '').trim(),
            seasonYear: String(t.seasonYear ?? '').trim(),
            status,
            completedAt:
              status === 'COMPLETED' && t.completedAt ? String(t.completedAt) : null,
            completedGameDate:
              status === 'COMPLETED' ? String(t.completedGameDate ?? '').trim() : '',
            consequenceApplied: Boolean(t.consequenceApplied),
            consequenceAppliedDate: t.consequenceApplied
              ? String(t.consequenceAppliedDate ?? '').trim()
              : '',
            consequenceSummary: String(t.consequenceSummary ?? '').trim(),
            createdAt: String(t.createdAt || now),
            updatedAt: String(t.updatedAt || now),
          };
        })
        .filter((t) => t.instructionText !== '')
    : [];

  const rawCooldownMonths = Math.max(
    0,
    Math.round(parseNum(raw.cooldownMonthsRemaining, 0))
  );
  const cooldownSlicesRemaining =
    raw.cooldownSlicesRemaining !== undefined
      ? Math.max(0, Math.round(parseNum(raw.cooldownSlicesRemaining, 0)))
      : rawCooldownMonths * 4;
  const cooldownMonthsRemaining =
    cooldownSlicesRemaining > 0
      ? Math.ceil(cooldownSlicesRemaining / 4.3)
      : 0;

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    cooldownMonthsRemaining,
    cooldownSlicesRemaining,
    settings,
    events: events.slice(0, 1500),
    tasks: tasks.slice(0, 1500),
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getUnexpectedEvents(
  saveId: string
): Promise<UnexpectedEventsData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/unexpectedEvents/data`;
  try {
    const docSnap = await getDoc(
      doc(db, 'saves', saveId, 'unexpectedEvents', 'data')
    );
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<UnexpectedEventsData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeUnexpectedEventsData(
        saveId,
        String(rawData.userId || ''),
        rawData
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUnexpectedEvents(
  saveId: string,
  userId: string,
  data: Partial<UnexpectedEventsData>
): Promise<UnexpectedEventsData> {
  const sanitized = sanitizeUnexpectedEventsData(saveId, userId, data);
  const path = `saves/${saveId}/unexpectedEvents/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'unexpectedEvents', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Idempoten membuat catatan di "Catat Cedera" (Medical Center) saat pemain menyetujui
 * popup Kejadian Tak Terduga bertipe cedera. Mencegah duplikasi lewat sourceEventId/sourceTaskId.
 */
export async function ensureMedicalRecordFromUnexpectedInjuryEvent(params: {
  saveId: string;
  userId: string;
  seasonId: string;
  seasonYear: string;
  event: UnexpectedEventInstance;
  tasks: UnexpectedEventTask[];
  players: Player[];
}): Promise<{
  medicalData: MedicalCenterData | null;
  createdOrExistingRecordId: string | null;
}> {
  const { saveId, userId, seasonId, seasonYear, event, tasks, players } = params;
  const inj = event.injuryDetails;
  if (!inj || !event.targetPlayerId) {
    return { medicalData: null, createdOrExistingRecordId: null };
  }

  const linkedTask =
    tasks.find((t) => t.eventId === event.id && Boolean(t.injuryDetails)) ||
    tasks.find((t) => t.eventId === event.id) ||
    null;

  const rawMed = await getMedicalCenter(saveId);
  const medData: MedicalCenterData = rawMed
    ? sanitizeMedicalCenterData(saveId, rawMed.userId || userId, rawMed)
    : sanitizeMedicalCenterData(saveId, userId, {});

  const existing = medData.injuryRecords.find(
    (rec) =>
      rec.sourceEventId === event.id ||
      (linkedTask && rec.sourceTaskId === linkedTask.id) ||
      (inj.syncedMedicalRecordId && rec.id === inj.syncedMedicalRecordId)
  );
  if (existing) {
    return { medicalData: medData, createdOrExistingRecordId: existing.id };
  }

  const matchedPlayer = players.find((p) => p.id === event.targetPlayerId);
  const nowIso = new Date().toISOString();
  const newRecId = `med_rec_ue_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const newRecord: MedicalInjuryRecord = {
    id: newRecId,
    playerId: event.targetPlayerId,
    playerName: event.targetPlayerName || matchedPlayer?.name || 'Pemain Skuad',
    playerPosition: matchedPlayer?.position || 'CM',
    injuryName: inj.nameEn,
    injuryNameId: inj.nameId || '',
    injuryTypeId: inj.injuryTypeId,
    injuryTypeName: inj.injuryTypeName,
    categorySource: 'DICTIONARY',
    matchedKeyword: inj.nameEn,
    effectivenessPercentSnapshot: inj.effectivenessPercentSnapshot,
    injuryDate: inj.injuryDate || event.gameDate,
    originalDurationValue: inj.originalDurationDays,
    originalDurationUnit: 'DAYS',
    originalDurationDays: inj.originalDurationDays,
    appliedLevelId: inj.appliedLevelId,
    appliedLevelName: inj.appliedLevelName,
    appliedLevelPercent: inj.appliedLevelPercent,
    effectivePercent: inj.effectivePercent,
    daysSaved: inj.daysSaved,
    newDurationDays: inj.newDurationDays,
    originalReturnDate: inj.originalReturnDate,
    newReturnDate: inj.newReturnDate,
    isAppliedInGame: linkedTask?.status === 'COMPLETED',
    source: 'UNEXPECTED_EVENT',
    sourceEventId: event.id,
    sourceTaskId: linkedTask?.id || null,
    seasonId: seasonId || '',
    seasonYear: seasonYear || event.seasonYear || '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const savedMed = await saveMedicalCenter(saveId, userId, {
    ...medData,
    injuryRecords: [newRecord, ...medData.injuryRecords],
  });

  return { medicalData: savedMed, createdOrExistingRecordId: newRecId };
}

/**
 * Sinkronisasi dua arah status "Sudah diterapkan di game" antara tugas Kejadian Tak Terduga
 * dan catatan cedera Medical Center yang terhubung.
 */
export async function syncMedicalRecordAppliedFromTask(params: {
  saveId: string;
  userId: string;
  task: UnexpectedEventTask;
  nextApplied: boolean;
}): Promise<MedicalCenterData | null> {
  const { saveId, userId, task, nextApplied } = params;
  if (!task.injuryDetails) return null;

  const rawMed = await getMedicalCenter(saveId);
  if (!rawMed) return null;
  const medData = sanitizeMedicalCenterData(saveId, rawMed.userId || userId, rawMed);

  const nowIso = new Date().toISOString();
  let changed = false;
  const nextRecords = medData.injuryRecords.map((rec) => {
    const isLinked =
      rec.sourceTaskId === task.id ||
      rec.sourceEventId === task.eventId ||
      (task.injuryDetails?.syncedMedicalRecordId &&
        rec.id === task.injuryDetails.syncedMedicalRecordId);
    if (!isLinked) return rec;
    if (rec.isAppliedInGame === nextApplied) return rec;
    changed = true;
    return {
      ...rec,
      isAppliedInGame: nextApplied,
      updatedAt: nowIso,
    };
  });

  if (!changed) return medData;
  return saveMedicalCenter(saveId, userId, {
    ...medData,
    injuryRecords: nextRecords,
  });
}

export async function syncUnexpectedTaskAppliedFromMedicalRecord(params: {
  saveId: string;
  userId: string;
  record: MedicalInjuryRecord;
  nextApplied: boolean;
  currentGameDate?: string;
}): Promise<UnexpectedEventsData | null> {
  const { saveId, userId, record, nextApplied, currentGameDate } = params;
  if (
    record.source !== 'UNEXPECTED_EVENT' ||
    (!record.sourceTaskId && !record.sourceEventId)
  ) {
    return null;
  }

  const rawUe = await getUnexpectedEvents(saveId);
  if (!rawUe) return null;
  const ueData = sanitizeUnexpectedEventsData(saveId, rawUe.userId || userId, rawUe);

  const nowIso = new Date().toISOString();
  let changed = false;
  const nextTasks = ueData.tasks.map((t) => {
    const isLinked =
      (record.sourceTaskId && t.id === record.sourceTaskId) ||
      (record.sourceEventId &&
        t.eventId === record.sourceEventId &&
        Boolean(t.injuryDetails));
    if (!isLinked || t.status === 'MISSED') return t;
    const targetStatus: UnexpectedTaskStatus = nextApplied ? 'COMPLETED' : 'PENDING';
    if (t.status === targetStatus) return t;
    changed = true;
    return {
      ...t,
      status: targetStatus,
      completedAt: nextApplied ? nowIso : null,
      completedGameDate: nextApplied ? currentGameDate || t.createdGameDate : '',
      updatedAt: nowIso,
    };
  });

  if (!changed) return ueData;
  return saveUnexpectedEvents(saveId, userId, {
    ...ueData,
    tasks: nextTasks,
  });
}

/**
 * Belajar otomatis ke Katalog Cedera dari catatan manual Medical Center.
 * Catatan yang berasal dari Kejadian Tak Terduga (source === 'UNEXPECTED_EVENT') diabaikan
 * agar tidak terjadi lingkaran umpan balik ke dirinya sendiri.
 */
export async function recordAutoLearnedInjuryFromMedical(params: {
  saveId: string;
  userId: string;
  injuryName: string;
  injuryTypeId: string;
  injuryTypeName: string;
  originalDurationDays: number;
  source?: MedicalInjuryRecordSource;
  keywordDictionary?: MedicalKeywordEntry[];
  injuryTypes?: MedicalInjuryTypeConfig[];
}): Promise<{
  unexpectedData: UnexpectedEventsData | null;
  status: 'IGNORED_EVENT_SOURCE' | 'DISABLED' | 'EMPTY_NAME' | 'UPDATED' | 'LEARNED';
  learnedName?: string;
}> {
  const {
    saveId,
    userId,
    injuryName,
    injuryTypeId,
    injuryTypeName,
    originalDurationDays,
    source = 'MANUAL',
    keywordDictionary = DEFAULT_MEDICAL_KEYWORD_DICTIONARY,
    injuryTypes = DEFAULT_MEDICAL_INJURY_TYPES,
  } = params;

  if (source === 'UNEXPECTED_EVENT') {
    return { unexpectedData: null, status: 'IGNORED_EVENT_SOURCE' };
  }

  const displayName = formatInjuryDisplayTitle(injuryName);
  if (!displayName) {
    return { unexpectedData: null, status: 'EMPTY_NAME' };
  }

  const days = Math.max(1, Math.round(Number(originalDurationDays) || 1));

  const rawUe = await getUnexpectedEvents(saveId);
  const ueData = rawUe
    ? sanitizeUnexpectedEventsData(saveId, rawUe.userId || userId, rawUe)
    : sanitizeUnexpectedEventsData(saveId, userId, {});

  if (!ueData.settings.autoLearnInjuriesFromMedical) {
    return { unexpectedData: ueData, status: 'DISABLED' };
  }

  const currentCatalog = ueData.settings.injuryCatalog || [];
  const matched = findMatchingCatalogInjuryItem(displayName, currentCatalog);

  if (matched) {
    const nextCatalog = currentCatalog.map((item) => {
      if (item.id !== matched.id) return item;
      const nextDurations = [...(item.observedDurations || []), days].slice(-500);
      const nextCount = Math.max(nextDurations.length, (item.observedCount || 0) + 1);
      const isLearned = item.source === 'LEARNED';
      const nextMin = isLearned ? Math.min(item.minDays, days) : item.minDays;
      const nextMax = isLearned ? Math.max(item.maxDays, days) : item.maxDays;
      return {
        ...item,
        minDays: nextMin,
        maxDays: nextMax,
        observedCount: nextCount,
        observedDurations: nextDurations,
      };
    });
    const savedUe = await saveUnexpectedEvents(saveId, userId, {
      ...ueData,
      settings: {
        ...ueData.settings,
        injuryCatalog: nextCatalog,
      },
    });
    return { unexpectedData: savedUe, status: 'UPDATED' };
  }

  const safeTypes =
    injuryTypes && injuryTypes.length > 0 ? injuryTypes : DEFAULT_MEDICAL_INJURY_TYPES;
  const kwMatch = matchInjuryByKeyword(displayName, keywordDictionary, safeTypes);
  const resolvedType =
    kwMatch?.category ||
    safeTypes.find((t) => t.id === injuryTypeId) ||
    safeTypes.find(
      (t) => t.name.trim().toLowerCase() === injuryTypeName.trim().toLowerCase()
    ) ||
    safeTypes[0] ||
    DEFAULT_MEDICAL_INJURY_TYPES[0];

  const newCatalogItem: UnexpectedInjuryCatalogItem = {
    id: `uinj_learned_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nameEn: displayName,
    nameId: '',
    minDays: days,
    maxDays: days,
    injuryTypeId: resolvedType.id,
    injuryTypeName: resolvedType.name,
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: false,
    source: 'LEARNED',
    baseWeight: 1,
    observedCount: 1,
    observedDurations: [days],
    mergedAliases: [],
  };

  const savedUe = await saveUnexpectedEvents(saveId, userId, {
    ...ueData,
    settings: {
      ...ueData.settings,
      injuryCatalog: [newCatalogItem, ...currentCatalog],
    },
  });

  return {
    unexpectedData: savedUe,
    status: 'LEARNED',
    learnedName: displayName,
  };
}

// ==========================================
// CLUB FINANCE / KEUANGAN KLUB (Milik Save)
// ==========================================

export function sanitizeClubFinanceData(
  saveId: string,
  userId: string,
  raw: Partial<ClubFinanceData>,
  seasons: Season[] = []
): ClubFinanceData {
  const now = new Date().toISOString();
  const changeTypes = normalizeChangeTypes(
    raw.changeTypes ?? DEFAULT_CLUB_FINANCE_CHANGE_TYPES
  );

  const validKinds = new Set<ClubFinanceEntryKind>([
    'INITIAL',
    'ADD',
    'SUBTRACT',
    'CORRECTION',
  ]);

  const rawEntries: ClubFinanceEntry[] = Array.isArray(raw.entries)
    ? raw.entries.map((entry, idx) => {
        const kind: ClubFinanceEntryKind = validKinds.has(
          entry?.kind as ClubFinanceEntryKind
        )
          ? (entry.kind as ClubFinanceEntryKind)
          : 'ADD';
        const amountNum = Number(entry?.amount);
        const deltaNum = Number(entry?.delta);
        const safeAmount = Number.isFinite(amountNum) ? Math.round(amountNum) : 0;
        const safeDelta = Number.isFinite(deltaNum) ? Math.round(deltaNum) : 0;
        const targetRaw = entry?.targetBalanceInput;
        const targetBalanceInput =
          targetRaw !== undefined &&
          targetRaw !== null &&
          Number.isFinite(Number(targetRaw))
            ? Math.round(Number(targetRaw))
            : null;

        return {
          id: String(entry?.id || `cfin_${Date.now()}_${idx}`),
          seasonId: String(entry?.seasonId ?? '').trim(),
          seasonYear: String(entry?.seasonYear ?? '').trim(),
          gameDate: String(entry?.gameDate ?? '').trim(),
          kind,
          changeType:
            kind === 'INITIAL'
              ? String(entry?.changeType || 'Saldo awal').trim() || 'Saldo awal'
              : String(entry?.changeType || 'Lainnya').trim() || 'Lainnya',
          amount: kind === 'INITIAL' ? safeAmount : Math.abs(safeAmount),
          delta: safeDelta,
          balanceAfter: Number.isFinite(Number(entry?.balanceAfter))
            ? Math.round(Number(entry?.balanceAfter))
            : 0,
          note: String(entry?.note ?? '').trim(),
          isCarryoverInitial: Boolean(entry?.isCarryoverInitial),
          targetBalanceInput,
          createdAt: String(entry?.createdAt || now),
          updatedAt: String(entry?.updatedAt || now),
        };
      })
    : [];

  const recalculatedEntries =
    seasons.length > 0
      ? recalculateFinanceLedger(rawEntries, seasons)
      : rawEntries;

  const hasInitialBalance =
    Boolean(raw.hasInitialBalance) ||
    recalculatedEntries.some((e) => e.kind === 'INITIAL') ||
    recalculatedEntries.length > 0;

  return ensureNoUndefined({
    id: 'data',
    saveId,
    userId,
    hasInitialBalance,
    changeTypes,
    entries: recalculatedEntries.slice(0, 3000),
    createdAt: raw.createdAt ? String(raw.createdAt) : now,
    updatedAt: now,
  });
}

export async function getClubFinance(
  saveId: string,
  seasons: Season[] = []
): Promise<ClubFinanceData | null> {
  if (!saveId) return null;
  const path = `saves/${saveId}/clubFinance/data`;
  try {
    const docSnap = await getDoc(doc(db, 'saves', saveId, 'clubFinance', 'data'));
    if (docSnap.exists()) {
      const rawData = docSnap.data() as Partial<ClubFinanceData>;
      const now = rawData.updatedAt || rawData.createdAt || new Date().toISOString();
      const sanitized = sanitizeClubFinanceData(
        saveId,
        String(rawData.userId || ''),
        rawData,
        seasons
      );
      return {
        ...sanitized,
        id: docSnap.id,
        updatedAt: now,
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveClubFinance(
  saveId: string,
  userId: string,
  data: Partial<ClubFinanceData>,
  seasons: Season[] = []
): Promise<ClubFinanceData> {
  const sanitized = sanitizeClubFinanceData(saveId, userId, data, seasons);
  const path = `saves/${saveId}/clubFinance/data`;
  try {
    await setDoc(doc(db, 'saves', saveId, 'clubFinance', 'data'), sanitized, {
      merge: true,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}



