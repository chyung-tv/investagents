import { DeskView } from "@/components/desk-view";
import { ForumShell, loadForumShell } from "@/components/forum-shell";
import { getMessages } from "@/i18n/get-locale";
import { isDbUnavailable } from "@/lib/db-unavailable";
import { loadDesk } from "@/lib/desk";
import { threadIndexHref } from "@/lib/forum";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; order?: string; threads?: string }>;
}) {
  const params = await searchParams;
  const data = await loadForumShell(params);
  const { dict } = await getMessages();
  let desk = null;
  try {
    desk = await loadDesk(data.viewerId);
  } catch (err) {
    if (!isDbUnavailable(err)) throw err;
  }

  if (!desk) {
    return (
      <ForumShell data={data} pane="list">
        <div className="flex min-h-[40vh] items-center justify-center px-3 py-4">
          <p className="text-2xl font-semibold tracking-tight text-muted">{dict.brand}</p>
        </div>
      </ForumShell>
    );
  }

  const showList = params.threads === "1";
  const backLabel = data.board ? dict.boards[data.board] : dict.boards.all;

  return (
    <ForumShell
      data={data}
      pane={showList ? "list" : "detail"}
      activeId={desk.tape?.id}
    >
      <DeskView
        tape={desk.tape}
        book={desk.book}
        motion={desk.arrival}
        canPost={data.canPost}
        board={data.board}
        order={data.order}
        backHref={threadIndexHref(data.board, data.order)}
        backLabel={backLabel}
      />
    </ForumShell>
  );
}
