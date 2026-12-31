import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { ContactsPanel, RecipientField } from "@/components/contacts";
import { readContacts } from "@/lib/contacts";

function SendTo({ start = "" }: { start?: string }) {
  const [to, setTo] = useState(start);
  return <RecipientField value={to} onChange={setTo} self="0.0.1001" />;
}

afterEach(() => { cleanup(); localStorage.clear(); });

describe("Saved contacts can be used when sending", () => {
  it("The owner saves a contact from the Send field and the field keeps working", async () => {
    render(<SendTo start="0.0.2002" />);
    fireEvent.click(screen.getByRole("button", { name: /Save to contacts/ }));
    fireEvent.change(screen.getByPlaceholderText("Name, like Mom"), { target: { value: "Mom" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Sending to Mom")).toBeTruthy();
    expect(readContacts().map((c) => c.account)).toEqual(["0.0.2002"]);
  });

  it("The Send field opens with a saved contact and fills its account when tapped", async () => {
    localStorage.setItem("aurion.contacts", JSON.stringify([{ id: "a", name: "Mom", account: "0.0.2002" }]));
    render(<SendTo />);
    fireEvent.click(await screen.findByRole("button", { name: "Mom" }));
    expect((screen.getByPlaceholderText("To 0.0.…") as HTMLInputElement).value).toBe("0.0.2002");
    expect(screen.getByText("Sending to Mom")).toBeTruthy();
  });

  it("The owner adds a contact in the address book and sees it listed", async () => {
    render(<ContactsPanel />);
    fireEvent.click(screen.getByRole("button", { name: /Add contact/ }));
    fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Dad" } });
    fireEvent.change(screen.getByLabelText("Contact account"), { target: { value: "0.0.3003" } });
    fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Dad")).toBeTruthy();
    expect(screen.getByText("0.0.3003")).toBeTruthy();
  });

  it("A damaged saved contact is ignored instead of breaking the Send field", async () => {
    localStorage.setItem("aurion.contacts", JSON.stringify([null, { id: "a", name: "Mom", account: "0.0.2002" }, { name: 5 }]));
    render(<SendTo />);
    expect(await screen.findByRole("button", { name: "Mom" })).toBeTruthy();
    expect(readContacts()).toHaveLength(1);
  });
});
