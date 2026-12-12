export function ForumFooter({
  className,
  copyright,
  door,
}: {
  className?: string;
  copyright: string;
  door: string;
}) {
  return (
    <footer className={className}>
      <p>{copyright}</p>
      <p className="mt-1">{door}</p>
    </footer>
  );
}
