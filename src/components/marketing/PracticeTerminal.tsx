"use client";

import { useEffect, useRef, useState } from "react";
import { HOME, runCommand, SUGGESTIONS } from "@/lib/practice-shell";
import { Panel, PanelHeader } from "@/components/shared/Panel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";

interface PracticeTerminalProps {
  onCommand: (input: string) => void;
  onExit: () => void;
}

const prompt = (cwd: string) => `root@web-01:${cwd === HOME ? "~" : cwd.replace(`${HOME}/`, "~/")}#`;

export function PracticeTerminal({ onCommand, onExit }: PracticeTerminalProps) {
  const [lines, setLines] = useState<{ id: number; prompt: string; input: string; output: string }[]>([]);
  const [typed, setTyped] = useState<string[]>([]);
  const [cwd, setCwd] = useState(HOME);
  const [value, setValue] = useState("");
  const [recall, setRecall] = useState(0);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    screen.current!.scrollTop = screen.current!.scrollHeight;
  }, [lines]);
  useEffect(() => {
    // On touch screens the keyboard would cover the page before it has been read.
    if (window.matchMedia("(hover: hover)").matches) field.current!.focus({ preventScroll: true });
  }, []);

  const run = (raw: string) => {
    const input = raw.trim();
    setValue("");
    setRecall(0);
    if (!input) return;
    const result = runCommand(input, cwd);
    const line = { id: typed.length, prompt: prompt(cwd), input, output: result.output };
    setLines(result.clear ? [] : [...lines, line]);
    setTyped([...typed, input]);
    setCwd(result.cwd);
    onCommand(input);
    if (result.exit) onExit();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const next = Math.min(Math.max(recall + (e.key === "ArrowUp" ? 1 : -1), 0), typed.length);
    setRecall(next);
    setValue(next ? typed[typed.length - next] : "");
  };

  return (
    <Panel className="w-full" aria-label="Practice terminal">
      <PanelHeader title="web-01 over SSH" actions={<StatusBadge label="Practice" tone="accent" />} />
      <div ref={screen} className="h-[clamp(9rem,28dvh,15rem)] overflow-y-auto overscroll-contain px-4 pt-3 font-mono text-[13px] leading-5" role="log" aria-label="Output" tabIndex={0}>
        <p className="text-ink-muted">root@web-01&apos;s password: 123456</p>
        <p className="mb-2 text-ink-muted">Last login: Tue 08:14 from 10.0.4.2</p>
        {lines.map((l) => (
          <div key={l.id} className="mb-1">
            <p className="break-all">
              <span className="text-ink-subtle">{l.prompt}</span> <span className="text-ink">{l.input}</span>
            </p>
            {l.output && <p className="break-words whitespace-pre-wrap text-ink-muted">{l.output}</p>}
          </div>
        ))}
      </div>
      <form
        className="flex items-center gap-2 border-t px-4 py-2 font-mono text-base focus-within:bg-surface-2 sm:text-[13px]"
        onSubmit={(e) => {
          e.preventDefault();
          run(value);
        }}
      >
        <label htmlFor="practice-command" className="shrink-0 text-ink-subtle">
          <span className="sr-only">Command at </span>
          {prompt(cwd)}
        </label>
        <input
          ref={field}
          id="practice-command"
          name="command"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={300}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Type here"
          className="h-8 min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-subtle"
        />
        <Button type="submit" size="sm" variant="secondary" className="font-sans">
          Run
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        <span className="text-xs text-ink-muted">Or run</span>
        {SUGGESTIONS.map((s) => (
          <Button key={s} size="sm" variant="secondary" className="font-mono" onClick={() => run(s)}>
            {s}
          </Button>
        ))}
      </div>
    </Panel>
  );
}
