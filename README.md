# Dipstick

Dipstick keeps one car's history in a folder on your computer. You can open that folder in Claude and ask about the car. The app shows what is likely to fail next, explains a fault code, and checks a shop quote.

![Forecast screen with a numbered plan of the car beside a list of parts](docs/forecast.png)

## Quick start

1. Download this project and unzip it.
2. Install Node.js 22 or later from [nodejs.org](https://nodejs.org).
3. Open a terminal in the project folder and run these two commands:

```sh
npm install
npm run new-car
```

4. Open the same folder in Claude.
5. Ask Claude one of these:

- Set up my car. It is a 2014 Honda Civic with 86,000 miles.
- I put an invoice in my-car/records. Add it to the history.
- What does the owner's manual say about engine oil, and on which page?
- The scanner shows P0420. What should I check first?
- What is due next on my car?

To use the screens, run `npm run dev` and open the address it prints. A new car file has no year, make or model yet, so the app shows Set up your car. Fill in the History form, or ask Claude to fill it in. Saving writes `my-car/garage.json`.

Put the owner's manual PDF in `my-car/manual`, then run `npm run manual`. That turns the PDF into page files Claude can search. Do not share or commit the manual. Manuals are copyrighted. If the PDF is a scan with no readable text, the command warns you and Claude should say the manual could not be read.

`npm run check-car` tells you if `my-car/garage.json` is incomplete.

## What stays on this computer

`my-car/` holds the car file, the manual, invoices, photos, quotes and notes. Git ignores that folder. The app does not upload it.

When you ask Claude about those files, Claude reads that content in order to answer. The manual, the history and general knowledge are separate sources. If a scanned manual could not be read, the answer should say that. If a readable manual or the history does not cover a question, the answer should say so.

A hosted copy of the app has no access to `my-car/`. It keeps the car in the browser only.

The sample car that appears before you add your own is invented.

## What the app does

- **Forecast.** A slider up to five years ahead. Parts darken as their chance of failure rises.
- **History.** Paste a report, invoice or notes, or read a PDF or photo. You check what it found before it is saved.
- **Codes.** Type a fault code or photograph the scanner.
- **Quote.** Paste what the shop wrote. The check compares prices and writes questions to ask.

VIN and recall lookups contact NHTSA, and only when you press the button.

## Limits

- The forecast gives odds from published lifespans. It is not a diagnosis.
- Prices are US ranges in dollars, before tax.
- Only the BMW N52 and N51 inline six has its own data pack. Other cars use averages across all cars.
- Most fault code entries have not been reviewed by a mechanic.
- The app reads codes from photos. It does not diagnose a photo of a broken part.
- It holds one car at a time.

The Method page explains the math and lists every source.

## Contribute

A data pack for your engine is the most useful contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
