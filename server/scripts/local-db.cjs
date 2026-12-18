const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawnSync } = require('node:child_process');

const serverRoot = path.resolve(__dirname, '..');
const pgRoot = path.join(serverRoot, 'postgres');
const binDir = path.join(pgRoot, 'pgsql', 'bin');
const dataDir = path.join(pgRoot, 'data');
const logFile = path.join(pgRoot, 'postgres.log');
const configMeta = path.join(pgRoot, 'cluster.json');
const envPath = path.join(serverRoot, '.env');
const dbName = 'nitchat_type';
const dbUser = 'postgres';

const exe = (name) => path.join(binDir, name + (process.platform === 'win32' ? '.exe' : ''));

function run(name, args, options = {}) {
  const result = spawnSync(exe(name), args, {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 30000,
    ...options,
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim();
    throw new Error(`${name} failed${detail ? `: ${detail}` : ''}`);
  }
  return result.stdout;
}

function isRunning() {
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) return false;
  const res = spawnSync(exe('pg_ctl'), ['-D', dataDir, 'status'], { windowsHide: true, stdio: 'ignore' });
  return res.status === 0;
}

function canBindPort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)));
  });
}

async function pickPort(preferred = 5433) {
  if (await canBindPort(preferred)) return preferred;
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function start() {
  if (!fs.existsSync(exe('pg_ctl'))) {
    throw new Error('Local PostgreSQL binaries not found at server/postgres/pgsql/bin');
  }

  let meta = fs.existsSync(configMeta) ? JSON.parse(fs.readFileSync(configMeta, 'utf8')) : null;

  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    fs.mkdirSync(pgRoot, { recursive: true });
    const password = crypto.randomBytes(16).toString('hex');
    const pwFile = path.join(pgRoot, 'pw.tmp');
    fs.writeFileSync(pwFile, `${password}\n`, { mode: 0o600 });
    try {
      run('initdb', [
        '-D', dataDir,
        '-U', dbUser,
        `--pwfile=${pwFile}`,
        '--auth=scram-sha-256',
        '--encoding=UTF8',
        '--locale=C',
      ]);
    } finally {
      if (fs.existsSync(pwFile)) fs.unlinkSync(pwFile);
    }
    const port = await pickPort(5433);
    meta = { port, dbName, dbUser, password };
    fs.writeFileSync(configMeta, JSON.stringify(meta, null, 2));
  }

  if (!isRunning()) {
    // Re-check port in case previous port was taken while stopped
    if (!(await canBindPort(meta.port))) {
      meta.port = await pickPort(5433);
      fs.writeFileSync(configMeta, JSON.stringify(meta, null, 2));
    }
    run('pg_ctl', [
      '-D', dataDir,
      '-l', logFile,
      '-o', `-h 127.0.0.1 -p ${meta.port} -c max_connections=40 -c shared_buffers=32MB`,
      '-w', 'start',
    ], { stdio: 'ignore' });
  }

  // Ensure database exists
  const env = { ...process.env, PGPASSWORD: meta.password };
  const existsOut = run('psql', [
    '-h', '127.0.0.1',
    '-p', String(meta.port),
    '-U', dbUser,
    '-d', 'postgres',
    '-tAc', `SELECT 1 FROM pg_database WHERE datname='${dbName}'`,
  ], { env }).trim();

  if (existsOut !== '1') {
    run('createdb', ['-h', '127.0.0.1', '-p', String(meta.port), '-U', dbUser, dbName], { env });
  }

  const databaseUrl = `postgresql://${dbUser}:${meta.password}@127.0.0.1:${meta.port}/${dbName}?schema=lyrics_typing`;
  if (!fs.existsSync(envPath)) {
    fs.writeFileSync(
      envPath,
      `PORT=5050\nNODE_ENV=development\nDATABASE_URL="${databaseUrl}"\nCLIENT_URL=http://localhost:5173\n`,
      'utf8'
    );
  }

  console.log(`Local PostgreSQL ready on 127.0.0.1:${meta.port}/${dbName}`);
}

function stop() {
  if (!isRunning()) {
    console.log('Local PostgreSQL is already stopped.');
    return;
  }
  run('pg_ctl', ['-D', dataDir, '-m', 'fast', '-w', 'stop']);
  console.log('Local PostgreSQL stopped.');
}

const action = process.argv[2] || 'start';
if (action === 'stop') {
  stop();
} else {
  start().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
