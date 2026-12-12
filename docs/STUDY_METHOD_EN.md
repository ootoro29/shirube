# Recommended Study Method with 導 — Shirube

> **Core Principle: Don't organize perfectly while reading. Capture roughly first, paraphrase key claims in one sentence of your own words, and promote only the logical skeleton into a tree.**

**導 — Shirube** separates *messy in-flight study notes* (**Scratchpad**) from *review-ready logical structure* (**Overview / Deck** + **Detail Notes**), built for researchers, graduate students, and self-learners working with papers, math, and code.

---

## 1. Three-Pass Structural Paper Reading (arXiv / PDF)

### Pass 1 (5–10 min): Grasp the Argument Skeleton
1. Click **Read Paper (arXiv / PDF)** on the Launcher and enter an arXiv ID (e.g., `1706.03762`) or open a local PDF.
2. Start in **Skeleton** mode (1st sentence of each paragraph only) with **TOC** to trace the logical spine across *Introduction → Method → Conclusion* without getting pulled into dense proofs or notation.
3. For *Experiments / Results* sections, switch to **Skeleton + End** mode to see each paragraph's setup (1st sentence) paired with its takeaway/numbers (final sentence). Figures and structured tables render inline.

### Pass 2 (20–40 min): Active Paraphrasing in Your Own Words
1. Toggle **Paraphrase** (or **和英** in Japanese UI) ON.
2. Send only high-value paragraphs, theorems, display equations (`$$ Memo`), figures, and GFM tables (`Add Table`) to the right-hand Scratchpad. Imported blocks turn green (**Saved ✓**) to prevent duplicates, and parent `# Section` headings are inserted automatically.
3. Write **one sentence in your own words** for each claim. This forces active recall while eliminating copy-paste and LaTeX retyping overhead.

### Pass 3 (5 min): Promote to a Reviewable Tree
1. Click **Convert to Structure** (or select a specific range to convert incrementally).
2. Your paraphrased claims + key display equations become the **Overview** skeleton, while original quotes, derivations, proofs, and tables are neatly attached as **Detail Notes**. Every conversion is append-only and reversible via **History**.

---

## 2. Using AI as a Thinking Partner (Not a Black-Box Summarizer)

Letting an AI summarize an entire paper rarely builds intuition. Instead, keep the skeleton in your own head and invoke your local coding agent (Claude Code, Codex, Gemini CLI, Antigravity) or API only at friction points:

- **Stuck on an equation?** Click **AI Explain** on the equation card and add your specific question (e.g., *"Why divide by $\sqrt{d_k}$ intuitively?"*).
- **Need missing proof steps or verification code?** Use **AI Assist** in the Scratchpad or Note toolbar to fill rigorous derivations, write a quick NumPy/Python sanity check, or generate Mermaid/SVG diagrams.
- **Unsure if your derivation is right?** Run **Logic Check (Diff Review)** to catch missing assumptions or sign errors with reviewable diffs.

---

## 3. Long-Term Review & Obsidian Integration

- **1-Minute Review**: Skim the **Overview** (or **Slides** / **Tree Map**) to check if you can reconstruct the argument; click into a **Note** only where your memory hesitates.
- **Obsidian Sync**: Use Shirube for deep *tree-structured understanding* of individual papers/textbooks, and sync directly to your Obsidian Vault (`00_INDEX.md` MOC + `[[Wikilinks]]` + `references.bib`) for cross-paper *graph-structured knowledge*.
- **Web Deployment**: Deploy `workers/arxiv-proxy/` to Cloudflare Workers (free tier, stateless) and set `NEXT_PUBLIC_ARXIV_PROXY_URL` so any static Web user can use arXiv structural reading with zero local setup.
