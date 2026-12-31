import { ChatRooms, CourseChatController, CourseMessages } from "./course-chat.controller";

const user = (id: string) => ({ id, displayName: "Name " + id, email: "", sessionId: id, roles: [] });

function setup() {
  const course = {
    kind: "GROUP", status: "STARTED", tutorId: "t",
    enrollments: [{ status: "ACTIVE", refundedAt: null, cancelledAt: null }] as unknown[],
  };
  const auditLog = {
    create: jest.fn(async ({ data }) => ({ id: "m", ...data })),
    findMany: jest.fn().mockResolvedValue([
      { id: "2", actorId: null, metadata: { name: "B", tutor: false, text: "second" }, createdAt: new Date(200) },
      { id: "1", actorId: "t", metadata: { name: "A", tutor: true, text: "first" }, createdAt: new Date(100) },
    ]),
  };
  const db = { course: { findUnique: jest.fn().mockResolvedValue(course) }, auditLog };
  return { course, auditLog, chat: new CourseChatController(db as never, new CourseMessages(db as never)) };
}

describe("saved course chat", () => {
  it("stores each message under its course with the author", async () => {
    const t = setup();
    const sent = await t.chat.send("c", user("t"), { text: "  hello " });
    expect(t.auditLog.create.mock.calls[0][0].data).toMatchObject({
      actorId: "t", resourceType: "CourseMessage", resourceId: "c", metadata: { name: "Name t", tutor: true, text: "hello" },
    });
    expect(sent).toMatchObject({ author: "t", tutor: true, text: "hello" });
    expect((await t.chat.send("c", user("s"), { text: "hi" })).tutor).toBe(false);
  });
  it("returns the course history oldest first, even after an account is removed", async () => {
    const t = setup();
    expect(await t.chat.list("c", user("s"), {})).toEqual([
      { id: "1", author: "t", name: "A", tutor: true, text: "first", at: 100 },
      { id: "2", author: "", name: "B", tutor: false, text: "second", at: 200 },
    ]);
    expect(t.auditLog.findMany.mock.calls[0][0].where).toEqual({ resourceType: "CourseMessage", resourceId: "c" });
  });
  it.each([
    ["never enrolled", []],
    ["withdrawn", [{ status: "CANCELLED", refundedAt: null, cancelledAt: new Date() }]],
  ])("refuses a student who is %s", async (_label, enrollments) => {
    const t = setup();
    t.course.enrollments = enrollments;
    await expect(t.chat.list("c", user("x"), {})).rejects.toMatchObject({ status: 404 });
    await expect(t.chat.send("c", user("x"), { text: "hi" })).rejects.toMatchObject({ status: 404 });
    expect(t.auditLog.create).not.toHaveBeenCalled();
  });
});

it("keeps demo rooms apart from saved chats", () => {
  const rooms = new ChatRooms();
  rooms.send("demo:x", "tutor", "T", true, "hi");
  expect(rooms.read("x")).toEqual([]);
});
