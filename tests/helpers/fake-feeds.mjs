// Builds the fake camera and mic feeds for the browser tests in downloads/fake. Needs ffmpeg.
// The hand photos are MediaPipe's own test pictures; the shouts are synthetic (tests/fixtures/audio).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const PHOTOS = 'downloads/hand-photos', OUT = 'downloads/fake', AUDIO = 'tests/fixtures/audio';
const SOURCE = 'https://storage.googleapis.com/mediapipe-assets';
/** A feed older than what it is made from would test yesterday's shout. */
const fresh = (feed, source) => existsSync(feed) && statSync(feed).mtimeMs >= statSync(source).mtimeMs;
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

export async function buildFeeds() {
  mkdirSync(PHOTOS, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  for (const name of ['pointing_up.jpg', 'fist.jpg']) {
    if (existsSync(path.join(PHOTOS, name))) continue;
    const res = await fetch(`${SOURCE}/${name}`);
    if (!res.ok) throw new Error(`could not download ${name}: ${res.status}`);
    writeFileSync(path.join(PHOTOS, name), Buffer.from(await res.arrayBuffer()));
  }
  const still = (name) => ['-loop', '1', '-t', '6', '-i', path.join(PHOTOS, name)];
  const grey = ['-f', 'lavfi', '-i', 'color=c=0x777777:s=640x480:r=15:d=6'];
  const video = ['-t', '6', '-r', '15', '-c:v', 'mjpeg', '-q:v', '3', '-an'];
  // The hand appears after 1.5 s, so a test can see "nothing yet" turn into "sign read".
  const show = "[1]scale=640:480:force_original_aspect_ratio=decrease[a];[0][a]overlay=x=(640-w)/2:y=(480-h)/2:enable='gte(t,1.5)'";
  for (const [feed, photo] of [['one', 'pointing_up.jpg'], ['fist', 'fist.jpg']]) {
    if (!fresh(`${OUT}/${feed}.mjpeg`, path.join(PHOTOS, photo))) ff([...grey, ...still(photo), '-filter_complex', show, ...video, `${OUT}/${feed}.mjpeg`]);
  }
  for (const name of ['tamsin-a', 'juno-a', 'decoy-a']) {
    if (!fresh(`${OUT}/${name}.wav`, `${AUDIO}/${name}.wav`)) ff(['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=0.9', '-i', `${AUDIO}/${name}.wav`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=0.9',
      '-filter_complex', '[1]aresample=48000[s];[0][s][2]concat=n=3:v=0:a=1', '-c:a', 'pcm_s16le', `${OUT}/${name}.wav`]);
  }
}

/** Chromium flags that play a feed as the camera and mic and accept the permission question. */
export const feedFlags = (video, audio) => ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${path.resolve(OUT, video)}`, `--use-file-for-fake-audio-capture=${path.resolve(OUT, audio)}`];

/** Makes a page behave as if the person said no, or has no camera or mic. */
export const refuseDevices = (page, error = 'NotAllowedError', only = null) => page.addInitScript(({ error: name, only: kind }) => {
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (want) => {
    const alone = kind && want[kind] && !(kind === 'video' ? want.audio : want.video);
    return alone ? real(want) : Promise.reject(new DOMException('test', name));
  };
}, { error, only });
