// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createSearchHarness } from "../test/searchHarness";
import { answer, press, reader, SOURCES } from "../test/searchReaders";
import { usePinnedItems } from "./pinnedItemsContexts";
import { BlankTabProvider } from "./TabProviders";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function PinsReader() {
  return <p>pins: {usePinnedItems().length}</p>;
}

it("gives a blank tab an empty pin list", () => {
  createSearchHarness().render(<BlankTabProvider tabId="blank"><PinsReader /></BlankTabProvider>);
  expect(screen.getByText("pins: 0")).toBeTruthy();
});

describe.each(SOURCES)("the $source search context", ({ source, ndcs, Provider, Reader, missing }) => {
  it("names the missing provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => { }); // React logs the error it rethrows.
    expect(() => render(<Reader />)).toThrow(missing);
  });

  it("has no provider in a blank tab", () => {
    vi.spyOn(console, "error").mockImplementation(() => { });
    const harness = createSearchHarness();
    expect(() => harness.render(<BlankTabProvider tabId="blank"><Reader /></BlankTabProvider>)).toThrow(missing);
  });

  it("reads a blank search without an error or a request", async () => {
    const harness = createSearchHarness();
    harness.render(<Provider><Reader /></Provider>);
    await reader().findByText("startup: success");
    expect(reader().getByText("term: none")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);
  });

  it("holds a search until startup answers", async () => {
    const harness = createSearchHarness({ startup: "pending" });
    harness.render(<Provider><Reader /></Provider>);
    press("Search");
    expect(reader().getByText("search: waiting")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);

    harness.startup.resolve();
    await reader().findByText("search: not waiting");
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, ndcs);
    await reader().findByText("rows: 2");
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("keeps two providers' criteria, selection, and results apart", async () => {
    const harness = createSearchHarness();
    harness.render(
      <>
        <Provider><Reader name="left" /></Provider>
        <Provider><Reader name="right" /></Provider>
      </>,
    );
    await reader("left").findByText("startup: success");

    press("Search", "left");
    press("Search", "right");
    expect(reader("left").getByText("term: left drug")).toBeTruthy();
    expect(reader("right").getByText("term: right drug")).toBeTruthy();

    press("Include OTC", "left");
    expect(reader("left").getByText("OTC: shown")).toBeTruthy();
    expect(reader("right").getByText("OTC: hidden")).toBeTruthy();

    press("Select", "right");
    expect(reader("left").getByText("selected: none")).toBeTruthy();
    expect(reader("right").getByText("selected: right row")).toBeTruthy();

    // Each search has its own request. A refusal isn't retried, and touches only its own search.
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    harness.posts[source][0].refuse();
    await reader("left").findByText("refused: yes");
    expect(reader("right").getByText("refused: no")).toBeTruthy();
    answer(harness, source, 1, ndcs.slice(0, 1));
    await reader("right").findByText("rows: 1");
    expect(reader("left").getByText("rows: none")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(2);

    // A new search clears only its own provider's selection.
    press("Select", "left");
    press("Search", "right");
    expect(reader("left").getByText("selected: left row")).toBeTruthy();
    expect(reader("right").getByText("selected: none")).toBeTruthy();
  });
});
