import React from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StarRow } from './StarRow';
import type { ApplicationReview } from '@bystrobarista/core/types/review';
import { makeStyles } from '../theme/ThemeContext';

type ReviewListRowProps = {
  review: ApplicationReview;
};

export const ReviewListRow = React.memo<ReviewListRowProps>(({ review }) => {
  const { i18n } = useTranslation();
  const styles = useStyles();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const date = new Date(review.createdAt).toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <View style={styles.row}>
      <View style={styles.headerRow}>
        <StarRow rating={review.rating} size={16} />
        <Text style={styles.date}>{date}</Text>
      </View>
      <Text style={styles.comment}>{review.comment ? review.comment : '—'}</Text>
    </View>
  );
});

const useStyles = makeStyles(colors => ({
  row: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  date: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  comment: {
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
}));
