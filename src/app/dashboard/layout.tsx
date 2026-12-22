import React from "react";
import { DashboardProvider } from "@/components/dashboard/DashboardContext";
import { WorkspaceShell } from "@/components/dashboard/WorkspaceShell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </DashboardProvider>
  );
}
