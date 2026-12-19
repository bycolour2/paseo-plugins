# Better composer

Better composer adds two things to the chat on desktop and web: quoting part of an agent reply
with a comment, and Markdown editing in the composer with a live preview. Your own sent messages
are shown as rendered Markdown, with each quote as a block.

## Quotes with comments

Select text in an agent reply and choose **Cite**. A small popover takes an optional comment. The
quote goes into the composer of the agent you are reading as an inline chip at the caret, so you
can write around it and add several quotes to one prompt. Click a chip to change its comment;
Backspace removes it as a whole.

When you send the prompt, the agent receives your text with each chip as a short mark, followed
by the quoted text as a Markdown blockquote and your comment. In the sent message each quote is a
block with its comment; click it to scroll back to the quoted passage.

If the better-paseo plugin is installed, **Cite** also appears in its selection toolbar and in its
right-click menu on a reply block.

## Markdown in the composer

The composer stays a plain text field. The plugin draws the formatting over it:

- **Preview.** Lines away from the caret hide their syntax characters, so `**bold**` reads as bold
  and `# Title` as a larger heading. The line with the caret shows its characters, with the syntax
  of other constructs on that line drawn faint. Task list boxes `- [ ]` are real checkboxes you can
  click. A click on a preview line puts the caret at the character you clicked.
- **Highlighting.** Headings, emphasis, inline code, fenced code blocks, quotes, lists, links and
  horizontal rules are coloured with the current theme's colours.
- **Lists.** A new line in a list item continues the list, and a new line on an empty item ends
  it. Tab and Shift+Tab nest an item. Numbered lists renumber after an edit. The plugin never takes
  the send key: it continues lists on the key that inserts a new line in your Paseo settings.

## Settings

**Settings → Plugins → Better composer** turns each part on and off:

- Cite on a selection. Quotes already in a prompt keep working when it is off.
- Markdown in the composer: preview, colours only, or off.
- Faint syntax on the caret's line.
- List editing.
- Markdown and quote blocks in sent messages.

The settings are saved on the daemon and shared by every app connected to it. Changes apply at
once.

## Requirements

- Paseo 0.19.1 or later. Tested with Paseo 0.20.2 to 0.21.6.
- The desktop and web apps. On iOS and Android nothing is drawn: a prompt shows the quote marks
  as plain text, such as `❝comment❞`, and the agent still receives the quotes.

## Data

- Each quote, its comment and a little of the reply around it are saved on the daemon's machine
  in `$PASEO_HOME/plugin-data/better-composer/quotes.json`, so sent messages can show their quote
  blocks. The file keeps the 5,000 most recent quotes.
- The quote and the comment are part of the prompt, so they are sent to the agent's provider with
  the rest of the prompt.
- Errors in the plugin's own code are written to the plugin's log on the daemon.
- The plugin makes no network requests of its own.

## Limits

- The plugin reads and changes Paseo's chat and composer through their page structure, not through
  a public API. A Paseo update can change that structure and break a part of the plugin until it
  is updated.
- A quote can be up to 8,000 characters and must come from one reply.
- The preview cannot change the width of characters on the caret's line, since the caret is drawn
  by the text field underneath. Headings are only slightly larger, and a long heading ends in an
  ellipsis on its preview line.
- A closing code fence typed right after code on the same line ends the code block, which differs
  from strict CommonMark.
- When several attachments do not fit on one line, Paseo shows them as a summary such as
  "3 attachments", and that count includes quotes.
- The **Quote** entry in the composer's attachment menu has nothing to search: quotes come only
  from a selection.
