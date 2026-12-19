# Changelog

## 0.10.0

- Built against `@getpaseo/plugin` 0.22.0 and zod 4.6.7. The client API the plugin uses did not
  change; the server changes in 0.22.0 (workspaces without a project, archive checks) do not touch
  it.
- Quote chips with Paseo 0.22's one-line attachment strip:
  - a sent message with a quote and another attachment no longer hides the other attachment too;
    only the quote's chip is hidden;
  - a composer or a message whose only attachments are quotes no longer keeps an empty strip a
    chip tall; the strip comes back as soon as another attachment is added;
  - quote chips behind the "N attachments" summary in the composer are found too, so the summary
    gives way to chips once the rest fits.
- Ready to publish: `description`, `license`, `keywords`, `repository` and the icon, licence,
  README and screenshots in the package; `private` removed. The overview is rewritten for the
  listing: the Markdown preview, list editing, the settings screen, the data the plugin keeps and
  its limits.

## 0.9.0

- A settings screen, under Settings → Plugins → Better composer, turns each part on and off:
  - Cite on a selection; quotes already in a prompt keep working without it;
  - Markdown in the composer: preview, colours only, or off;
  - faint syntax on the caret's line;
  - list editing;
  - Markdown and quote blocks in sent messages.
- Changes apply at once, with no reload. The settings live on the daemon and every app connected
  to it shares them. Until they load, the plugin draws nothing, so a part that is off does not
  flash on; if they do not load within 3 seconds, it runs with everything on.

## 0.8.5

- A click on a preview line in the composer puts the caret at the character you clicked. Before,
  the textarea under the preview placed it by the raw text, with its hidden `**`, `#` or link
  address, so the caret landed a few characters off once the line showed its syntax again.
- Built against `@getpaseo/plugin` 0.21.5 (Paseo 0.21.5). No API we use changed.

## 0.8.4

- A code block now ends at a closing fence typed right after the code on the same line
  (`const a = 1;```), in the composer and in sent messages. Before, only a fence on its own line
  closed the block, so everything typed after it stayed code.

## 0.8.3

- Long prompts in the composer no longer drift away from the caret. Preview lines took their
  height rounded to whole pixels (20px for Paseo's 19.6px lines), so each one moved the lines
  below it a little lower; over 30 lines the text ended up most of a line below the caret.

## 0.8.2

- The plugin's own Cite button, the quote popover and its comment field get a visible outline on
  dark themes: a share of the text colour instead of the theme's border colour.

## 0.8.1

- Headings on composer preview lines are sized by level: 1.2, 1.12 and 1.06 times for `#`, `##`
  and `###`, the text size below.
- List bullets, task boxes and checked tasks in the composer keep the text colour; a checked task
  is still struck through.

## 0.8.0

- On the caret's line in the composer, syntax characters show fully only for the construct the
  caret is in (the `**bold**`, the `` `code` ``, the link, the heading's `#` while the caret is on
  it); the others turn faint. They keep their width, so the caret stays where the text is.
- Headings on preview lines are a little larger (1.15 times); a long one ends in an ellipsis.
- Headings in sent messages follow Paseo's type scale (`theme.fontSize`, SDK 0.21) and so the size
  set in Settings > Appearance; older apps keep the relative sizes.

## 0.7.1

- Errors in the plugin's client code go to the daemon's plugin log
  (`paseo plugin logs better-composer`), once per place and message: Paseo does not log the
  client's console. Each part of the plugin installs on its own, so one failing part no longer
  takes the others down.
- Built against the plugin SDK 0.21.0 (Paseo 0.21.0). It still runs on Paseo 0.19.1.

## 0.7.0

- Markdown preview in the composer (web and desktop). Lines away from the caret and the selection
  drop their syntax characters and show the formatting itself: bold, italic, struck-through and
  inline code without their delimiters, headings without `#`, links as their text without the URL,
  code block fences as blank lines of the block. The caret's line shows the Markdown as typed.
  When the composer is not focused, every line is a preview. Each preview line keeps the height
  of its text in the textarea, so the lines below and the caret stay in place.
- Task boxes `[ ]` and `[x]` are drawn as real checkboxes; a click on one ticks or unticks it.
- Code blocks get their background on the whole line, not only under the characters.

## 0.6.2

- Calmer Markdown colours in the composer, all from the theme: headings and bold in the text
  colour with a slight weight, italic as italic, list bullets, task boxes and the quote bar in the
  muted colour, links underlined in the muted colour. The accent colour is no longer used there.

## 0.6.1

- Quote attachment pills in sent messages are hidden again. 0.5.1 looked for them only next to
  the message text, where Paseo does not put them; the whole message is searched again, its action
  row (timestamp, rewind, copy) left out.

## 0.6.0

- Sent messages are drawn as Markdown in Paseo's message bubble (web and desktop): headings in
  larger type, bold, italic and struck-through text, inline code and code blocks, `---` as a line,
  `>` quotes with a bar, ordered, bulleted and nested lists with task boxes, and links that open
  in the browser. Quotes keep their blocks inside it, in lists too. The plugin's own parser turns
  the text into a tree and the page only ever gets it as text, so nothing in a message runs as
  HTML. Messages without Markdown or quotes stay as Paseo draws them.

## 0.5.2

- A `---` rule in the composer acts as one element, like a quote mark: Backspace and Delete remove
  it whole, the arrow keys step over it, and a click inside it puts the caret after it.
- Rules are drawn in the muted text colour instead of the border colour, and inline code and code
  blocks get a lighter background, so both show on dark themes.
- Built against the plugin SDK 0.20.2 (Paseo 0.20.2). It still runs on Paseo 0.19.1.

## 0.5.1

- The rewind button is back on messages with quotes. 0.4.0 hid it while hiding the quote
  attachment pills: the rewind menu holds the message text, quote marks included, and was taken
  for a pill. Only the part of the message next to its text is searched for pills now.

## 0.5.0

- Markdown in the composer is drawn in colour as you type (web and desktop): `---` as a line,
  headings, bold, italic and struck-through text, inline code and fenced code blocks with a
  background, a bar for `>` quotes, list bullets and task boxes, checked tasks struck through,
  links and their URLs. Syntax characters are dimmed. Nothing changes the size or weight of the
  text, so the caret and the lines stay where the textarea puts them; bold is a thin text shadow.

## 0.4.0

- Quotes in a sent message are drawn inside Paseo's own message instead of replacing it with a
  card (web and desktop). The replacement was not a user message to Paseo, so with turns collapsed
  it folded the message into the previous turn's summary and hid it; it also took rewind away.
  Now each quote mark becomes a block with the quote in its context and the comment under it, a
  click scrolls to the source, and the quote attachment pills are hidden. Turns, rewind and copy
  are Paseo's own again. The card, its "Show original" switch and the Command Center item are gone.

## 0.3.2

- The card's "Show original (with rewind)" button uses a message icon instead of an undo arrow,
  which read as rewind itself.

## 0.3.1

- A quoted message switched back to Paseo's own view gets a "Show as card" button first in its
  action row, before Rewind and Copy (web and desktop). The Command Center item still switches
  every message back.

## 0.3.0

- Sent messages with quotes show as a card, the way T3 Code shows citations: each quote with a
  little of the reply around it, the comment under it, and a click on the quote that scrolls the
  chat to the source and flashes it (web and desktop). Copy puts the message on the clipboard as
  Markdown. The undo button switches a message back to Paseo's own view, which has rewind; the
  Command Center item "Show quoted messages as cards" switches them all back.
- The daemon keeps each quote, its context and its comment in
  `$PASEO_HOME/plugin-data/better-composer/quotes.json` (at most 5,000, oldest dropped first).
- The attachment the agent receives now starts with a blank line, so it no longer runs into the
  prompt, and says which mark it belongs to.
- Quote marks carry a unique id instead of a per-message number. Quotes drafted with 0.2.0 and
  messages sent before 0.3.0 stay as plain marks.

## 0.2.0

- Markdown lists in the composer (web and desktop): a new line in a list item starts the next
  item (`1.`, `-`, `*`, `+`, `- [ ]`); a new line on an empty item ends the list; Tab and
  Shift+Tab nest items; ordered lists renumber after deleting, cutting or pasting. The send key is
  never taken: Shift+Enter continues a list, and so does Enter when Cmd+Enter sends.

## 0.1.0

- Cite text from an agent reply with a comment (web and desktop): Cite in better-paseo's selection
  toolbar and right-click menu, or the plugin's own Cite button when those are not there.
- A quote appears in the prompt as a single chip showing the comment, or the start of the quote.
  Backspace and Delete remove it whole; a click on it edits the comment.
- The agent receives the quote as a Markdown blockquote with the comment, as an attachment.
