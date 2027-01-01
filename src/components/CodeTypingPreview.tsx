import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SpreadingButton } from './SpreadingButton';

type SnippetLang = 'react' | 'node' | 'python';

interface CodeSnippet {
  id: SnippetLang;
  label: string;
  filename: string;
  langName: string;
  code: string;
}

const CODE_SNIPPETS: CodeSnippet[] = [
  {
    id: 'react',
    label: 'React',
    filename: 'workspace.tsx',
    langName: 'TSX',
    code: `import { useState, useEffect } from 'react';

interface RepoStats {
  name: string;
  stars: number;
  language: string;
}

export function RepoPulse({ owner = 'thecodencoffee' }) {
  const [repos, setRepos] = useState<RepoStats[]>([]);
  const [active, setActive] = useState<number>(0);

  useEffect(() => {
    fetch(\`https://api.github.com/users/\${owner}/repos\`)
      .then((res) => res.json())
      .then((data) => setRepos(data.slice(0, 6)));
  }, [owner]);

  const current = repos[active];
  return (
    <section className="bg-black text-white font-mono">
      <h2>{current?.name ?? 'Loading workspace...'}</h2>
      <p>{current ? \`\${current.language} · ★ \${current.stars}\` : null}</p>
      <button onClick={() => setActive((i) => (i + 1) % repos.length)}>
        Next Project →
      </button>
    </section>
  );
}`,
  },
  {
    id: 'node',
    label: 'Node.js',
    filename: 'server.mjs',
    langName: 'JS',
    code: `import http from 'node:http';

const PORT = Number(process.env.PORT || 3000);
const routes = new Map([
  ['/api/health', () => ({ ok: true, service: 'codencoffee' })],
  ['/api/stack', () => ({ runtime: 'Node.js', theme: 'monochrome' })],
]);

const server = http.createServer((req, res) => {
  const handler = routes.get(req.url ?? '/');
  res.setHeader('Content-Type', 'application/json');

  if (!handler) {
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Route not found' }));
    return;
  }

  res.writeHead(200);
  res.end(JSON.stringify(handler(), null, 2));
});

server.listen(PORT, () => {
  console.log(\`codencoffee server ready on :\${PORT}\`);
});`,
  },
  {
    id: 'python',
    label: 'Python',
    filename: 'pipeline.py',
    langName: 'PY',
    code: `from dataclasses import dataclass
from typing import Iterable

@dataclass
class BuildTask:
    name: str
    stack: str
    priority: int = 1

def select_by_stack(tasks: Iterable[BuildTask], stack: str) -> list[str]:
    target = stack.strip().lower()
    matched = [
        task for task in sorted(tasks, key=lambda t: t.priority)
        if target in task.stack.lower()
    ]
    return [f"[{t.priority}] {t.name}" for t in matched]

if __name__ == "__main__":
    queue = [
        BuildTask("Portal UI", "React / TypeScript", priority=1),
        BuildTask("API Gateway", "Node.js", priority=2),
        BuildTask("Automation Lab", "Python", priority=3),
    ]
    for item in select_by_stack(queue, "python"):
        print("→", item)`,
  },
];

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'type'
  | 'func'
  | 'operator';

interface Token {
  kind: TokenKind;
  value: string;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-[#e5e7eb]',
  comment: 'text-[#6b7280] italic',
  string: 'text-[#a3e635]',
  keyword: 'text-[#c084fc] font-medium',
  number: 'text-[#fbbf24]',
  type: 'text-[#38bdf8]',
  func: 'text-[#60a5fa]',
  operator: 'text-[#94a3b8]',
};

const JS_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'default',
  'function',
  'const',
  'let',
  'var',
  'return',
  'if',
  'else',
  'new',
  'interface',
  'type',
  'async',
  'await',
  'null',
  'undefined',
  'true',
  'false',
  'class',
  'extends',
]);

const PY_KEYWORDS = new Set([
  'from',
  'import',
  'def',
  'class',
  'return',
  'if',
  'else',
  'elif',
  'for',
  'in',
  'with',
  'as',
  'None',
  'True',
  'False',
  'lambda',
  'and',
  'or',
  'not',
]);

function tokenizeLine(line: string, lang: SnippetLang): Token[] {
  const tokens: Token[] = [];
  const keywords = lang === 'python' ? PY_KEYWORDS : JS_KEYWORDS;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];

    // Comments
    if (
      (lang !== 'python' && ch === '/' && next === '/') ||
      (lang === 'python' && ch === '#')
    ) {
      tokens.push({ kind: 'comment', value: line.slice(i) });
      break;
    }

    // Decorators in Python
    if (lang === 'python' && ch === '@' && /[A-Za-z_]/.test(next || '')) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_.]/.test(line[j])) j++;
      tokens.push({ kind: 'type', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Strings ('...', "...", `...`)
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ kind: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z_$]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9._]/.test(line[j])) j++;
      tokens.push({ kind: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers / keywords / types / function calls
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const afterChar = line[j];

      if (keywords.has(word)) {
        tokens.push({ kind: 'keyword', value: word });
      } else if (afterChar === '(') {
        tokens.push({ kind: 'func', value: word });
      } else if (/^[A-Z][A-Za-z0-9]*$/.test(word)) {
        tokens.push({ kind: 'type', value: word });
      } else {
        tokens.push({ kind: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Operators / punctuation
    if (/[=+\-*/<>!&|?:.,;()[\]{}]/.test(ch)) {
      tokens.push({ kind: 'operator', value: ch });
      i++;
      continue;
    }

    tokens.push({ kind: 'plain', value: ch });
    i++;
  }

  return tokens;
}

export const CodeTypingPreview: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [activeId, setActiveId] = useState<SnippetLang>('react');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isInteractiveEdit, setIsInteractiveEdit] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [typedLen, setTypedLen] = useState<number>(0);
  const [customCode, setCustomCode] = useState<string>('');
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({
    line: 1,
    col: 1,
  });

  const activeSnippet = useMemo(
    () => CODE_SNIPPETS.find((s) => s.id === activeId) || CODE_SNIPPETS[0],
    [activeId]
  );

  // Observe visibility so the typing loop uses zero CPU while scrolled away
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Respect prefers-reduced-motion on initial snippet selection
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTypedLen(activeSnippet.code.length);
      setIsPlaying(false);
    }
  }, [activeSnippet]);

  // Smooth auto-typing animation when not in manual edit mode
  useEffect(() => {
    if (!isVisible || !isPlaying || isInteractiveEdit) return;
    if (typedLen >= activeSnippet.code.length) {
      setIsPlaying(false);
      return;
    }

    const nextChar = activeSnippet.code[typedLen];
    const baseDelay = nextChar === '\n' ? 42 : nextChar === ' ' ? 10 : 18;
    const delay = Math.max(6, Math.round(baseDelay / speed));
    const chunk = speed === 2 ? 2 : 1;

    const timer = window.setTimeout(() => {
      setTypedLen((prev) => Math.min(activeSnippet.code.length, prev + chunk));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [isVisible, isPlaying, isInteractiveEdit, typedLen, activeSnippet, speed]);

  const displayedCode = isInteractiveEdit
    ? customCode
    : activeSnippet.code.slice(0, typedLen);

  const lines = useMemo(() => displayedCode.split('\n'), [displayedCode]);

  const handleSelectSnippet = (snippet: CodeSnippet) => {
    setActiveId(snippet.id);
    setIsInteractiveEdit(false);
    setTypedLen(0);
    setIsPlaying(true);
    setCopied(false);
    setCursorPos({ line: 1, col: 1 });
  };

  const handleTogglePlay = () => {
    if (isInteractiveEdit) {
      setIsInteractiveEdit(false);
      setTypedLen(0);
      setIsPlaying(true);
      return;
    }
    if (typedLen >= activeSnippet.code.length) {
      setTypedLen(0);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  const handleReplay = () => {
    setIsInteractiveEdit(false);
    setTypedLen(0);
    setIsPlaying(true);
    setCopied(false);
  };

  const handleEnableEdit = () => {
    if (!isInteractiveEdit) {
      setCustomCode(displayedCode || activeSnippet.code);
      setIsPlaying(false);
      setIsInteractiveEdit(true);
    }
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleCopy = async () => {
    const textToCopy = isInteractiveEdit ? customCode : activeSnippet.code;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const updateTextareaCursor = (el: HTMLTextAreaElement) => {
    const before = el.value.slice(0, el.selectionStart || 0);
    const split = before.split('\n');
    setCursorPos({
      line: split.length,
      col: split[split.length - 1].length + 1,
    });
  };

  const displayLineNum = isInteractiveEdit ? cursorPos.line : lines.length;
  const displayColNum = isInteractiveEdit
    ? cursorPos.col
    : (lines[lines.length - 1]?.length ?? 0) + 1;
  const progressPct = isInteractiveEdit
    ? 100
    : Math.round((typedLen / Math.max(1, activeSnippet.code.length)) * 100);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="code-typing-preview-title"
      className="relative z-40 w-full bg-[#020202] border-t border-white/10 px-4 sm:px-8 lg:px-12 py-16 sm:py-24 font-mono"
    >
      <div className="w-full max-w-6xl mx-auto space-y-6">
        {/* Section Header + Language Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 text-left">
            <div className="text-[11px] uppercase tracking-[0.2em] text-white/45 font-mono">
              Interactive Preview
            </div>
            <h2
              id="code-typing-preview-title"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight font-mono"
            >
              Code Typing Preview
            </h2>
            <p className="text-xs sm:text-sm text-white/60 max-w-xl leading-relaxed font-mono">
              Watch syntax-highlighted snippets type live, switch stacks, or click
              inside the editor to type directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {CODE_SNIPPETS.map((snippet) => (
              <SpreadingButton
                key={snippet.id}
                size="sm"
                active={activeId === snippet.id}
                onClick={() => handleSelectSnippet(snippet)}
              >
                {snippet.label}
              </SpreadingButton>
            ))}
          </div>
        </div>

        {/* Sleek Dark Terminal / Editor Box */}
        <div className="w-full rounded-3xl bg-[#070709] border border-white/15 overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
          {/* Top Window Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#0C0C0F] border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-white/25" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/10" />
              </div>
              <span className="text-xs text-white/85 truncate font-mono">
                {activeSnippet.filename}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full border border-white/15 text-white/55 font-mono uppercase">
                {activeSnippet.langName}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SpreadingButton
                size="sm"
                active={isInteractiveEdit}
                onClick={handleEnableEdit}
                ariaLabel="Toggle interactive typing mode"
              >
                {isInteractiveEdit ? 'Typing' : 'Type'}
              </SpreadingButton>
              <SpreadingButton
                size="sm"
                onClick={handleTogglePlay}
                ariaLabel={isPlaying ? 'Pause typing animation' : 'Play typing animation'}
              >
                {isInteractiveEdit
                  ? 'Auto'
                  : isPlaying
                  ? 'Pause'
                  : typedLen >= activeSnippet.code.length
                  ? 'Replay'
                  : 'Play'}
              </SpreadingButton>
              <SpreadingButton
                size="sm"
                onClick={() => setSpeed((prev) => (prev === 1 ? 2 : 1))}
                ariaLabel="Toggle typing speed"
              >
                {speed}x
              </SpreadingButton>
              <SpreadingButton
                size="sm"
                onClick={handleReplay}
                ariaLabel="Reset snippet"
              >
                Reset
              </SpreadingButton>
              <SpreadingButton
                size="sm"
                active={copied}
                onClick={handleCopy}
                ariaLabel="Copy snippet"
              >
                {copied ? 'Copied' : 'Copy'}
              </SpreadingButton>
            </div>
          </div>

          {/* Code Viewport (Line Numbers + Highlighted Output + Direct Interactive Textarea) */}
          <div
            onClick={() => {
              if (!isInteractiveEdit) handleEnableEdit();
            }}
            className="relative flex w-full min-h-[340px] max-h-[480px] overflow-auto bg-[#050507] cursor-text"
          >
            {/* Gutter Line Numbers */}
            <div
              aria-hidden="true"
              className="select-none shrink-0 py-5 pl-4 pr-3 sm:pl-5 sm:pr-4 text-right text-xs leading-6 text-white/25 border-r border-white/[0.06] bg-[#070709] font-mono"
            >
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>

            {/* Highlighted Layer & Seamless Transparent Input Layer */}
            <div className="relative flex-1 min-w-0 py-5 px-4 sm:px-6 font-mono text-xs sm:text-[13px] leading-6">
              <pre
                aria-hidden={isInteractiveEdit}
                className="m-0 p-0 whitespace-pre font-mono bg-transparent pointer-events-none"
              >
                <code className="font-mono">
                  {lines.map((line, li) => {
                    const tokens = tokenizeLine(line, activeSnippet.id);
                    const isLastLine = li === lines.length - 1;
                    return (
                      <div key={li} className="min-h-[1.5rem]">
                        {tokens.length === 0 ? '\u00A0' : null}
                        {tokens.map((tok, ti) => (
                          <span key={ti} className={TOKEN_CLASSES[tok.kind]}>
                            {tok.value}
                          </span>
                        ))}
                        {!isInteractiveEdit && isLastLine && (
                          <span
                            aria-hidden="true"
                            className="inline-block w-[7px] h-[14px] bg-white align-middle ml-0.5 animate-pulse"
                          />
                        )}
                      </div>
                    );
                  })}
                </code>
              </pre>

              {isInteractiveEdit && (
                <textarea
                  ref={textareaRef}
                  value={customCode}
                  onChange={(e) => {
                    setCustomCode(e.target.value);
                    updateTextareaCursor(e.target);
                  }}
                  onClick={(e) => updateTextareaCursor(e.currentTarget)}
                  onKeyUp={(e) => updateTextareaCursor(e.currentTarget)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  aria-label="Interactive code typing editor"
                  className="absolute inset-0 w-full h-full py-5 px-4 sm:px-6 bg-transparent text-transparent caret-white resize-none border-0 outline-none whitespace-pre overflow-hidden font-mono text-xs sm:text-[13px] leading-6"
                />
              )}
            </div>
          </div>

          {/* Minimal Bottom Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-[#0C0C0F] border-t border-white/10 text-[11px] text-white/45 font-mono">
            <div className="flex items-center gap-4">
              <span>
                Ln {displayLineNum}, Col {displayColNum}
              </span>
              <span>{displayedCode.length} chars</span>
              <span>UTF-8</span>
            </div>
            <div className="flex items-center gap-3">
              <span>
                {isInteractiveEdit ? 'Interactive Mode' : `${progressPct}% typed`}
              </span>
              <div className="w-20 h-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
