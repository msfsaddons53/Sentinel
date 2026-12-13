# Sentinel

A public React and TypeScript news reader for cybersecurity and AI. Open a headline to read its summary on Sentinel. Each story shows the publisher and publication time. The standard setup needs no API keys, paid hosting, reader sign-in or database. Node.js 24 or later is required for the collector and tests.

## Run on this Mac

From the project folder, run `npm run dev` and open the local address shown in Terminal. The dependencies are already installed on the original Mac. On a fresh copy, run `npm ci` first. Press Control-C in Terminal to stop the local server.

A snapshot is included in `public/news.json`. While the development server is running, the collector refreshes on a 30-minute schedule. To request a fresh snapshot immediately, run `npm run refresh` and reload the page. A visitor’s refresh button checks the published snapshot. It doesn't make every visitor contact all publishers.

## Update an existing GitHub Pages site

If your copy includes the `Sentinel-update` folder, it contains just the changes for the summary reader. Keep your existing workflow file at `.github/workflows/pages.yml`.

1. From the top level of your repository on GitHub, choose **Add file → Upload files**. Open `Sentinel-update` in Finder and drag its **contents** into the page. Include `public`, `scripts`, `src`, `tests` and `README.md`. Check that the uploaded paths start with names like `src/` and `scripts/`. [GitHub supports dragging folders into the upload page](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository).
2. Commit the changes to `main`. The workflow starts on that commit. If your repository requires pull requests, merge the change into `main` first.
3. Open **Actions → Refresh and publish Sentinel**. In the latest run, expand **build → Run npm run refresh**. Look for the line starting with `Article summaries`. After the deploy job finishes, open the site and choose **Read summary**.

## Publish a new site through your GitHub account

Use a free **public** repository for this personal project. No Cloudflare setup is required.

1. Sign in to GitHub and [create a blank public repository](https://github.com/new), for example `sentinel`. Leave the optional README, license and gitignore unchecked since the project already contains files.
2. Open Terminal in the original `ai stuff` folder, or in an extracted copy of the source archive. Run the commands below once. They prepare a local Git repository. Review the file list to make sure `.github/workflows/pages.yml` is included and there are no private files.

   ```sh
   git init -b main
   git add .gitignore .github README.md index.html package.json package-lock.json tsconfig.json vite.config.ts public scripts src tests
   git status --short
   ```

3. Replace `YOUR-USERNAME` and `sentinel` in the URL with your GitHub name and repository name. The last command publishes the source files.

   ```sh
   git commit -m "Add Sentinel news reader"
   git remote add origin https://github.com/YOUR-USERNAME/sentinel.git
   git push -u origin main
   ```

4. In the repository, open **Settings → Pages → Build and deployment → Source**. Choose **GitHub Actions**. The workflow file is already included. You can skip GitHub’s suggested templates.
5. Open **Actions → Refresh and publish Sentinel → Run workflow** and select `main`. Run it once after enabling Pages, even if the initial push ran before Pages was enabled. When the deploy job succeeds, its link opens the live site. The usual address is `https://YOUR-USERNAME.github.io/sentinel/`.

The workflow also runs on pushes to `main` and at 13 and 43 minutes past each hour. The Mac can be off once this is set up. GitHub can delay a scheduled run and [can disable schedules after 60 days of repository inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). To resume, select the workflow in Actions, enable it and run it manually.

To keep the project within the free setup, leave it public, use standard runners, the included github.io address and free storage limits. See [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Traffic limits or service interruptions can temporarily pause availability.

## How the feed works

- `scripts/sources.mjs` lists the publisher feeds and allowed story domains. Add new sources only when they allow this use.
- `scripts/parse.mjs` reads RSS and Atom, extracts short plain-text publisher briefs, skips items without usable text, rejects off-domain links, filters common sponsorships and sorts stories into topics using keywords. Classification can be imperfect. A validated article address creates a stable ID for bookmarking. The site publishes no article links or full feed bodies.
- `scripts/refresh.mjs` merges updates with the previous snapshot. It keeps up to 400 items from 30 days, removing repeated links and exact normalized headlines. Different reporting on the same event can remain. GitHub Actions caches the last snapshot between runs. If every feed fails, the existing published page stays in place.
- The featured stories favor timely reports with concise headlines. Trending ranks recent coverage by keyword overlap across publishers and recency. It does not measure reader popularity or verify claims.
- Daily brief selects up to six stories per 24-hour window ending at collection time, with a choice of seven windows. The archive may be incomplete when a publisher limits RSS history.
- Search with `/` and press Escape to clear it or close a dialog. Search includes takeaways and the impact section. Saved stories pick up new summaries when the feed updates. Bookmarks, last visit, view and theme stay in the browser. Clearing the site's browser storage removes them.
- All photos come from a local selection of pre-2022 Unsplash imagery. They illustrate topics and do not document the reported events. The reader ignores publisher images. [Photo links and third-party notices](public/credits.txt) cover the photography, Lucide icons and bundled fonts.

## Article summaries with Cloudflare

With both secrets present, GitHub Actions automatically requests article summaries during refresh. The collector sends the public headline, publisher name and up to 3,600 characters of cleaned feed text per selected item to [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/get-started/rest-api/). It uses the [Llama 3.3 text model](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/) in [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/). Opening stories never calls Cloudflare. There is no image generation.

1. If you want to try this, use the [Workers Free plan](https://developers.cloudflare.com/workers-ai/platform/pricing/). Leave paid upgrades off. Create a Workers AI API token in Cloudflare.
2. In **GitHub → repository Settings → Secrets and variables → Actions → Secrets**, add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` using **New repository secret**. Keep credentials out of chat, client code and Git.
3. Run the workflow once. A positive generated or cached count in the refresh log means summaries are available. If the log says credentials are unavailable, check both repository secret names. HTTP 401 or 403 can indicate a token or account access issue. HTTP 429 can indicate a temporary service limit. Local development normally shows publisher briefs because GitHub keeps the credentials in Actions.

The reader labels generated text **AI summary**. It includes **What happened**, **Key takeaways** and **Why it matters** when the feed provides enough information. Short reports can have just a paragraph. Text is checked for format, links and unsupported numbers. These checks cannot verify every fact. AI can make mistakes. A **Publisher brief** appears for short feeds, pending summaries, rejected output or service failures.

The collector prioritizes featured stories, then recent items. It reuses matching summaries and limits article attempts to eight per refresh and 60 per UTC day, reserving the last 24 for recent news. The daily counter lives in the cached snapshot. Cache eviction or a failed build can reset it. Stay on Workers Free to enforce Cloudflare’s [free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/). Removing either secret stops new AI requests. Already cached summaries may remain until the stories expire.

The separate Daily brief page works without AI. To add an optional roundup, set the repository **variable** `AI_BRIEF` to `true`. It makes at most one additional call per refresh when the selected highlights change. Delete that variable to disable the roundup.

## Check the project

| Command | What it checks |
| --- | --- |
| `npm test` | Feed parsing, ranking, filters, summary caching, request limits, fallback behavior and a simulated AI service |
| `npm run build` | TypeScript and a production build in `dist/` |
| `npm run preview` | Local preview of the most recent production build |
| `npm run test:browser` | Builds the site and runs Chrome checks at desktop and phone widths using a temporary local server |

Browser tests use an installed Google Chrome with an isolated profile. They do not publish anything or use your GitHub account.
