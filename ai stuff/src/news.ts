export const topics = ['All', 'Cyberattacks', 'AI', 'Vulnerabilities', 'Data breaches', 'Research', 'Policy', 'Security'] as const
export type Topic = (typeof topics)[number]
export type Story = {
  id: string
  title: string
  summary: string
  ai?: {text:string, points:string[], why:string}
  time: number
  source: string
  category: Exclude<Topic, 'All'>
  photo: string
}
export type News = {
  updated: number
  brief?: {text: string}
  stories: Story[]
  feeds: { name: string, ok: boolean }[]
}

export const labels: Record<Topic,string> = {
  All: 'All news', AI: 'AI & ML', 'Data breaches': 'Data breaches',
  Cyberattacks: 'Cyberattacks', Vulnerabilities: 'Vulnerabilities',
  Security: 'Security', Research: 'Research', Policy: 'Policy',
}
export const day = 86400000
export function ago(time: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - time) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return Math.floor(minutes / 1440) + 'd ago'
}
export const stamp = (time: number) =>
  new Date(time).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })

// Only use the local, reviewed library of photographs. Never render a feed's HTML or images.
const byTopic = {
  Security: 'circuit company displays network city servers',
  Cyberattacks: 'attack matrix analysis servers monitors code',
  Vulnerabilities: 'processor circuit hardware developer code network lab',
  'Data breaches': 'drive servers laptop lock network company',
  AI: 'processor systems code displays developer connections lab',
  Research: 'lab displays hardware research developer systems connections',
  Policy: 'company office city research connections',
}
const bySubject: [RegExp,string][] = [
  [/\b(EVE Online|global|worldwide|Terraform|international|internet|cloud)\b/i, 'orbit'],
  [/\b(airport|airline|ryanair|passengers?|flight)\b/i, 'travel'],
  [/satellite|spacex/i, 'space'],
  [/lawmakers|senate|legislation|business|corporate|congress|finance/i, 'company office'],
  [/tetris|arcade|breakout/i, 'games arcade'],
  [/gaming|players|video game/i, 'arcade games'],
  [/git(hub|lab)|repository|source code|python|vite\b|javascript/i, 'code developer monitors'],
  [/mobile|iphones?|android|whatsapp/i, 'phone'],
  [/\b(privacy|encryption|keys?|password|locked|authentication|account|cryptography)\b/i, 'lock laptop'],
  [/cve-|chips?|cpu|ledgers?|semiconductor|hardware/i, 'processor hardware'],
  [/firewalls?|routers?|network|cisco|server/i, 'network servers'],
  [/espionage|hackers?|zero.day|ransomware|backdoor/i, 'attack analysis matrix'],
  [/microsoft|apple|macos|windows/i, 'laptop monitors'],
  [/laboratory|robot|algorithm/i, 'lab'],
]

export function assignPhotos(stories: Story[]) {
  const recent: string[] = []
  return stories.map(s => {
    const category = byTopic[s.category].split(' ')
    const specific = bySubject.find(([match]) => match.test(s.title))?.[1].split(' ') ?? []
    const pool = [...specific, ...category]
    const photo = pool.find(p => !recent.includes(p)) ||
      pool.find(p => !recent.slice(-3).includes(p)) || pool[0]
    recent.push(photo)
    if (recent.length > 10) recent.shift()
    return { ...s, photo }
  })
}

// Rank the coverage in this feed, without assuming that similar reporting verifies a claim.
const generic = new Set(('about after against attack attacks attacker attackers before breach ' +
  'critical cyber cybersecurity data every flaw flaws hacking hackers have issue known ' +
  'million more most over patch patches people security says their they this through users ' +
  'vulnerabilities vulnerability what when will with year your zero real world online first ' +
  'allow accounts warns using report could from over under confirms systems details access ' +
  'would says become cyberattack cyberattacks into than pushes powering customer customers').split(' '))
function terms(story: Story) {
  const words = story.title.toLowerCase().match(/cve-\d+-\d+|[a-z0-9]{4,}/g) ?? []
  return new Set(words.filter(x => !generic.has(x)))
}
export function highlights(stories: Story[]) {
  const recent = stories.filter(s => s.time > stories[0].time - 3 * day)
  const eligible = recent.filter(s => s.summary && s.title.length <= 84 && s.title.length > 29)
  const picks = eligible.length >= 3 ? eligible : stories.slice(0,12)
  const lead = picks.find(s => ['Data breaches','Cyberattacks','Vulnerabilities'].includes(s.category)
    && s.title.length < 76) ?? picks[0]
  const featured = [lead]
  for (const s of [...picks, ...stories]) {
    if (featured.length === 3) break
    if (!featured.includes(s) && (picks.length < 3 || !featured.some(f => f.category === s.category))) featured.push(s)
  }
  const coverage = new Map<string,Set<string>>()
  for (const s of recent) {
    for (const term of terms(s)) {
      if (!coverage.has(term)) coverage.set(term,new Set())
      coverage.get(term)!.add(s.source)
    }
  }
  const latestRow = stories.filter(s => s !== lead).slice(0,3)
  const ranked = recent.filter(s => !featured.includes(s) && !latestRow.includes(s)).map(s => {
    const score = [...terms(s)].reduce((n,t) => n + (coverage.get(t)!.size - 1),0)
    return {s, score: score + 3 * (s.time - lead.time) / day + (s.title.length < 77 ? 1 : 0)}
  }).sort((a,b) => b.score - a.score)
  const trending: Story[] = []
  for (const {s} of ranked) {
    if (trending.some(t => t.source === s.source || [...terms(s)].some(word => terms(t).has(word)))) continue
    trending.push(s)
    if (trending.length === 4) break
  }
  for (const s of stories) {
    if (trending.length === 4) break
    if (!trending.includes(s) && !featured.includes(s)) trending.push(s)
  }
  return { featured, trending }
}

export function similar(article: Story, stories: Story[]) {
  const match = terms(article)
  return stories.filter(s => s.id !== article.id)
    .map(s => ({s, score: [...terms(s)].filter(t => match.has(t)).length * 2 + Number(s.category === article.category)}))
    .filter(entry => entry.score > 0)
    .sort((a,b) => b.score - a.score)
    .slice(0,3).map(entry => entry.s)
}

export const defaults = { source: 'All sources', period: 'Any time', sort: 'Newest first' }
export type Filters = typeof defaults
export const periods = ['Any time','Past 24 hours','Past 7 days','Since last visit']

export function selectStories(stories: Story[], topic: Topic, query: string, filters: Filters, now: number, last: number) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const since = [0, now - day, now - 7 * day, last][periods.indexOf(filters.period)] ?? 0
  const selected = stories.filter(s => {
    if (topic !== 'All' && s.category !== topic) return false
    if (s.time <= since || (filters.source !== defaults.source && s.source !== filters.source)) return false
    const text = [s.source,s.title,s.ai?.text ?? s.summary,s.ai?.points.join(' '),s.ai?.why,s.category].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })
  return selected.sort((a,b) => filters.sort === 'Oldest first' ? a.time - b.time : b.time - a.time)
}

// Use complete rolling windows so the brief doesn't go empty at local midnight.
export function digest(stories: Story[], end: number, daysBack: number) {
  const until = end - daysBack * day
  const window = stories.filter(story => story.time > until - day && story.time <= until)
  const chosen: Story[] = []
  for (const story of window) {
    if (!chosen.some(s => s.category === story.category)) chosen.push(story)
  }
  return { count: window.length, articles: [...new Set([...chosen, ...window])].slice(0,6) }
}
