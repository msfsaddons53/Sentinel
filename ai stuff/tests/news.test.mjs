import assert from 'node:assert/strict'
import { test } from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync, existsSync} from 'node:fs'
import { brief } from '../scripts/brief.mjs'
import { combine, refresh } from '../scripts/refresh.mjs'
import { parseFeed, categoryOf } from '../scripts/parse.mjs'
import { sources } from '../scripts/sources.mjs'
import { assignPhotos, day, defaults, digest, highlights, selectStories, similar, topics } from '../src/news.ts'

const now = Date.parse('2026-10-27T12:00Z')
const src = sources[0]
const url = 'https://' + src.domain + '/example'
const rss = (href = url, date = now, author='staff') =>
  '<rss><channel><item><title>Privacy &amp; AI safety</title><link>'+href+'</link>' +
  '<description><![CDATA[<p>New <b>research</b> and findings.</p><script>bad()</script>]]></description>' +
  '<dc:creator>'+author+'</dc:creator><pubDate>'+new Date(date).toUTCString()+'</pubDate></item></channel></rss>'
const sample = parseFeed(rss(),src,now)[0]
const second = {...sample, id:'2',title:'Second security report',source:sources[1].name,category:'Security',time:now-day/2}

test('RSS text is plain, with normalized links and a stable story ID',() => {
  const story = parseFeed(rss(url+'?utm_source=rss#page'),src,now)[0]
  assert.deepEqual(story,sample)
  assert.equal(story.summary,'New research and findings.')
  assert.equal(story.title,'Privacy & AI safety')
  assert.equal(story.category,'AI')
  assert.equal(story.id,createHash('sha256').update(url).digest('hex').slice(0,16))
  assert.ok(!('url' in story))
})
test('AI and policy rules avoid false hits on agents and issues', () => {
  assert.equal(categoryOf('Insurance agents confirm website issues'), 'Security')
  assert.equal(categoryOf('Lawmakers debate AI safety'), 'Policy')
  assert.equal(categoryOf('New research on coding agents'), 'AI')
  const aiSource = {...src,category:'AI'}
  assert.equal(parseFeed(rss().replace('Privacy &amp; AI safety','Startup raises $5M for a new AI product'),aiSource,now).length,0)
})
test('Atom picks alternate links and decodes escaped HTML once',() => {
  const feed = '<feed><entry><title type="text">Major data breach</title>' +
    '<link rel="self" href="https://other.test"/><link rel="alternate" href="'+url+'"/>' +
    '<published>2026-10-27T10:30Z</published><summary>&lt;p&gt;An update&lt;/p&gt;</summary></entry></feed>'
  const [s] = parseFeed(feed,src,now)
  assert.equal(s.id,sample.id)
  assert.equal(s.category,'Data breaches')
  assert.equal(s.summary,'An update')
})
test('Rejects unsafe and off-publisher links, stale items, ads and non-feeds',() => {
  for (const bad of ['javascript:void(0)','file:///tmp/x','https://'+src.domain+'.example.org/','https://user@'+src.domain])
    assert.equal(parseFeed(rss(bad),src,now).length,0)
  assert.equal(parseFeed(rss(url,now+day),src,now).length,0)
  assert.equal(parseFeed(rss(url,now-31*day),src,now).length,0)
  assert.equal(parseFeed(rss(url,now,'Sponsored by ACME'),src,now).length,0)
  assert.throws(()=>parseFeed('<html>Oops</html>',src,now))
  assert.throws(()=>parseFeed('<!DOCTYPE xml>'+rss(),src,now))
})
test('Merge deduplicates links and equivalent titles, keeps corrections and discards expired stories',() => {
  const older = {...sample,title:'Uncorrected title'}
  const expired = {...second,id:'3',title:'Old item',time:now-31*day}
  assert.deepEqual(combine([sample, {...sample,id:'4',title:'PRIVACY — AI safety'}],[older,second,expired],now),[sample,second])
})
test('A partially unavailable source list retains earlier stories. Complete failure stops publication',async t=>{
  t.mock.method(console,'log',()=>{})
  t.mock.method(console,'warn',()=>{})
  const load = async link => link === src.url ? rss() : '<no-data/>'
  const result = await refresh({load,now,previous:[{...second,url:url+'/2'}, {...second,id:'3',title:'No text',summary:''}]})
  assert.deepEqual(result.stories,[sample,second])
  assert.equal(result.feeds.filter(f=>f.ok).length,1)
  await assert.rejects(refresh({load:async()=>{throw new Error('offline')},now,previous:[second]}),/No usable stories/)
})
test('Search, topic, time range, publisher and ordering compose',()=>{
  const all = [sample,second]
  assert.deepEqual(selectStories(all,'All','AI Privacy',defaults,now,0),[sample])
  assert.deepEqual(selectStories(all,'AI','',{...defaults,source:second.source},now,0),[])
  assert.deepEqual(selectStories(all,'All','',{...defaults,sort:'Oldest first'},now,0),[second,sample])
  assert.deepEqual(selectStories(all,'All','',{...defaults,period:'Since last visit'},now,second.time),[sample])
  assert.deepEqual(selectStories(all,'All','',{...defaults,period:'Past 24 hours'},now+day,0),[])
})
test('Brief covers a full rolling day and avoids duplicating at boundaries',()=>{
  const all = [sample, second, {...second,time:now-day}]
  assert.equal(digest(all,now,0).count,2)
  assert.equal(digest(all,now,1).count,1)
})
test('Optional daily brief is off by default, reuses results and tolerates service failures', async t => {
  t.mock.method(console,'warn',()=>{})
  let requests = 0
  const send = async () => {
    requests++
    return Response.json({success:true,result:{response:'A test briefing.'}})
  }
  const env = {CLOUDFLARE_ACCOUNT_ID:'test',CLOUDFLARE_API_TOKEN:'fake'}
  const data = {stories:[sample,second],updated:now}
  assert.equal(await brief(data,undefined,env,send),undefined)
  assert.equal(requests,0)
  env.AI_BRIEF='true'
  const generated = await brief(data,undefined,env,send)
  assert.equal(generated.text,'A test briefing.')
  assert.equal(await brief(data,generated,env,send),generated)
  assert.equal(requests,1)
  assert.equal(await brief(data,undefined,env,async()=>new Response('',{status:429})),undefined)
})
test('Published snapshot uses local photos, known publishers and on-site summaries',() => {
  const data = JSON.parse(readFileSync('public/news.json','utf8'))
  const stories = assignPhotos(data.stories)
  assert.ok(stories.length > 0)
  assert.equal(stories.length,new Set(stories.map(x=>x.id)).size)
  for (const s of stories) {
    assert.ok(topics.includes(s.category))
    assert.ok(sources.some(source => source.name === s.source))
    assert.ok(s.summary)
    assert.ok(!('url' in s))
    assert.ok(existsSync('public/photos/'+s.photo+'.webp'))
    assert.ok(Number.isFinite(s.time))
  }
  const {featured,trending} = highlights(stories)
  assert.ok(featured.length > 0)
  const top = [...featured,...trending]
  assert.equal(new Set(top.map(s=>s.id)).size,top.length)
  assert.equal(similar(stories[0],stories).includes(stories[0]),false)
})
