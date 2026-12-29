# Dipstick

Give it your car's history. It shows what is likely to fail next, when, and what the repair should cost. It also explains fault codes and checks a mechanic's quote.

![Forecast screen with a numbered plan of the car beside a list of parts](docs/forecast.png)

## What it does

- **Forecast.** Drag a slider up to five years ahead. Parts on the car and in the list darken as their chance of failure rises.
- **History.** Paste a Carfax report, invoice, spreadsheet or notes, or read a PDF or photo. You check what it found before it is saved.
- **Codes.** Type a fault code or photograph the scanner. You get the likely causes, what to check first and the usual cost.
- **Quote.** Paste what the shop wrote or said. It compares prices, and flags upsells, repeat work, shared labor, bad arithmetic and jobs that do not fit your open codes. Then it writes the questions to ask.

Records, photos and quotes stay in your browser. There is no server and no account. VIN and recall lookups contact NHTSA, and only when you press the button.

## Run it

Needs Node 22 or later.

```sh
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` writes a static site to `dist`, which any static host can serve.

## Limits

- The forecast gives odds from published lifespans. It is not a diagnosis, and it has not been tested against real failure data.
- Prices are US ranges in dollars, before tax.
- Only one engine has its own data pack so far: the BMW N52 and N51 inline six. Other cars use averages across all cars.
- Most fault code entries come from general repair knowledge and have not been reviewed by a mechanic.
- It reads codes from photos. It cannot diagnose a photo of a broken part.
- It holds one car at a time.

The Method page in the app explains the math and lists every source.

## Contribute

A data pack for your engine is the most useful contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
