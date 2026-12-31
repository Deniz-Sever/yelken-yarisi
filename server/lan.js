// Ev ağı: bu bilgisayarın yerel adresleri ve kimin bağlanabileceği.
const num = ip => ip.split('.').reduce((n, p) => n * 256 + +p, 0);
const home = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const VIRTUAL = /vethernet|wsl|virtualbox|vmware|hyper-v|docker|tailscale|zerotier|vpn|tun|tap|wireguard/i;

// yalnız ev tipi adresler; sanal kartlar ve VPN'ler dışarıda
function networks(all) {
  const out = [];
  for (const [name, list] of Object.entries(all)) if (!VIRTUAL.test(name)) for (const i of list) if (i.family === 'IPv4' && !i.internal && home(i.address)) out.push({ ip: i.address, mask: i.netmask });
  return out;
}
// bağlanan cihaz bu bilgisayar mı, ya da aynı ağda mı?
function allowed(remote, nets) {
  const ip = String(remote || '').replace(/^::ffff:/, '');
  if (ip === '127.0.0.1') return true;
  if (!/^\d+(\.\d+){3}$/.test(ip) || !home(ip)) return false;
  return nets.some(n => { const size = 2 ** 32 - num(n.mask); return Math.floor(num(ip) / size) === Math.floor(num(n.ip) / size); });
}
module.exports = { networks, allowed };
