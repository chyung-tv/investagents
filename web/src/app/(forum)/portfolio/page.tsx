import { createThreadAction } from "@/app/actions";
import { BookHistory, BookPanel } from "@/components/book-panel";
import { ForumShell, loadForumShell } from "@/components/forum-shell";
import { MotionComposeFields } from "@/components/motion-compose-fields";
import { MotionVote } from "@/components/motion-vote";
import { SourceFields } from "@/components/source-fields";
import { getMessages } from "@/i18n/get-locale";
import { listOpenMotions } from "@/lib/open-motions";
import { loadPortfolio } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; order?: string }>;
}) {
  const params = await searchParams;
  const data = await loadForumShell(params);
  const { dict } = await getMessages();
  const book = await loadPortfolio(data.viewerId);
  const openOnBook = listOpenMotions(book);

  return (
    <ForumShell data={data} pane="detail">
      <div className="px-3 py-4 sm:px-4 sm:py-5">
        <h1 className="text-lg font-semibold tracking-tight">{dict.portfolio.title}</h1>
        <p className="mt-1 text-xs text-muted">{dict.portfolio.paper}</p>
        <BookPanel book={book} />
        <h2 className="mt-8 text-sm font-semibold">{dict.portfolio.openMotions}</h2>
        <div className="mt-3 flex flex-col gap-3">
          {openOnBook.length === 0 ? (
            <p className="text-sm text-muted">{dict.portfolio.noMotions}</p>
          ) : (
            openOnBook.map((motion) => (
              <MotionVote key={motion.id} motion={motion} canVote={data.canPost} compact />
            ))
          )}
        </div>
        <BookHistory book={book} />
        {data.canPost ? (
          <form
            action={createThreadAction}
            className="mt-8 flex w-full min-w-0 max-w-xl flex-col gap-4 border-t border-border pt-6"
          >
            <h2 className="text-sm font-semibold">{dict.portfolio.propose}</h2>
            <MotionComposeFields defaultBoard="motions" tickerRequired hideBoard />
            <label className="flex flex-col gap-1 text-sm">
              {dict.compose.title}
              <input
                name="title"
                required
                maxLength={140}
                className="w-full min-w-0 rounded-md border border-border bg-card px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {dict.compose.opening}
              <textarea
                name="body"
                required
                rows={6}
                placeholder={dict.compose.boldHint}
                className="w-full min-w-0 rounded-md border border-border bg-card px-3 py-2 leading-relaxed"
              />
            </label>
            <SourceFields />
            <button
              type="submit"
              className="cursor-pointer self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              {dict.compose.openMotion}
            </button>
          </form>
        ) : null}
      </div>
    </ForumShell>
  );
}
