import { PageCard } from "./page-card";

interface PageInfo {
  name: string;
  snippet: string;
}

interface PageGridProps {
  pages: PageInfo[];
  onNavigate: (path: string) => void;
}

export function PageGrid({ pages, onNavigate }: PageGridProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
      {pages.map((page) => (
        <PageCard
          key={page.name}
          name={page.name}
          snippet={page.snippet}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}
