import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight, Bookmark, BookOpenText, ChevronLeft, ChevronRight,
  Clock3, Info, TrendingUp, X, Zap,
} from 'lucide-react'
import { ago, labels, similar, stamp, type Story } from './news'

export type Reader = {
  saved: Story[]
  now: number
  save: (s: Story) => void
  open: (s: Story) => void
}

function Photo({story, eager = false}: { story: Story, eager?: boolean }) {
  return <img className={'photo photo-' + story.photo} src={'./photos/' + story.photo + '.webp'}
    loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} alt="" />
}

function Tag({story}: {story: Story}) {
  return <span data-category={story.category} className="tag">{labels[story.category]}</span>
}

export function Meta({story, now}: {story: Story, now: number}) {
  return <div className="meta">
    <span>{story.source}</span><i aria-hidden="true" />
    <time dateTime={new Date(story.time).toISOString()} title={stamp(story.time)}>{ago(story.time,now)}</time>
  </div>
}

type StoryProps = { story: Story, reader: Reader }
function Save({story,reader}: StoryProps) {
  const active = reader.saved.some(s => s.id === story.id)
  const action = active ? 'Remove bookmark' : 'Save story'
  return <button className="round save" type="button" onClick={() => reader.save(story)}
    aria-label={action + ' — ' + story.title} aria-pressed={active} title={action}>
    <Bookmark size={18} fill={active ? 'currentColor' : 'none'} />
  </button>
}

export function Spotlight({stories,reader}: {stories: Story[], reader: Reader}) {
  const [slide,setSlide] = useState(0)
  const touch = useRef(0)
  const count = stories.length
  const index = slide % count
  const story = stories[index]
  const turn = (step: number) => setSlide((index + step + count) % count)
  return <section className="spotlight" aria-label="Featured stories" aria-roledescription="carousel"
    onTouchStart={e => {touch.current = e.touches[0].clientX}}
    onTouchEnd={e => {
      const distance = touch.current - e.changedTouches[0].clientX
      if (Math.abs(distance) > 60) turn(Math.sign(distance))
    }}>
    <div className="cover" key={story.id}><Photo story={story} eager /></div>
    <div className="feature-bar">
      <span className="flag"><Zap size={13} fill="currentColor" />Featured</span>
      <Save story={story} reader={reader} />
    </div>
    <div className="feature-content" aria-live="polite" aria-atomic="true">
      <div className="byline"><Tag story={story}/><Meta story={story} now={reader.now}/></div>
      <h1 key={story.id}><button className="headline" onClick={() => reader.open(story)}>{story.title}</button></h1>
    </div>
    <div className="feature-foot">
      <button className="primary" onClick={() => reader.open(story)}>Read summary <ArrowRight size={17} /></button>
      {count > 1 && <div className="carousel-controls">
        <span className="indicators">{stories.map((s,i) =>
          <button aria-label={'Show featured story ' + (i+1)} key={s.id} aria-pressed={index === i}
            onClick={() => setSlide(i)} />)}</span>
        <button className="round" aria-label="Previous featured story" onClick={() => turn(-1)}><ChevronLeft size={19}/></button>
        <button className="round" aria-label="Next featured story" onClick={() => turn(1)}><ChevronRight size={19}/></button>
      </div>}
    </div>
  </section>
}

export function Trending({stories,reader}: {stories: Story[], reader: Reader}) {
  const [about,setAbout] = useState(false)
  if (!stories.length) return null
  return <aside className="trending" aria-label="Trending now">
    <div className="trending-header">
      <TrendingUp size={23} strokeWidth={2.2}/><h2>Trending now</h2>
      <button aria-label="How trending stories are selected" aria-expanded={about} onClick={() => setAbout(!about)}><Info size={16}/></button>
    </div>
    {about && <p className="rank-note">Recent headlines are ranked by topic overlap across publishers and recency. Each publisher gets one spot when possible. Reader activity isn’t tracked.</p>}
    <ol>{stories.map((story,i) =>
      <li key={story.id}><button className="trend" onClick={() => reader.open(story)}>
        <span className="rank" aria-hidden="true">0{i+1}</span>
        <div><h3>{story.title}</h3><Meta story={story} now={reader.now}/></div>
      </button></li>
    )}</ol>
  </aside>
}

export function Card({story,reader}: StoryProps) {
  return <article className="card">
    <div className="thumbnail"><Photo story={story}/></div>
    <div className="card-copy">
      <div className="byline"><Tag story={story}/><span className="card-time"><Clock3 size={13}/>{ago(story.time,reader.now)}</span></div>
      <h3><button className="headline" onClick={() => reader.open(story)}>{story.title}</button></h3>
      <p>{story.ai?.text ?? story.summary}</p>
      <div className="card-source">{story.source} <ArrowRight size={16}/></div>
    </div>
    <Save story={story} reader={reader}/>
  </article>
}

export function Dialog({title,children,close,wide = false}: {title: string,children: ReactNode,close: () => void,wide?: boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    document.body.classList.add('modal-open')
    return () => { modal.close(); document.body.classList.remove('modal-open') }
  },[])
  return <dialog aria-label={title} className={wide ? 'wide' : ''} ref={dialog}
    onCancel={close} onClick={e => {if (e.target === e.currentTarget) close()}}>
    <div className="dialog-body">
      <button onClick={close} aria-label="Close" className="round close"><X size={19}/></button>
      {children}
    </div>
  </dialog>
}

export function ArticleDialog({story,reader,stories,close}: StoryProps & {stories: Story[],close:()=>void}) {
  const {ai} = story
  const text = ai?.text ?? story.summary
  const words = [text, ...ai?.points ?? [], ai?.why].filter(Boolean).join(' ').split(/\s+/).length
  const seconds = Math.max(5,Math.round(words / 18) * 5)
  const related = similar(story,stories)
  return <Dialog wide title={story.title} close={close}>
    <div className="reader-bar">
      <BookOpenText size={18}/>
      <span>{ai ? 'AI summary' : 'Publisher brief'}</span>
      {text && <small>{seconds} sec read</small>}
      <Save story={story} reader={reader}/>
    </div>
    <article className="reading-pane" tabIndex={0} aria-label="Story summary">
      <div className="story-header">
        <Photo story={story} eager/>
        <Tag story={story}/>
      </div>
      <div className="story-body">
        <h2>{story.title}</h2>
        <div className="meta"><span>{story.source}</span><i/>
          <time dateTime={new Date(story.time).toISOString()}>{stamp(story.time)}</time>
        </div>
        <section className="story-text">
          {ai && (ai.points.length > 0 || ai.why) && <h3>What happened</h3>}
          <p>{text || 'The publisher didn’t provide a summary for this saved story.'}</p>
        </section>
        {ai && ai.points.length > 0 && <section className="story-text">
          <h3>Key takeaways</h3>
          <ul>{ai.points.map(point => <li key={point}>{point}</li>)}</ul>
        </section>}
        {ai?.why && <section className="story-text impact">
          <h3>Why it matters</h3>
          <p>{ai.why}</p>
        </section>}
        {ai && <small className="ai-note">Summarized from {story.source}’s feed. AI can make mistakes.</small>}
        {related.length > 0 && <section className="related">
          <h3>More to read</h3>
          {related.map(item => <button key={item.id} onClick={() => reader.open(item)}>
            <div>{item.title}<Meta story={item} now={reader.now}/></div><ChevronRight size={17}/>
          </button>)}
        </section>}
      </div>
    </article>
  </Dialog>
}
