import { XMLParser } from 'fast-xml-parser'
import { compile } from 'html-to-text'
import { createHash } from 'node:crypto'

const xml = new XMLParser({
  ignoreAttributes: false, parseTagValue: false, processEntities: false, maxNestedTags: 60,
})
const text = compile({
  wordwrap: false, limits: { maxInputLength: 64000, maxDepth: 24 },
  selectors: [
    { selector: 'img', format: 'skip' },
    { selector: 'a', options: { ignoreHref: true } },
    { selector: 'script', format: 'skip' },
    { selector: 'style', format: 'skip' },
    { selector: 'pre', format: 'skip' },
    { selector: 'code', format: 'skip' },
  ],
})
const field = (node) => String(node?.['#text'] ?? node ?? '')
const clean = (node) => {
  const raw = field(node).slice(0, 60000)
  const unescaped = /&lt;\/?(?:p|div|a |span|br|img|strong|h\d)/i.test(raw) ? text(raw) : raw
  return text(unescaped).replace(/[\u200b\u200e\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim()
}
const array = (value) => value == null ? [] : Array.isArray(value) ? value : [value]

function articleUrl(item, domain) {
  const link = array(item.link).find(x => !x['@_rel'] || x['@_rel'] === 'alternate')
  const raw = field(item['feedburner:origLink'] || link?.['@_href'] || link || item.guid)
  let url
  try { url = new URL(raw.replaceAll('&amp;', '&')) } catch { return }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return
  if (url.hostname !== domain && !url.hostname.endsWith('.' + domain)) return
  url.protocol = 'https:'
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|ref_src|mc_)/i.test(key)) url.searchParams.delete(key)
  }
  return url.href
}

const sentences = new Intl.Segmenter('en', {granularity:'sentence'})
function feedText(node) {
  return clean(node).replace(/\s+The post .+? appeared first on .*/i, '')
    .replace(/^View CSAF\s+SUMMARY\s+/i, '')
    .replace(/\s*\[(?:\.\.\.|…)\]$/, '').replace(/(?:https?:\/\/|www\.)\S+/gi, '')
    .replace(/\s+(?:read more|continue reading)\b.*$/i, '').trim()
}

// Keep a short, readable lead even when a publisher cuts its feed off mid-sentence.
function excerpt(line) {
  let lead = ''
  for (const {segment} of sentences.segment(line)) {
    const next = segment.trim()
    if (lead.length + next.length > 460 || /^(?:\* |PURPOSE )|(?:…|\.\.\.)$/.test(next)) break
    if (!/[.!?][”"')\]]*$/.test(next) && (lead || next.length > 300)) break
    lead = (lead + ' ' + next).trim()
    if (lead.length >= 180) break
  }
  return lead
}

const ai = /\b(AI|LLMs?|agentic|coding agents?|prompt injection|artificial intelligence|machine learning|GPT|OpenAI|Anthropic|Gemini|Claude|DeepMind|ChatGPT|deepfakes?|language models?)\b/i
const breach = /breach|data expos|data leak|leak(?:ed|s)? (?:data|records?|personal)|exposes?.*(?:records|identit|data)|data (?:theft|stolen)|stol(?:e|en).*data|leaked/i
const flaw = /vulnerabilit|zero[- ]day|0-day|critical (?:bug|issue)|flaw|CVE-\d|patch(?:es|ed|ing)?\b|unpatched|\b(bugs?|RCE)\b/i
const attack = /ransomware|cyber.?attack|hacker|attacks?\b|spyware|malware|backdoor|theft|campaign|botnet|threat actor|stealer|phishing|hack(?:ed|s|ing)\b|trojan|fraud|scams?\b|espionage|hijack/i
const science = /research|study|scientist|analysis|analyzing|cryptograph|encryption|reverse engineer|discovery/i
const privacy = /\b(privacy|regulat\w*|polic(?:y|ies)|lawmakers?|government|sanction\w*|court|legislat\w*|sue[ds]?|surveillance)\b/i

export function categoryOf(title, fallback) {
  if (breach.test(title)) return 'Data breaches'
  if (/\b(lawmakers?|regulators?|laws?|regulations?|lawsuit|surveillance|digital ID|security clearances|sanctions?)\b/i.test(title)) return 'Policy'
  if (ai.test(title)) return 'AI'
  if (flaw.test(title)) return 'Vulnerabilities'
  if (attack.test(title)) return 'Cyberattacks'
  if (privacy.test(title)) return 'Policy'
  if (science.test(title)) return 'Research'
  return fallback || 'Security'
}

function inScope(title, entry, source, summary) {
  if (/sponsored|webinar|\bpartner content\b|deals of the|save \d+%|weekly recap|discount|to lay off|its valuation/i
    .test([title, field(entry['dc:creator']), field(entry.author?.name), field(entry.author), entry.category].join(' '))) return false
  if (source.category === 'AI') {
    // Skip funding rounds, corporate housekeeping and unrelated business news.
    if (/funding|revenue|startup|invest(?:ing|ment|s)|raises? \$|valuation|stock |just raised|complaints|co-founder|partnership|business deal|data center on hold|expand.{1,8}access|how much water|additional privacy information/i.test(title)) return false
    if (/secur|cyber|attack|vulnerabilit|safety|risk|privacy|authenticity|adversarial|cryptogra|alignment|sandbox/i.test(title + ' ' + summary)) return true
    // AI advances in computing, keeping the security feed focused on technology.
    return /GPT[-‑ ]\d|launch|releas|new (?:model|approach)|reasoning|AI agents?|coding agents?|benchmark|learning model|transcription|algorithm|neural network|open.source|chip design|\bLLMs?\b|detectors?|inference|Gemini|AI (skills|development)|frontier model|analog chip/i.test(title)
  }
  return true
}

export function parseFeed(raw, source, now = Date.now(), inputs = new Map()) {
  if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw new Error('Unexpected XML declaration')
  const parsed = xml.parse(raw)
  const items = array(parsed.rss?.channel?.item ?? parsed.feed?.entry ?? parsed['rdf:RDF']?.item)
  if (!items.length) throw new Error('No RSS or Atom items')
  const stories = []
  for (const entry of items.slice(0, 100)) {
    const time = Date.parse(field(entry.pubDate || entry.published || entry.updated || entry['dc:date']))
    if (!Number.isFinite(time) || time > now + 300000 || now - time > 30 * 86400000) continue
    const url = articleUrl(entry, source.domain)
    const title = clean(entry.title)
    if (!url || title.length < 6 || title.length > 245) continue
    const description = feedText(entry.description || entry.summary)
    const body = feedText(entry['content:encoded'] || entry.content)
    const summary = excerpt(description) || excerpt(body)
    if (!summary || summary === title || !inScope(title, entry, source, summary)) continue
    const id = createHash('sha256').update(url).digest('hex').slice(0, 16)
    // Longer feed content stays in memory only, separate from the public snapshot.
    const content = body.length > description.length ? body : description
    inputs.set(id, content.slice(0, 3600))
    stories.push({
      id, title, summary, source: source.name, time,
      category: categoryOf(title, source.category),
    })
    if (stories.length >= 30) break
  }
  return stories
}
