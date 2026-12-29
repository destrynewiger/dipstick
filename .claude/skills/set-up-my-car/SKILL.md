---
name: set-up-my-car
description: Create the local car folder and fill in the car from what the owner says.
---

# Set up my car

1. Read `my-car/` first. If it is missing, run `npm run new-car`. If it already exists, do not run that command again and do not replace the folder.
2. Ask for the year, make, model, engine if known, miles today, and the date of that reading.
3. Write those into `my-car/garage.json`. Keep `version` 1 and `sample` false. Leave the VIN empty unless the owner wants it stored.
4. Run `npm run check-car` and fix every line it prints.
5. If a PDF is in `my-car/manual/`, run `npm run manual`.
