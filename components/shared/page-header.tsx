export function PageHeader(props: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="workspace-heading">
      <div className="min-w-0 space-y-2">
        {props.eyebrow ? (
          <p className="text-xs font-medium text-muted-foreground">{props.eyebrow}</p>
        ) : null}
        <div className="space-y-1">
          <h1>{props.title}</h1>
          <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{props.description}</p>
        </div>
      </div>
      {props.actions ? <div className="flex flex-wrap items-center gap-3 md:shrink-0 md:justify-end">{props.actions}</div> : null}
    </header>
  );
}
