// scripts/stop.mjs — остановка dev-сервера по номеру порта.
import { execSync } from 'node:child_process';
const port = Number(process.argv[2] || process.env.PORT || 5173);
const win = process.platform === 'win32';
let pids = [];
try {
  if (win) {
    const out = execSync(`netstat -ano -p TCP`, { encoding: 'utf8' });
    for (const line of out.split('\n')) {
      if (!/LISTENING/i.test(line)) continue;
      const parts = line.trim().split(/\s+/);
      if (parts[1] && parts[1].endsWith(':' + port)) pids.push(parts[parts.length - 1]);
    }
  } else {
    pids = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' }).trim().split('\n');
  }
} catch { console.log(`Порт ${port} никем не занят.`); process.exit(0); }
pids = [...new Set(pids.filter(Boolean))];
if (!pids.length) { console.log(`Порт ${port} никем не занят.`); process.exit(0); }
for (const pid of pids) {
  try { execSync(win ? `taskkill /PID ${pid} /F` : `kill -9 ${pid}`); console.log(`✓ Остановлен процесс ${pid} на порту ${port}`); }
  catch (e) { console.log(`✗ Не удалось остановить ${pid}: ${e.message}`); }
}
console.log('Live Server (порт 5500) останавливается кнопкой Port: 5500 в статус-баре VS Code.');
