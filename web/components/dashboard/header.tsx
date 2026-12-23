"use client";

import { useEffect, useState } from "react";
import { UserButton } from "@clerk/nextjs";

import { MobileNav } from "@/components/dashboard/mobile-nav";

export function DashboardHeader() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <header className="flex h-16 items-center justify-between border-b bg-background px-4 sm:px-6">
      <MobileNav />

      <div className="ml-auto">
        {mounted ? (
          <UserButton />
        ) : (
          <div className="h-7 w-7 rounded-full bg-muted" />
        )}
      </div>
    </header>
  );
}