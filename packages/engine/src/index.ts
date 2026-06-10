import express, { Request, Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import * as path from 'path';
import * as fs from 'fs';
import { Client, LocalAuth, MessageMedia } from 'whatsapp-web.js';
import * as qrcode from 'qrcode';

const app = express();
const server = createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: '*' },
  path: '/events',
});

app.use(express.json({ limit: '50mb' }));

const PORT = process.env.PORT || 2880;
const SESSIONS_PATH = process.env.SESSIONS_PATH || './sessions';

// In-memory session store
interface SessionState {
  client: Client;
  status: string;
  qrCode: string | null;
  phoneNumber: string | null;
  pushName: string | null;
}

const sessions = new Map<string, SessionState>();
const CHROMIUM_LOCK_FILES = ['SingletonCookie', 'SingletonLock', 'SingletonSocket'];

function emitEvent(sessionId: string, event: string, data: unknown) {
  io.emit('message', {
    type: 'event',
    payload: { event, sessionId, data },
    timestamp: new Date().toISOString(),
  });
}

function createClient(sessionId: string): Client {
  cleanupStaleChromiumLocks(sessionId);

  return new Client({
    authStrategy: new LocalAuth({
      clientId: sessionId,
      dataPath: path.resolve(SESSIONS_PATH),
    }),
    puppeteer: {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
      ],
    },
  });
}

function cleanupStaleChromiumLocks(sessionId: string) {
  const sessionPath = path.join(path.resolve(SESSIONS_PATH), `session-${sessionId}`);

  for (const lockFile of CHROMIUM_LOCK_FILES) {
    const lockPath = path.join(sessionPath, lockFile);
    try {
      fs.rmSync(lockPath, { force: true, recursive: true });
    } catch (err) {
      console.warn(`[Engine] Could not remove stale Chromium lock ${lockPath}:`, err);
    }
  }
}

// GET /health
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', sessions: sessions.size, timestamp: new Date().toISOString() });
});

// POST /sessions/:id/start
app.post('/sessions/:id/start', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;

  if (sessions.has(sessionId)) {
    const state = sessions.get(sessionId)!;
    return res.json({
      success: true,
      sessionId,
      status: state.status,
      phoneNumber: state.phoneNumber,
      alreadyStarted: true,
    });
  }

  const client = createClient(sessionId);
  const state: SessionState = {
    client,
    status: 'initializing',
    qrCode: null,
    phoneNumber: null,
    pushName: null,
  };
  sessions.set(sessionId, state);

  client.on('qr', async (qr: string) => {
    try {
      const qrDataUrl = await qrcode.toDataURL(qr);
      state.qrCode = qrDataUrl;
      state.status = 'qr_ready';
      emitEvent(sessionId, 'session.qr', { qrCode: qrDataUrl });
      emitEvent(sessionId, 'session.status', { status: 'qr_ready' });
    } catch (err) {
      console.error('QR generation error:', err);
    }
  });

  client.on('authenticated', () => {
    state.status = 'authenticating';
    state.qrCode = null;
    emitEvent(sessionId, 'session.status', { status: 'authenticating' });
  });

  client.on('ready', () => {
    try {
      const info = (client as any).info;
      state.phoneNumber = info?.wid?.user || null;
      state.pushName = info?.pushname || null;
      state.status = 'ready';
      emitEvent(sessionId, 'session.status', { status: 'ready', phone: state.phoneNumber, pushName: state.pushName });
    } catch (err) {
      state.status = 'ready';
      emitEvent(sessionId, 'session.status', { status: 'ready' });
    }
  });

  client.on('message', async (msg) => {
    const incomingMessage = {
      id: msg.id._serialized,
      from: msg.from,
      to: msg.to,
      chatId: msg.from,
      body: msg.body,
      type: msg.type,
      timestamp: msg.timestamp,
      fromMe: msg.fromMe,
      isGroup: msg.from.endsWith('@g.us'),
    };

    if (msg.hasMedia) {
      try {
        const media = await msg.downloadMedia();
        if (media) {
          (incomingMessage as any).media = {
            mimetype: media.mimetype,
            filename: media.filename || undefined,
            data: media.data,
          };
        }
      } catch (err) {
        console.error('Media download error:', err);
      }
    }

    emitEvent(sessionId, 'message.received', incomingMessage);
  });

  client.on('message_ack', (msg, ack) => {
    emitEvent(sessionId, 'message.ack', { messageId: msg.id._serialized, ack });
  });

  client.on('disconnected', (reason: string) => {
    state.status = 'disconnected';
    emitEvent(sessionId, 'session.status', { status: 'disconnected', reason });
    sessions.delete(sessionId);
  });

  client.on('auth_failure', () => {
    state.status = 'failed';
    emitEvent(sessionId, 'session.status', { status: 'failed' });
    sessions.delete(sessionId);
  });

  try {
    await client.initialize();
    res.json({ success: true, sessionId, status: state.status });
  } catch (err) {
    sessions.delete(sessionId);
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// POST /sessions/:id/stop
app.post('/sessions/:id/stop', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  try {
    await state.client.destroy();
    sessions.delete(sessionId);
    res.json({ success: true, sessionId, status: 'disconnected' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// GET /sessions/:id/qr
app.get('/sessions/:id/qr', (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status === 'ready') {
    return res.status(400).json({ success: false, error: 'Session already authenticated' });
  }

  if (!state.qrCode) {
    return res.status(400).json({ success: false, error: 'QR code not ready yet' });
  }

  res.json({ success: true, qrCode: state.qrCode, status: state.status });
});

// GET /sessions/:id/status
app.get('/sessions/:id/status', (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  res.json({
    success: true,
    sessionId,
    status: state.status,
    phoneNumber: state.phoneNumber,
    pushName: state.pushName,
  });
});

// POST /sessions/:id/messages/send-text
app.post('/sessions/:id/messages/send-text', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const { chatId, text } = req.body;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status !== 'ready') {
    return res.status(400).json({ success: false, error: 'Session not ready' });
  }

  try {
    const msg = await state.client.sendMessage(chatId, text);
    res.json({
      success: true,
      messageId: msg.id._serialized,
      timestamp: msg.timestamp,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// POST /sessions/:id/messages/send-media
app.post('/sessions/:id/messages/send-media', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const { chatId, mimetype, data, filename, caption } = req.body;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status !== 'ready') {
    return res.status(400).json({ success: false, error: 'Session not ready' });
  }

  try {
    let media: MessageMedia;

    if (typeof data === 'string' && (data.startsWith('http://') || data.startsWith('https://'))) {
      media = await MessageMedia.fromUrl(data);
    } else {
      media = new MessageMedia(mimetype, data, filename);
    }

    const msg = await state.client.sendMessage(chatId, media, { caption });
    res.json({
      success: true,
      messageId: msg.id._serialized,
      timestamp: msg.timestamp,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// GET /sessions/:id/contacts
app.get('/sessions/:id/contacts', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status !== 'ready') {
    return res.status(400).json({ success: false, error: 'Session not ready' });
  }

  try {
    const contacts = await state.client.getContacts();
    res.json({
      success: true,
      contacts: contacts.map((c) => ({
        id: c.id._serialized,
        name: c.name || undefined,
        pushName: c.pushname || undefined,
        number: c.number,
        isMyContact: c.isMyContact,
        isBlocked: c.isBlocked,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// GET /sessions/:id/groups
app.get('/sessions/:id/groups', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status !== 'ready') {
    return res.status(400).json({ success: false, error: 'Session not ready' });
  }

  try {
    const chats = await state.client.getChats();
    const groups = chats.filter((chat) => (chat as any).isGroup);
    res.json({
      success: true,
      groups: groups.map((g) => ({
        id: g.id._serialized,
        name: g.name,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// GET /sessions/:id/chats
app.get('/sessions/:id/chats', async (req: Request, res: Response) => {
  const sessionId = req.params.id as string;
  const state = sessions.get(sessionId);

  if (!state) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  if (state.status !== 'ready') {
    return res.status(400).json({ success: false, error: 'Session not ready' });
  }

  try {
    const chats = await state.client.getChats();
    const limit = parseInt(req.query.limit as string) || 100;
    res.json({
      success: true,
      chats: chats.slice(0, limit).map((chat) => {
        const lastMsg = chat.lastMessage;
        return {
          chatId: chat.id._serialized,
          name: chat.name || chat.id._serialized.split('@')[0],
          lastMessage: lastMsg
            ? {
                body: lastMsg.body || '',
                timestamp: lastMsg.timestamp || 0,
                fromMe: lastMsg.fromMe || false,
              }
            : null,
          isGroup: (chat as any).isGroup || false,
        };
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ success: false, error: message });
  }
});

// Start server
server.listen(PORT, () => {
  console.log(`[Engine] WhatsApp Engine running on port ${PORT}`);
  console.log(`[Engine] Sessions path: ${path.resolve(SESSIONS_PATH)}`);
});
