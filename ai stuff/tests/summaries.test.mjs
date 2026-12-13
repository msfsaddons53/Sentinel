import {test} from 'node:test'
import assert from 'node:assert/strict'
import {refresh} from '../scripts/refresh.mjs'
import {sources} from '../scripts/sources.mjs'
import {day, defaults, selectStories} from '../src/news.ts'

const now = Date.parse('2026-11-01T10:00Z')
const env = {CLOUDFLARE_ACCOUNT_ID:'test-account', CLOUDFLARE_API_TOKEN:'test-token'}
const description = 'The university published its privacy review.'
const content = 'A university completed a review of privacy settings for shared computers in the library. ' +
  'The findings will inform a voluntary trial on campus. Only library staff participated in the initial review. ' +
  '<a href="https://example.org">Additional publisher material</a>.<script>unsafe()</script>'
const summary = {
  text:'The university reviewed privacy settings on shared library computers.',
  points:['Only library staff took part in the review.'],
  why:'The findings will guide a voluntary campus trial.',
}
const reply = value => Response.json({success:true,result:{response:value}})
const date = new Date(now).toUTCString()
function feed({count=1,body=content,lead=description}={}) {
  return '<rss><channel>' + Array.from({length:count},(_,i) =>
    '<item><title>Research into campus privacy settings, report ' + i + '</title>' +
    '<link>https://' + sources[0].domain + '/article-' + i + '</link><pubDate>' + date + '</pubDate>' +
    '<description>' + lead + '</description><content:encoded><![CDATA[<p>' + body + '</p>]]></content:encoded></item>'
  ).join('') + '</channel></rss>'
}
function collect(t,options={}) {
  t.mock.method(console,'log',()=>{})
  t.mock.method(console,'warn',()=>{})
  return (prior={},overrides={}) => refresh({
    now, env, load:async url => url===sources[0].url ? feed(options) : '<rss/>',
    send:async()=>reply(summary), previous:prior.stories, usage:prior.summaryUsage,...overrides,
  })
}

test('The two secrets alone enable article summaries. Only public, validated fields reach the reader',async t => {
  const run = collect(t)
  let request
  const data = await run({}, {send:async (url,options) => {
    request = {url, ...options, payload:JSON.parse(options.body)}
    return reply({...summary, extra:'discarded field'})
  }})
  assert.match(request.url,/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/test-account\/ai\/run\//)
  assert.equal(request.headers.Authorization, 'Bearer test-token')
  assert.equal(request.redirect,'error')
  assert.equal(request.payload.response_format.type,'json_schema')
  assert.deepEqual(request.payload.response_format.json_schema.required,['text','points','why'])
  const body = request.payload.messages[1].content
  assert.match(body,/Additional publisher material/)
  assert.doesNotMatch(body,/unsafe|<p>|https:|test-token/)
  const [story] = data.stories
  assert.equal(story.summary,description)
  assert.equal(story.ai.text,summary.text)
  assert.deepEqual(story.ai.points,summary.points)
  assert.equal(story.ai.why,summary.why)
  assert.equal(selectStories(data.stories,'All','library staff trial',defaults,now,0).length,1)
  assert.doesNotMatch(JSON.stringify(data),/Additional publisher material|https:|test-token|test-account|discarded field/)
})

test('Reuses unchanged summaries across refreshes, outages and missing credentials, invalidates corrections',async t => {
  const run = collect(t)
  const data = await run()
  const send = t.mock.fn(async () => reply(JSON.stringify(summary)))
  for (const settings of [{}, {env:{}}, {load:async link=>link===sources[1].url ?
    feed().replace(sources[0].domain,sources[1].domain).replace('Research into','Second review of').replace(content,'') : '<rss/>'}]) {
    const next = await run(data,{send,...settings})
    assert.deepEqual(next.stories.find(s=>s.id===data.stories[0].id).ai, data.stories[0].ai)
  }
  assert.equal(send.mock.callCount(),0)
  const other = collect(t,{body:content+' An additional paragraph.'})
  const changed = await other(data,{send})
  assert.equal(send.mock.callCount(),1)
  assert.notEqual(changed.stories[0].ai.hash, data.stories[0].ai.hash)
  const unavailable = await other(data,{env:{},send})
  assert.equal(unavailable.stories[0].ai,undefined)
})

test('Uses a complete publisher lead when there is too little text or only one credential',async t => {
  const send = t.mock.fn()
  const run = collect(t)
  for (const settings of [{}, {CLOUDFLARE_ACCOUNT_ID:'one'}, {CLOUDFLARE_API_TOKEN:'two'}]) {
    const data = await run({},{env:settings,send})
    assert.equal(data.stories[0].summary,description)
    assert.equal(data.stories[0].ai,undefined)
  }
  const thin = collect(t,{body:'',lead:description+' The last sentence is cut off'})
  const data = await thin({},{send})
  assert.equal(data.stories[0].summary,description)
  assert.equal(send.mock.callCount(),0)
})

test('Malformed, unsafe and unsupported AI output falls back and is skipped on the next refresh',async t => {
  const run = collect(t)
  for (const value of ['{',null,{}, {...summary,points:['<script>']}, {...summary,why:'See https://example.org'},
    {...summary,points:['Researchers contacted 923 people.']}, {...summary,text:'SKIP'}]) {
    const send = t.mock.fn(async()=>reply(value))
    const data = await run({}, {send})
    const next = await run(data,{send})
    assert.equal(next.stories[0].ai,undefined)
    assert.equal(next.stories[0].summary,description)
    assert.equal(send.mock.callCount(),1)
  }
})

test('On service errors the collector stops requesting summaries and can still publish',async t => {
  const run = collect(t,{count:4})
  for (const fail of [async()=>new Response('',{status:403}),async()=>new Response('',{status:429}),
    async()=>{throw new Error('timeout')}]) {
    const send = t.mock.fn(fail)
    const data = await run({},{send})
    assert.equal(send.mock.callCount(),1)
    assert.equal(data.stories.length,4)
    assert.ok(data.stories.every(s=>s.summary && !s.ai))
  }
})

test('Caps AI attempts per refresh and per UTC day, with fresh capacity after midnight',async t => {
  const run = collect(t,{count:20})
  const data = await run()
  assert.equal(data.summaryUsage.calls,8)
  assert.equal(data.stories.filter(s=>s.ai).length,8)
  const nearLimit = await run(data,{usage:{...data.summaryUsage,calls:59}})
  assert.equal(nearLimit.summaryUsage.calls,60)
  assert.equal(nearLimit.stories.filter(s=>s.ai).length,9)
  const limited = await run(nearLimit)
  assert.equal(limited.stories.filter(s=>s.ai).length,9)
  const tomorrow = await run(limited,{now:now+day})
  assert.equal(tomorrow.summaryUsage.calls,8)
  assert.equal(tomorrow.stories.filter(s=>s.ai).length,17)
})
