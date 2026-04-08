import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface NewPageFormProps {
  onCreated: (name: string) => void;
}

export function NewPageForm({ onCreated }: NewPageFormProps) {
  const [name, setName] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    await fetch("/api/pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });

    setName("");
    onCreated(trimmed);
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <Input
        type="text"
        placeholder="New page..."
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-[200px]"
      />
      <Button type="submit" variant="outline" size="sm">
        +
      </Button>
    </form>
  );
}
