import React, { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ComplaintService } from '@bystrobarista/core/services/ComplaintService';
import type { ApplicationId, ComplaintRef, DisputeId } from '@bystrobarista/core/types';
import { ComplaintDetailsView } from '../../components/complaints/ComplaintDetailsView';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type ParamList = {
  DisputeDetails: { applicationId?: string; disputeId?: string };
};

type Props = NativeStackScreenProps<ParamList, 'DisputeDetails'>;

export const DisputeDetailsScreen: React.FC<Props> = ({ route }) => {
  const { applicationId, disputeId } = route.params;
  const styles = useStyles();
  const colors = useThemeColors();
  const [complaintRef, setComplaintRef] = useState<ComplaintRef | null>(
    disputeId ? { kind: 'dispute', id: disputeId as DisputeId } : null
  );
  const [resolving, setResolving] = useState(!disputeId && !!applicationId);

  useEffect(() => {
    if (disputeId || !applicationId) return;
    let cancelled = false;
    const resolve = async () => {
      try {
        const ref = await ComplaintService.findMyDisputeForApplication(
          applicationId as ApplicationId
        );
        if (!cancelled) setComplaintRef(ref);
      } catch (error) {
        console.error('DisputeDetailsScreen: resolve failed', error);
      } finally {
        if (!cancelled) setResolving(false);
      }
    };
    resolve();
    return () => {
      cancelled = true;
    };
  }, [applicationId, disputeId]);

  if (resolving) {
    return <ActivityIndicator style={styles.loader} color={colors.primary} />;
  }
  return <ComplaintDetailsView complaintRef={complaintRef} />;
};

const useStyles = makeStyles(colors => ({
  loader: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
}));
