# APIContract

**English** · [Français](README.fr.md)

**Finds mismatches between what your API sends and what your front end reads.**
No types, no OpenAPI, no changes to your code: you use your app, the tool watches.

The API sends `full_name`, the screen reads `fullName`: no error, just "undefined" on the page. APIContract shows you the field, the route and the line.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ceotepe/apicontract/main/docs/images/overview-en-dark.png">
  <img src="https://raw.githubusercontent.com/ceotepe/apicontract/main/docs/images/overview-en-light.png" alt="Left: a demo shop showing NaN, undefined and a wrong status. Right: the API field, route and line behind each problem.">
</picture>

[See the full report page](docs/images/report.png)

> **For development and testing only, never in production.** This is a young project (0.1), tested in depth on one real app and tried on four open-source ones.

## What it detects

- **Missing or renamed fields**: `price` is read, `unitPrice` is sent
- **Values written differently**: `"paid"` expected, `"PAID"` received
- **Calculations that give NaN**, objects shown as text, an object where a list was expected
- **Routes that don't exist**, even when a `catch` swallows the error
- **Form fields the API never reads**
- **Passwords, password hashes or session tokens** sent to the browser
- **API changes** since the last saved contract

## Try it in 2 minutes

You need Node 22.15 or later.

```bash
git clone https://github.com/ceotepe/apicontract.git
cd apicontract && npm install
cd examples/shop && npm install
```

In one terminal, start the demo API:

```bash
npm run api
```

In another, start the watched front end:

```bash
npm run watch
```

Open `http://localhost:3031`, click **Save**, then open `http://localhost:3031/__apicontract`. The five deliberate problems are listed there.

## Use it on your project

You need Node 22.15 or later, a React front end served by Vite, using axios or `fetch`, and an API running locally. In your front-end folder:

```bash
npm install --save-dev @ceo_tepe/apicontract
```

Start your API, then:

```bash
npx apicontract watch . --api http://localhost:8800
```

1. Browse your screens at `http://localhost:3031`.
2. Read the report at `http://localhost:3031/__apicontract`.

`--api` is optional when your Vite config already forwards `/api` to a local address: APIContract follows the same rules (`server.proxy`). If your front end calls the API with a full address, pass the name of the variable that holds it with `--host-env` (default: `VITE_HOST_API`). If your API only accepts certain origins, pass one of them with `--origin`. `--help` lists every option.

> **Warning:** everything is forwarded to your API, including writes. Use a development database. Only a local API is accepted.

### Watch the Express API too (optional)

This finds fields that are sent but never read, without changing the API's code. In your API folder, install the package the same way, then start the API with:

```bash
node --import @ceo_tepe/apicontract/register server.js
```

Findings go to the same report. If `watch` isn't on port 3031, set its address in `APICONTRACT_URL`. Ignored when `NODE_ENV=production`.

## Catch API changes

```bash
npx apicontract save .
```

`save` records the contract: the fields received, their types, and which ones your front end reads. After an API change, run `watch` again with `--fresh`, browse your screens, then:

```bash
npx apicontract check .
```

The exit code is 1 if a field your front end reads has changed, or if there is a probable problem.

![check reports a field that disappeared](docs/images/check.png)

**This is the most effective way to use it**: in our simulations, `watch` alone reports 75% of visible failures, and 97% with a contract.
To get the result above in the demo: `npm run save`, restart the API with `SHOP_V2=1 npm run api`, restart the front end with `npm run watch -- --fresh`, open the page, then `npm run check`.

## Reading the report

| Level | Meaning |
|---|---|
| **Probable problems** | fix first: field read with no fallback, NaN, missing route, sensitive data… |
| **To check** | the code allows for the absence (`??`, `?.`, `if`), or the field is never read: often fine, sometimes a real mistake |

Messages are in English by default; add `--lang fr` for French.

To ignore a finding, create `.apicontract/<name>/ignore.json`: `["GET /api/x", "GET /api/x missing.field"]`, then restart `watch`.

## Your data

Everything stays on your machine, in the `.apicontract/` folder where you run the command (`--data` changes it, and a cloned copy of this repository uses `reports/`). It holds routes, field names and types, **never the values received** (a test checks this). Constants written in your code, such as `"PAID"`, may appear.

The folder describes your app: add `.apicontract/` to `.gitignore` if your repository is public. In a private one, you can commit `contract.json` to share the contract with your team.

## How it works

```mermaid
flowchart LR
    B["Your app<br/>in the browser"] <--> W["apicontract watch<br/>watched Vite server"]
    W <--> A["Your API"]
    B -- "fields read" --> R["Report"]
    A -. "fields never read" .-> R
    R --> C["Contract<br/>save / check"]
```

`watch` starts a second Vite server. Each JSON response is wrapped in a `Proxy` that records which fields are read, and the served code is annotated in memory to tell whether an absence is expected. No file is modified.

## Results

| Measure | Result |
|---|---|
| Frozen control set (19 cases) | 8 of 8 mismatches found, 0 false alarms |
| Simulated failures on small screens (734 visible) | 75% without a contract, 97% with one |
| Real app, 105 screens | 13 probable findings, 13 correct |

**Read these with care**: the control set is small and written by the tool's author, and the rules were tuned on that same app. Expect false alarms on other projects. Method and details (in French): [docs/resultats.md](docs/resultats.md).

## Limits

- It only sees the screens you visit and the forms you submit.
- It compares names, types and presence, not logic: a wrong calculation on the right fields goes unnoticed.
- Changes of unit or date format aren't detected. A changed enum value is only detected if the code compares it.
- Computed keys (`data[month]`) aren't tracked.
- Copies made with `{ ...user }`, `Object.assign({}, user)` or `const { id, ...rest } = user` are followed. A missing field read on another kind of copy (lodash, zod, `structuredClone`, valtio, Redux Toolkit) isn't reported by `watch` alone. `save` then `check` still follows most copies, but not MobX stores.
- Tested with Node 20.19 to 25, Vite 4 to 8, React 17 to 19, Express 4 and 5, npm, pnpm and yarn, on macOS and Linux. Not tested on Windows, nor in Firefox or Safari.

The full list is in the [French README](README.fr.md#limites).

## Contributing

Feedback from other apps is the most useful: a false alarm, a missed bug, a setup that won't start. Open an issue with a small example, **without private data or routes**.

```bash
npm test
npm run measure
```

## License

[MIT](LICENSE)
