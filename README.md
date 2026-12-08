# TossUp

Sometimes random is best. A one-page picker for people with more than one good option: a spinning wheel, a card
shuffle and a random number from a range. Plain HTML, CSS and JavaScript with no build step.

## Run locally

```bash
python3 -m http.server 4196
```

## Deploy

A static page with no backend, hosted on Vercel from the `main` branch (framework preset "Other", no build command).
`vercel.json` sets the security headers and lets www.tech-lead.in embed the site as a live demo.
Live: https://random-ten-green.vercel.app (intended address: https://random.tech-lead.in)
