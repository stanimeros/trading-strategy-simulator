"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AssetOption {
  id: string;
  symbol: string;
  name: string;
}

type Status = "checking" | "missing" | "done";

export default function DataPage() {
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});

  function checkStatus(assetId: string) {
    setStatus((s) => ({ ...s, [assetId]: "checking" }));
    fetch(`/api/history/preload?assetId=${assetId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.cached) {
          setCounts((c) => ({ ...c, [assetId]: data.candleCount }));
          setStatus((s) => ({ ...s, [assetId]: "done" }));
        } else {
          setStatus((s) => ({ ...s, [assetId]: "missing" }));
        }
      })
      .catch(() => setStatus((s) => ({ ...s, [assetId]: "missing" })));
  }

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => {
        setAssets(data.assets ?? []);
        for (const a of data.assets ?? []) checkStatus(a.id);
      });
  }, []);

  const allDone = assets.length > 0 && assets.every((a) => status[a.id] === "done");

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1200px] mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Step 1 — Data</h1>
            <Badge variant="secondary">1 of 3</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Read-only status of each coin&apos;s cached hourly price history. Downloading
            happens server-side only — run{" "}
            <code className="text-xs bg-muted px-1 py-0.5 rounded">npm run download-data</code>{" "}
            in the terminal to fetch or refresh it, then reload this page.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Coins</CardTitle>
            <CardDescription>Cache status for every configured asset.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {assets.map((a) => (
                <div key={a.id} className="rounded-md border border-border p-3">
                  <div className="text-sm font-medium">
                    {a.symbol} — {a.name}
                  </div>
                  {status[a.id] === "done" && (
                    <div className="text-xs text-green-500">
                      ✓ {counts[a.id]?.toLocaleString()} candles cached
                    </div>
                  )}
                  {status[a.id] === "checking" && (
                    <div className="text-xs text-muted-foreground">Checking cache…</div>
                  )}
                  {status[a.id] === "missing" && (
                    <div className="text-xs text-destructive">Not downloaded yet</div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Link
            href="/optimize"
            className={`text-sm underline underline-offset-2 ${
              allDone ? "text-primary" : "text-muted-foreground"
            }`}
          >
            Next: Optimize strategies →
          </Link>
        </div>
      </div>
    </div>
  );
}
