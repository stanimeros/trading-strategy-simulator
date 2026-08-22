"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AssetOption {
  id: string;
  symbol: string;
  name: string;
}

type Status = "idle" | "checking" | "loading" | "done" | "error";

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
          setStatus((s) => ({ ...s, [assetId]: "idle" }));
        }
      })
      .catch(() => setStatus((s) => ({ ...s, [assetId]: "idle" })));
  }

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => {
        setAssets(data.assets ?? []);
        for (const a of data.assets ?? []) checkStatus(a.id);
      });
  }, []);

  async function download(assetId: string) {
    setStatus((s) => ({ ...s, [assetId]: "loading" }));
    try {
      const res = await fetch("/api/history/preload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Download failed");
      setCounts((c) => ({ ...c, [assetId]: data.candleCount }));
      setStatus((s) => ({ ...s, [assetId]: "done" }));
    } catch {
      setStatus((s) => ({ ...s, [assetId]: "error" }));
    }
  }

  async function downloadAll() {
    await Promise.all(assets.map((a) => download(a.id)));
  }

  const allDone = assets.length > 0 && assets.every((a) => status[a.id] === "done");

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1200px] mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Step 1 — Download Data</h1>
            <Badge variant="secondary">1 of 3</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Fetches each coin&apos;s full hourly price history since 2020 from Binance and caches
            it to disk. First download per coin takes ~20-30 seconds; after that it&apos;s
            instant, even across server restarts.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Coins</CardTitle>
            <CardDescription>Download each one you want to test strategies on.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {assets.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3">
                <div>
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
                  {status[a.id] === "error" && (
                    <div className="text-xs text-destructive">Download failed, try again</div>
                  )}
                </div>
                <Button
                  type="button"
                  variant={status[a.id] === "done" ? "outline" : "default"}
                  size="sm"
                  disabled={status[a.id] === "loading" || status[a.id] === "checking"}
                  onClick={() => download(a.id)}
                >
                  {status[a.id] === "loading"
                    ? "Downloading…"
                    : status[a.id] === "done"
                      ? "Re-download"
                      : "Download"}
                </Button>
              </div>
            ))}

            <div className="pt-2">
              <Button type="button" variant="outline" onClick={downloadAll}>
                Download all
              </Button>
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
