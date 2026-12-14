import React from 'react';
import { useT } from '../context/LanguageContext';
import { Player, Season } from '../types';
import { getClubTenureInfo } from '../utils/age';
import { GraduationCap } from 'lucide-react';

interface PlayerNameBadgesProps {
  player: Pick<
    Player,
    'joinedSeason' | 'isAcademyGraduate' | 'academyPromotedSeason'
  >;
  currentSeason: Pick<Season, 'seasonYear' | 'order'>;
  allSeasons?: Season[];
  showAcademyGraduate?: boolean;
}

export const PlayerNameBadges: React.FC<PlayerNameBadgesProps> = ({
  player,
  currentSeason,
  allSeasons,
  showAcademyGraduate = true,
}) => {
  const t = useT();
  const { seasonNumber, joinedClean } = getClubTenureInfo(
    player.joinedSeason,
    currentSeason,
    allSeasons
  );

  const graduateTooltip = player.academyPromotedSeason
    ? t('playerBadges.graduateWithSeason', {
        season: player.academyPromotedSeason,
      })
    : t('playerBadges.graduate');

  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      {showAcademyGraduate && player.isAcademyGraduate && (
        <span
          title={graduateTooltip}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center justify-center p-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-help shrink-0"
        >
          <GraduationCap className="w-3.5 h-3.5" />
        </span>
      )}

      {!joinedClean ? (
        <span
          title={t('playerBadges.joinedHint')}
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] font-medium text-[var(--app-text-muted)] cursor-help shrink-0"
        >
          · -
        </span>
      ) : seasonNumber !== null ? (
        <span
          title={t('playerBadges.tenureHint', { count: seasonNumber })}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border border-[var(--app-border)] cursor-help shrink-0 tabular-nums"
        >
          {t('playerBadges.seasonNumber', { count: seasonNumber })}
        </span>
      ) : (
        <span
          title={t('playerBadges.joinedOutOfRange', { season: joinedClean })}
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] font-medium text-[var(--app-text-muted)] cursor-help shrink-0"
        >
          · -
        </span>
      )}
    </span>
  );
};
