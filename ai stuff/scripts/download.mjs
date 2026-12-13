const limit = 6 * 1024 * 1024

export async function download(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    headers: {
      'User-Agent': 'SentinelNews/1.0 (personal RSS reader)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.1',
    },
  })
  if (!response.ok || !response.body) throw new Error('HTTP ' + response.status)
  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > limit) throw new Error('Feed is too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString()
}
