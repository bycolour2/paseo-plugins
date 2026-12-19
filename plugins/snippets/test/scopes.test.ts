import { describe, expect, it } from "vitest";
import { loadPlaces } from "../client/scopes";

type Paseo = Parameters<typeof loadPlaces>[0];

const workspace = (fields: Record<string, unknown>) => ({
  archivingAt: null,
  projectId: "p1",
  projectRootPath: "/code/app",
  projectCustomName: null,
  projectDisplayName: "app",
  ...fields,
});

function paseoWith(entries: ReturnType<typeof workspace>[]): Paseo {
  const list = async () => ({ entries, pageInfo: { hasMore: false, nextCursor: null } });
  return { workspaces: { list } } as unknown as Paseo;
}

describe("loadPlaces", () => {
  it("lists each project once and skips workspaces without a project or being archived", async () => {
    const places = await loadPlaces(
      paseoWith([
        workspace({}),
        workspace({ projectCustomName: "App" }),
        workspace({ projectId: null, projectRootPath: null, projectDisplayName: null }),
        workspace({ projectId: "p2", projectRootPath: "/code/old", archivingAt: "2026-12-01T00:00:00Z" }),
        workspace({ projectId: "p3", projectRootPath: "/code/lib", projectDisplayName: null }),
      ]),
    );
    expect(places.projects).toEqual([
      { id: "p3", path: "/code/lib", name: "/code/lib" },
      { id: "p1", path: "/code/app", name: "App" },
    ]);
  });
});
