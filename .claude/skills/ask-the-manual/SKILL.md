---
name: ask-the-manual
description: Answer a question from the owner's manual and cite the page.
---

# Ask the manual

1. Read `my-car/` first. If `my-car/manual/text/` is missing and a PDF is in `my-car/manual/`, run `npm run manual`.
2. If `scan-warning.txt` is in the text folder, or most page files have no text, say the manual could not be read. Do not say the manual does not cover the question.
3. Search the page files. Each file starts with its page number.
4. Answer from that page and name the page number.
5. If the manual was read and no page covers the question, say the manual in this folder does not cover it. Do not invent a torque value, fluid spec or interval.
6. Keep the manual, the car history and general knowledge in separate sentences.
