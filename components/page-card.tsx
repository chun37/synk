import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

interface PageCardProps {
  name: string;
  snippet: string;
  onNavigate: (path: string) => void;
}

export function PageCard({ name, snippet, onNavigate }: PageCardProps) {
  return (
    <a
      href={`/${encodeURIComponent(name)}`}
      className="block no-underline"
      onClick={(e) => {
        e.preventDefault();
        onNavigate(`/${encodeURIComponent(name)}`);
      }}
    >
      <Card className="h-[140px] cursor-pointer gap-0 overflow-hidden py-3 transition-shadow hover:shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="break-all text-[15px]">{name}</CardTitle>
        </CardHeader>
        {snippet && (
          <CardContent>
            <p className="line-clamp-4 break-all text-xs text-muted-foreground">
              {snippet}
            </p>
          </CardContent>
        )}
      </Card>
    </a>
  );
}
