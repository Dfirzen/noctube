// Reconhecimento do site a partir do link — mesma tabela do Android.
// É só apresentação: sem lista de permitidos/bloqueados. Se o yt-dlp
// consegue baixar, o Noctube baixa; o selo só mostra de onde veio.
const KNOWN = [
  ['YouTube Music', '#FF4E45', true, ['music.youtube.com']],
  ['YouTube', '#FF3B30', false, ['youtube.com', 'youtu.be', 'youtube-nocookie.com']],
  ['TikTok', '#25F4EE', false, ['tiktok.com']],
  ['Instagram', '#E1306C', false, ['instagram.com']],
  ['Facebook', '#1877F2', false, ['facebook.com', 'fb.watch', 'fb.com']],
  ['X', '#E7E9EA', false, ['x.com', 'twitter.com']],
  ['Reddit', '#FF5700', false, ['reddit.com', 'redd.it']],
  ['Twitch', '#9146FF', false, ['twitch.tv']],
  ['Vimeo', '#17B3E8', false, ['vimeo.com']],
  ['SoundCloud', '#FF5500', true, ['soundcloud.com', 'snd.sc']],
  ['Bandcamp', '#1DA0C3', true, ['bandcamp.com']],
  ['Mixcloud', '#7C5CFF', true, ['mixcloud.com']],
  ['Dailymotion', '#9D6BFF', false, ['dailymotion.com', 'dai.ly']],
  ['Rumble', '#85C742', false, ['rumble.com']],
  ['Bilibili', '#FB7299', false, ['bilibili.com', 'b23.tv']],
  ['Bluesky', '#0085FF', false, ['bsky.app']],
  ['Archive.org', '#B8A9D9', false, ['archive.org']],
  ['Globoplay', '#FF5A1F', false, ['globoplay.globo.com']],
  ['Kick', '#53FC18', false, ['kick.com']],
  ['Odysee', '#EF1970', false, ['odysee.com']],
  ['Niconico', '#E8E8E8', false, ['nicovideo.jp', 'nico.ms']],
  ['Streamable', '#0F90FA', false, ['streamable.com']],
  ['Threads', '#E7E9EA', false, ['threads.net', 'threads.com']],
  ['Pinterest', '#E60023', false, ['pinterest.com', 'pin.it']],
  ['Imgur', '#1BB76E', false, ['imgur.com']],
  ['Audius', '#CC0FE0', true, ['audius.co']],
  ['TED', '#E62B1E', false, ['ted.com']],
];

export function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/);
  return match ? match[0] : null;
}

export function siteFromUrl(url) {
  const clean = extractUrl(url);
  if (!clean) return null;
  let host;
  try { host = new URL(clean).hostname.toLowerCase(); } catch { return null; }
  for (const [name, color, audioOnly, hosts] of KNOWN) {
    if (hosts.some(h => host === h || host.endsWith('.' + h))) {
      return { name, color, audioOnly, known: true, host, initial: name[0].toUpperCase() };
    }
  }
  const domain = host.replace(/^www\./, '');
  return { name: domain, color: '#9D6BFF', audioOnly: false, known: false, host, initial: domain[0]?.toUpperCase() || '•' };
}

export function dePhrase(site) {
  if (!site) return '';
  if (!site.known) return `de ${site.name}`;
  return ['Twitch', 'Archive.org'].includes(site.name) ? `da ${site.name}` : `do ${site.name}`;
}
