// Küçük WebSocket sunucusu (RFC 6455), paketsiz. Yalnızca kısa metin mesajları taşır.
// Cloudflare'e geçince bu dosya atılır: orada WebSocket hazır gelir.
const crypto = require('crypto');
const MAX = 4096;

function frame(op, data) {
  const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
  if (n >= 65536) { h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, data]);
}

// onOpen(conn): conn.send(obj), conn.close(), conn.onmessage(obj), conn.onclose()
module.exports = function accept(req, sock, head, onOpen) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') return sock.destroy();
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  let buf = Buffer.alloc(0), part = null, dead = false, alive = true;
  const conn = {
    send(o) { if (dead) return; if (sock.writableLength > 1e6) return sock.destroy(); sock.write(frame(1, Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)))); },
    close(code) { if (dead) return; const b = Buffer.alloc(2); b.writeUInt16BE(code || 1000); sock.end(frame(8, b)); },
    onmessage() { }, onclose() { }
  };
  const beat = setInterval(() => { if (!alive) return sock.destroy(); alive = false; sock.write(frame(9, Buffer.alloc(0))); }, 10000);
  sock.on('close', () => { if (dead) return; dead = true; clearInterval(beat); conn.onclose(); });
  sock.on('error', () => sock.destroy());
  function text(b) { let o; try { o = JSON.parse(b.toString('utf8')); } catch (e) { return; } if (o && typeof o === 'object') conn.onmessage(o); }
  function read(d) {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2 && !dead) {
      const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, p = 2;
      if (!(buf[1] & 128) || n === 127) return sock.destroy();           // istemci çerçevesi maskeli ve kısa olmalı
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); p = 4; }
      if (n > MAX) return sock.destroy();
      if (buf.length < p + 4 + n) return;
      const m = buf.subarray(p, p + 4), b = Buffer.from(buf.subarray(p + 4, p + 4 + n)); for (let i = 0; i < n; i++) b[i] ^= m[i & 3];
      buf = buf.subarray(p + 4 + n); alive = true;
      if (op === 8) return conn.close();
      if (op === 9) sock.write(frame(10, b));
      else if (op === 1) { if (fin) text(b); else part = b; }
      else if (op === 0 && part) { part = Buffer.concat([part, b]); if (part.length > MAX) return sock.destroy(); if (fin) { text(part); part = null; } }
    }
  }
  sock.on('data', read);
  onOpen(conn);
  if (head && head.length) read(head);
};
