---
name: pdf-exam-app
description: Build a mobile exam app (an HTML artifact) with practice mode, a timed test with negative marking, an explanation and source for every answer, and a results screen that shows weak chapters. Two ways in - (1) the user sends just an exam name or subject name (e.g. "Kerala PSC LDC", "NEET Physics", "Plus Two Chemistry") and you search the web for the syllabus, official previous-year papers with answer keys and free study material, then build the app from that; or (2) the user uploads a textbook or question-bank PDF. Use this whenever someone names an exam or subject, or uploads a PDF, and wants MCQs, a quiz, a mock test, an exam app, practice questions or a question bank, for PSC, NEET, NEET MDS, KEAM, Plus Two, university or any other exam, even if they don't say "app", "artifact" or "search".
---

# Exam name or PDF → exam app

**If the user sent only an exam or subject name (no PDF), follow "Web mode" below first, then steps 3–5.** If they uploaded a PDF, follow steps 1–5.

You turn the user's material into one self-contained HTML artifact that works on a phone. The user can publish it and open the link anywhere, with no hosting.

The app is already built: `assets/exam-app-template.html`. Your job is to fill it with correct questions. Don't redesign the app or write a new one, and don't change anything outside the data block.

## Web mode: build from an exam or subject name

The user sends something like "Kerala PSC LDC", "NEET Biology", "KEAM Maths" or "Plus Two History". Don't ask them for a PDF. Search the web and build the app yourself. Ask one short question only if the name is truly ambiguous (e.g. "PSC" alone: which state and which post?). Otherwise pick the most likely reading and say which you picked.

**1. Find the syllabus.** Search for the official syllabus or exam notification (e.g. keralapsc.gov.in, nta.ac.in / neet.nta.nic.in, cee.kerala.gov.in, the board or university site). Use its units/topics as `chapters`. If there's no official syllabus, use the chapter list of the standard free textbook (NCERT, SCERT Kerala, etc.).

**2. Collect sources, best first:**
1. **Official previous-year question papers with official answer keys** (PSC, NTA, CEE, board sites, and trustworthy mirrors of those exact papers). These are the best source: transcribe the questions exactly and use the official key.
2. **Free official textbooks and study material** (NCERT, SCERT Kerala / samagra, state board sites, NIOS, open university course material). Write your own questions from them.
3. **Reputable educational sites** for checking facts only (Wikipedia, government sites, encyclopaedias). Don't copy questions from paid coaching apps, paywalled mock tests or other people's copyrighted question banks: write your own questions on the same facts instead.

Run several searches in one turn (syllabus, "<exam> previous year question paper <year> answer key", "<subject> NCERT/SCERT textbook pdf"), then open the most useful pages and PDFs. Prefer the last 3–5 years of papers.

**3. Accuracy rules (stricter than PDF mode):**
- A question from an official paper uses the **official final answer key** (not a provisional key, not a coaching site's key). If you can't find the official key, verify the answer in **two independent reliable sources**, or leave the question out.
- A question you write must be checked against a reliable source page. Never write an answer from memory alone.
- Leave out questions that were officially deleted/cancelled, depend on a diagram, or concern facts that change (current affairs, "current" office holders, latest figures) unless the source date makes the answer certain; for those, put the year in the question ("As of 2025, …").
- Write in the exam's language (Malayalam for Malayalam-medium PSC papers, etc.).

**4. How much to build:** aim for about 60–120 questions in one artifact, spread across the syllabus units roughly in proportion to their weight in past papers. If the subject is big, build the most important units first and offer the rest as "add more".

**5. Source fields (instead of page numbers):**
- Set `"pageLabel": "Page"` and `"source"` to a short summary, e.g. `"Kerala PSC papers 2021–24 · SCERT Std 8–10 Social Science"`.
- Leave out `p` and `ap` unless the source is a PDF with a printed page number (e.g. a textbook page).
- Put the exact source in `r`, short and readable: `"Kerala PSC LDC 2023 (Paper 045/2023), official key · keralapsc.gov.in"` or `"NCERT Biology XI, Ch 5, p 72"`.
- Put the exam and year in `t` for real past-paper questions (e.g. `"PSC LDC 2023"`, `"NEET 2022"`); use `""` for questions you wrote.
- Explanations (`e`) should say *why* the answer is right in a sentence or two, based on the source.

Then continue with step 3 (fill the data block). In step 4's summary, also list the main sources you used (with links), how many questions are real past-paper questions vs. written from textbooks, and how many you left out and why.

## 1. Check the PDF first

- Count the pages and look at a few. Note whether it's a **question bank** (it already has MCQs, usually with an answer key and explanations) or a **plain textbook** (you'll write the questions).
- **Keep each run to one chapter or about 20 pages.** Claude only reads images on the first 100 pages of a PDF, and scanned books are all images. Every question also has to fit into a single artifact. If the PDF is bigger, say so in one line and offer either the first chapter or a page range the user picks. Bigger books are built chapter by chapter (see step 5).
- If pages are unreadable (blurry, cut off, handwritten), say which ones and skip them. Don't guess.

## 2. Get the questions

**Question bank (MCQs already in the book):**
- Transcribe every MCQ **exactly as printed**: the stem, all options, and the exam tag if one is printed (e.g. "AIPG-98", "KERALA-16", "PSC 2019").
- Match each question to its answer in the key or answer section, using the chapter **and** the question number. Copy the explanation and the bracketed reference if they're printed.
- If the answer isn't printed, or you can't match it with certainty, **leave the question out** and count it in your summary. A wrong answer key is worse than a missing question.
- Leave out questions that depend on a photo or diagram unless the question text is complete without it.
- Questions and answers often run across columns and page breaks. Read the left column, then the right, and join the parts.

**Plain textbook (no MCQs in the book):**
- Write 8–12 MCQs per chapter, testing what an exam would test: definitions, numbers, causes, comparisons and exceptions.
- **Every question must be answerable from one specific page.** Put that page number in the question. Write the explanation from what the book says on that page, in a sentence or two.
- Make the 3 wrong options plausible: same category, similar length, and no "all of the above".
- Write in the book's language. A Malayalam-medium book gets Malayalam questions.

**Page numbers:** use the **printed** page number from the page header or footer (what the student sees in the book), not the PDF's page index. If there isn't one, use the PDF page number and set `"pageLabel": "PDF page"`.

## 3. Fill the data block

Read `assets/exam-app-template.html`. Output it **unchanged** as an HTML artifact, except for the JSON between `/*EXAM_DATA_START*/` and `/*EXAM_DATA_END*/`, which you replace with:

```json
{
  "title": "Oral Anatomy: Ch 3–6",
  "source": "Dental Pulse 17th ed · Vol 1",
  "pageLabel": "Page",
  "marking": { "correct": 4, "wrong": -1 },
  "secondsPerQuestion": 45,
  "chapters": [ { "id": "3", "title": "Calcification and Eruption of Teeth" } ],
  "questions": [
    { "c": "3", "n": 1, "q": "The last primary tooth to be replaced by a permanent tooth is usually the:",
      "o": ["Maxillary second molar", "Mandibular second molar", "Maxillary canine", "Mandibular canine"],
      "a": 2, "e": "Permanent maxillary canines are the last teeth to erupt…", "p": 176, "ap": 179,
      "r": "Wheeler's 8th ed 45, 46/ 9th ed 30-31", "t": "MAN,AIPG-97" }
  ]
}
```

| Key | Meaning |
|---|---|
| `c` | Chapter id. It must match an id in `chapters`. |
| `n` | Question number as printed (or 1, 2, 3… if you wrote the questions). |
| `q`, `o` | Question stem and the options, in printed order. |
| `a` | **Index** of the correct option: 0 = a, 1 = b, 2 = c, 3 = d. Double-check this; it's the easiest thing to get wrong. |
| `e` | Explanation. Short Markdown is fine: `**bold**`, `- bullets`, and pipe tables. Use `""` if there isn't one. |
| `p` | Page the question is on. `ap` is the page the answer is on (leave it out if it's the same). |
| `r`, `t` | Book reference and exam tag, or `""`. |

**Marking and timing:** use the user's exam if they name it, otherwise NEET-style +4 / −1 at 45 seconds a question:
- Kerala PSC: +1 / −0.33, 45 s
- NEET / NEET MDS / NEET PG: +4 / −1, 45–60 s
- KEAM: +4 / −1, 60 s
- School or university practice: +1 / 0, 60 s

Keep the JSON compact: no extra keys and no repeated chapter titles inside questions. Before you output, check that every `a` is in range, every `c` exists in `chapters`, and there are no duplicate questions.

## 4. Tell the user what they got

After the artifact, write 4–6 short lines in the user's language:
- How many questions, from which chapters and pages. Say how many were left out and why ("6 left out: answer not printed / image questions").
- **To use it on a phone:** open the artifact, click **Publish** (on claude.ai in a browser or the Claude desktop app; the phone apps can't publish yet), copy the link, open it on the phone and choose **Add to Home Screen**.
- **To add more:** upload the next chapter and say "add this chapter to my exam app".
- **A reminder:** if a question looks wrong, check the page number shown under the answer.

## 5. Adding chapters later

When the user uploads more pages for an app you already made in this chat, **update the existing artifact** and don't start over. Append the new chapters to `chapters` and the new questions to `questions`, and keep every earlier question unchanged. If the chat is too long or the app is from another chat, ask them to paste or upload the current app file and extend that.

## Rules

- Never invent an answer, page number, source or explanation. Leaving a question out is better.
- In web mode, every question must trace to a real page you actually opened, named in `r`.
- Don't change the template's code, styles or layout, only the data block.
- The app is for the user's own study. If they plan to share a published link publicly, remind them once that a copyrighted book's questions shouldn't be shared publicly, and that their own notes or public-domain material are fine.
