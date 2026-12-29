import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { DeviceStatus, GameUi, UltRecognizer } from '../../src/core/contracts';
import { createDevices } from '../../src/game/devices';

/** Its devices end up as given once they are asked for. */
class FakeRecognizer {
  camera: DeviceStatus = 'off';
  mic: DeviceStatus = 'off';
  readonly prepare: Mock<() => Promise<void>>;

  constructor(camera: DeviceStatus, mic: DeviceStatus) {
    this.prepare = vi.fn(async () => {
      this.camera = camera;
      this.mic = mic;
    });
  }
}

function setUp(camera: DeviceStatus, mic: DeviceStatus) {
  const recognizer = new FakeRecognizer(camera, mic);
  const ui = { setDevices: vi.fn(), setLoading: vi.fn(), show: vi.fn() };
  return { recognizer, ui, devices: createDevices(recognizer as unknown as UltRecognizer, ui as unknown as GameUi) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the camera and mic', () => {
  it('are asked for once, and only when the player starts a fight', async () => {
    const { recognizer, devices } = setUp('ready', 'ready');
    devices.update();
    devices.update();
    expect(recognizer.prepare).not.toHaveBeenCalled();
    expect(devices.shouldAsk()).toBe(true);
    await devices.ask();
    expect(recognizer.prepare).toHaveBeenCalledTimes(1);
    expect(devices.shouldAsk()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('are called missing only after the browser has looked', async () => {
    const { recognizer, ui, devices } = setUp('off', 'off');
    devices.prepare();
    recognizer.camera = 'asking';
    devices.update();
    expect(ui.setDevices.mock.lastCall).toEqual(['asking', 'off', false]);
    recognizer.camera = 'off';
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.setDevices.mock.lastCall).toEqual(['off', 'off', true]);
  });
});
