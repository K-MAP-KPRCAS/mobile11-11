import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography } from '../theme/tokens';

export const AppButton: React.FC<{
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}> = ({ title, onPress, variant = 'primary', loading, disabled, style }) => {
  const bg =
    variant === 'danger'
      ? colors.danger
      : variant === 'secondary'
      ? colors.surface
      : colors.primary;
  const fg = variant === 'secondary' ? colors.text : '#FFFFFF';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        { backgroundColor: bg, borderColor: variant === 'secondary' ? colors.border : bg },
        (disabled || loading) && { opacity: 0.6 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};

export const AppInput: React.FC<TextInputProps & { label: string; error?: string }> = ({
  label,
  error,
  style,
  ...props
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      placeholderTextColor={colors.textMuted}
      style={[styles.input, error && { borderColor: colors.danger }, style]}
      {...props}
    />
    {error ? <Text style={styles.errorText}>{error}</Text> : null}
  </View>
);

export const Card: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({
  children,
  style,
}) => <View style={[styles.card, style]}>{children}</View>;

export const StatusBadge: React.FC<{ label: string }> = ({ label }) => {
  const normalized = label.toLowerCase();
  let bg: string = colors.infoSoft;
  let fg: string = colors.info;
  if (['operational', 'resolved'].includes(normalized)) {
    bg = colors.successSoft;
    fg = colors.success;
  } else if (['due_soon', 'due_today', 'upcoming', 'in_progress', 'medium'].includes(normalized)) {
    bg = colors.warningSoft;
    fg = colors.warning;
  } else if (['overdue', 'open', 'high', 'critical', 'under_repair'].includes(normalized)) {
    bg = colors.dangerSoft;
    fg = colors.danger;
  }
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label.replace(/_/g, ' ').toUpperCase()}</Text>
    </View>
  );
};

export const LoadingView: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <View style={styles.center}>
    <ActivityIndicator size="large" color={colors.primary} />
    <Text style={[typography.caption, { marginTop: spacing.sm }]}>{label}</Text>
  </View>
);

export const EmptyState: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
    <Text style={typography.subtitle}>{title}</Text>
    {subtitle ? (
      <Text style={[typography.caption, { marginTop: spacing.xs, textAlign: 'center' }]}>
        {subtitle}
      </Text>
    ) : null}
  </Card>
);

export const SyncBanner: React.FC<{ isOnline: boolean; pendingCount: number }> = ({
  isOnline,
  pendingCount,
}) => {
  if (isOnline && pendingCount === 0) return null;
  return (
    <View style={[styles.banner, { backgroundColor: isOnline ? colors.warningSoft : colors.dangerSoft }]}>
      <Text style={{ color: isOnline ? colors.warning : colors.danger, fontSize: 12, fontWeight: '600' }}>
        {isOnline
          ? `${pendingCount} offline change(s) pending sync`
          : `Offline mode — ${pendingCount} change(s) queued safely`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '600' },
  fieldWrap: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.text,
  },
  errorText: { color: colors.danger, fontSize: 12, marginTop: spacing.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 10, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  banner: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    marginBottom: spacing.md,
  },
});
