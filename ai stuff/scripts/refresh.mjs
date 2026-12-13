import { readFile, rename, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { sources } from './sources.mjs'
import { download } from './download.mjs'
import { parseFeed } from './parse.mjs'
import { brief } from './brief.mjs'
import { summarize } from './summaries.mjs'

const day = 86_400_000
export function combine(incoming, previous, now) {
  const unique = new Map()
  const headlines = new Set()
  const newer = (a, b) => b.time - a.time
  const publishers = new Set(sources.map(x => x.name))
  for (const story of [...incoming.sort(newer), ...previous]) {
    if (!publishers.has(story.source) || story.time < now - 30 * day) continue
    if (!story.summary || story.summary.endsWith('…')) continue
    const key = story.title.toLowerCase().replace(/[^\p{L}\d]/gu,'') + (story.source === 'CISA' ? story.id : '')
    if (unique.has(story.id) || headlines.has(key)) continue
    // Migrate older cached snapshots without carrying over the article links.
    const {url, ...published} = story
    unique.set(story.id, published)
    headlines.add(key)
  }
  return [...unique.values()].sort(newer).slice(0,400)
}

export async function refresh({load = download, previous = [], now = Date.now(), usage, env = {}, send = fetch} = {}) {
  const inputs = new Map()
  const checks = await Promise.all(sources.map(async source => {
    try {
      const stories = parseFeed(await load(source.url), source, now, inputs)
      console.log(source.name + ' — ' + stories.length + ' recent stories')
      return stories
    } catch (error) {
      console.warn(source.name + ' unavailable — ' + (error.cause?.code || error.message))
      return null
    }
  }))
  const incoming = checks.filter(Boolean).flat()
  if (!incoming.length) throw new Error('No usable stories. Keeping the last successful version.')
  const stories = combine(incoming, previous, now)
  const summaryUsage = await summarize({stories,inputs,previous,usage,now,env,send})
  return {
    updated: now,
    feeds: sources.map(({name, category},i) => ({
      name:name === 'TechCrunch' ? name + (category === 'AI' ? ' · AI' : ' · Security') : name,
      ok:Boolean(checks[i]),
    })),
    stories, summaryUsage,
  }
}

async function main() {
  const file = 'public/news.json'
  let prior = {}
  try { prior = JSON.parse(await readFile(file, 'utf8')) }
  catch (err) { if (err.code !== 'ENOENT') throw err }
  const snapshot = await refresh({previous:prior.stories, usage:prior.summaryUsage, env:process.env})
  snapshot.brief = await brief(snapshot, prior.brief)
  await writeFile(file + '.tmp', JSON.stringify(snapshot) + '\n')
  await rename(file + '.tmp', file)
  console.log('Saved ' + snapshot.stories.length + ' distinct stories to ' + file)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}
