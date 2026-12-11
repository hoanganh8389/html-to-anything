// --share: a temporary public https address for the app, through a free tunnel.
// cloudflared (Cloudflare quick tunnel) when installed, otherwise ssh to localhost.run (ssh ships with
// Windows 10+, macOS and Linux). The link lasts while the command runs; the app's key still guards it.
import { spawn, spawnSync } from 'node:child_process';

function has(cmd) {
  const r = spawnSync(cmd, ['--version'], { stdio: 'ignore', shell: false, timeout: 5000 });
  return !r.error;
}

function watch(child, pattern, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const onData = (d) => {
      buf += d.toString();
      const m = pattern.exec(buf);
      if (m) { cleanup(); resolve(m[0]); }
      if (buf.length > 100_000) buf = buf.slice(-10_000);
    };
    const onExit = (code) => { cleanup(); reject(new Error(`the tunnel stopped (exit ${code}). ${buf.trim().split('\n').slice(-3).join(' ')}`)); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('no public address after 30 seconds')); }, timeoutMs);
    function cleanup() { clearTimeout(timer); child.stdout?.off('data', onData); child.stderr?.off('data', onData); child.off('exit', onExit); }
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.on('exit', onExit);
  });
}

/** Open a tunnel to http://127.0.0.1:<port>. Returns { url, via, stop() }. */
export async function openTunnel(port, { timeoutMs = 30_000 } = {}) {
  const local = `http://127.0.0.1:${port}`;
  let child, via, pattern;
  if (has('cloudflared')) {
    via = 'cloudflared';
    child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', local], { stdio: ['ignore', 'pipe', 'pipe'] });
    pattern = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
  } else if (has('ssh')) {
    via = 'localhost.run';
    child = spawn('ssh', [
      '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes',
      '-R', `80:127.0.0.1:${port}`, 'nokey@localhost.run',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    pattern = /https:\/\/[a-z0-9-]+\.lhr\.life/;
  } else {
    throw new Error('no tunnel tool found. Install cloudflared (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) or OpenSSH, or use --lan on the same Wi-Fi.');
  }
  try {
    const url = await watch(child, pattern, timeoutMs);
    return { url, via, stop: () => child.kill() };
  } catch (e) {
    child.kill();
    throw e;
  }
}
