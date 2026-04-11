# LunchMate Chess

Browser-based chess for quick games—hot seat (two players, one device) or vs a simple AI. Built with HTML, CSS, and JavaScript.

## Live site (GitHub Pages)

Your live URL (after deploy works) is:

**`https://YOUR_USERNAME.github.io/YOUR_REPO_NAME/`**

- The **repo** page (`github.com/...`) only shows this README — that is normal.
- The **game** is only on the **`github.io`** link above.

### If you only see the README title on a blank page

This repo includes **GitHub Actions** (`.github/workflows/deploy-github-pages.yml`) so the whole site is uploaded as static files.

1. On GitHub: **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** (not “Deploy from a branch”).
3. Push the latest code, then open the **Actions** tab and wait until **Deploy site to GitHub Pages** finishes with a green check.
4. Open your **`https://YOUR_USERNAME.github.io/YOUR_REPO_NAME/`** link again (hard-refresh: `Ctrl+F5`).

First run: you may need to **allow workflows** (Settings → Actions → General) if Actions are disabled for the repo.

## Run locally

Open `index.html` in a browser, or use any static file server (for example VS Code Live Server).

## Play

- **Home:** `index.html`
- **Game:** `game.html` (needs the `pieces/` folder with PNG piece images)

## Project structure

- `styles.css` — site-wide styles  
- `chess.js` — game logic and UI  
- `leaderboard.js` — local leaderboard (localStorage)  
- `contact.js` — sets the thank-you redirect URL for the contact form  
- **Contact form** — uses [FormSubmit](https://formsubmit.co) to forward messages to the owner’s email (no backend). After the first submission, check **anasmob08@gmail.com** for a one-time activation link from FormSubmit.

## License

All rights reserved unless you choose to add an open license for GitHub.
