import { execFileSync } from 'node:child_process';
import { mkdirSync, unlinkSync, rmdirSync } from 'node:fs';

export default function setup() {
  mkdirSync('tests/.media', { recursive: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=15', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '3', '-movflags', '+faststart', 'tests/.media/film.mp4']);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1', '-c:a', 'libmp3lame', 'tests/.media/ambience.mp3']);
  return () => {
    unlinkSync('tests/.media/film.mp4');
    unlinkSync('tests/.media/ambience.mp3');
    rmdirSync('tests/.media');
  };
}
