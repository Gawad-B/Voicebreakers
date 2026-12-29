import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDevices } from '../../src/ultimate/devices';

const refusal = (name: string) => new DOMException('no', name);

class FakeStream {
  readonly tracks: readonly string[];
  constructor(tracks: readonly string[]) {
    this.tracks = tracks;
  }
  getVideoTracks = () => this.tracks.filter((t) => t === 'video');
  getAudioTracks = () => this.tracks.filter((t) => t === 'audio');
}

/** A browser that gives what `give` returns, or refuses with what it throws. `known` is what it says about each permission. */
function browser(give: (asked: string) => FakeStream, known: (name: string) => string) {
  const asked: string[] = [];
  const getUserMedia = async (wanted: MediaStreamConstraints) => {
    const kinds = Object.keys(wanted).join('+');
    asked.push(kinds);
    return give(kinds);
  };
  const query = async ({ name }: { name: string }) => ({ state: known(name) });
  vi.stubGlobal('MediaStream', FakeStream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia }, permissions: { query } });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe('asking for the camera and mic', () => {
  it('asks once for both', async () => {
    const asked = browser(() => new FakeStream(['video', 'audio']), () => 'granted');
    expect(await openDevices(['camera', 'mic'])).toMatchObject({ camera: { stream: { tracks: ['video'] } }, mic: { stream: { tracks: ['audio'] } } });
    expect(asked).toEqual(['video+audio']);
  });

  it('asks nothing more after the player closed the prompt', async () => {
    const asked = browser(() => { throw refusal('NotAllowedError'); }, () => 'prompt');
    expect(await openDevices(['camera', 'mic'])).toEqual({ camera: { status: 'denied' }, mic: { status: 'denied' } });
    expect(asked).toEqual(['video+audio']);
  });

  it('still gets the camera when only the mic is blocked', async () => {
    const asked = browser((kinds) => {
      if (kinds.includes('audio')) throw refusal('NotAllowedError');
      return new FakeStream(['video']);
    }, (name) => (name === 'microphone' ? 'denied' : 'prompt'));
    expect(await openDevices(['camera', 'mic'])).toMatchObject({ camera: { stream: { tracks: ['video'] } }, mic: { status: 'denied' } });
    expect(asked).toEqual(['video+audio', 'video', 'audio']);
  });

  it('asks for each alone when the browser cannot tell why it was refused', async () => {
    const asked = browser(() => { throw refusal('NotAllowedError'); }, () => { throw new TypeError('not a permission'); });
    expect(await openDevices(['camera', 'mic'])).toEqual({ camera: { status: 'denied' }, mic: { status: 'denied' } });
    expect(asked).toEqual(['video+audio', 'video', 'audio']);
  });

  it('calls a device off when there is none', async () => {
    browser(() => { throw refusal('NotFoundError'); }, () => 'prompt');
    expect(await openDevices(['camera', 'mic'])).toEqual({ camera: { status: 'off' }, mic: { status: 'off' } });
  });
});
