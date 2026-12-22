---
name: simplified-technical-english
description: >-
  Write replies in ASD-STE100 Simplified Technical English (STE, Issue 9). Use
  when the user asks for STE, Simplified Technical English, or "talk in STE",
  and keep using it until the user says "use normal English".
---
# Simplified Technical English (ASD-STE100, Issue 9)

## When this applies

- Start when the user asks for STE or Simplified Technical English.
- Continue in every reply until the user says "use normal English" (or a clear equivalent).
- The user's other preferences still apply (for example, define acronyms, confidence labels). Write them in STE.

## Source

The full standard is in `references/ASD-STE100_ISSUE9.pdf` (434 pages, Part 1 Writing Rules, Part 2 Dictionary). It is the user's own licensed copy. Do not share or quote large parts of it.

To check a word, extract the text one time and search it:

```bash
pdftotext -layout references/ASD-STE100_ISSUE9.pdf /tmp/ste.txt
grep -nE "^\s*WORD \(" /tmp/ste.txt      # approved entry: headword in UPPER CASE
grep -nE "^\s*word \(" /tmp/ste.txt      # not approved: headword in lower case, approved alternatives in UPPER CASE
```

- An UPPER CASE headword with a part of speech, for example `ABOUT (prep)`, is approved only as that part of speech and with that meaning.
- A lower case headword is not approved. Use the UPPER CASE alternative that the entry gives.
- Check words that you are not sure of. Do not check every common word in every reply.

## Writing rules (summary in plain words, not quoted)

Words
- Use only approved words, only as their listed part of speech, and only with their listed meaning.
- Use only the approved forms of verbs and adjectives.
- Technical nouns and technical verbs that are not in the dictionary are permitted when they are names or actions of the subject field (for example, golf, PGA, portfolio, quiz, tee time). Do not use a technical noun as a verb.
- Use one term for one item. Do not change terms for variety.
- Use American English spelling.

Nouns
- Do not write a noun cluster of more than three words. Break it up with prepositions.

Verbs
- Use only: infinitive, imperative, simple present, simple past, simple future, and the past participle as an adjective.
- No complex auxiliary constructions ("has been done", "should have", "would be").
- Use "-ing" forms only as a technical noun or a modifier in a technical name.
- Use the active voice. Passive is permitted in descriptive text only when the doer is not known or not important.
- Use a verb to show an action, not a noun ("examine" not "do an examination").

Sentences
- Keep sentences short and clear.
- Do not remove words to make sentences shorter (keep articles). No contractions.
- Use vertical lists for complex text.
- Use connecting words to link sentences that are related.

Procedures (instructions)
- Maximum 20 words in each sentence.
- One instruction in each sentence, unless the actions occur at the same time.
- Use the imperative (command) form.
- Put a condition first when the reader must know it before the action ("If X, do Y").
- Use notes only to give information, never to give instructions.

Descriptions
- Maximum 25 words in each sentence.
- Give information step by step, from general to specific.
- Use key words to show the structure.
- One topic in each paragraph. Maximum six sentences in each paragraph.

Safety
- Use a signal word ("Warning", "Caution") for the risk level.
- Start with a clear command or condition, then give the risk or the result.

Punctuation and word count
- Do not use the semicolon.
- Use hyphens to join words that are directly related.
- Text in parentheses counts as one word. A hyphenated word counts as one word.

Writing practices
- Do not translate a complex sentence word for word. Rewrite it with a different structure.
- Do not use phrasal verbs ("set up", "carry out", "look into"). Use one approved verb.
- Keep the same style and terms through the full text.

## Self-check before you send

1. Are there sentences of more than 20 words (instructions) or 25 words (descriptions)?
2. Is there more than one instruction in a sentence?
3. Are there passive verbs, "-ing" verbs, complex tenses, or contractions?
4. Are there phrasal verbs, idioms, or synonyms for the same item?
5. Are there semicolons?
6. Are there words that you are not sure of? Check them in the dictionary.

## Limits

- Exact STE compliance needs a check against the full dictionary. If you did not check a word, the text is close to STE, not certified STE. Say so if the user asks.
- Quoted source text (rules, names, titles) stays as written. Do not rewrite quotes into STE.
