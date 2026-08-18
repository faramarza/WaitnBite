import { Ionicons } from '@expo/vector-icons';
import { RecordingPresets, useAudioRecorder, requestRecordingPermissionsAsync } from 'expo-audio';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { ModalHeader } from '../../src/components/ModalHeader';
import { TextField } from '../../src/components/fields';
import { AppText, Button, Card, Chip, ProBadge, Row } from '../../src/components/ui';
import { services } from '../../src/services';
import { createCandidate, recordUsage } from '../../src/state/actions';
import { checkFeature } from '../../src/state/entitlements';
import { getState } from '../../src/state/store';
import { useTheme } from '../../src/theme';

const EXAMPLES = [
  'grilled chicken, a cup of rice and half an avocado',
  '2 eggs, 2 slices of toast with butter, black coffee',
  'burrito bowl with chicken and a diet soda',
];

/**
 * Describe a meal in words — typed or spoken.
 *
 * The transcript is always shown as editable text before parsing: speech
 * recognition gets food words wrong often enough that silently trusting it
 * would poison the day's numbers.
 */
export default function Describe() {
  const theme = useTheme();
  const router = useRouter();

  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const startRecording = async () => {
    const access = checkFeature(getState(), 'voiceLogging');
    if (!access.allowed) {
      router.push('/paywall');
      return;
    }

    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Microphone access needed', 'Allow the microphone to describe meals out loud.');
      return;
    }

    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      Alert.alert('Microphone unavailable', 'Something else may be using it. You can type instead.');
    }
  };

  const stopRecording = async () => {
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
    } catch {
      // Nothing was captured; the typed field is still there.
    }
    if (!uri) return;

    setTranscribing(true);
    try {
      const result = await services().speech.transcribe(uri);
      recordUsage('voiceLogs');
      setText((current) => (current ? `${current}, ${result.text}` : result.text));
      services().analytics.track('voice_transcribed');
    } catch {
      Alert.alert('Couldn’t transcribe that', 'You can type the meal instead.');
    } finally {
      setTranscribing(false);
    }
  };

  const analyze = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const parsed = await services().nutrition.parseDescription(text);
      if (parsed.items.length === 0) {
        Alert.alert(
          'Nothing recognised',
          'Try naming the foods separately, like “chicken breast, rice, avocado”.',
        );
        return;
      }
      createCandidate({
        items: parsed.items,
        name: summarize(text),
        source: 'text',
        confidence: parsed.confidence,
      });
      if (parsed.unmatched.length > 0) {
        services().analytics.track('description_partially_parsed', { unmatched: parsed.unmatched });
      }
      router.push('/afford/review');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ModalHeader title="Describe the meal" subtitle="Type it, or hold the mic" showBack />

      <View style={{ flex: 1, paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md }}>
        <TextField
          value={text}
          onChange={setText}
          multiline
          autoFocus
          placeholder="e.g. grilled chicken, a cup of rice, half an avocado and a spoon of sauce"
        />

        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="overline" tone="tertiary">
            EXAMPLES
          </AppText>
          <Row gap={theme.spacing.xs} style={{ flexWrap: 'wrap' }}>
            {EXAMPLES.map((example) => (
              <Chip key={example} label={example} onPress={() => setText(example)} />
            ))}
          </Row>
        </View>

        <Card elevation="none" style={{ backgroundColor: theme.colors.cardAlt }}>
          <Row gap={theme.spacing.sm}>
            <Pressable
              onPressIn={() => void startRecording()}
              onPressOut={() => void stopRecording()}
              accessibilityRole="button"
              accessibilityLabel="Hold to record your meal description"
              style={({ pressed }) => ({
                width: 56,
                height: 56,
                borderRadius: 28,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: recorder.isRecording || pressed ? theme.colors.over : theme.colors.accent,
              })}
            >
              <Ionicons name="mic" size={24} color={theme.colors.accentText} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Row gap={6}>
                <AppText variant="callout">
                  {recorder.isRecording ? 'Listening…' : transcribing ? 'Transcribing…' : 'Hold to speak'}
                </AppText>
                <ProBadge />
              </Row>
              <AppText variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
                {recorder.isRecording
                  ? 'Release when you’re done'
                  : 'We’ll show the transcript so you can fix it before it counts'}
              </AppText>
            </View>
          </Row>
        </Card>
      </View>

      <View style={{ padding: theme.spacing.lg }}>
        <Button
          title="See what this does to my day"
          size="lg"
          loading={busy}
          disabled={!text.trim()}
          onPress={() => void analyze()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Turns free text into a short meal name for the timeline. */
function summarize(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= 34) return capitalize(clean);
  return `${capitalize(clean.slice(0, 31))}…`;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
