"use client";

import React from "react";
import { AgentActivityStep, AgentId } from "@/lib/types";
import { AGENTS } from "@/lib/api";

interface AgentLiveDrawerProps {
  activeAgent: AgentId | null;
  recentSteps: AgentActivityStep[];
  isDark: boolean;
}

export default function AgentLiveDrawer({
  activeAgent,
  recentSteps,
  isDark,
}: AgentLiveDrawerProps) {
  const specialistIds: AgentId[] = ["knowledge", "advisor", "navigator"];
  const orch = AGENTS.orchestrator;
  const isOrchWorking = activeAgent === "orchestrator";
  const orchStep = recentSteps.find((s) => s.agentId === "orchestrator");

  return (
    <aside
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-color)",
      }}
      className="hidden lg:flex w-80 xl:w-88 border-l flex-col h-full shrink-0 select-none"
    >
      {/* Clean Header */}
      <div
        style={{ borderColor: "var(--border-color)" }}
        className="flex items-center justify-between px-5 py-4 border-b"
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              activeAgent ? "bg-indigo-500 animate-ping" : "bg-emerald-500"
            }`}
          />
          <div>
            <h2 className="font-semibold text-xs uppercase tracking-wider">
              Multi-Agent Live View
            </h2>
            <p style={{ color: "var(--text-muted)" }} className="text-[11px]">
              {activeAgent
                ? `${AGENTS[activeAgent].shortName} working now…`
                : "Microsoft Foundry Orchestration"}
            </p>
          </div>
        </div>
      </div>

      {/* Live Topology Diagram */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* 1. ORCHESTRATOR NODE */}
        <div
          style={{
            backgroundColor: isOrchWorking
              ? isDark
                ? orch.bgDark
                : orch.bgLight
              : "var(--bg-tertiary)",
            borderColor: isOrchWorking
              ? orch.color
              : orchStep
              ? "#6366f1"
              : "var(--border-color)",
          }}
          className={`p-3.5 rounded-2xl border transition-all ${
            isOrchWorking ? "agent-active-pulse border-2" : ""
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                style={{ backgroundColor: orch.color }}
                className="w-7 h-7 rounded-lg text-white flex items-center justify-center"
              >
                <i className={`bi ${orch.icon} text-xs`} />
              </div>
              <div>
                <div className="text-xs font-semibold">{orch.shortName}</div>
                <div
                  style={{ color: "var(--text-muted)" }}
                  className="text-[10px]"
                >
                  Router · {orch.model}
                </div>
              </div>
            </div>
            {isOrchWorking ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white animate-pulse">
                Working
              </span>
            ) : orchStep ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-500">
                ✓ Routed
              </span>
            ) : (
              <span
                style={{ color: "var(--text-muted)" }}
                className="text-[10px]"
              >
                Ready
              </span>
            )}
          </div>
        </div>

        {/* Connector Line */}
        <div className="flex flex-col items-center -my-1">
          <div
            className={`w-0.5 h-4 ${
              activeAgent ? "bg-indigo-500 animate-pulse" : "bg-slate-500/25"
            }`}
          />
        </div>

        {/* 2. THE 3 SPECIALIST AGENTS */}
        <div className="space-y-2.5">
          {specialistIds.map((id) => {
            const ag = AGENTS[id];
            const isWorking = activeAgent === id;
            const step = recentSteps.find((s) => s.agentId === id);

            return (
              <div
                key={id}
                style={{
                  backgroundColor: isWorking
                    ? isDark
                      ? ag.bgDark
                      : ag.bgLight
                    : "var(--bg-tertiary)",
                  borderColor: isWorking
                    ? ag.color
                    : step
                    ? ag.color
                    : "var(--border-color)",
                }}
                className={`p-3.5 rounded-2xl border transition-all ${
                  isWorking ? "agent-active-pulse border-2 scale-[1.01]" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={{ backgroundColor: ag.color }}
                      className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0"
                    >
                      <i className={`bi ${ag.icon} text-xs`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {ag.shortName}
                      </div>
                      <div
                        style={{ color: "var(--text-muted)" }}
                        className="text-[10px] truncate"
                      >
                        {ag.dataSource}
                      </div>
                    </div>
                  </div>

                  {isWorking ? (
                    <span
                      style={{ backgroundColor: ag.color }}
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white animate-pulse shrink-0"
                    >
                      Working
                    </span>
                  ) : step ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-500 shrink-0">
                      ✓ Active
                    </span>
                  ) : (
                    <span
                      style={{ color: "var(--text-muted)" }}
                      className="text-[10px] shrink-0"
                    >
                      Idle
                    </span>
                  )}
                </div>

                {step && (
                  <p
                    style={{ color: "var(--text-secondary)" }}
                    className="mt-2 pt-2 border-t border-slate-500/10 text-[11px] leading-snug"
                  >
                    {step.action}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
