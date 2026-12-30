import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export interface ReleaseComboboxOption {
  value: string;
  label: string;
  badge?: string;
  badgeTone?: "pass" | "fail" | "neutral";
  meta?: string;
}

export interface ReleaseComboboxProps {
  label?: string;
  options: ReadonlyArray<ReleaseComboboxOption>;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

function badgeClasses(tone: ReleaseComboboxOption["badgeTone"]): string {
  if (tone === "pass") {
    return "border-status-pass/40 bg-status-pass-surface text-status-pass";
  }
  if (tone === "fail") {
    return "border-finding-high/40 bg-finding-high-surface text-finding-high";
  }
  return "border-outline-subtle bg-surface-container text-ink";
}

function optionMatchesQuery(option: ReleaseComboboxOption, query: string): boolean {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [option.value, option.label, option.badge ?? "", option.meta ?? ""]
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

/** Accessible searchable WAI-ARIA 1.2 combobox for large release lists (Issue #52). */
export function ReleaseCombobox({
  label = "Release",
  options,
  value,
  onChange,
  placeholder = "Filter releases…",
  className = "",
}: ReleaseComboboxProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(
    () => (isFiltering ? options.filter((opt) => optionMatchesQuery(opt, query)) : options),
    [options, isFiltering, query],
  );

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsFiltering(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const activeEl = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    if (typeof activeEl?.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, activeIndex, listboxId]);

  const openList = () => {
    setIsOpen(true);
    setIsFiltering(false);
    setQuery("");
    const currentIndex = options.findIndex((opt) => opt.value === value);
    setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
  };

  const closeAndReset = () => {
    setIsOpen(false);
    setIsFiltering(false);
    setQuery("");
  };

  const selectOption = (nextValue: string) => {
    onChange(nextValue);
    closeAndReset();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openList();
        return;
      }
      if (filteredOptions.length > 0) {
        setActiveIndex((idx) => (idx + 1) % filteredOptions.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openList();
        return;
      }
      if (filteredOptions.length > 0) {
        setActiveIndex((idx) => (idx - 1 + filteredOptions.length) % filteredOptions.length);
      }
      return;
    }

    if (event.key === "Home" && isOpen && filteredOptions.length > 0) {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (event.key === "End" && isOpen && filteredOptions.length > 0) {
      event.preventDefault();
      setActiveIndex(filteredOptions.length - 1);
      return;
    }

    if (event.key === "Enter") {
      if (isOpen && filteredOptions[activeIndex]) {
        event.preventDefault();
        selectOption(filteredOptions[activeIndex].value);
      }
      return;
    }

    if (event.key === "Escape") {
      if (isOpen || isFiltering) {
        event.preventDefault();
        closeAndReset();
      }
    }
  };

  const showListbox = isOpen && filteredOptions.length > 0;
  const activeDescendant =
    showListbox && filteredOptions[activeIndex] ? `${listboxId}-opt-${activeIndex}` : undefined;
  const displayedValue = isFiltering ? query : (selectedOption?.label ?? "");

  return (
    <div
      ref={containerRef}
      className={`flex items-center gap-2 ${className}`}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          closeAndReset();
        }
      }}
    >
      <label htmlFor={inputId} className="text-label font-medium text-ink-muted shrink-0">
        {label}
      </label>
      <div className="relative min-w-[230px] sm:min-w-[280px] flex-1">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={showListbox ? listboxId : undefined}
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={placeholder}
          value={displayedValue}
          onFocus={(event) => {
            openList();
            event.currentTarget.select();
          }}
          onClick={() => {
            if (!isOpen) openList();
          }}
          onChange={(event) => {
            setIsOpen(true);
            setIsFiltering(true);
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-[6px] border border-outline bg-surface-card py-1.5 pl-3 pr-9 text-label font-medium text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Toggle ${label.toLowerCase()} options`}
          onClick={() => {
            if (isOpen) {
              closeAndReset();
            } else {
              inputRef.current?.focus();
            }
          }}
          className="absolute inset-y-0 right-0 flex items-center px-2.5 text-ink-muted hover:text-ink cursor-pointer"
        >
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform ${isOpen ? "rotate-180" : ""}`}
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>

        {isOpen && filteredOptions.length === 0 && (
          <div
            role="status"
            aria-live="polite"
            className="absolute left-0 right-0 top-full z-40 mt-1 rounded-[8px] border border-outline bg-surface-card px-3 py-2 text-label text-ink-muted shadow-md"
          >
            No releases match &ldquo;{query}&rdquo;
          </div>
        )}

        {showListbox && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-[8px] border border-outline bg-surface-card py-1 shadow-md"
          >
            {filteredOptions.map((option, idx) => {
              const isSelected = option.value === value;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={option.value}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onClick={() => selectOption(option.value)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-label cursor-pointer ${
                    isActive ? "bg-surface-container" : "bg-surface-card"
                  } ${isSelected ? "font-semibold text-primary" : "text-ink"}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`shrink-0 ${isSelected ? "opacity-100 text-primary" : "opacity-0"}`}
                    >
                      <path d="M3.5 8.5l3 3 6-6.5" />
                    </svg>
                    <span className="min-w-0">
                      <span className="block font-mono truncate">{option.label}</span>
                      {option.meta && (
                        <span className="block font-normal text-ink-muted truncate">
                          {option.meta}
                        </span>
                      )}
                    </span>
                  </span>
                  {option.badge && (
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono font-medium tabular-nums ${badgeClasses(
                        option.badgeTone,
                      )}`}
                    >
                      {option.badge}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
