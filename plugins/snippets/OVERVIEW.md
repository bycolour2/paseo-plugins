Snippets puts the text you type often into a **Snippets** pill above every agent's composer. The pill opens a menu; choosing a snippet puts its text into the composer at the cursor, so you can edit it before sending. With **Send right away** on, it is sent to the agent instead. In settings, snippets can also be shown as separate pills.

## Placeholders

A snippet can contain placeholders that are filled in when you use it:

- `{{prompt}}`: the text already in the composer. A snippet with it wraps what you typed, for example `Plan only, do not edit files: {{prompt}}`, and replaces the composer text.
- `{{cursor}}`: where the cursor goes after the snippet is inserted.
- `{{branch}}`, `{{project}}`, `{{workspace}}`, `{{directory}}`: where the agent works.
- `{{date}}`: today's date on your device, as `YYYY-MM-DD`.

Unknown placeholders stay as written.

## Where snippets show

Each snippet shows on every agent or on agents of one project. A project snippet shows on agents whose directory, worktree or repository root is inside the project's root folder. An agent that no snippet applies to shows no pill. Workspaces without a project show only the snippets for every agent.

## New workspaces and drafts

Composers without an agent yet, on the New workspace screen and in a new agent's draft, show a **Snippets** picker instead of pills. Choosing a snippet inserts it. A snippet with **Start in a worktree** on also switches the new workspace to a worktree. On the New workspace screen, project snippets follow the chosen project; in a draft, only snippets for every agent are offered.

## Settings

Snippets needs Paseo 0.20.2 or later.

Open **Settings → Plugins → snippets** to add, edit, reorder and delete snippets, choose where each one shows, and choose how they appear. Changes save automatically.

- Up to 50 snippets. Labels can be up to 40 characters.
- Snippets can be exported as text and imported on another host. A project is matched by its folder path, so on a host with other paths choose the project again.
- Snippets are stored in the plugin's settings on the Paseo host and shared by every app connected to it. They are not sent anywhere until you use one: then its text goes into the composer, or to the agent and its provider when **Send right away** is on.
- To list projects for the **Shows for** choice, the plugin reads the host's workspace list. It does not read files or agent conversations.
- The interface is in English and Russian.

## Limits

- Pills appear on running agents. A new agent's draft and the New workspace screen get the **Snippets** picker instead, which always inserts and never sends.
- Paseo does not give plugins the clipboard or the selected text, so there are no placeholders for them.
