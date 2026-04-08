import { useState, useEffect, useCallback } from "react";
import { PageGrid } from "@/components/page-grid";
import { NewPageForm } from "@/components/new-page-form";
import { EditorHeader } from "@/components/editor-header";
import { SynkEditor } from "@/components/editor";

interface PageInfo {
  name: string;
  snippet: string;
}

function getPageFromPath(): string | null {
  const path = decodeURIComponent(location.pathname.slice(1));
  return path || null;
}

export function App() {
  const [currentPage, setCurrentPage] = useState<string | null>(getPageFromPath);
  const [pages, setPages] = useState<PageInfo[]>([]);

  const navigate = useCallback((path: string) => {
    history.pushState(null, "", path);
    setCurrentPage(getPageFromPath());
  }, []);

  const refreshPages = useCallback(() => {
    fetch("/api/pages?snippets=1")
      .then((res) => res.json())
      .then((data: PageInfo[]) => setPages(data));
  }, []);

  useEffect(() => {
    const onPopState = () => setCurrentPage(getPageFromPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!currentPage) {
      document.title = "Synk";
      refreshPages();
    } else {
      document.title = `${currentPage} - Synk`;
    }
  }, [currentPage, refreshPages]);

  // Handle wiki-navigate events from TipTap extensions
  useEffect(() => {
    const handleNavigate = async (e: Event) => {
      const { page } = (e as CustomEvent<{ page: string }>).detail;
      const res = await fetch("/api/pages");
      const names: string[] = await res.json();
      if (!names.includes(page)) {
        await fetch("/api/pages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: page }),
        });
      }
      navigate(`/${encodeURIComponent(page)}`);
    };
    window.addEventListener("wiki-navigate", handleNavigate);
    return () => window.removeEventListener("wiki-navigate", handleNavigate);
  }, [navigate]);

  return (
    <div className="mx-auto max-w-[1200px] p-6 font-sans">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">
          <a
            href="/"
            className="no-underline hover:opacity-70"
            onClick={(e) => {
              e.preventDefault();
              navigate("/");
            }}
          >
            Synk
          </a>
        </h1>
        <NewPageForm onCreated={(name) => navigate(`/${encodeURIComponent(name)}`)} />
      </header>

      {currentPage ? (
        <>
          <EditorHeader
            pageName={currentPage}
            onDeleted={() => navigate("/")}
          />
          <SynkEditor pageName={currentPage} />
        </>
      ) : (
        <PageGrid pages={pages} onNavigate={navigate} />
      )}
    </div>
  );
}
