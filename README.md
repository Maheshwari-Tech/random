# TossUp

Sometimes random is best. A one-page picker for people with more than one good option: a spinning wheel, a card
shuffle and a random number from a range. Plain HTML, CSS and JavaScript with no build step.

## Run locally

```bash
python3 -m http.server 4196
```

## Deploy

Same plan as SmashLog: every push to `main` runs `.github/workflows/deploy.yml`, which uploads the site to the Azure
Static Web App `tossup` (https://random.tech-lead.in). The app and its domain are declared in `platform/projects.yaml`.
