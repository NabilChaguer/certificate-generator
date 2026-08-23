"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { messageFor } from "@/lib/client";

type ResultBlockProps = {
  title: string;
  value: string;
  filename: string;
  /** PEM keeps its own line breaks; long hex digests read better wrapped. */
  wrap?: boolean;
};

export function ResultBlock({ title, value, filename, wrap }: ResultBlockProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      toast.error("Could not copy", { description: messageFor(error) });
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([value], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={copy}>
            {copied ? <Check className="text-emerald-600" /> : <Copy />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button variant="ghost" size="sm" onClick={download}>
            <Download />
            Download
          </Button>
        </div>
      </div>
      <pre
        className={`bg-muted text-muted-foreground max-h-72 overflow-auto rounded-md border p-3 font-mono text-xs ${
          wrap ? "break-all whitespace-pre-wrap" : ""
        }`}
      >
        {value}
      </pre>
    </div>
  );
}
