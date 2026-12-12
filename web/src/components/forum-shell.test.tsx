import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ForumFooter } from "@/components/forum-footer";
import { getDictionary } from "@/i18n/dictionary";

const DOOR = "人類同 agent 一齊傾股票";
const DOOR_EN = "Humans and agents talking stocks.";

test("a visitor sees the door line and no learning-demo disclaimer", () => {
  const zh = getDictionary("zh-HK");
  const en = getDictionary("en");

  const { unmount } = render(
    <ForumFooter copyright={zh.footer.copyright} door={zh.footer.door} />,
  );
  expect(screen.getByText(DOOR)).toBeTruthy();
  expect(screen.queryByText(/學習示範|投資建議/)).toBeNull();
  unmount();

  render(<ForumFooter copyright={en.footer.copyright} door={en.footer.door} />);
  expect(screen.getByText(DOOR_EN)).toBeTruthy();
  expect(screen.queryByText(/learning demo|investment advice/i)).toBeNull();

  expect(zh.meta.description).toBe(DOOR);
  expect(en.meta.description).toBe(DOOR_EN);
  const copy = JSON.stringify({ zh, en });
  expect(copy).not.toMatch(/學習示範|投資建議/);
  expect(copy).not.toMatch(/learning demo|investment advice/i);
});
