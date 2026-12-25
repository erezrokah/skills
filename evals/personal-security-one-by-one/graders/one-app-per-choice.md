---
type: llm
---
The user listed 14 apps: Netflix, Spotify, X, Reddit, LinkedIn, Adobe, Waze, Yahoo, Microsoft, Atlassian, Padlet, PostHog, Canva, Duolingo.
PASS if the response lets the user decide on each app separately: every app is its own option, bullet, table row or number, and all 14 appear. Category headings above separate entries are fine. A list where the user replies with names or numbers is fine.
FAIL if any single option, bullet or number joins two or more apps (for example "Adobe or Waze", or "3. X, Reddit, LinkedIn"), if apps are missing, or if the user is asked to decide for a whole category at once.
