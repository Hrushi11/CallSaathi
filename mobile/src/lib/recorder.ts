/** Records one utterance from the microphone. */
export interface Recorder {
  /** Asks for the microphone and starts. False when it cannot record. */
  start(): Promise<boolean>;
  /** Stops and resolves with the recording's file address, or null. */
  stop(): Promise<string | null>;
  /** Stops and throws the recording away. */
  cancel(): void;
}

type ExpoAudio = typeof import('expo-audio');

/** Loaded lazily, so a build without the native module still starts. */
function load(): ExpoAudio | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy on purpose
    return require('expo-audio') as ExpoAudio;
  } catch {
    return null;
  }
}

/** The phone's microphone, through expo-audio. */
export function createMicRecorder(): Recorder {
  type Native = InstanceType<ExpoAudio['AudioModule']['AudioRecorder']>;
  let native: Native | null = null;
  const A = load();

  const release = async () => {
    // Hand the speaker back, or playback stays quiet on an iPhone.
    await A?.setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    }).catch(() => {});
  };

  return {
    async start() {
      if (!A) {
        return false;
      }
      try {
        const permission = await A.requestRecordingPermissionsAsync();
        if (!permission.granted) {
          return false;
        }
        await A.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        native = new A.AudioModule.AudioRecorder(
          A.RecordingPresets.HIGH_QUALITY,
        );
        await native.prepareToRecordAsync();
        native.record();
        return true;
      } catch {
        native = null;
        await release();
        return false;
      }
    },
    async stop() {
      const current = native;
      native = null;
      if (!current) {
        return null;
      }
      try {
        await current.stop();
        return current.uri;
      } catch {
        return null;
      } finally {
        await release();
      }
    },
    cancel() {
      const current = native;
      native = null;
      current
        ?.stop()
        .catch(() => {})
        .finally(() => {
          release().catch(() => {});
        });
    },
  };
}
