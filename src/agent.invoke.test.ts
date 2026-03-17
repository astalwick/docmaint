import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { jest } from "@jest/globals";

const spawnMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

const execFileSyncMock = jest.fn();
mockModule("node:child_process", () => ({
  execFileSync: execFileSyncMock,
  spawn: spawnMock,
}));

const { invokeAgent } = await import("./agent.js");

function makeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: PassThrough;
    stderr: PassThrough;
  };
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  return child;
}

beforeEach(() => {
  spawnMock.mockReset();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("invokeAgent uses claude streaming args and prints progress", async () => {
  const child = makeChild();
  spawnMock.mockReturnValue(child);

  const resultPromise = invokeAgent({
    agent: "claude",
    prompt: "test prompt",
    workingDir: "/tmp/repo",
  });

  expect(spawnMock).toHaveBeenCalledWith(
    "claude",
    ["-p", "test prompt", "--allowedTools", "Read,Edit,Write,Glob,Grep,Bash", "--verbose", "--output-format", "stream-json"],
    { cwd: "/tmp/repo", stdio: ["ignore", "pipe", "pipe"] },
  );

  child.stdout.write(`${JSON.stringify({
    type: "assistant",
    message: {
      content: [
        {
          type: "tool_use",
          name: "Read",
          input: { path: "src/cli.ts" },
        },
      ],
    },
  })}\n`);
  child.stdout.write(`${JSON.stringify({ type: "result", result: "Done" })}\n`);
  child.stdout.end();
  child.emit("close", 0);

  await expect(resultPromise).resolves.toEqual({ exitCode: 0 });
  expect(console.log).toHaveBeenCalledWith("  -> Reading src/cli.ts");
  expect(console.log).toHaveBeenCalledWith("Done");
});

test("invokeAgent uses codex exec args and prints progress", async () => {
  const child = makeChild();
  spawnMock.mockReturnValue(child);

  const resultPromise = invokeAgent({
    agent: "codex",
    prompt: "test prompt",
    workingDir: "/tmp/repo",
  });

  expect(spawnMock).toHaveBeenCalledWith(
    "codex",
    ["exec", "--json", "--sandbox", "workspace-write", "test prompt"],
    { cwd: "/tmp/repo", stdio: ["ignore", "pipe", "pipe"] },
  );

  child.stdout.write(`${JSON.stringify({
    type: "item.started",
    item: {
      type: "command_execution",
      command: "printf 'hello' > sample.txt",
    },
  })}\n`);
  child.stdout.write(`${JSON.stringify({
    type: "item.completed",
    item: {
      type: "agent_message",
      text: "COMPLETE",
    },
  })}\n`);
  child.stdout.end();
  child.emit("close", 0);

  await expect(resultPromise).resolves.toEqual({ exitCode: 0 });
  expect(console.log).toHaveBeenCalledWith("  -> Writing file");
  expect(console.log).toHaveBeenCalledWith("COMPLETE");
});

test("invokeAgent fails clearly for unsupported backends", async () => {
  await expect(
    invokeAgent({
      agent: "cursor-agent",
      prompt: "test prompt",
      workingDir: "/tmp/repo",
    }),
  ).resolves.toEqual({ exitCode: 1 });

  expect(console.error).toHaveBeenCalledWith(
    "Unsupported agent backend: cursor-agent. Supported backends: claude, codex.",
  );
  expect(spawnMock).not.toHaveBeenCalled();
});

test("invokeAgent passes model and effort to claude", async () => {
  const child = makeChild();
  spawnMock.mockReturnValue(child);

  const resultPromise = invokeAgent({
    agent: "claude",
    prompt: "test prompt",
    workingDir: "/tmp/repo",
    model: "sonnet",
    effort: "high",
  });

  expect(spawnMock).toHaveBeenCalledWith(
    "claude",
    ["-p", "test prompt", "--allowedTools", "Read,Edit,Write,Glob,Grep,Bash", "--verbose", "--output-format", "stream-json", "--model", "sonnet", "--effort", "high"],
    { cwd: "/tmp/repo", stdio: ["ignore", "pipe", "pipe"] },
  );

  child.stdout.end();
  child.emit("close", 0);
  await expect(resultPromise).resolves.toEqual({ exitCode: 0 });
});

test("invokeAgent passes model to codex", async () => {
  const child = makeChild();
  spawnMock.mockReturnValue(child);

  const resultPromise = invokeAgent({
    agent: "codex",
    prompt: "test prompt",
    workingDir: "/tmp/repo",
    model: "o3",
  });

  expect(spawnMock).toHaveBeenCalledWith(
    "codex",
    ["exec", "--json", "--sandbox", "workspace-write", "-m", "o3", "test prompt"],
    { cwd: "/tmp/repo", stdio: ["ignore", "pipe", "pipe"] },
  );

  child.stdout.end();
  child.emit("close", 0);
  await expect(resultPromise).resolves.toEqual({ exitCode: 0 });
});
