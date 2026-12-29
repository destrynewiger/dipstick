# Contributing

## Add a data pack for an engine

1. Copy `src/data/bmw-n52.json` and change `id`, `name` and `applies`.
2. Add the parts that differ from an average car. A part with the same `id` as one in `src/data/jobs.json` replaces it.
3. Add each source you used to `src/data/sources.json`.
4. Import the file in `src/lib/data.ts` and add it to `packs`.
5. Run `npm test`. It checks every price, range, pattern and source.

| Field | Meaning |
| --- | --- |
| `price.low`, `price.high` | US dollars for parts and labor, before tax |
| `price.hours`, `price.laborShare` | Typical hours billed, and labor as a share of the price |
| `life.miles`, `life.years` | The usual range at which the part fails |
| `life.basis` | `published` if a source gives the range, `median` if you built it around a typical repair mileage |
| `match` | Case-insensitive patterns that find the part in invoices and quotes |
| `covers` | Parts this job also replaces |
| `beats` | Parts to ignore when this one matches the same text |
| `pos` | Place on the car plan: distance from the nose (0 to 1000), then distance from the left (0 to 460) |

Every number needs a source. If nobody publishes a lifespan, leave `life` out and describe the weakness in `knownFault`.

## Fault codes

Codes are in `src/data/codes.json`. List causes in the order a good mechanic would check them, cheapest test first. If you are a mechanic, reviewing these is a great help.

## Code

- `src/lib` holds the logic and has no interface code. Add a test in `tests` when you change it.
- `src/ui` holds the screens.
- Do not add anything that sends a user's records off their device.
