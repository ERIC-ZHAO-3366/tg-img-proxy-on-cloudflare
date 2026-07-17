const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHANNEL = process.env.TELEGRAM_CHANNEL || '';

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const API = path.join(DIST, 'api');
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function tgFetch(method, params = {}) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram API error: ${json.description}`);
  return json.result;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyDir(src, dest) {
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function extractFileInfo(msg) {
  if (msg.photo) {
    const largest = msg.photo[msg.photo.length - 1];
    return {
      fileId: largest.file_id,
      type: 'photo',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      width: largest.width,
      height: largest.height,
    };
  }
  if (msg.document) {
    const doc = msg.document;
    let ext = 'bin';
    if (doc.file_name) {
      const parts = doc.file_name.split('.');
      if (parts.length > 1) ext = parts.pop();
    }
    const mimeMap = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
      'image/webp': 'webp', 'image/svg+xml': 'svg', 'video/mp4': 'mp4',
    };
    if (mimeMap[doc.mime_type]) ext = mimeMap[doc.mime_type];
    return {
      fileId: doc.file_id,
      type: 'document',
      extension: ext,
      mimeType: doc.mime_type || 'application/octet-stream',
    };
  }
  return null;
}

async function resolveChannelId(channel) {
  if (!channel.startsWith('@')) return parseInt(channel);
  const chat = await tgFetch('getChat', { chat_id: channel });
  return chat.id;
}

async function main() {
  if (!BOT_TOKEN) {
    console.error('Error: TELEGRAM_BOT_TOKEN is required');
    process.exit(1);
  }
  if (!CHANNEL) {
    console.error('Error: TELEGRAM_CHANNEL is required');
    process.exit(1);
  }

  ensureDir(DIST);
  ensureDir(API);

  let existingData = { images: [], lastUpdateId: 0 };
  const dataPath = path.join(API, 'data.json');
  if (fs.existsSync(dataPath)) {
    try {
      existingData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    } catch (e) {
      console.warn('Warning: Could not read existing data.json');
    }
  }

  console.log('Resolving channel ID...');
  const channelId = await resolveChannelId(CHANNEL);
  console.log(`Channel ID: ${channelId}`);

  console.log('Fetching updates from Telegram...');
  const updates = await tgFetch('getUpdates', {
    allowed_updates: ['channel_post'],
    limit: 100,
    timeout: 0,
  });

  const channelPosts = updates.filter(u =>
    u.channel_post &&
    String(u.channel_post.chat.id) === String(channelId) &&
    u.update_id > existingData.lastUpdateId
  );

  console.log(`Found ${channelPosts.length} new channel posts`);

  let newCount = 0;
  const existingIds = new Set(existingData.images.map(img => img.id));

  for (const update of channelPosts) {
    const msg = update.channel_post;
    if (existingIds.has(msg.message_id)) continue;

    const info = extractFileInfo(msg);
    if (!info) continue;

    existingData.images.push({
      id: msg.message_id,
      fileId: info.fileId,
      caption: msg.caption || msg.text || '',
      date: new Date(msg.date * 1000).toISOString(),
      type: info.type,
      extension: info.extension,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
    });

    existingIds.add(msg.message_id);
    newCount++;
  }

  if (updates.length > 0) {
    existingData.lastUpdateId = Math.max(
      existingData.lastUpdateId,
      ...updates.map(u => u.update_id)
    );
  }

  existingData.images.sort((a, b) => b.id - a.id);
  existingData.channel = CHANNEL;
  existingData.total = existingData.images.length;
  existingData.lastUpdated = new Date().toISOString();

  fs.writeFileSync(dataPath, JSON.stringify(existingData, null, 2));
  console.log(`Data updated: ${newCount} new, ${existingData.total} total images`);

  console.log('Copying static files...');
  copyDir(path.join(ROOT, 'src'), DIST);

  console.log('Build complete!');
}

main().catch(err => {
  console.error('Build failed:', err);
  process.exit(1);
});
