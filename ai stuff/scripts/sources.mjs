// Read public RSS and Atom only. The story link must point to a publisher domain.
export const sources = [
  ['The Hacker News', 'https://feeds.feedburner.com/TheHackersNews', 'thehackernews.com'],
  ['BleepingComputer', 'https://www.bleepingcomputer.com/feed/', 'bleepingcomputer.com'],
  ['SecurityWeek', 'https://www.securityweek.com/feed/', 'securityweek.com'],
  ['Krebs on Security', 'https://krebsonsecurity.com/feed/', 'krebsonsecurity.com'],
  ['The Record', 'https://therecord.media/feed', 'therecord.media'],
  ['TechCrunch', 'https://techcrunch.com/category/security/feed/', 'techcrunch.com'],
  ['TechCrunch', 'https://techcrunch.com/category/artificial-intelligence/feed/', 'techcrunch.com', 'AI'],
  ['Microsoft Security', 'https://www.microsoft.com/en-us/security/blog/feed/', 'microsoft.com', 'Research'],
  ['Cisco Talos', 'https://blog.talosintelligence.com/rss/', 'talosintelligence.com', 'Research'],
  ['CISA', 'https://www.cisa.gov/cybersecurity-advisories/all.xml', 'cisa.gov', 'Vulnerabilities'],
  ['OpenAI', 'https://openai.com/news/rss.xml', 'openai.com', 'AI'],
  ['Google DeepMind', 'https://deepmind.google/blog/rss.xml', 'deepmind.google', 'AI'],
  ['MIT News', 'https://news.mit.edu/rss/topic/artificial-intelligence2', 'news.mit.edu', 'AI'],
].map(([name, url, domain, category]) => ({name, url, domain, category}))
