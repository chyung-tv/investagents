import { DeskView } from "@/components/desk-view";
import { ForumShell, loadForumShell } from "@/components/forum-shell";
import { isBoard, threadIndexHref } from "@/lib/forum";
import { getMotionByThreadId, loadPortfolio } from "@/lib/portfolio";
import { getThread } from "@/lib/queries";
import { getMessages } from "@/i18n/get-locale";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; board?: string; order?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const page = Number.parseInt(query.page ?? "1", 10);
  const data = await loadForumShell(query);
  const { dict } = await getMessages();
  const thread = await getThread(id, {
    page: Number.isFinite(page) ? page : 1,
    viewerId: data.viewerId,
  });
  if (!thread) notFound();
  const motion = await getMotionByThreadId(id, data.viewerId);
  const book = await loadPortfolio(data.viewerId);
  const boardLabel = isBoard(thread.board) ? dict.boards[thread.board] : thread.board;

  return (
    <ForumShell data={data} pane="detail" activeId={id}>
      <DeskView
        tape={thread}
        book={book}
        motion={motion}
        canPost={data.canPost}
        board={data.board}
        order={data.order}
        backHref={threadIndexHref(data.board, data.order)}
        backLabel={boardLabel}
      />
    </ForumShell>
  );
}
