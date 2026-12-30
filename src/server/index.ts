import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import type { ClientMessage } from '../shared/protocol';
import { buildLanUrls, generateRoomQrSvg, generateTerminalQr } from './network';
import { RoomManager } from './room-manager';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

export async function startLanServer(options?: {
  port?: number;
  devMode?: boolean;
  dataDir?: string;
  silent?: boolean;
}): Promise<{ server: http.Server; roomManager: RoomManager; port: number; close: () => Promise<void> }> {
  const port = options?.port ?? Number(process.env.PORT || 8080);
  const devMode = options?.devMode ?? process.argv.includes('--dev');
  const roomManager = new RoomManager(port, options?.dataDir);
  const distDir = path.resolve(process.cwd(), 'dist', 'client');

  let viteMiddleware: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void) | null = null;
  let closeVite: (() => Promise<void>) | null = null;

  if (devMode) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteMiddleware = (req, res, next) => vite.middlewares(req, res, next);
    closeVite = () => vite.close();
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (urlObj.pathname === '/api/lan-info') {
      const roomCode = urlObj.searchParams.get('room') ?? undefined;
      const urls = buildLanUrls(port, roomCode);
      const qrSvg = await generateRoomQrSvg(urls[0]!);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          port,
          urls,
          qrSvg,
          activeRooms: roomManager.getActiveRoomCodes(),
        }),
      );
      return;
    }

    if (urlObj.pathname === '/api/replays' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ replays: roomManager.replayStore.listReplays() }));
      return;
    }

    if (urlObj.pathname.startsWith('/api/replays/') && req.method === 'GET') {
      const replayId = decodeURIComponent(urlObj.pathname.slice('/api/replays/'.length));
      const payload = roomManager.replayStore.getReplayForViewer(replayId);
      if (!payload) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ errorRu: 'Запись партии не найдена.' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(payload));
      return;
    }

    if (viteMiddleware) {
      viteMiddleware(req, res, () => {
        res.writeHead(404);
        res.end('Not found');
      });
      return;
    }

    let filePath = path.join(distDir, urlObj.pathname === '/' ? 'index.html' : urlObj.pathname);
    if (!filePath.startsWith(distDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Сначала выполните npm run build (или запустите npm run dev).');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  });

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as ClientMessage;
        void roomManager.handleMessage(ws, parsed);
      } catch (err) {
        console.warn('Invalid WS message:', err);
      }
    });
    ws.on('close', () => roomManager.handleDisconnect(ws));
  });

  await new Promise<void>((resolve) => {
    server.listen(port, '0.0.0.0', () => resolve());
  });

  const boundAddr = server.address();
  const actualPort = typeof boundAddr === 'object' && boundAddr ? boundAddr.port : port;

  if (!options?.silent) {
    const urls = buildLanUrls(actualPort);
    const qrAscii = await generateTerminalQr(urls[0]!);
    console.log('\n======================================================');
    console.log('  ROOT — ЛЕСНАЯ ВОЙНА (LAN-СЕРВЕР АКТИВЕН)');
    console.log('======================================================');
    console.log(`  Экран стола (ПК/ТВ):  http://localhost:${actualPort}/table`);
    for (const u of urls) {
      console.log(`  Вход с телефонов Wi-Fi: ${u}`);
    }
    console.log('\n  Отсканируй с телефона в той же Wi-Fi сети:\n');
    console.log(qrAscii);
  }

  return {
    server,
    roomManager,
    port: actualPort,
    close: async () => {
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (closeVite) await closeVite();
    },
  };
}

const resolvedEntry = process.argv[1] ? path.resolve(process.argv[1]).toLowerCase() : '';
const isMainEntry =
  resolvedEntry.endsWith(path.join('src', 'server', 'index.ts').toLowerCase()) ||
  resolvedEntry.endsWith(path.join('dist', 'server', 'index.mjs').toLowerCase());

if (isMainEntry) {
  void startLanServer();
}
