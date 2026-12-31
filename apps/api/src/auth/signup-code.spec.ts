import { SignupCodes } from "./signup-code";

type Row = { id: string; resourceId: string; action: string; metadata: { hash: string }; createdAt: Date };

function setup() {
  let rows: Row[] = [];
  const latest = (key: string) => rows.filter((r) => r.resourceId === key).sort((a, b) => +b.createdAt - +a.createdAt);
  const auditLog = {
    findMany: jest.fn(async ({ where }) => latest(where.resourceId).filter((r) => r.createdAt > where.createdAt.gt)),
    findFirst: jest.fn(async ({ where }) => { const row = latest(where.resourceId)[0]; return row ? { ...row } : null; }),
    create: jest.fn(async ({ data }) => { const row = { ...data, id: "r" + rows.length, createdAt: new Date() }; rows.push(row); return row; }),
    updateMany: jest.fn(async ({ where, data }) => {
      const row = rows.find((r) => r.id === where.id && r.action === where.action);
      if (row) row.action = data.action;
      return { count: row ? 1 : 0 };
    }),
    deleteMany: jest.fn(async ({ where }) => {
      rows = rows.filter((r) => !(where.id === r.id || where.resourceId === r.resourceId || (where.createdAt && r.createdAt < where.createdAt.lt)));
    }),
  };
  const sent: string[] = [];
  const mail = { sendCode: jest.fn(async (_email: string, code: string) => { sent.push(code); }) };
  return { codes: new SignupCodes({ auditLog } as never, mail as never), mail, sent, rows: () => rows,
    age: (ms: number) => rows.forEach((r) => { r.createdAt = new Date(+r.createdAt - ms); }) };
}
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

describe("sign-up codes", () => {
  it("accepts the emailed code for its own address only and never stores it in plain text", async () => {
    const t = setup();
    await t.codes.send("a@b.com");
    expect(t.sent[0]).toMatch(/^\d{6}$/);
    expect(JSON.stringify(t.rows())).not.toContain('"' + t.sent[0] + '"');
    await expect(t.codes.check("other@b.com", t.sent[0])).rejects.toMatchObject({ status: 422 });
    await expect(t.codes.check("a@b.com", t.sent[0])).resolves.toBeUndefined();
    await t.codes.clear("a@b.com");
    await expect(t.codes.check("a@b.com", t.sent[0])).rejects.toMatchObject({ status: 422 });
  });
  it("keeps sign-up and password reset codes apart", async () => {
    const t = setup();
    await t.codes.send("a@b.com");
    await expect(t.codes.check("a@b.com", t.sent[0], "reset")).rejects.toMatchObject({ status: 422 });
    await t.codes.send("a@b.com", "reset");
    await expect(t.codes.check("a@b.com", t.sent[1], "reset")).resolves.toBeUndefined();
    expect(t.mail.sendCode).toHaveBeenLastCalledWith("a@b.com", t.sent[1], "reset");
  });
  it("locks the code after five wrong guesses", async () => {
    const t = setup();
    await t.codes.send("a@b.com");
    for (let i = 0; i < 5; i++) await expect(t.codes.check("a@b.com", wrong(t.sent[0]))).rejects.toMatchObject({ status: 422 });
    await expect(t.codes.check("a@b.com", t.sent[0])).rejects.toMatchObject({ status: 422 });
  });
  it("expires after ten minutes", async () => {
    const t = setup();
    await t.codes.send("a@b.com");
    t.age(601_000);
    await expect(t.codes.check("a@b.com", t.sent[0])).rejects.toMatchObject({ status: 422 });
  });
  it("limits resends and only honours the newest code", async () => {
    const t = setup();
    await t.codes.send("a@b.com");
    await expect(t.codes.send("a@b.com")).rejects.toMatchObject({ status: 429 });
    for (let i = 0; i < 4; i++) { t.age(60_000); await t.codes.send("a@b.com"); }
    t.age(60_000);
    await expect(t.codes.send("a@b.com")).rejects.toMatchObject({ status: 429 });
    if (t.sent[0] !== t.sent[4]) await expect(t.codes.check("a@b.com", t.sent[0])).rejects.toMatchObject({ status: 422 });
    await t.codes.check("a@b.com", t.sent[4]);
  });
  it("allows an immediate retry when delivery fails", async () => {
    const t = setup();
    t.mail.sendCode.mockRejectedValueOnce(new Error("SMTP"));
    await expect(t.codes.send("a@b.com")).rejects.toThrow("SMTP");
    await expect(t.codes.send("a@b.com")).resolves.toBeUndefined();
  });
});
