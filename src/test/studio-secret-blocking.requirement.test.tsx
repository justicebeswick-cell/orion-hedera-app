import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const routing = vi.hoisted(() => ({ navigate: vi.fn(), search: { q: undefined as string | undefined, agent: undefined, model: undefined }, send: vi.fn(), messages: [] as { id: string; role: "user" | "assistant"; parts: { type: string; text: string }[] }[] }));
vi.mock("@tanstack/react-router", async (original) => ({ ...await original<typeof import("@tanstack/react-router")>(), useNavigate: () => routing.navigate, useSearch: () => routing.search, useParams: () => ({ threadId: "synthetic-thread" }), Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@/components/aurion", async () => ({ Shell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>, ShellEmbed: (await import("react")).createContext(false), AurionLogo: () => null }));
vi.mock("@/components/studio-model-picker", () => ({ StudioModelPicker: () => null, ProviderMark: () => null }));
vi.mock("@/components/studio-agents", () => ({ AgentsStudio: () => null }));
vi.mock("@/components/dapp-browser", () => ({ DappBrowser: () => null }));
vi.mock("@ai-sdk/react", () => ({ useChat: () => ({ messages: routing.messages, sendMessage: routing.send, status: "ready", stop: vi.fn() }) }));
import { Route } from "@/routes/studio.index";
import { Route as ThreadRoute } from "@/routes/studio.$threadId";

beforeEach(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); localStorage.clear(); routing.search.q = undefined; routing.messages = []; vi.clearAllMocks(); vi.unstubAllGlobals(); });
function openStudio() { const Page = Route.options.component; if (typeof Page !== "function") throw new Error("Missing Studio page"); render(<Page />); }
function openThread() { vi.spyOn(ThreadRoute, "useSearch").mockReturnValue(routing.search); vi.spyOn(ThreadRoute, "useParams").mockReturnValue({ threadId: "synthetic-thread" }); const Page = ThreadRoute.options.component; if (typeof Page !== "function") throw new Error("Missing thread page"); render(<Page />); }
describe("AI Studio blocks recovery phrases and private keys before sending", () => {
  it("An owner cannot start a conversation containing a twelve-word recovery phrase", async () => {
    openStudio();
    fireEvent.change(screen.getByLabelText("Message to Orion"), { target: { value: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about" } });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.navigate).not.toHaveBeenCalled();
  });
  it("An owner cannot start a conversation containing twenty-four recovery words", async () => {
    openStudio();
    fireEvent.change(screen.getByLabelText("Message to Orion"), { target: { value: Array(23).fill("abandon").concat("art").join(" ") } });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.navigate).not.toHaveBeenCalled();
  });
  it("An owner cannot send a private key hidden in a text attachment", async () => {
    openStudio();
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]');
    if (!input) throw new Error("Missing attachment picker");
    fireEvent.change(input, { target: { files: [new File(["a1".repeat(32)], "synthetic.txt", { type: "text/plain" })] } });
    await screen.findByText("synthetic.txt");
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.navigate).not.toHaveBeenCalled();
  });
  it("An owner cannot start a conversation containing a raw private key", async () => {
    openStudio();
    fireEvent.change(screen.getByLabelText("Message to Orion"), { target: { value: `Check this private key: ${"a1".repeat(32)}` } });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.navigate).not.toHaveBeenCalled();
  });
  it("An owner can start an ordinary wallet question", async () => {
    openStudio();
    fireEvent.change(screen.getByLabelText("Message to Orion"), { target: { value: "Explain staking rewards for my wallet" } });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));
    await waitFor(() => expect(routing.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/studio/$threadId" })));
  });
  it("An owner cannot send a private key from an existing conversation", async () => {
    openThread();
    const input = await screen.findByLabelText("Message to Orion");
    fireEvent.change(input, { target: { value: "a1".repeat(32) } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.send).not.toHaveBeenCalled();
    expect(input).toHaveValue("a1".repeat(32));
  });
  it("An owner cannot send a recovery phrase from a conversation starter URL", async () => {
    routing.search.q = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    openThread();
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.send).not.toHaveBeenCalled();
  });


  it("An owner cannot send a 302e DER-encoded private key from an existing conversation", async () => {
    openThread();
    const input = await screen.findByLabelText("Message to Orion");
    fireEvent.change(input, { target: { value: `302e${"a1".repeat(46)}` } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.send).not.toHaveBeenCalled();
  });
  it("An owner cannot send a 3030 DER-encoded private key from an existing conversation", async () => {
    openThread();
    const input = await screen.findByLabelText("Message to Orion");
    fireEvent.change(input, { target: { value: `3030${"b2".repeat(46)}` } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("has not been submitted");
    expect(routing.send).not.toHaveBeenCalled();
  });
  it("An owner can send a new ordinary question after an older blocked draft", async () => {
    routing.messages = [{ id: "old-draft", role: "user", parts: [{ type: "text", text: "a1".repeat(32) }] }];
    openThread();
    const input = await screen.findByLabelText("Message to Orion");
    fireEvent.change(input, { target: { value: "Explain staking rewards" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(routing.send).toHaveBeenCalledWith({ role: "user", parts: [{ type: "text", text: "Explain staking rewards" }] }));
  });
});


describe("AI Studio does not offer unsupported PDF attachments", () => {
  it("An owner opens the initial Studio picker without PDF support advertised", () => {
    openStudio();
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="file"]'));
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) expect(input.accept).not.toContain("pdf");
  });
});
