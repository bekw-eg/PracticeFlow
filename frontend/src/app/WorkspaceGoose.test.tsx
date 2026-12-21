import { fireEvent, render } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { WorkspaceGoose } from "./WorkspaceGoose";

describe("workspace goose", () => {
  it.each([
    ["/review-groups", "chart"],
    ["/review-groups/42", "trophy"],
    ["/document-checks?archived=true", "plane"],
    ["/document-checks/42", "reviewer"],
    ["/check-profiles", "cards"],
    ["/check-profiles/42/versions/1", "sliders"],
    ["/disciplines", "books"],
    ["/disciplines/42", "reading"],
    ["/disciplines/42/topics/3", "idea"],
    ["/groups", "wave"],
    ["/groups/42", "roster"],
    ["/student-unavailable", "hourglass"],
    ["/admin", "key"],
    ["/audit", "binoculars"],
  ])("uses the page pose on %s in both layouts", (path, pose) => {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <WorkspaceGoose />
        <WorkspaceGoose compact />
      </MemoryRouter>
    );
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(2);
    for (const image of images) expect(image.src).toContain(`/${pose}.webp`);
  });

  it("keeps the loaded pose until the latest destination is ready", () => {
    const { container, getByText } = render(
      <MemoryRouter initialEntries={["/document-checks"]}>
        <WorkspaceGoose />
        <Link to="?offset=25">Next page</Link>
        <Link to="/groups">Groups</Link>
        <Link to="/disciplines">Disciplines</Link>
      </MemoryRouter>
    );
    const initial = container.querySelector("img");
    fireEvent.click(getByText("Next page"));
    expect(container.querySelector("img")).toBe(initial);
    fireEvent.click(getByText("Groups"));
    const stale = container.querySelector("img.goose-loading")!;
    fireEvent.click(getByText("Disciplines"));
    fireEvent.load(stale);
    expect(initial).toBeInTheDocument();
    fireEvent.load(container.querySelector("img.goose-loading")!);
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(container.querySelector("img")?.src).toContain("/books.webp");
  });
});
