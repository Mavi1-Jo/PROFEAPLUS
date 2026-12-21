import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { deleteMessage } from "@/app/actions/messages";

type Filter = [string, unknown];

function buildClient(opts: { user: { id: string } | null; deleteError?: string }) {
  const filters: Filter[] = [];
  const del = vi.fn();
  const chain = {
    eq: (col: string, val: unknown) => {
      filters.push([col, val]);
      // Tras el segundo .eq la cadena se resuelve como promesa de { error }.
      return filters.length >= 2
        ? Promise.resolve({ error: opts.deleteError ? { message: opts.deleteError } : null })
        : chain;
    },
  };
  del.mockReturnValue(chain);
  const from = vi.fn().mockReturnValue({ delete: del });
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: opts.user } }) },
    from,
  };
  return { client, from, del, filters };
}

describe("deleteMessage: alcance por dueño", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sin sesión lanza Unauthorized y no toca la base", async () => {
    const { client, from } = buildClient({ user: null });
    mocks.createClient.mockResolvedValue(client);

    await expect(deleteMessage("msg-1")).rejects.toThrow("Unauthorized");
    expect(from).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("con sesión borra filtrando por id y por user_id del usuario", async () => {
    const { client, from, filters } = buildClient({ user: { id: "user-A" } });
    mocks.createClient.mockResolvedValue(client);

    await deleteMessage("msg-1");

    expect(from).toHaveBeenCalledWith("messages");
    expect(filters).toEqual([
      ["id", "msg-1"],
      ["user_id", "user-A"],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/comunicaciones");
  });

  it("propaga el error de la base y no revalida", async () => {
    const { client } = buildClient({ user: { id: "user-A" }, deleteError: "boom" });
    mocks.createClient.mockResolvedValue(client);

    await expect(deleteMessage("msg-1")).rejects.toThrow("boom");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
