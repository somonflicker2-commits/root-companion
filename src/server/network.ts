import os from 'node:os';
import QRCode from 'qrcode';

export function detectLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];

  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }

  // Prefer standard home Wi-Fi subnets (192.168.x.x / 10.x.x.x / 172.16-31.x.x) first
  ips.sort((a, b) => {
    const score = (ip: string) =>
      ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2;
    return score(a) - score(b);
  });

  return ips.length > 0 ? ips : ['127.0.0.1'];
}

export function buildLanUrls(port: number, roomCode?: string): string[] {
  const ips = detectLanIpv4Addresses();
  const suffix = roomCode ? `/?room=${encodeURIComponent(roomCode)}` : '/';
  return ips.map((ip) => `http://${ip}:${port}${suffix}`);
}

export async function generateRoomQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    color: {
      dark: '#f3ead8',
      light: '#1c221d',
    },
  });
}

export async function generateTerminalQr(url: string): Promise<string> {
  return QRCode.toString(url, { type: 'terminal', small: true });
}
