import { describe, it, expect, vi, beforeEach } from "vitest";
import { decodePCM16ToFloat32, createAudioPlaybackContext } from "./audio-utils.js";

// Helper: encode raw bytes as base64 using Node's Buffer
function toBase64(int16Values: number[]): string {
  const int16 = new Int16Array(int16Values);
  return Buffer.from(int16.buffer).toString("base64");
}

describe("decodePCM16ToFloat32", () => {
  it("returns an empty Float32Array for an empty input", () => {
    const empty = Buffer.from(new Int16Array(0).buffer).toString("base64");
    const result = decodePCM16ToFloat32(empty);
    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(0);
  });

  it("output length equals half the number of decoded bytes (one sample per 2 bytes)", () => {
    // 4 int16 samples = 8 bytes → 4 float32 samples
    const base64 = toBase64([0, 100, 200, 300]);
    const result = decodePCM16ToFloat32(base64);
    expect(result.length).toBe(4);
  });

  it("converts PCM16 value 0 to Float32 0.0", () => {
    const base64 = toBase64([0]);
    const result = decodePCM16ToFloat32(base64);
    expect(result[0]).toBe(0);
  });

  it("converts PCM16 max (32767) to approximately +1.0", () => {
    const base64 = toBase64([32767]);
    const result = decodePCM16ToFloat32(base64);
    // 32767 / 32768 ≈ 0.99997
    expect(result[0]).toBeCloseTo(1.0, 3);
    expect(result[0]).toBeLessThanOrEqual(1.0);
  });

  it("converts PCM16 min (-32768) to exactly -1.0", () => {
    const base64 = toBase64([-32768]);
    const result = decodePCM16ToFloat32(base64);
    expect(result[0]).toBe(-1.0);
  });

  it("all output values are in the range [-1.0, 1.0]", () => {
    const samples = [-32768, -16384, -1, 0, 1, 16383, 32767];
    const base64 = toBase64(samples);
    const result = decodePCM16ToFloat32(base64);
    for (const v of result) {
      expect(v).toBeGreaterThanOrEqual(-1.0);
      expect(v).toBeLessThanOrEqual(1.0);
    }
  });

  it("correctly handles a sequence of known values", () => {
    // -32768 → -1.0, 0 → 0.0, 32767 → ~1.0
    const base64 = toBase64([-32768, 0, 32767]);
    const result = decodePCM16ToFloat32(base64);
    expect(result[0]).toBe(-1.0);
    expect(result[1]).toBe(0.0);
    expect(result[2]).toBeCloseTo(1.0, 3);
  });
});

describe("createAudioPlaybackContext", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("throws when workletPath is an empty string", async () => {
    await expect(createAudioPlaybackContext("")).rejects.toThrow(
      "workletPath is required for audio playback"
    );
  });

  it("creates AudioContext and connects the worklet node", async () => {
    const mockWorklet = { connect: vi.fn() };
    const mockCtx = {
      audioWorklet: {
        addModule: vi.fn().mockResolvedValue(undefined),
      },
      destination: {},
    };

    vi.stubGlobal(
      "AudioContext",
      vi.fn().mockImplementation(() => mockCtx)
    );
    vi.stubGlobal(
      "AudioWorkletNode",
      vi.fn().mockImplementation(() => mockWorklet)
    );

    const result = await createAudioPlaybackContext("/worklet.js");

    expect(result.ctx).toBe(mockCtx);
    expect(result.worklet).toBe(mockWorklet);
    expect(mockCtx.audioWorklet.addModule).toHaveBeenCalledWith("/worklet.js");
    expect(mockWorklet.connect).toHaveBeenCalledWith(mockCtx.destination);
  });

  it("uses the provided sample rate when creating AudioContext", async () => {
    const AudioContextMock = vi.fn().mockImplementation(() => ({
      audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
      destination: {},
    }));
    const AudioWorkletNodeMock = vi.fn().mockImplementation(() => ({
      connect: vi.fn(),
    }));

    vi.stubGlobal("AudioContext", AudioContextMock);
    vi.stubGlobal("AudioWorkletNode", AudioWorkletNodeMock);

    await createAudioPlaybackContext("/worklet.js", 48000);

    expect(AudioContextMock).toHaveBeenCalledWith({ sampleRate: 48000 });
  });

  it("defaults to 24000 Hz sample rate", async () => {
    const AudioContextMock = vi.fn().mockImplementation(() => ({
      audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
      destination: {},
    }));
    const AudioWorkletNodeMock = vi.fn().mockImplementation(() => ({
      connect: vi.fn(),
    }));

    vi.stubGlobal("AudioContext", AudioContextMock);
    vi.stubGlobal("AudioWorkletNode", AudioWorkletNodeMock);

    await createAudioPlaybackContext("/worklet.js");

    expect(AudioContextMock).toHaveBeenCalledWith({ sampleRate: 24000 });
  });
});
