import { defineTranslations, type useTranslation } from "@getpaseo/plugin/client";
import { LABEL_MAX_LENGTH, TEXT_MAX_LENGTH } from "../shared/prompts";

const en = {
  title: "Snippets",
  composerUnavailable: "This agent's composer is not available.",
  emptySnippet: "This snippet is empty here. Type something in the composer first.",
  addPill: "Add snippet",
  addPillTitle: "Add a snippet in settings",
  sendPrompt: "Send snippet: {{label}}",
  insertPrompt: "Insert snippet: {{label}}",
  menuPill: "Snippets",
  sendMenu: "Send a snippet",
  insertMenu: "Insert a snippet",
  managePrompts: "Manage snippets",
  separatePills: "Separate pills",
  oneMenuPill: "One menu pill",
  findPromptsPrompt:
    "Look through my past Paseo agent sessions using the Paseo tools (list my agents and read their " +
    "activity) and find the messages I send most often. Suggest the 5 most useful snippets for me. For " +
    "each one give a short label (40 characters or fewer) and the full text, written so it works for any " +
    "task. Snippets can use {{prompt}}, {{cursor}}, {{branch}}, {{project}}, {{workspace}}, " +
    "{{directory}} and {{date}}. Do not change anything; just list them so I can add them in Snippets.",
  enterLabel: "Enter a label",
  enterPrompt: "Enter the snippet text",
  labelTooLong: "Keep the label to {{max}} characters",
  promptTooLong: "Keep the snippet to {{max, number}} characters",
  invalidPrompt: "Invalid snippet",
  labelPlaceholder: "Label",
  promptPlaceholder: "Snippet text, can use {{prompt}}, {{cursor}}, {{branch}}…",
  unnamedPrompt: "snippet {{number}}",
  labelFor: "Label for {{name}}",
  promptFor: "Text for {{name}}",
  scopeFor: "Where {{name}} shows",
  scopeLabel: "Shows for",
  startInWorktree: "Start in a worktree",
  startInWorktreeHint: "On the New workspace screen, choosing {{name}} also switches the workspace to a worktree.",
  moveUp: "Move {{name}} up",
  moveDown: "Move {{name}} down",
  deletePrompt: "Delete {{name}}",
  newLabel: "Label for the new snippet",
  newPrompt: "Text for the new snippet",
  add: "Add",
  adding: "Adding…",
  draftLabel: "Label: {{text}}",
  draftPrompt: "Text: {{text}}",
  copy: "Copy",
  copied: "Copied",
  copySelectError: "Could not copy. Select the text and use Copy.",
  copyError: "Could not copy. Try again.",
  unsavedEdits: "Unsaved edits",
  unsavedEditsHint: "These snippets were deleted on another device before your edits were saved.",
  discardEdits: "Discard these edits",
  dismiss: "Dismiss",
  pasteExport: "Paste the text copied with Export.",
  nothingToImport: "There are no snippets to import.",
  importTooMany: "Import at most {{max}} snippets.",
  importPromptError: "Snippet {{number}}: {{error}}",
  promptsReplaced: "Snippets replaced",
  promptsAdded: "Snippets added",
  alreadySaved: "These snippets are already saved.",
  overMax: "That would be more than {{max}} snippets. Use Replace all, or delete some first.",
  export: "Export",
  exportHint: "Copy your snippets to import on another host.",
  import: "Import",
  importHint: "Add or replace snippets with ones copied on another host.",
  importAction: "Import…",
  importTitle: "Import snippets",
  importIntro:
    "Paste the text copied with Export. Add puts the snippets after yours and skips ones already saved; Replace all deletes your snippets first.",
  importInput: "Snippets to import",
  importPlaceholder: "Paste snippets copied with Export",
  replaceAll: "Replace all",
  importing: "Importing…",
  tipTitle: "Not sure what to add?",
  tipHint: "Ask an agent to look through your past sessions and suggest your most useful snippets.",
  copyPrompt: "Copy prompt",
  resetError: "Could not reset snippets. Try again.",
  tryAgain: "Try again",
  reload: "Reload",
  deleteSaved: "Delete the saved snippets",
  unreadable: "The stored data cannot be read.",
  resetting: "Resetting…",
  reset: "Reset",
  staleError: "Snippets changed elsewhere, so this change was not saved.",
  saveError: "Could not save snippets. Try again.",
  unsavedOnClose: "Some snippet edits could not be saved.",
  saving: "Saving…",
  saved: "Saved",
  notSaved: "Not saved",
  intro:
    "Snippets appear above every agent's composer, as separate pills or in one Snippets menu. Choosing one puts its text in the composer, or with Send right away on, sends it to the agent. Changes save automatically.",
  noPrompts: "No snippets yet.",
  promptCount: "{{saved}} of {{max}} snippets.",
  labelLimit: "Labels can be up to {{max}} characters.",
  sentences: "{{first}} {{second}}",
  showAs: "Show snippets as",
  showAsHint: "Separate pills show one pill per snippet; one menu pill keeps them in a single menu.",
  sendRightAway: "Send right away",
  sendRightAwayHint: "Off: a snippet goes into the composer so you can edit it first. On: it is sent when you tap it.",
  loading: "Loading snippets…",
  scopeEverywhere: "Every agent",
  scopeProject: "Project: {{name}}",
  scopeMissing: "{{name}} (not found)",
  variablesTitle: "Placeholders",
  variablesHint:
    "{{prompt}}: the composer text; a snippet with it wraps what you typed. {{cursor}}: where the cursor goes after inserting. " +
    "{{branch}}, {{project}}, {{workspace}}, {{directory}}: the agent's place. {{date}}: today's date.",
} as const;

const ru = {
  title: "Сниппеты",
  composerUnavailable: "Поле ввода этого агента недоступно.",
  emptySnippet: "Здесь сниппет пустой. Сначала введите текст в поле ввода.",
  addPill: "Добавить сниппет",
  addPillTitle: "Добавьте сниппет в настройках",
  sendPrompt: "Отправить сниппет: {{label}}",
  insertPrompt: "Вставить сниппет: {{label}}",
  menuPill: "Сниппеты",
  sendMenu: "Отправить сниппет",
  insertMenu: "Вставить сниппет",
  managePrompts: "Управление сниппетами",
  separatePills: "Отдельные кнопки",
  oneMenuPill: "Одна кнопка с меню",
  findPromptsPrompt:
    "Просмотри мои прошлые сессии агентов Paseo с помощью инструментов Paseo (выведи список моих агентов и " +
    "изучи их активность) и найди сообщения, которые я отправляю чаще всего. Предложи 5 самых полезных для " +
    "меня сниппетов. Для каждого укажи короткую метку (не длиннее 40 символов) и полный текст, " +
    "сформулированный так, чтобы он подходил для любой задачи. В сниппетах можно использовать {{prompt}}, " +
    "{{cursor}}, {{branch}}, {{project}}, {{workspace}}, {{directory}} и {{date}}. Ничего не меняй; просто " +
    "перечисли их, чтобы я добавил их в «Сниппеты».",
  enterLabel: "Введите метку",
  enterPrompt: "Введите текст сниппета",
  labelTooLong: "Метка должна быть не длиннее {{max}} символов",
  promptTooLong: "Сниппет должен быть не длиннее {{max, number}} символов",
  invalidPrompt: "Недопустимый сниппет",
  labelPlaceholder: "Метка",
  promptPlaceholder: "Текст сниппета, можно {{prompt}}, {{cursor}}, {{branch}}…",
  unnamedPrompt: "сниппет {{number}}",
  labelFor: "Метка сниппета «{{name}}»",
  promptFor: "Текст сниппета «{{name}}»",
  scopeFor: "Где показывать «{{name}}»",
  scopeLabel: "Показывать",
  startInWorktree: "Начинать в worktree",
  startInWorktreeHint: "На экране нового воркспейса «{{name}}» заодно переключает воркспейс на worktree.",
  moveUp: "Переместить {{name}} вверх",
  moveDown: "Переместить {{name}} вниз",
  deletePrompt: "Удалить {{name}}",
  newLabel: "Метка нового сниппета",
  newPrompt: "Текст нового сниппета",
  add: "Добавить",
  adding: "Добавление…",
  draftLabel: "Метка: {{text}}",
  draftPrompt: "Текст: {{text}}",
  copy: "Копировать",
  copied: "Скопировано",
  copySelectError: "Не удалось скопировать. Выделите текст и нажмите «Копировать».",
  copyError: "Не удалось скопировать. Повторите попытку.",
  unsavedEdits: "Несохранённые изменения",
  unsavedEditsHint: "Эти сниппеты были удалены на другом устройстве до того, как ваши изменения сохранились.",
  discardEdits: "Отменить эти изменения",
  dismiss: "Закрыть",
  pasteExport: "Вставьте текст, скопированный кнопкой «Экспорт».",
  nothingToImport: "Нет сниппетов для импорта.",
  importTooMany: "Можно импортировать не более {{max}} сниппетов.",
  importPromptError: "Сниппет {{number}}: {{error}}",
  promptsReplaced: "Сниппеты заменены",
  promptsAdded: "Сниппеты добавлены",
  alreadySaved: "Эти сниппеты уже сохранены.",
  overMax: "Сниппетов станет больше {{max}}. Используйте «Заменить всё» или сначала удалите часть.",
  export: "Экспорт",
  exportHint: "Скопируйте сниппеты, чтобы импортировать их на другом хосте.",
  import: "Импорт",
  importHint: "Добавьте сниппеты, скопированные на другом хосте, или замените ими свои.",
  importAction: "Импортировать…",
  importTitle: "Импорт сниппетов",
  importIntro:
    "Вставьте текст, скопированный кнопкой «Экспорт». «Добавить» помещает сниппеты после ваших и пропускает уже сохранённые; «Заменить всё» сначала удаляет ваши сниппеты.",
  importInput: "Сниппеты для импорта",
  importPlaceholder: "Вставьте сниппеты, скопированные кнопкой «Экспорт»",
  replaceAll: "Заменить всё",
  importing: "Импорт…",
  tipTitle: "Не знаете, что добавить?",
  tipHint: "Попросите агента просмотреть ваши прошлые сессии и предложить самые полезные сниппеты.",
  copyPrompt: "Копировать промпт",
  resetError: "Не удалось сбросить сниппеты. Повторите попытку.",
  tryAgain: "Повторить",
  reload: "Перезагрузить",
  deleteSaved: "Удалить сохранённые сниппеты",
  unreadable: "Не удаётся прочитать сохранённые данные.",
  resetting: "Сброс…",
  reset: "Сбросить",
  staleError: "Сниппеты изменились в другом месте, поэтому это изменение не сохранено.",
  saveError: "Не удалось сохранить сниппеты. Повторите попытку.",
  unsavedOnClose: "Не удалось сохранить некоторые изменения сниппетов.",
  saving: "Сохранение…",
  saved: "Сохранено",
  notSaved: "Не сохранено",
  intro:
    "Сниппеты отображаются над полем ввода каждого агента — отдельными кнопками или в одном меню «Сниппеты». Выбранный сниппет вставляется в поле ввода, а если включено «Отправлять сразу», отправляется агенту. Изменения сохраняются автоматически.",
  noPrompts: "Сниппетов пока нет.",
  promptCount: "Сниппетов: {{saved}} из {{max}}.",
  labelLimit: "Метка может содержать до {{max}} символов.",
  sentences: "{{first}} {{second}}",
  showAs: "Вид сниппетов",
  showAsHint: "Отдельные кнопки — по кнопке на каждый сниппет; одна кнопка с меню собирает их в одно меню.",
  sendRightAway: "Отправлять сразу",
  sendRightAwayHint:
    "Выключено: сниппет вставляется в поле ввода, чтобы его можно было сначала отредактировать. Включено: отправляется по нажатию.",
  loading: "Загрузка сниппетов…",
  scopeEverywhere: "Все агенты",
  scopeProject: "Проект: {{name}}",
  scopeMissing: "{{name}} (не найден)",
  variablesTitle: "Подстановки",
  variablesHint:
    "{{prompt}} — текст из поля ввода; сниппет с ним оборачивает то, что вы набрали. {{cursor}} — где окажется курсор после вставки. " +
    "{{branch}}, {{project}}, {{workspace}}, {{directory}} — где работает агент. {{date}} — сегодняшняя дата.",
} satisfies Record<keyof typeof en, string>;

/**
 * Messages that show snippet placeholders take them as arguments: the translation runtime treats
 * `{{name}}` in a message as its own placeholder.
 */
export const PLACEHOLDER_ARGS = {
  prompt: "{{prompt}}",
  cursor: "{{cursor}}",
  branch: "{{branch}}",
  project: "{{project}}",
  workspace: "{{workspace}}",
  directory: "{{directory}}",
  date: "{{date}}",
} as const;

export const messages = defineTranslations({
  resources: { en, ru },
});
export type Translate = ReturnType<typeof useTranslation<typeof en>>["t"];

/**
 * The snippet schema's messages are English and shared with the daemon. Resolve a label or text
 * validation issue from its code at the UI boundary.
 */
export function promptIssueMessage(field: PropertyKey | undefined, code: string | undefined, t: Translate): string {
  const label = field === "label";

  if (code === "too_small") {
    return t(label ? "enterLabel" : "enterPrompt");
  }

  if (code === "too_big") {
    return label ? t("labelTooLong", { max: LABEL_MAX_LENGTH }) : t("promptTooLong", { max: TEXT_MAX_LENGTH });
  }

  return t("invalidPrompt");
}
