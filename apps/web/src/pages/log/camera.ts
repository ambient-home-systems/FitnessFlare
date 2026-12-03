/*
 * The phone's back camera, for scanning (T1.17). Asked for only when the
 * member presses Scan. The light is offered only where the camera says it
 * has one (`torch` in its capabilities); iOS Safari may not.
 */

export type Camera = {
  stream: MediaStream;
  /** Whether the light can be turned on. */
  hasLight: boolean;
  setLight: (on: boolean) => Promise<boolean>;
  stop: () => void;
};

export async function openCamera(): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException("No camera", "NotFoundError");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  const track = stream.getVideoTracks()[0];
  const capabilities = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
    torch?: boolean;
  };
  return {
    stream,
    hasLight: capabilities.torch === true,
    setLight: async (on) => {
      try {
        await track?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
        return on;
      } catch {
        return !on;
      }
    },
    stop: () => {
      for (const t of stream.getTracks()) t.stop();
    },
  };
}
