import type { SnippetScope } from "../shared/prompts";

/** Where an agent works, read from the agent directory. */
export type AgentPlace = {
  cwd: string;
  /** The agent's directory and the roots of its checkout, used to match project scopes. */
  roots: readonly string[];
  branch: string | null;
  project: string | null;
  workspace: string | null;
};

export type PillAgent = {
  id: string;
  workspaceId?: string | null;
  archivedAt?: string | null;
  /** Missing until the directory reports the agent's project. */
  place?: AgentPlace;
};

/** The project part of an agent directory entry or update. Only the fields snippets read. */
export type AgentProjectInfo = {
  projectName: string;
  workspaceName?: string | null;
  checkout: {
    cwd: string;
    currentBranch: string | null;
    worktreeRoot?: string | null;
    mainRepoRoot?: string | null;
  };
};

/** The agent fields of an agent directory entry or update that snippets read. */
export type AgentInfo = {
  id: string;
  cwd?: string;
  workspaceId?: string | null;
  archivedAt?: string | null;
};

export function toPillAgent(agent: AgentInfo, project?: AgentProjectInfo | null): PillAgent {
  const base = { id: agent.id, workspaceId: agent.workspaceId, archivedAt: agent.archivedAt };
  if (!project) {
    return agent.cwd
      ? { ...base, place: { cwd: agent.cwd, roots: [agent.cwd], branch: null, project: null, workspace: null } }
      : base;
  }

  const { checkout } = project;
  const roots = [checkout.mainRepoRoot, checkout.worktreeRoot, checkout.cwd, agent.cwd].filter(
    (root): root is string => typeof root === "string" && root.length > 0,
  );
  return {
    ...base,
    place: {
      cwd: checkout.cwd,
      roots: [...new Set(roots)],
      branch: checkout.currentBranch,
      project: project.projectName,
      workspace: project.workspaceName ?? null,
    },
  };
}

function withoutTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/** Whether `path` is `root` or a directory inside it. */
export function isInside(path: string, root: string): boolean {
  const base = withoutTrailingSlash(root);
  const target = withoutTrailingSlash(path);
  return target === base || target.startsWith(`${base}/`);
}

/** Whether a snippet with `scope` shows on `agent`. */
export function scopeMatches(scope: SnippetScope, agent: PillAgent): boolean {
  if (scope.kind === "global") {
    return true;
  }

  return (agent.place?.roots ?? []).some((root) => isInside(root, scope.path));
}

/**
 * The stand-in agent for a composer that has no agent yet: a draft, or the New workspace screen.
 * With the project's root known, project snippets of that project apply.
 */
export function draftAgent(project: { path: string; name: string } | null): PillAgent {
  if (!project) {
    return { id: "draft" };
  }

  return {
    id: "draft",
    place: { cwd: project.path, roots: [project.path], branch: null, project: project.name, workspace: null },
  };
}
