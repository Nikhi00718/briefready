// How it works: features, the research behind them, privacy and limits.
export function HowPage() {
  return (
    <div className="how" style={{ maxWidth: 860, margin: '0 auto' }}>
      <h1>How BriefReady works</h1>
      <p className="lede">
        BriefReady doesn't guess what the client wants. It shows what the client actually said, what is unclear, and what was never said — and asks only the
        questions that matter.
      </p>

      <div className="card">
        <h2>1 · Read (in your browser)</h2>
        <p>
          A rules engine reads the message on your device. <strong>Privacy Shield</strong> finds phone numbers, emails, UPI IDs and links so they can be masked in
          exports. Text that tries to give orders ("ignore your rules…") is treated as data and reported.
        </p>
        <h2>2 · Verify</h2>
        <p>
          <strong>Quote Lock:</strong> every confirmed item is created from an exact span of the client's words — its receipt. <strong>Number Guard:</strong> a number
          in an item must match the quote, and "around ₹25k" can never become "₹25,000 fixed". The optional AI second read can only <em>propose</em> items; anything
          not backed by the message is shown as blocked.
        </p>
        <h2>3 · Find what is unclear and missing</h2>
        <p>
          The <strong>Vagueness Lens</strong> flags words like "quickly", "modern", "a few changes", "jaldi", "like Amazon" with their possible readings, and{' '}
          <strong>Risk Radar</strong> flags phrases such as "unlimited revisions". The <strong>Gap Map</strong> is a checklist of decisions each project type needs
          (pages, payments, content, deadline, budget, payment terms, revisions, acceptance…); anything never mentioned is listed as missing.
        </p>
        <h2>4 · Ask, with your OK</h2>
        <p>
          The <strong>Clarify Agent</strong> drafts one plain question per open decision, quoting the client's own word when it was vague, with tap options and
          "Other". It ranks them by <em>impact × expected information gain</em> and picks the top five. You edit and approve; a <strong>Question Critic</strong> warns
          about jargon, double questions and pushy wording. At most 5 questions per round and 3 rounds.
        </p>
        <h2>5 · Update</h2>
        <p>
          The client opens a one-tap link (no login), answers, and sends back a reply link. Answers become confirmed items with a receipt, follow-up questions are
          added or pruned, and the <strong>Decision Log</strong> makes sure nothing is asked twice. The brief can be edited, copied (Markdown, plain text, WhatsApp),
          downloaded, printed, or handed to builders.
        </p>
        <h2>6 · Later: Scope Guard</h2>
        <p>Paste a later "small change" message. BriefReady separates what was already agreed from new work and drafts a polite reply offering a quote.</p>
      </div>

      <div className="card">
        <h2>Built on research</h2>
        <ul className="small">
          <li>Femmer et al., <em>Rapid quality assurance with Requirements Smells</em> (JSS 2017): which vague-word checks are precise (0.70–0.96) and which are noise.</li>
          <li>Veizaga et al., <em>Paska</em> (IEEE TSE 2024): detection must come with a fix; "X or Y" is an undecided choice.</li>
          <li>Kobalczyk et al., <em>Active Task Disambiguation with LLMs</em> (ICLR 2025): pick the question with the highest expected information gain.</li>
          <li>Shen et al., <em>Requirements Elicitation Follow-Up Question Generation</em> (2025): 14 interviewer mistakes, used by the Question Critic.</li>
          <li>Gao et al., <em>ALCE</em> (EMNLP 2023): evidence must be extracted with the fact; a citation gate raises trust.</li>
          <li>K C et al., <em>Demystifying Feature Requests</em> (RE 2025): LLMs over-predict missing information, so missing items come from a checklist.</li>
        </ul>
      </div>

      <div className="card">
        <h2>Privacy and limits</h2>
        <ul className="small">
          <li>Briefs are saved only in this browser. "Wipe all" on the start page deletes them.</li>
          <li>Answer links carry the questions after the "#", which browsers never send to servers. Anyone with a link can read its questions until it expires (14 days).</li>
          <li>BriefReady can't read the client's mind; it shows what wasn't said. Scope Guard flags, it doesn't judge. A brief marked "agreed" is a record, not a contract.</li>
        </ul>
      </div>
      <p className="mt">
        <a className="btn primary" href="#/">
          Try it with a message →
        </a>
      </p>
    </div>
  );
}
