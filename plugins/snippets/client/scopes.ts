import type { PluginClientContext } from "@getpaseo/plugin/client";
import { GLOBAL_SCOPE, type SnippetScope } from "../shared/prompts";
import type { Translate } from "./messages";

type Paseo = PluginClientContext["paseo"];

/** A place a snippet can be limited to, as the settings screen lists it. */
export type ScopeOption = {
  value: string;
  label: string;
  scope: SnippetScope;
};

/** The host's projects, the places a snippet can be limited to. */
export type Places = {
  projects: ReadonlyArray<{ id: string; path: string; name: string }>;
};

const PAGE_LIMIT = 200;
/** Stops paging a host with an unexpected number of workspaces. */
const MAX_PAGES = 10;

/** The select value of a scope: one string per place. */
export function scopeValue(scope: SnippetScope): string {
  if (scope.kind === "project") {
    return `project:${scope.path}`;
  }

  return "global";
}

/** Reads the host's projects from its workspaces, skipping workspaces being archived or without a project. */
export async function loadPlaces(paseo: Paseo): Promise<Places> {
  const projects = new Map<string, { id: string; name: string }>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await paseo.workspaces.list({ page: { limit: PAGE_LIMIT, cursor } });

    for (const workspace of result.entries) {
      // Since Paseo 0.22 a workspace can belong to no project; it has no root to limit a snippet to.
      if (workspace.archivingAt || !workspace.projectId || !workspace.projectRootPath) {
        continue;
      }

      const name = workspace.projectCustomName || workspace.projectDisplayName || workspace.projectRootPath;
      projects.set(workspace.projectRootPath, { id: workspace.projectId, name });
    }

    if (!result.pageInfo.hasMore || !result.pageInfo.nextCursor) {
      break;
    }

    cursor = result.pageInfo.nextCursor;
  }

  return {
    projects: [...projects]
      .map(([path, { id, name }]) => ({ id, path, name }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  };
}

/**
 * The scope choices: every agent and each project. A saved project that is not on the host, or not
 * loaded yet, stays selectable under its saved name.
 */
export function scopeOptions(places: Places | null, current: SnippetScope, t: Translate): ScopeOption[] {
  const options: ScopeOption[] = [{ value: "global", label: t("scopeEverywhere"), scope: GLOBAL_SCOPE }];

  for (const project of places?.projects ?? []) {
    const scope: SnippetScope = { kind: "project", path: project.path, name: project.name };
    options.push({ value: scopeValue(scope), label: t("scopeProject", { name: project.name }), scope });
  }

  const value = scopeValue(current);

  if (current.kind !== "global" && !options.some((option) => option.value === value)) {
    const label = t("scopeProject", { name: current.name });
    options.push({ value, label: places ? t("scopeMissing", { name: label }) : label, scope: current });
  }

  return options;
}
