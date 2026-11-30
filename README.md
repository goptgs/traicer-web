# traicer-web

Shot TrAIcer Web App

Customer-facing web app. This build is Screen A only (T-01a), the empty state: the Customer has not handed in a Clip or a Batch.

## Run locally

From this directory:

```
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173 in a 1280×800 viewport. `index.html` can also be opened directly.

## Tests

```
npm install
npx playwright test
```

The test checks Test E1 and Test C1 and writes `proof/screen-a-1280x800.png`.
