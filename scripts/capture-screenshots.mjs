import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9222;
const USER_DATA_DIR = '/tmp/reparena-chrome-profile-' + Date.now();

// Start Chrome Headless with Remote Debugging
const chromeProc = spawn(CHROME_PATH, [
  '--headless=new',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + USER_DATA_DIR,
  '--window-size=1440,920',
  '--hide-scrollbars',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  'http://localhost:4173/',
], {
  detached: false,
  stdio: 'ignore'
});

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCdp(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (res.ok) {
        const tabs = await res.json();
        if (tabs.length > 0 && tabs[0].webSocketDebuggerUrl) {
          return tabs[0];
        }
      }
    } catch (e) {
      // wait and retry
    }
    await sleep(300);
  }
  throw new Error('Failed to connect to Chrome CDP within timeout');
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });

    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      }
    };
  }

  send(method, params = {}) {
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function main() {
  console.log('Connecting to headless Chrome...');
  const tab = await waitForCdp();
  const client = new CDPClient(tab.webSocketDebuggerUrl);
  await client.connect();

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1.5,
    mobile: false
  });

  // Seed guest user state in localStorage
  const guestData = {
    user: {
      id: 'guest-prime',
      email: 'warrior@reparena.game',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    },
    profile: {
      id: 'guest-prime',
      username: 'Warrior_Prime',
      avatar_url: null,
      total_reps: 142,
      total_workouts: 12,
      best_form_score: 96,
      current_streak: 5,
      created_at: new Date().toISOString(),
    }
  };

  const seedScript = `
    localStorage.setItem('reparena_guest', JSON.stringify(${JSON.stringify(guestData)}));
  `;
  await client.send('Runtime.evaluate', { expression: seedScript });

  const pages = [
    { url: 'http://localhost:4173/', file: '01-landing-hero.png', name: 'Landing Hero Page', wait: 2000 },
    { url: 'http://localhost:4173/dashboard', file: '02-player-dashboard.png', name: 'Player Dashboard', wait: 2000 },
    { url: 'http://localhost:4173/exercise-lab', file: '03-exercise-lab.png', name: 'Exercise Lab', wait: 2000 },
    { url: 'http://localhost:4173/battle/DEMO', file: '04-boss-battle.png', name: 'Boss Battle Arena', wait: 2500 },
    { url: 'http://localhost:4173/evaluation', file: '05-ai-evaluation.png', name: 'Academic AI Evaluation', wait: 2000 },
    { url: 'http://localhost:4173/leaderboard', file: '06-leaderboard.png', name: 'Multiplayer Leaderboard', wait: 1500 },
  ];

  for (const page of pages) {
    console.log(`Capturing ${page.name} (${page.url})...`);
    await client.send('Page.navigate', { url: page.url });
    await sleep(page.wait);

    const { data } = await client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    });

    const outPath = path.join(SCREENSHOT_DIR, page.file);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log(`Saved screenshot: ${outPath} (${(data.length * 0.75 / 1024).toFixed(1)} KB)`);
  }

  client.close();
  chromeProc.kill('SIGTERM');
  try {
    fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
  } catch (e) {}

  console.log('All screenshots captured successfully in docs/screenshots/');
}

main().catch((err) => {
  console.error('Error in capture script:', err);
  chromeProc.kill('SIGTERM');
  process.exit(1);
});
