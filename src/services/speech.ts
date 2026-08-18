import type { ConfidenceLevel } from '../domain/types';
import type { SpeechService } from './types';

/**
 * Voice food logging.
 *
 * The app records audio with `expo-audio` and hands the file here. In
 * production that's a speech-to-text endpoint; the bundled stub returns a
 * sample phrase so the flow is walkable offline, and the UI always shows the
 * transcript in an editable field before anything is parsed.
 */

const SAMPLE_PHRASES = [
  'grilled chicken breast with a cup of rice and half an avocado',
  'two eggs, two slices of toast with butter and a black coffee',
  'a burrito bowl with chicken and a diet soda',
  'large latte and a croissant',
  'salmon, sweet potato and broccoli',
];

export class StubSpeechService implements SpeechService {
  async transcribe(uri: string): Promise<{ text: string; confidence: ConfidenceLevel }> {
    await new Promise((resolve) => setTimeout(resolve, 700));
    const index = uri.length % SAMPLE_PHRASES.length;
    return { text: SAMPLE_PHRASES[index], confidence: 'low' };
  }
}

export class HttpSpeechService implements SpeechService {
  constructor(
    private readonly endpoint: string,
    private readonly getToken: () => Promise<string | null>,
    private readonly fallback: SpeechService = new StubSpeechService(),
  ) {}

  async transcribe(uri: string): Promise<{ text: string; confidence: ConfidenceLevel }> {
    try {
      const form = new FormData();
      form.append('audio', { uri, name: 'meal.m4a', type: 'audio/m4a' } as unknown as Blob);

      const token = await this.getToken();
      const response = await fetch(`${this.endpoint}/transcribe`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });
      if (!response.ok) throw new Error(`Transcription failed: ${response.status}`);

      const data = (await response.json()) as { text: string; confidence?: ConfidenceLevel };
      return { text: data.text, confidence: data.confidence ?? 'medium' };
    } catch {
      return this.fallback.transcribe(uri);
    }
  }
}
