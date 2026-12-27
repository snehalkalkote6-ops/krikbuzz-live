export function buildInviteLinks({ origin, matchId, title }) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const encodedId = encodeURIComponent(matchId || 'demo');
  const url = `${cleanOrigin}/match/${encodedId}?invite=1`;
  const text = title
    ? `Watch ${title} live on Krikbuzz Live:`
    : 'Watch live on Krikbuzz Live:';

  return {
    url,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    email: `mailto:?subject=${encodeURIComponent(
      title ? `Watch ${title} on Krikbuzz Live` : 'Join me on Krikbuzz Live'
    )}&body=${encodeURIComponent(`${text}\n${url}`)}`,
  };
}
